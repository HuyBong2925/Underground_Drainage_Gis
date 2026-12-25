"""Permission helpers cho Dataplatform Manager — Dynamic sector permissions.

Mô hình:
- Sector trong tabDP Sector hoàn toàn dynamic (admin tạo qua UI).
- Quyền user theo sector lưu trong tabDP User Sector Permission (V/E/A).
- User không có V/E/A được gán vào từng cơ sở qua tabDP Facility User (mặc định xem, can_edit tùy chọn).
- Admin (System Manager / Administrator) toàn quyền mọi sector.
"""
import frappe


def _is_admin_user(user: str | None = None) -> bool:
    """User có quyền toàn cục cho Dataplatform."""
    user = user or frappe.session.user
    if user == "Administrator":
        return True
    roles = set(frappe.get_roles(user))
    return "System Manager" in roles or "CSVC Admin" in roles


def is_dp_admin() -> bool:
    return _is_admin_user()


def has_sector_level_vea(user: str | None = None) -> bool:
    """User có quyền V/E/A cấp lĩnh vực (tabDP User Sector Permission), không tính gán cơ sở."""
    user = user or frappe.session.user
    if _is_admin_user(user):
        return True
    grants = _grants_for(user)
    return any(
        g.get("can_view") or g.get("can_edit") or g.get("can_admin")
        for g in grants.values()
    )


def sector_level_sector_keys(user: str | None = None) -> list[str]:
    """Lĩnh vực user có V/E/A cấp lĩnh vực — dùng lọc Tổng quan / Bản đồ tổng hợp."""
    user = user or frappe.session.user
    if _is_admin_user(user):
        rows = frappe.db.sql(
            'SELECT sector_key FROM "tabDP Sector" WHERE is_active = 1',
            as_dict=True,
        )
        return [r["sector_key"] for r in rows]
    grants = _grants_for(user)
    return [
        sk
        for sk, g in grants.items()
        if g.get("can_view") or g.get("can_edit") or g.get("can_admin")
    ]


def can_access_ward_overview(user: str | None = None) -> bool:
    """Tổng quan + Bản đồ tổng hợp phường — Admin hoặc Quyền V/E/A lĩnh vực."""
    return has_sector_level_vea(user)


def can_access_exec_nav(user: str | None = None) -> bool:
    """Menu điều hành (Theo lĩnh vực, Cảnh báo, Danh mục 804, KPI, …) — chỉ Admin."""
    return _is_admin_user(user)


def is_facility_only_user(user: str | None = None) -> bool:
    """Chỉ truy cập qua gán cơ sở (lãnh đạo / văn thư cơ sở), không có V/E/A lĩnh vực."""
    user = user or frappe.session.user
    if _is_admin_user(user) or has_sector_level_vea(user):
        return False
    return bool(_facility_assignments_for(user))


def get_nav_access(user: str | None = None) -> dict:
    """Flags menu sidebar cho frontend."""
    user = user or frappe.session.user
    ward = can_access_ward_overview(user)
    return {
        "ward_overview": ward,
        "ward_maps": ward,
        "exec_nav": can_access_exec_nav(user),
        "is_facility_only": is_facility_only_user(user),
    }


def require_ward_overview_access():
    """Throw 403 nếu user không vào được Tổng quan / Bản đồ tổng hợp phường."""
    if not can_access_ward_overview():
        frappe.local.response.http_status_code = 403
        frappe.throw(
            "Bạn không có quyền truy cập trang tổng quan phường",
            frappe.PermissionError,
        )


def require_exec_nav_access():
    """Throw 403 nếu user không phải Admin (menu điều hành)."""
    if not can_access_exec_nav():
        frappe.local.response.http_status_code = 403
        frappe.throw(
            "Bạn không có quyền truy cập chức năng này",
            frappe.PermissionError,
        )


def _grants_for(user: str) -> dict[str, dict]:
    """Trả về dict {sector_key: grant_dict} của user. Cache mỗi request."""
    cache_attr = "_dp_user_grants"
    cached = getattr(frappe.local, cache_attr, None)
    if cached is not None and cached.get("_user") == user:
        return cached["data"]

    rows = frappe.db.sql(
        '''
        SELECT sector_key, can_view, can_edit,
               COALESCE(can_admin, 0) AS can_admin
        FROM "tabDP User Sector Permission"
        WHERE "user" = %(u)s
        ''',
        {"u": user}, as_dict=True,
    )
    data = {
        r["sector_key"]: {
            "can_view": bool(r["can_view"]),
            "can_edit": bool(r["can_edit"]),
            "can_admin": bool(r["can_admin"]),
        }
        for r in rows
    }
    setattr(frappe.local, cache_attr, {"_user": user, "data": data})
    return data


