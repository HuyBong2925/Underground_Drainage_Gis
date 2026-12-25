import frappe


def execute():
    """Backfill source_incident/source_inspection trên Underground Work Order và
    work_status trên asset_list, từ dữ liệu Underground Plan cũ — phục vụ việc bỏ
    Plan khỏi luồng tạo mới (Work Order giờ trỏ thẳng Incident/Inspection nguồn).

    Chỉ backfill các WO có `plan` nhưng chưa có source_incident/source_inspection.
    Nếu Plan gắn nhiều incident/inspection, chỉ lấy cái đầu tiên (hạn chế chấp nhận
    được vì đây là dữ liệu lịch sử, không ảnh hưởng luồng nghiệp vụ mới).

    Chạy ở post_model_sync (xem patches.txt): cần cột source_incident/
    source_inspection (field mới) đã được model sync tạo, và cột `plan` cũ
    vẫn còn nguyên vì schema sync không tự DROP cột bị xoá khỏi DocType JSON.
    """
    if not frappe.db.table_exists("Underground Plan"):
        # Site chưa từng có dữ liệu Plan (vd site mới hoàn toàn) — không có gì để backfill.
        return

    work_orders = frappe.get_all(
        "Underground Work Order",
        filters={
            "plan": ["is", "set"],
            "source_incident": ["is", "not set"],
            "source_inspection": ["is", "not set"],
        },
        fields=["name", "plan"],
        limit_page_length=0,
    )
    if not work_orders:
        return

    plan_names = list({wo.plan for wo in work_orders if wo.plan})
    incident_by_plan = {}
    inspection_by_plan = {}

    if plan_names:
        placeholders = ", ".join(["%s"] * len(plan_names))
        if frappe.db.table_exists("Underground Plan Incident"):
            incident_rows = frappe.db.sql(
                f"""SELECT parent, drainage_incident FROM `tabUnderground Plan Incident`
                    WHERE parent IN ({placeholders}) AND drainage_incident IS NOT NULL
                    ORDER BY idx ASC""",
                tuple(plan_names),
                as_dict=True,
            )
            for row in incident_rows:
                incident_by_plan.setdefault(row.parent, row.drainage_incident)

        if frappe.db.table_exists("Underground Plan Inspection"):
            inspection_rows = frappe.db.sql(
                f"""SELECT parent, drainage_inspection FROM `tabUnderground Plan Inspection`
                    WHERE parent IN ({placeholders}) AND drainage_inspection IS NOT NULL
                    ORDER BY idx ASC""",
                tuple(plan_names),
                as_dict=True,
            )
            for row in inspection_rows:
                inspection_by_plan.setdefault(row.parent, row.drainage_inspection)

    updated = 0
    for wo in work_orders:
        incident = incident_by_plan.get(wo.plan)
        inspection = inspection_by_plan.get(wo.plan)
        if not incident and not inspection:
            continue
        values = {}
        if incident:
            values["source_incident"] = incident
        if inspection:
            values["source_inspection"] = inspection
        frappe.db.set_value("Underground Work Order", wo.name, values, update_modified=False)
        updated += 1

    # Backfill work_status trên asset_list từ plan_items khớp theo asset.
    plan_item_rows = frappe.db.sql(
        f"""SELECT parent, asset, work_status FROM `tabUnderground Plan Item`
            WHERE parent IN ({', '.join(['%s'] * len(plan_names))}) AND asset IS NOT NULL""",
        tuple(plan_names),
        as_dict=True,
    ) if plan_names and frappe.db.table_exists("Underground Plan Item") else []
    status_by_plan_asset = {(r.parent, r.asset): r.work_status for r in plan_item_rows}

    for wo in work_orders:
        asset_rows = frappe.db.sql(
            """SELECT name, asset FROM `tabUnderground Work Order Asset`
               WHERE parent=%s""",
            (wo.name,),
            as_dict=True,
        )
        for row in asset_rows:
            status = status_by_plan_asset.get((wo.plan, row.asset))
            if status:
                frappe.db.set_value(
                    "Underground Work Order Asset", row.name, "work_status", status,
                    update_modified=False,
                )

    frappe.db.commit()
    frappe.logger().info(f"[appgeo] backfill_wo_source_from_plan: cập nhật {updated} Work Order.")
