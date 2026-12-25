import json
import os
import glob

import frappe


_FIXTURE_DIR = os.path.join(
    os.path.dirname(os.path.dirname(__file__)), "fixtures"
)

_META_FIELDS = frozenset({
    "doctype", "docstatus", "modified", "modified_by", "creation", "owner",
})


def _load_categories():
    """Load all *_categories.json files and return a flat list of records."""
    records = []
    pattern = os.path.join(_FIXTURE_DIR, "*_categories.json")
    for path in sorted(glob.glob(pattern)):
        with open(path, encoding="utf-8") as f:
            records.extend(json.load(f))
    return records


def _upsert_categories(records):
    """
    Upsert category records into the database via Frappe ORM.

    - If a record with the same `name` already exists → update all non-meta fields.
    - If it does not exist → insert a new document.
    """
    count_insert = 0
    count_update = 0

    for item in records:
        doctype = item.get("doctype")
        name = item.get("name")
        if not doctype or not name:
            continue

        if not frappe.db.exists(doctype, name):
            doc = frappe.new_doc(doctype)
            doc.name = name
            for key, val in item.items():
                if key in _META_FIELDS or key == "name":
                    continue
                doc.set(key, val)
            doc.flags.ignore_permissions = True
            doc.flags.ignore_mandatory = True
            doc.insert(ignore_if_duplicate=True)
            count_insert += 1
        else:
            update_fields = {
                key: val
                for key, val in item.items()
                if key not in _META_FIELDS and key != "name"
            }
            if update_fields:
                frappe.db.set_value(
                    doctype, name, update_fields,
                    update_modified=False,
                )
                count_update += 1

    return count_insert, count_update


def ensure_vn_timezone():
    """
    Chuẩn hóa múi giờ hệ thống về giờ Việt Nam (+7).
    Called via hooks.py → after_migrate.

    Frappe mặc định time_zone = Asia/Kolkata (+5:30) khi tạo site mới, và mọi tính toán
    thời gian phía server (frappe.utils.now_datetime, creation/modified, hạn/quá hạn
    work order) đều dựa trên System Settings.time_zone — nên phải ép rõ ở đây thay vì
    dựa vào việc admin nhớ chỉnh tay trên từng site.
    """
    try:
        current = frappe.db.get_single_value("System Settings", "time_zone")
        if current != "Asia/Ho_Chi_Minh":
            frappe.db.set_single_value("System Settings", "time_zone", "Asia/Ho_Chi_Minh")
            frappe.db.commit()
            frappe.clear_cache(doctype="System Settings")
            frappe.logger().info(
                f"[appgeo] System Settings.time_zone: {current!r} -> 'Asia/Ho_Chi_Minh'"
            )
    except Exception:
        frappe.log_error(title="[appgeo] ensure_vn_timezone failed")


def run_fixtures_after_migrate():
    """
    Auto-import category fixtures after every bench migrate.
    Called via hooks.py → after_migrate.

    Reads all *_categories.json files from the fixtures directory,
    upserts each record into the database (insert if new, update if exists).
    """
    try:
        records = _load_categories()
        if not records:
            frappe.logger().info("[appgeo] No category fixture files found.")
            return

        inserted, updated = _upsert_categories(records)
        frappe.db.commit()
        frappe.logger().info(
            f"[appgeo] Fixtures upserted: {inserted} inserted, {updated} updated "
            f"({len(records)} total records)."
        )
    except Exception as e:
        frappe.logger().warning(f"[appgeo] Fixture upsert after migrate failed: {e}")
        frappe.log_error(title="Fixture upsert failed")

    try:
        from appgeo.underground_infrastructure.api.users import (
            ensure_drainage_roles,
            apply_role_doctype_perms,
        )
        ensure_drainage_roles()
        apply_role_doctype_perms()
        frappe.logger().info("[appgeo] Drainage/Water Supply role DocPerm re-applied after migrate.")
    except Exception as e:
        frappe.logger().warning(f"[appgeo] apply_role_doctype_perms after migrate failed: {e}")
        frappe.log_error(title="apply_role_doctype_perms after migrate failed")