def _parse_editable_sub_table_keys(raw) -> list[str]:
    """Parse JSON/list cột editable_sub_table_keys."""
    if not raw:
        return []
    if isinstance(raw, list):
        return [str(x).strip() for x in raw if str(x).strip()]
    if isinstance(raw, str):
        import json

        try:
            parsed = json.loads(raw)
            if isinstance(parsed, list):
                return [str(x).strip() for x in parsed if str(x).strip()]
        except Exception:
            pass
    return []


def _root_sub_table_key(sub_table_key: str) -> str:
    return (sub_table_key or "").split("::")[0]


def _facility_user_row(user: str, facility: str) -> dict | None:
    rows = frappe.db.sql(
        '''
        SELECT COALESCE(can_edit, 0) AS can_edit,
               COALESCE(is_leader, 0) AS is_leader,
               editable_sub_table_keys
        FROM "tabDP Facility User"
        WHERE "user" = %(u)s AND facility = %(f)s
        LIMIT 1
        ''',
        {"u": user, "f": facility},
        as_dict=True,
    )
    if not rows:
        return None
    row = rows[0]
    row["editable_sub_table_keys"] = _parse_editable_sub_table_keys(
        row.get("editable_sub_table_keys")
    )
    return row


def _facility_assignments_for(user: str) -> dict[str, list[dict]]:
    """Trả về {sector_key: [{facility, can_edit}, ...]} của user. Cache mỗi request."""
    cache_attr = "_dp_facility_assignments"
    cached = getattr(frappe.local, cache_attr, None)
    if cached is not None and cached.get("_user") == user:
        return cached["data"]

    rows = frappe.db.sql(
        '''
        SELECT COALESCE(NULLIF(fu.sector_key, ''), ft.sector) AS sector_key,
               fu.facility, COALESCE(fu.can_edit, 0) AS can_edit,
               COALESCE(fu.is_leader, 0) AS is_leader,
               fu.editable_sub_table_keys
        FROM "tabDP Facility User" fu
        JOIN "tabDP Facility" f ON f.name = fu.facility
        JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
        WHERE fu."user" = %(u)s
        ''',
        {"u": user}, as_dict=True,
    )
    data: dict[str, list[dict]] = {}
    for r in rows:
        sk = r.get("sector_key") or ""
        fac = r.get("facility") or ""
        if not sk or not fac:
            continue
        sub_keys = _parse_editable_sub_table_keys(r.get("editable_sub_table_keys"))
        data.setdefault(sk, []).append({
            "facility": fac,
            "can_edit": bool(r.get("can_edit")),
            "is_leader": bool(r.get("is_leader")),
            "editable_sub_table_keys": sub_keys,
        })

    setattr(frappe.local, cache_attr, {"_user": user, "data": data})
    return data


def _has_vea_on_sector(user: str, sector_key: str) -> bool:
    grant = _grants_for(user).get(sector_key, {})
    return bool(
        grant.get("can_view") or grant.get("can_edit") or grant.get("can_admin")
    )


def has_sector_perm(sector_key: str, action: str = "view") -> bool:
    """Check user có quyền action ('view'|'edit'|'admin') trên sector_key không.

    Admin toàn cục → True luôn.
    can_admin=1 implies can_edit=1 implies can_view=1 (V/E/A path).
    User chỉ gán cơ sở: view nếu có ≥1 cơ sở; edit nếu có cơ sở với can_edit.
    """
    if not sector_key:
        return False
    if is_dp_admin():
        return True

    user = frappe.session.user
    grant = _grants_for(user).get(sector_key, {})
    can_view = grant.get("can_view", False)
    can_edit = grant.get("can_edit", False)
    can_admin = grant.get("can_admin", False)

    if can_view or can_edit or can_admin:
        if action == "admin":
            return can_admin
        if action == "edit":
            return can_edit or can_admin
        if action == "view":
            return can_view or can_edit or can_admin
        return False

    assignments = _facility_assignments_for(user).get(sector_key, [])
    if not assignments:
        return False
    if action == "admin":
        return False
    if action == "edit":
        return any(
            a.get("can_edit") or a.get("is_leader") or a.get("editable_sub_table_keys")
            for a in assignments
        )
    return True


