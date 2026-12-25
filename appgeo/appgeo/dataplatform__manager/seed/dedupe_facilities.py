"""Gộp / xóa cơ sở trùng lặp (cùng tên + loại cơ sở, không phân biệt hoa thường).

Giữ một bản ghi «tốt nhất» trong mỗi nhóm trùng, gộp dữ liệu còn thiếu, chuyển bảng con /
phân quyền / liên kết sang bản ghi giữ lại, rồi xóa các bản trùng.

CÁCH CHẠY (mặc định chỉ xem báo cáo, không ghi DB):

  bench --site bimspace.local execute \\
    appgeo.dataplatform__manager.seed.dedupe_facilities.run

  bench --site bimspace.local execute \\
    appgeo.dataplatform__manager.seed.dedupe_facilities.run \\
    --kwargs '{"apply": True}'

  bench --site bimspace.local execute \\
    appgeo.dataplatform__manager.seed.dedupe_facilities.run \\
    --kwargs '{"apply": True, "sector": "xa-hoi"}'

Standalone (trong container Frappe, cwd = sites):

  python apps/appgeo/appgeo/dataplatform__manager/seed/dedupe_facilities.py \\
    --site bimspace.local --dry-run

  python apps/appgeo/appgeo/dataplatform__manager/seed/dedupe_facilities.py \\
    --site bimspace.local --apply
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime
from typing import Any

try:
    import frappe  # noqa: F401

    HAS_FRAPPE = True
except ImportError:
    HAS_FRAPPE = False

MERGE_SCALAR_FIELDS = (
    "address",
    "ward",
    "phone",
    "email",
    "website",
    "manager_name",
    "license_ref",
    "license_date",
    "issued_by",
    "cesium_color",
    "cesium_label",
    "cesium_model_url",
    "polygon_geojson",
    "model_3d_properties",
    "license_images",
)

GEO_FIELDS = ("latitude", "longitude", "altitude")


def _now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")


def _parse_json(val: Any, default=None):
    if default is None:
        default = {}
    if val in (None, "", "None"):
        return default
    if isinstance(val, (dict, list)):
        return val
    try:
        return json.loads(val)
    except (TypeError, ValueError, json.JSONDecodeError):
        return default


def _is_empty(val: Any) -> bool:
    if val is None:
        return True
    if isinstance(val, str):
        return not val.strip()
    if isinstance(val, (list, dict)):
        return len(val) == 0
    if isinstance(val, (int, float)):
        return val == 0
    return False


def _table_exists(table_name: str) -> bool:
    res = frappe.db.sql(
        "SELECT to_regclass(%(t)s) AS r",
        {"t": f'"{table_name}"'},
        as_dict=True,
    )
    return bool(res and res[0].get("r"))


def find_duplicate_groups(sector: str | None = None) -> list[dict]:
    params: dict[str, Any] = {}
    sector_clause = ""
    if sector:
        sector_clause = """
            AND f.facility_type IN (
                SELECT name FROM "tabDP Facility Type" WHERE sector = %(sector)s
            )
        """
        params["sector"] = sector.strip()

    return frappe.db.sql(
        f"""
        SELECT
            f.facility_type,
            LOWER(TRIM(f.facility_name)) AS norm_name,
            MIN(f.facility_name) AS facility_name,
            ft.type_name,
            ft.sector,
            ARRAY_AGG(f.name ORDER BY f.creation ASC, f.name ASC) AS facility_ids,
            COUNT(*)::int AS cnt
        FROM "tabDP Facility" f
        JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
        WHERE TRIM(COALESCE(f.facility_name, '')) != ''
        {sector_clause}
        GROUP BY f.facility_type, LOWER(TRIM(f.facility_name)), ft.type_name, ft.sector
        HAVING COUNT(*) > 1
        ORDER BY COUNT(*) DESC, ft.sector, ft.type_name, MIN(f.facility_name)
        """,
        params,
        as_dict=True,
    )


def _load_facility(name: str) -> dict | None:
    rows = frappe.db.sql(
        """
        SELECT name, facility_name, facility_type, address, ward, phone, email, website,
               manager_name, license_ref, license_date, issued_by, license_images, is_active,
               latitude, longitude, altitude, cesium_color, cesium_label, cesium_model_url,
               model_3d_properties, polygon_geojson, extra_data, creation, modified
        FROM "tabDP Facility"
        WHERE name = %(name)s
        """,
        {"name": name},
        as_dict=True,
    )
    return rows[0] if rows else None


def _facility_score(name: str) -> tuple[int, str]:
    row = _load_facility(name)
    if not row:
        return (0, name)

    score = 0
    for field in MERGE_SCALAR_FIELDS:
        val = row.get(field)
        if field in ("license_images", "model_3d_properties"):
            parsed = _parse_json(val, [] if field == "license_images" else {})
            if parsed:
                score += 1
        elif not _is_empty(val):
            score += 1

    extra = _parse_json(row.get("extra_data"), {})
    score += sum(1 for v in extra.values() if not _is_empty(v))

    lat = row.get("latitude") or 0
    lng = row.get("longitude") or 0
    if float(lat) != 0 or float(lng) != 0:
        score += 3

    sub_cnt = frappe.db.sql(
        'SELECT COUNT(*) AS cnt FROM "tabDP Facility Sub Row" WHERE facility = %(f)s',
        {"f": name},
        as_dict=True,
    )
    score += int(sub_cnt[0]["cnt"] if sub_cnt else 0) * 2

    user_cnt = frappe.db.sql(
        'SELECT COUNT(*) AS cnt FROM "tabDP Facility User" WHERE facility = %(f)s',
        {"f": name},
        as_dict=True,
    )
    score += int(user_cnt[0]["cnt"] if user_cnt else 0)

    creation = str(row.get("creation") or "")
    return (score, creation)


def choose_keeper(facility_ids: list[str]) -> str:
    ranked = sorted(
        facility_ids,
        key=lambda fid: _facility_score(fid),
        reverse=True,
    )
    return ranked[0]


def _merge_extra_data(base: dict, incoming: dict) -> dict:
    out = dict(base or {})
    for key, val in (incoming or {}).items():
        if key not in out or _is_empty(out[key]):
            out[key] = val
            continue
        if isinstance(out[key], dict) and isinstance(val, dict):
            out[key] = _merge_extra_data(out[key], val)
        elif isinstance(out[key], list) and isinstance(val, list):
            seen = {json.dumps(x, ensure_ascii=False, sort_keys=True, default=str) for x in out[key]}
            merged = list(out[key])
            for item in val:
                sig = json.dumps(item, ensure_ascii=False, sort_keys=True, default=str)
                if sig not in seen:
                    merged.append(item)
                    seen.add(sig)
            out[key] = merged
    return out


def _merge_facility_records(keeper: dict, dup: dict) -> dict:
    merged = dict(keeper)
    for field in MERGE_SCALAR_FIELDS:
        if _is_empty(merged.get(field)) and not _is_empty(dup.get(field)):
            merged[field] = dup[field]

    for field in GEO_FIELDS:
        keeper_val = float(merged.get(field) or 0)
        dup_val = float(dup.get(field) or 0)
        if keeper_val == 0 and dup_val != 0:
            merged[field] = dup[field]

    if int(merged.get("is_active") or 0) == 0 and int(dup.get("is_active") or 0) == 1:
        merged["is_active"] = 1

    merged["extra_data"] = _merge_extra_data(
        _parse_json(keeper.get("extra_data"), {}),
        _parse_json(dup.get("extra_data"), {}),
    )
    return merged


def _json_or_db(val: Any):
    if val in (None, "", "None"):
        return None
    if isinstance(val, (dict, list)):
        return json.dumps(val, ensure_ascii=False)
    return val


def _replace_facility_id_in_obj(obj: Any, old_id: str, new_id: str) -> bool:
    changed = False
    if isinstance(obj, dict):
        for key, val in list(obj.items()):
            if val == old_id:
                obj[key] = new_id
                changed = True
            elif isinstance(val, (dict, list)) and _replace_facility_id_in_obj(val, old_id, new_id):
                changed = True
    elif isinstance(obj, list):
        for idx, val in enumerate(obj):
            if val == old_id:
                obj[idx] = new_id
                changed = True
            elif isinstance(val, (dict, list)) and _replace_facility_id_in_obj(val, old_id, new_id):
                changed = True
    return changed


def repoint_facility_links(old_id: str, new_id: str) -> dict[str, int]:
    stats = {"facility_extra": 0, "sub_row_data": 0}

    fac_rows = frappe.db.sql(
        'SELECT name, extra_data FROM "tabDP Facility" WHERE name != %(old)s',
        {"old": old_id},
        as_dict=True,
    )
    for row in fac_rows:
        extra = _parse_json(row.get("extra_data"), {})
        if not _replace_facility_id_in_obj(extra, old_id, new_id):
            continue
        frappe.db.sql(
            'UPDATE "tabDP Facility" SET extra_data = %(extra)s, modified = %(now)s WHERE name = %(name)s',
            {"extra": json.dumps(extra, ensure_ascii=False), "now": _now(), "name": row["name"]},
        )
        stats["facility_extra"] += 1

    sub_rows = frappe.db.sql(
        'SELECT name, row_data FROM "tabDP Facility Sub Row"',
        as_dict=True,
    )
    for row in sub_rows:
        data = _parse_json(row.get("row_data"), {})
        if not _replace_facility_id_in_obj(data, old_id, new_id):
            continue
        frappe.db.sql(
            'UPDATE "tabDP Facility Sub Row" SET row_data = %(data)s, modified = %(now)s WHERE name = %(name)s',
            {"data": json.dumps(data, ensure_ascii=False), "now": _now(), "name": row["name"]},
        )
        stats["sub_row_data"] += 1

    return stats


def _move_related_rows(old_id: str, new_id: str) -> dict[str, int]:
    now = _now()
    stats = {"sub_rows": 0, "users": 0, "feedback": 0, "schedules": 0}

    sub_before = frappe.db.sql(
        'SELECT COUNT(*) AS cnt FROM "tabDP Facility Sub Row" WHERE facility = %(f)s',
        {"f": old_id},
        as_dict=True,
    )
    stats["sub_rows"] = int(sub_before[0]["cnt"] if sub_before else 0)

    frappe.db.sql(
        """
        UPDATE "tabDP Facility Sub Row"
        SET facility = %(new)s, modified = %(now)s
        WHERE facility = %(old)s
        """,
        {"old": old_id, "new": new_id, "now": now},
    )

    user_before = frappe.db.sql(
        'SELECT COUNT(*) AS cnt FROM "tabDP Facility User" WHERE facility = %(f)s',
        {"f": old_id},
        as_dict=True,
    )
    stats["users"] = int(user_before[0]["cnt"] if user_before else 0)

    frappe.db.sql(
        """
        UPDATE "tabDP Facility User"
        SET facility = %(new)s, modified = %(now)s
        WHERE facility = %(old)s
        """,
        {"old": old_id, "new": new_id, "now": now},
    )

    # Gỡ phân quyền trùng (user, facility) sau khi gộp.
    frappe.db.sql(
        """
        DELETE FROM "tabDP Facility User" fu
        USING "tabDP Facility User" fu2
        WHERE fu.facility = %(f)s
          AND fu2.facility = fu.facility
          AND fu2.user = fu.user
          AND fu.name > fu2.name
        """,
        {"f": new_id},
    )

    if _table_exists("tabDP Facility Feedback"):
        fb_before = frappe.db.sql(
            'SELECT COUNT(*) AS cnt FROM "tabDP Facility Feedback" WHERE facility = %(f)s',
            {"f": old_id},
            as_dict=True,
        )
        stats["feedback"] = int(fb_before[0]["cnt"] if fb_before else 0)
        frappe.db.sql(
            """
            UPDATE "tabDP Facility Feedback"
            SET facility = %(new)s, modified = %(now)s
            WHERE facility = %(old)s
            """,
            {"old": old_id, "new": new_id, "now": now},
        )

    if _table_exists("tabDP Facility Work Schedule"):
        ws_before = frappe.db.sql(
            'SELECT COUNT(*) AS cnt FROM "tabDP Facility Work Schedule" WHERE facility = %(f)s',
            {"f": old_id},
            as_dict=True,
        )
        stats["schedules"] = int(ws_before[0]["cnt"] if ws_before else 0)
        frappe.db.sql(
            """
            UPDATE "tabDP Facility Work Schedule"
            SET facility = %(new)s, modified = %(now)s
            WHERE facility = %(old)s
            """,
            {"old": old_id, "new": new_id, "now": now},
        )

    return stats


def _save_merged_facility(merged: dict) -> None:
    frappe.db.sql(
        """
        UPDATE "tabDP Facility"
        SET facility_name = %(facility_name)s,
            address = %(address)s,
            ward = %(ward)s,
            phone = %(phone)s,
            email = %(email)s,
            website = %(website)s,
            manager_name = %(manager_name)s,
            license_ref = %(license_ref)s,
            license_date = %(license_date)s,
            issued_by = %(issued_by)s,
            license_images = %(license_images)s,
            is_active = %(is_active)s,
            latitude = %(latitude)s,
            longitude = %(longitude)s,
            altitude = %(altitude)s,
            cesium_color = %(cesium_color)s,
            cesium_label = %(cesium_label)s,
            cesium_model_url = %(cesium_model_url)s,
            model_3d_properties = %(model_3d_properties)s,
            polygon_geojson = %(polygon_geojson)s,
            extra_data = %(extra_data)s,
            modified = %(now)s,
            modified_by = %(user)s
        WHERE name = %(name)s
        """,
        {
            "name": merged["name"],
            "facility_name": merged.get("facility_name") or "",
            "address": merged.get("address") or "",
            "ward": merged.get("ward") or "",
            "phone": merged.get("phone") or "",
            "email": merged.get("email") or "",
            "website": merged.get("website") or "",
            "manager_name": merged.get("manager_name") or "",
            "license_ref": merged.get("license_ref") or "",
            "license_date": merged.get("license_date") or None,
            "issued_by": merged.get("issued_by") or "",
            "license_images": _json_or_db(_parse_json(merged.get("license_images"), [])),
            "is_active": int(merged.get("is_active") or 0),
            "latitude": float(merged.get("latitude") or 0),
            "longitude": float(merged.get("longitude") or 0),
            "altitude": float(merged.get("altitude") or 0),
            "cesium_color": merged.get("cesium_color") or "#F44336",
            "cesium_label": merged.get("cesium_label") or "",
            "cesium_model_url": merged.get("cesium_model_url") or "",
            "model_3d_properties": _json_or_db(_parse_json(merged.get("model_3d_properties"), None)),
            "polygon_geojson": merged.get("polygon_geojson") or None,
            "extra_data": json.dumps(_parse_json(merged.get("extra_data"), {}), ensure_ascii=False),
            "now": _now(),
            "user": frappe.session.user,
        },
    )


def _delete_facility(name: str) -> None:
    frappe.db.sql('DELETE FROM "tabDP Facility User" WHERE facility = %(name)s', {"name": name})
    frappe.db.sql('DELETE FROM "tabDP Facility Sub Row" WHERE facility = %(name)s', {"name": name})
    if _table_exists("tabDP Facility Feedback"):
        frappe.db.sql('DELETE FROM "tabDP Facility Feedback" WHERE facility = %(name)s', {"name": name})
    if _table_exists("tabDP Facility Work Schedule"):
        frappe.db.sql(
            'DELETE FROM "tabDP Facility Work Schedule" WHERE facility = %(name)s',
            {"name": name},
        )
    frappe.db.sql('DELETE FROM "tabDP Facility" WHERE name = %(name)s', {"name": name})


def merge_duplicate_group(group: dict, dry_run: bool = True) -> dict:
    facility_ids = list(group.get("facility_ids") or [])
    if isinstance(facility_ids, str):
        facility_ids = [x.strip() for x in facility_ids.strip("{}").split(",") if x.strip()]
    if len(facility_ids) < 2:
        return {"skipped": True}

    keeper_id = choose_keeper(facility_ids)
    dup_ids = [fid for fid in facility_ids if fid != keeper_id]
    keeper = _load_facility(keeper_id)
    if not keeper:
        return {"skipped": True, "reason": "keeper_not_found"}

    merged = keeper
    for dup_id in dup_ids:
        dup = _load_facility(dup_id)
        if dup:
            merged = _merge_facility_records(merged, dup)

    action = {
        "sector": group.get("sector"),
        "type_name": group.get("type_name"),
        "facility_name": group.get("facility_name"),
        "keeper": keeper_id,
        "removed": dup_ids,
        "count": len(facility_ids),
    }

    if dry_run:
        action["mode"] = "dry_run"
        return action

    _save_merged_facility(merged)
    link_stats_total = {"facility_extra": 0, "sub_row_data": 0}
    move_stats_total = {"sub_rows": 0, "users": 0, "feedback": 0, "schedules": 0}

    for dup_id in dup_ids:
        move_stats = _move_related_rows(dup_id, keeper_id)
        for key, val in move_stats.items():
            move_stats_total[key] = move_stats_total.get(key, 0) + (val or 0)
        link_stats = repoint_facility_links(dup_id, keeper_id)
        for key, val in link_stats.items():
            link_stats_total[key] = link_stats_total.get(key, 0) + val
        _delete_facility(dup_id)

    action["mode"] = "applied"
    action["move_stats"] = move_stats_total
    action["link_stats"] = link_stats_total
    return action


def run(apply: bool = False, sector: str | None = None, dry_run: bool | None = None) -> dict:
    """Gộp/xóa cơ sở trùng. Mặc định dry-run (chỉ báo cáo).

    :param apply: True = ghi DB; False = chỉ liệt kê.
    :param sector: Lọc theo sector_key (vd. ``xa-hoi``). None = toàn hệ thống.
    :param dry_run: Ghi đè ``apply`` nếu truyền (``dry_run=True`` → không ghi).
    """
    if not HAS_FRAPPE:
        raise RuntimeError("Phải chạy trong môi trường Frappe")

    is_dry = not apply if dry_run is None else bool(dry_run)
    groups = find_duplicate_groups(sector)
    summary = {
        "dry_run": is_dry,
        "sector": sector,
        "duplicate_groups": len(groups),
        "facilities_to_remove": sum(max(0, int(g.get("cnt") or 0) - 1) for g in groups),
        "actions": [],
    }

    print(
        f"[dedupe] mode={'DRY-RUN' if is_dry else 'APPLY'} "
        f"sector={sector or 'ALL'} groups={len(groups)}"
    )

    for group in groups:
        result = merge_duplicate_group(group, dry_run=is_dry)
        summary["actions"].append(result)
        print(
            f"  - «{result.get('facility_name')}» / {result.get('type_name')} "
            f"({result.get('sector')}): giữ {result.get('keeper')}, "
            f"xóa {len(result.get('removed') or [])} bản"
        )

    if not is_dry:
        frappe.db.commit()
        print("[dedupe] DONE — đã commit.")
    else:
        print("[dedupe] DRY-RUN — không thay đổi DB. Chạy với apply=True để thực hiện.")

    return summary


def _standalone_main():
    parser = argparse.ArgumentParser(description="Gộp/xóa cơ sở trùng (tên + loại cơ sở)")
    parser.add_argument("--site", default="bimspace.local")
    parser.add_argument("--sector", default=None, help="Lọc theo sector_key, vd. xa-hoi")
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Thực hiện gộp/xóa (mặc định: dry-run, chỉ báo cáo)",
    )
    args = parser.parse_args()

    global frappe, HAS_FRAPPE
    import frappe as _frappe

    frappe = _frappe
    HAS_FRAPPE = True
    frappe.init(site=args.site)
    frappe.connect()
    frappe.set_user("Administrator")
    try:
        run(apply=args.apply, sector=args.sector)
    finally:
        frappe.destroy()


if __name__ == "__main__":
    _standalone_main()
