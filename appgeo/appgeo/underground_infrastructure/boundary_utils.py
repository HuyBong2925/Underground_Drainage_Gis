import json
import math

import frappe


EARTH_RADIUS_M = 6371008.8


def load_boundary_geometry(value):
    if not value:
        frappe.throw("Polygon GeoJSON is required")

    try:
        geometry = json.loads(value) if isinstance(value, str) else value
    except Exception:
        frappe.throw("Polygon GeoJSON must be valid JSON")

    if geometry.get("type") == "Feature":
        geometry = geometry.get("geometry")
    elif geometry.get("type") == "FeatureCollection":
        features = geometry.get("features") or []
        geometry = features[0].get("geometry") if features else None

    if not geometry or geometry.get("type") not in ("Polygon", "MultiPolygon"):
        frappe.throw("Boundary geometry must be Polygon or MultiPolygon")

    validate_polygon_geometry(geometry)
    return geometry


def validate_polygon_geometry(geometry):
    polygons = [geometry.get("coordinates")] if geometry.get("type") == "Polygon" else geometry.get("coordinates")
    if not polygons:
        frappe.throw("Boundary geometry coordinates are required")

    for polygon in polygons:
        outer_ring = polygon[0] if polygon else []
        if len(outer_ring) < 4:
            frappe.throw("Polygon boundary must have at least 4 points")
        if outer_ring[0] != outer_ring[-1]:
            frappe.throw("Polygon boundary must be closed")


def flatten_points(geometry):
    if geometry.get("type") == "Polygon":
        return [point for ring in geometry.get("coordinates", []) for point in ring]
    return [
        point
        for polygon in geometry.get("coordinates", [])
        for ring in polygon
        for point in ring
    ]


def haversine_m(a, b):
    lng1, lat1 = map(math.radians, a)
    lng2, lat2 = map(math.radians, b)
    d_lng = lng2 - lng1
    d_lat = lat2 - lat1
    h = math.sin(d_lat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(d_lng / 2) ** 2
    return 2 * EARTH_RADIUS_M * math.asin(math.sqrt(h))


def ring_length_m(ring):
    return sum(haversine_m(ring[i - 1], ring[i]) for i in range(1, len(ring)))


def ring_area_m2(ring):
    if len(ring) < 4:
        return 0
    avg_lat = sum(point[1] for point in ring) / len(ring)
    meters_per_lng = 111320 * math.cos(math.radians(avg_lat))
    meters_per_lat = 110540
    projected = [(point[0] * meters_per_lng, point[1] * meters_per_lat) for point in ring]
    area = 0
    for index, point in enumerate(projected):
        next_point = projected[(index + 1) % len(projected)]
        area += point[0] * next_point[1] - next_point[0] * point[1]
    return abs(area) / 2


def calculate_boundary_metrics(geometry):
    points = flatten_points(geometry)
    lngs = [point[0] for point in points]
    lats = [point[1] for point in points]

    polygons = [geometry.get("coordinates")] if geometry.get("type") == "Polygon" else geometry.get("coordinates")
    area_m2 = 0
    length_m = 0
    for polygon in polygons:
        outer_ring = polygon[0]
        area_m2 += ring_area_m2(outer_ring)
        length_m += ring_length_m(outer_ring)

    return {
        "geometry_type": geometry.get("type"),
        "centroid_lat": sum(lats) / len(lats),
        "centroid_lng": sum(lngs) / len(lngs),
        "bbox": json.dumps([min(lngs), min(lats), max(lngs), max(lats)]),
        "boundary_area_ha": area_m2 / 10000,
        "boundary_length_m": length_m,
    }


def apply_boundary_fields(doc):
    geometry = load_boundary_geometry(doc.boundary_geojson)
    doc.boundary_geojson = json.dumps(geometry, ensure_ascii=False)
    metrics = calculate_boundary_metrics(geometry)
    for fieldname, value in metrics.items():
        setattr(doc, fieldname, value)


def write_boundary_history(doc):
    old_doc = doc.get_doc_before_save()
    if not old_doc:
        return

    old_boundary = old_doc.get("boundary_geojson")
    new_boundary = doc.get("boundary_geojson")
    if old_boundary == new_boundary:
        return

    frappe.get_doc({
        "doctype": "Drainage Boundary History",
        "reference_doctype": doc.doctype,
        "reference_name": doc.name,
        "old_boundary_geojson": old_boundary,
        "new_boundary_geojson": new_boundary,
        "changed_by": frappe.session.user,
        "changed_at": frappe.utils.now_datetime(),
        "change_reason": doc.get("change_reason"),
    }).insert(ignore_permissions=True)