def is_sector_admin(sector_key: str) -> bool:
    """Kiểm tra user có quyền admin lĩnh vực sector_key không."""
    if is_dp_admin():
        return True
    return has_sector_perm(sector_key, "admin")


def allowed_sector_keys(action: str = "view") -> list[str]:
    """Trả về list sector_key user có quyền action."""
    if is_dp_admin():
        rows = frappe.db.sql(
            'SELECT sector_key FROM "tabDP Sector" WHERE is_active = 1',
            as_dict=True,
        )
        return [r["sector_key"] for r in rows]

    grants = _grants_for(frappe.session.user)
    assignments = _facility_assignments_for(frappe.session.user)
    result: list[str] = []

    seen: set[str] = set()
    for sk, g in grants.items():
        can_view = g.get("can_view", False)
        can_edit = g.get("can_edit", False)
        can_admin = g.get("can_admin", False)

        if action == "admin" and can_admin:
            result.append(sk)
        elif action == "edit" and (can_edit or can_admin):
            result.append(sk)
        elif action == "view" and (can_view or can_edit or can_admin):
            result.append(sk)
        seen.add(sk)

    for sk, facs in assignments.items():
        if sk in seen or not facs:
            continue
        if _has_vea_on_sector(frappe.session.user, sk):
            continue
        if action == "admin":
            continue
        if action == "edit":
            if any(
                a.get("can_edit") or a.get("is_leader") or a.get("editable_sub_table_keys")
                for a in facs
            ):
                result.append(sk)
        else:
            result.append(sk)

    return result


def require_sector_perm(sector_key: str, action: str = "view"):
    """Throw 403 nếu user không có quyền action trên sector_key."""
    if not has_sector_perm(sector_key, action):
        frappe.local.response.http_status_code = 403
        frappe.throw(
            f"Bạn không có quyền {action} lĩnh vực '{sector_key}'",
            frappe.PermissionError,
        )


def sector_of_facility_type(facility_type_name: str) -> str | None:
    """Lookup sector_key của 1 DP Facility Type."""
    rows = frappe.db.sql(
        'SELECT sector FROM "tabDP Facility Type" WHERE name = %(n)s',
        {"n": facility_type_name}, as_dict=True,
    )
    return rows[0]["sector"] if rows else None


def sector_of_facility(facility_name: str) -> str | None:
    """Lookup sector_key của 1 DP Facility (qua facility_type)."""
    rows = frappe.db.sql(
        """
        SELECT ft.sector FROM "tabDP Facility" f
        JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
        WHERE f.name = %(n)s
        """,
        {"n": facility_name}, as_dict=True,
    )
    return rows[0]["sector"] if rows else None


def invalidate_user_grants_cache():
    """Clear cache khi grants vừa được update."""
    if hasattr(frappe.local, "_dp_user_grants"):
        delattr(frappe.local, "_dp_user_grants")
    if hasattr(frappe.local, "_dp_facility_assignments"):
        delattr(frappe.local, "_dp_facility_assignments")


def get_assigned_facilities(user: str | None = None, sector_key: str | None = None) -> list[str]:
    """Danh sách cơ sở user được gán. sector_key=None → gộp mọi lĩnh vực."""
    user = user or frappe.session.user
    by_sector = _facility_assignments_for(user)
    if sector_key:
        return [a["facility"] for a in by_sector.get(sector_key, [])]
    out: list[str] = []
    for facs in by_sector.values():
        out.extend(a["facility"] for a in facs)
    return out


def _total_facilities_in_sector(sector_key: str) -> int:
    row = frappe.db.sql(
        '''
        SELECT COUNT(f.name) AS cnt
        FROM "tabDP Facility" f
        JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
        WHERE ft.sector = %(sector)s
        ''',
        {"sector": sector_key},
        as_dict=True,
    )
    return int(row[0]["cnt"] or 0) if row else 0


