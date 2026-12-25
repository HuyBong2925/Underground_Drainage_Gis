"""Forward geocode địa chỉ khi import cơ sở — Map4D → Mapbox, có cache theo batch."""
from __future__ import annotations

import json
import os
import re
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any, Callable

import frappe

_MAP_FIELD_TYPES = frozenset({"map", "map_point", "map_polygon"})
_MAX_PREFETCH_WORKERS = 8


def _get_mapbox_token() -> str:
    return (frappe.conf.get("mapbox_token") or os.environ.get("MAPBOX_TOKEN") or "").strip()


def _get_map4d_geocode_url() -> str:
    return (frappe.conf.get("map4d_geocode_url") or "").strip()


def _get_map4d_geocode_key() -> str:
    return (frappe.conf.get("map4d_geocode_key") or "").strip()


def _ward_display_name() -> str:
    return (
        (frappe.conf.get("ward_display_name") or frappe.db.get_default("ward_display_name") or "")
        .strip()
    )


def _extract_lat_lng(result: dict[str, Any]) -> tuple[float | None, float | None]:
    geometry = result.get("geometry") or {}
    if not isinstance(geometry, dict):
        return None, None
    location = geometry.get("location") or {}
    if not isinstance(location, dict):
        return None, None
    lat = location.get("lat")
    lng = location.get("lng")
    if lat is None or lng is None:
        return None, None
    try:
        return float(lat), float(lng)
    except (TypeError, ValueError):
        return None, None


def _forward_geocode_map4d(query: str) -> tuple[float | None, float | None]:
    import requests

    url = _get_map4d_geocode_url()
    key = _get_map4d_geocode_key()
    if not url or not key:
        return None, None

    response = requests.get(url, params={"text": query, "key": key}, timeout=8)
    response.raise_for_status()
    payload = response.json() or {}
    if payload.get("code") != "ok":
        return None, None

    results = payload.get("result") or []
    if not isinstance(results, list) or not results:
        return None, None
    first = results[0]
    if not isinstance(first, dict):
        return None, None
    return _extract_lat_lng(first)


def _forward_geocode_mapbox(query: str) -> tuple[float | None, float | None]:
    import requests

    token = (_get_mapbox_token() or "").strip()
    if not token:
        return None, None

    encoded = requests.utils.quote(query, safe="")
    response = requests.get(
        f"https://api.mapbox.com/geocoding/v5/mapbox.places/{encoded}.json",
        params={
            "access_token": token,
            "country": "vn",
            "limit": 1,
            "language": "vi",
        },
        timeout=8,
    )
    response.raise_for_status()
    features = (response.json() or {}).get("features") or []
    if not features:
        return None, None
    coords = features[0].get("center") or []
    if len(coords) < 2:
        return None, None
    return float(coords[1]), float(coords[0])


def forward_geocode_address(query: str) -> tuple[float | None, float | None, str | None]:
    """Geocode một chuỗi địa chỉ — trả (lat, lng, provider)."""
    text = (query or "").strip()
    if not text:
        return None, None, None

    try:
        lat, lng = _forward_geocode_map4d(text)
        if lat is not None and lng is not None:
            return lat, lng, "map4d"
    except Exception as exc:
        frappe.log_error(title="DP Import Geocode Map4D", message=f"query={text}\n{exc}")

    try:
        lat, lng = _forward_geocode_mapbox(text)
        if lat is not None and lng is not None:
            return lat, lng, "mapbox"
    except Exception as exc:
        frappe.log_error(title="DP Import Geocode Mapbox", message=f"query={text}\n{exc}")

    return None, None, None


def _normalize_address_part(value: str | None) -> str:
    return re.sub(r"\s+", " ", (value or "").strip())


def build_import_geocode_query(address: str | None, ward: str | None = None) -> str:
    """Ghép địa chỉ + phường/xã + Việt Nam thành query geocode."""
    street = _normalize_address_part(address)
    if not street:
        return ""

    parts: list[str] = [street]
    ward_part = _normalize_address_part(ward)
    if ward_part:
        if not re.search(r"(?i)\b(phường|xã|p\.|x\.)\b", street):
            if not ward_part.lower().startswith(("phường ", "xã ", "p.", "x.")):
                ward_part = f"Phường {ward_part}"
            parts.append(ward_part)
    else:
        default_ward = _ward_display_name()
        if default_ward and default_ward.lower() not in street.lower():
            parts.append(default_ward)

    parts.append("Việt Nam")

    seen: set[str] = set()
    final: list[str] = []
    for part in parts:
        key = part.lower()
        if key and key not in seen:
            seen.add(key)
            final.append(part)
    return ", ".join(final)


def _is_blank_value(value: Any) -> bool:
    return value is None or value == "" or (isinstance(value, str) and not value.strip())


def has_import_coordinates(data: dict[str, Any]) -> bool:
    """Đã có toạ độ hợp lệ (không ghi đè khi import)."""
    try:
        lat = float(data.get("latitude") or 0)
        lng = float(data.get("longitude") or 0)
    except (TypeError, ValueError):
        return False
    return not (lat == 0 and lng == 0)


def _parse_map_field(val: Any) -> dict[str, Any]:
    if _is_blank_value(val):
        return {"point": None, "polygon": None}
    obj = val
    if isinstance(val, str):
        try:
            obj = json.loads(val)
        except json.JSONDecodeError:
            return {"point": None, "polygon": None}
    if not isinstance(obj, dict):
        return {"point": None, "polygon": None}
    if obj.get("type") == "Point":
        return {"point": obj, "polygon": None}
    if obj.get("type") == "Polygon":
        return {"point": None, "polygon": obj}
    point = obj.get("point")
    polygon = obj.get("polygon")
    return {
        "point": point if isinstance(point, dict) else None,
        "polygon": polygon if isinstance(polygon, dict) else None,
    }


def _map_field_has_point(val: Any) -> bool:
    parsed = _parse_map_field(val)
    point = parsed.get("point")
    return isinstance(point, dict) and point.get("type") == "Point" and point.get("coordinates")


def _serialize_map_point(lat: float, lng: float, field_type: str) -> Any:
    point = {"type": "Point", "coordinates": [lng, lat]}
    if field_type == "map_point":
        return point
    if field_type == "map":
        return {"point": point, "polygon": None}
    return None


def needs_import_geocoding(data: dict[str, Any], extra_schema: list[dict] | None = None) -> bool:
    """Cần geocode khi có địa chỉ nhưng chưa có toạ độ / trường bản đồ."""
    address = _normalize_address_part(str(data.get("address") or ""))
    if not address:
        return False
    if has_import_coordinates(data):
        return False

    extra_data = data.get("extra_data") or {}
    if not isinstance(extra_data, dict):
        extra_data = {}

    for field in extra_schema or []:
        if not isinstance(field, dict):
            continue
        ft = field.get("field_type")
        if ft not in _MAP_FIELD_TYPES:
            continue
        if ft == "map_polygon":
            continue
        if _map_field_has_point(extra_data.get(field.get("key"))):
            return False
    return True


def apply_import_geocoding(
    data: dict[str, Any],
    extra_schema: list[dict],
    cache: ImportGeocodeCache,
) -> bool:
    """Gắn lat/lng + trường bản đồ từ địa chỉ. Trả True nếu geocode thành công."""
    if not needs_import_geocoding(data, extra_schema):
        return False

    query = build_import_geocode_query(data.get("address"), data.get("ward"))
    if not query:
        return False

    lat, lng = cache.get(query)
    if lat is None or lng is None:
        return False

    data["latitude"] = round(lat, 7)
    data["longitude"] = round(lng, 7)

    extra_data = data.get("extra_data") or {}
    if not isinstance(extra_data, dict):
        extra_data = {}
    extra_data = dict(extra_data)

    for field in extra_schema or []:
        if not isinstance(field, dict):
            continue
        ft = field.get("field_type")
        key = field.get("key")
        if not key or ft not in _MAP_FIELD_TYPES or ft == "map_polygon":
            continue
        if _map_field_has_point(extra_data.get(key)):
            continue
        serialized = _serialize_map_point(lat, lng, ft)
        if serialized is not None:
            extra_data[key] = serialized

    data["extra_data"] = extra_data
    cache.geocoded_facilities += 1
    return True


class ImportGeocodeCache:
    """Cache geocode theo batch import — dedupe địa chỉ + prefetch song song."""

    def __init__(self) -> None:
        self._hits: dict[str, tuple[float | None, float | None]] = {}
        self.success_count = 0
        self.attempt_count = 0
        self.geocoded_facilities = 0

    def get(self, query: str) -> tuple[float | None, float | None]:
        key = query.strip().lower()
        if key in self._hits:
            lat, lng = self._hits[key]
            if lat is not None and lng is not None:
                self.success_count += 1
            self.attempt_count += 1
            return lat, lng

        lat, lng, _source = forward_geocode_address(query)
        self._hits[key] = (lat, lng)
        self.attempt_count += 1
        if lat is not None and lng is not None:
            self.success_count += 1
        return lat, lng

    def prefetch(
        self,
        queries: set[str] | list[str],
        *,
        on_progress: Callable[[int, int], None] | None = None,
    ) -> None:
        """Geocode trước các địa chỉ duy nhất — giảm latency khi validate từng dòng."""
        pending = [q.strip() for q in queries if q and q.strip()]
        pending = [q for q in pending if q.lower() not in self._hits]
        if not pending:
            return

        workers = min(_MAX_PREFETCH_WORKERS, max(1, len(pending)))
        completed = 0
        total = len(pending)

        def _geocode_one(query: str) -> tuple[str, float | None, float | None]:
            lat, lng, _ = forward_geocode_address(query)
            return query, lat, lng

        with ThreadPoolExecutor(max_workers=workers) as pool:
            futures = [pool.submit(_geocode_one, q) for q in pending]
            for future in as_completed(futures):
                query, lat, lng = future.result()
                self._hits[query.strip().lower()] = (lat, lng)
                completed += 1
                if on_progress and completed % 10 == 0:
                    on_progress(completed, total)