def accessible_facility_count(user: str | None = None, sector_key: str | None = None) -> int:
    """Số cơ sở user thực sự truy cập được trong lĩnh vực (sidebar, dashboard).

    Chỉ gán cơ sở (không có V/E/A lĩnh vực) → đếm cơ sở được gán.
    Có quyền V/E/A lĩnh vực → đếm toàn bộ cơ sở trong lĩnh vực (kể cả khi có thêm gán cơ sở).
    """
    user = user or frappe.session.user
    if not sector_key:
        return 0
    if is_dp_admin():
        return _total_facilities_in_sector(sector_key)

    assigned = get_assigned_facilities(user, sector_key)

    if assigned and not _has_vea_on_sector(user, sector_key):
        return len(assigned)

    if not has_sector_perm(sector_key, "view"):
        return 0

    where = [
        'facility_type IN (SELECT name FROM "tabDP Facility Type" WHERE sector = %(sector)s)',
    ]
    params: dict = {"sector": sector_key}
    append_facility_scope_clause(where, params, column="name", sector_key=sector_key)
    where_clause = " AND ".join(where)
    row = frappe.db.sql(
        f'SELECT COUNT(*) AS cnt FROM "tabDP Facility" WHERE {where_clause}',
        params,
        as_dict=True,
    )
    return int(row[0]["cnt"] or 0) if row else 0


def facility_can_edit(user: str, facility_name: str) -> bool:
    """User có quyền sửa thông tin chính cơ sở (không gồm bảng con riêng lẻ)."""
    return facility_main_can_edit(user, facility_name)


def facility_main_can_edit(user: str, facility_name: str) -> bool:
    if is_dp_admin():
        return True
    sector = sector_of_facility(facility_name) or ""
    grant = _grants_for(user).get(sector, {})
    if grant.get("can_edit") or grant.get("can_admin"):
        return True
    row = _facility_user_row(user, facility_name)
    if not row:
        return False
    return bool(row.get("is_leader") or row.get("can_edit"))


def sub_table_can_edit(user: str, facility_name: str, sub_table_key: str) -> bool:
    """User có quyền sửa bảng con (gồm bảng lồng — khớp theo key gốc)."""
    if is_dp_admin():
        return True
    sector = sector_of_facility(facility_name) or ""
    grant = _grants_for(user).get(sector, {})
    if grant.get("can_edit") or grant.get("can_admin"):
        return True
    row = _facility_user_row(user, facility_name)
    if not row:
        return False
    if row.get("is_leader") or row.get("can_edit"):
        return True
    allowed = row.get("editable_sub_table_keys") or []
    if not allowed:
        return False
    root = _root_sub_table_key(sub_table_key)
    return root in allowed


def is_facility_leader(user: str | None = None, facility_name: str | None = None) -> bool:
    user = user or frappe.session.user
    if is_dp_admin():
        return True
    if not facility_name:
        return False
    row = _facility_user_row(user, facility_name)
    return bool(row and row.get("is_leader"))


def can_assign_facility_tasks(facility_name: str) -> bool:
    """Admin/A lĩnh vực hoặc lãnh đạo cơ sở được giao nhiệm vụ bảng con."""
    sector = sector_of_facility(facility_name) or ""
    if is_dp_admin() or has_sector_perm(sector, "admin"):
        return True
    return is_facility_leader(frappe.session.user, facility_name)


def get_facility_grants_for_user(user: str | None = None) -> dict[str, dict]:
    """Map facility_id → quyền chi tiết (cho frontend)."""
    user = user or frappe.session.user
    if is_dp_admin():
        return {}
    out: dict[str, dict] = {}
    for _sk, facs in _facility_assignments_for(user).items():
        for a in facs:
            fac = a["facility"]
            out[fac] = {
                "can_edit_main": bool(a.get("can_edit") or a.get("is_leader")),
                "can_edit_all_sub_tables": bool(a.get("can_edit") or a.get("is_leader")),
                "editable_sub_tables": list(a.get("editable_sub_table_keys") or []),
                "is_leader": bool(a.get("is_leader")),
            }
    return out


def require_facility_main_edit(facility_name: str):
    """Throw 403 nếu user không sửa được thông tin chính cơ sở."""
    require_facility_access(facility_name, "view")
    if not facility_main_can_edit(frappe.session.user, facility_name):
        frappe.local.response.http_status_code = 403
        frappe.throw(
            "Bạn không có quyền sửa thông tin cơ sở này",
            frappe.PermissionError,
        )


def require_sub_table_edit(facility_name: str, sub_table_key: str):
    """Throw 403 nếu user không sửa được bảng con."""
    require_facility_access(facility_name, "view")
    if not sub_table_can_edit(frappe.session.user, facility_name, sub_table_key):
        frappe.local.response.http_status_code = 403
        frappe.throw(
            "Bạn không có quyền sửa bảng dữ liệu này",
            frappe.PermissionError,
        )


def is_facility_scoped(user: str | None = None, sector_key: str | None = None) -> bool:
    """User bị giới hạn theo cơ sở được gán (không có V/E/A lĩnh vực).

    Có gán cơ sở + không có quyền lĩnh vực nào → scoped.
    Có quyền V/E/A lĩnh vực → không scoped (xem toàn lĩnh vực; sửa theo E/A hoặc gán cơ sở).
    """
    user = user or frappe.session.user
    if is_dp_admin():
        return False
    if sector_key:
        if _has_vea_on_sector(user, sector_key):
            return False
        return len(get_assigned_facilities(user, sector_key)) > 0
    by_sector = _facility_assignments_for(user)
    for sk, facs in by_sector.items():
        if not facs:
            continue
        if not _has_vea_on_sector(user, sk):
            return True
    return False


def can_manage_facility_accounts(sector_key: str) -> bool:
    """Admin hệ thống hoặc cán bộ quản trị lĩnh vực (A) được quản lý tài khoản cơ sở."""
    if is_dp_admin():
        return True
    return has_sector_perm(sector_key, "admin")


def require_facility_access(facility_name: str, action: str = "view"):
    """Throw 403 nếu user không truy cập được cơ sở (sector + gán cơ sở)."""
    sector = sector_of_facility(facility_name) or ""
    user = frappe.session.user
    if is_dp_admin():
        return

    grant = _grants_for(user).get(sector, {})
    can_view_sector = bool(
        grant.get("can_view") or grant.get("can_edit") or grant.get("can_admin")
    )
    can_edit_sector = bool(grant.get("can_edit") or grant.get("can_admin"))
    assignments = _facility_assignments_for(user).get(sector, [])

    def _assignment_allows(action_level: str) -> bool:
        match = next((a for a in assignments if a["facility"] == facility_name), None)
        if not match:
            return False
        if action_level == "view":
            return True
        return bool(
            match.get("can_edit")
            or match.get("is_leader")
            or match.get("editable_sub_table_keys")
        )

    def _deny(message: str):
        frappe.local.response.http_status_code = 403
        frappe.throw(message, frappe.PermissionError)

    # Chỉ gán cơ sở (không có V/E/A lĩnh vực)
    if assignments and not can_view_sector:
        if not _assignment_allows(action):
            _deny(
                "Bạn không có quyền truy cập cơ sở này"
                if action == "view"
                else "Bạn không có quyền sửa cơ sở này"
            )
        return

    # Có quyền V/E/A lĩnh vực
    if can_view_sector:
        if action == "view":
            require_sector_perm(sector, "view")
            return
        if can_edit_sector:
            require_sector_perm(sector, "edit")
            return
        # V-only: xem toàn lĩnh vực; sửa chỉ qua gán cơ sở
        if _assignment_allows("edit"):
            return
        _deny("Bạn không có quyền sửa cơ sở này")

    if not _assignment_allows(action):
        _deny(
            "Bạn không có quyền truy cập cơ sở này"
            if action == "view"
            else "Bạn không có quyền sửa cơ sở này"
        )


def append_facility_scope_clause(
    where: list[str],
    params: dict,
    *,
    column: str = "name",
    sector_key: str | None = None,
) -> None:
    """Thêm điều kiện lọc cơ sở nếu user chỉ truy cập theo gán cơ sở."""
    if is_dp_admin():
        return
    if not sector_key:
        return
    if _has_vea_on_sector(frappe.session.user, sector_key):
        return
    assigned = get_assigned_facilities(frappe.session.user, sector_key)
    if not assigned:
        return
    params["assigned_facilities"] = pg_array_literal(assigned)
    where.append(f'{column} = ANY(%(assigned_facilities)s::text[])')


def pg_array_literal(items: list[str]) -> str:
    """Chuyển Python list sang PostgreSQL text[] literal: ['a','b'] → '{"a","b"}'."""
    escaped = [s.replace('\\', '\\\\').replace('"', '\\"') for s in items]
    return '{' + ','.join(f'"{s}"' for s in escaped) + '}'
