import json

import frappe
from frappe.model.document import Document
from appgeo.underground_infrastructure.utils import generate_drainage_code
from appgeo.underground_infrastructure.permissions import check_infrastructure_access, require_permission
from appgeo.underground_infrastructure.status_lock import check_edit_lock, check_delete_lock

TERMINAL_WO_STATUSES = ("Accepted Completed", "Closed")

# Từ "Đã tiếp nhận" trở đi: khóa sửa nội dung phiếu (hệ thống vẫn được chuyển
# trạng thái/nộp kết quả/nghiệm thu qua các field allowed bên dưới).
LOCKED_EDIT_STATUSES = (
    "Accepted", "In Progress", "On Hold",
    "Completed Pending Acceptance", "Accepted Completed", "Failed", "Closed",
)
DELETABLE_STATUSES = ("New", "Assigned")

# Field hệ thống tự cập nhật khi chuyển trạng thái — vẫn cho phép đổi khi khóa.
_LOCKED_ALLOWED_FIELDS = ("status", "completion_date", "accepted_date", "deadline_notified_stage")


class UndergroundWorkOrder(Document):
    def before_insert(self):
        if not self.work_order_code:
            self.work_order_code = generate_drainage_code(
                "WO", "Underground Work Order", "work_order_code"
            )

    def before_save(self):
        check_edit_lock(
            self, LOCKED_EDIT_STATUSES,
            allowed_fields=_LOCKED_ALLOWED_FIELDS,
            label="phiếu công việc",
        )
        if not self.is_new():
            before = self.get_doc_before_save()
            self._prev_assigned_person = before.assigned_person if before else None
            self._prev_status = before.status if before else None
            # Hạn hoàn thành đổi (vd gia hạn) -> reset cờ đã cảnh báo để scheduler tính lại từ đầu
            if before and before.expected_end_date != self.expected_end_date:
                self.deadline_notified_stage = ""
        else:
            self._prev_assigned_person = None
            self._prev_status = None

        if not self.infrastructure_type:
            self.infrastructure_type = "DRAINAGE"
        if self.status in ["Completed Pending Acceptance", "Accepted Completed"] and not self.completion_date:
            from frappe.utils import now_datetime
            self.completion_date = now_datetime()
        elif self.status not in ["Completed Pending Acceptance", "Accepted Completed"]:
            self.completion_date = None

        if self.status == "Accepted" and not self.accepted_date:
            from frappe.utils import now_datetime
            self.accepted_date = now_datetime()
        elif self.status in ["New", "Assigned"]:
            self.accepted_date = None

    def on_trash(self):
        check_delete_lock(
            self,
            [s for s in LOCKED_EDIT_STATUSES],
            label="phiếu công việc",
        )

    def on_update(self):
        self._sync_asset_list_status()
        self._auto_resolve_source()
        self._notify_assignment()
        self._notify_pending_acceptance()

    def _notify_assignment(self):
        if not self.assigned_person or self.assigned_person == self._prev_assigned_person:
            return
        if not frappe.db.exists("User", self.assigned_person):
            return
        from appgeo.dataplatform__manager.api.notifications import push_notification
        push_notification(
            recipient=self.assigned_person,
            title="Bạn được giao phiếu công việc mới",
            message=f"Phiếu công việc {self.work_order_code} đã được giao cho bạn.",
            notif_type="assign",
            ref_doctype="Underground Work Order",
            ref_name=self.name,
            ref_label=self.work_order_code,
            source_app="drainage",
        )

    def _notify_pending_acceptance(self):
        if self.status != "Completed Pending Acceptance" or self._prev_status == "Completed Pending Acceptance":
            return
        if not self.issued_by or not frappe.db.exists("User", self.issued_by):
            return
        from appgeo.dataplatform__manager.api.notifications import push_notification
        push_notification(
            recipient=self.issued_by,
            title="Phiếu công việc chờ nghiệm thu",
            message=f"Phiếu công việc {self.work_order_code} đã hoàn thành thi công, đang chờ nghiệm thu.",
            notif_type="status",
            ref_doctype="Underground Work Order",
            ref_name=self.name,
            ref_label=self.work_order_code,
            source_app="drainage",
        )

    def _sync_asset_list_status(self):
        """Đồng bộ work_status trên chính asset_list của WO theo trạng thái WO —
        thay cho update_plan_items() (vốn cần join Plan Item). Dữ liệu giờ nằm sẵn
        trên WO nên không cần tra cứu doctype khác.

        Quy tắc giống hệt update_plan_items() trước đây:
        - Giao việc (New/Assigned/Accepted) -> nâng item "Not Assigned" thành "Assigned".
        - Nghiệm thu đạt (Accepted Completed/Closed) -> toàn bộ item -> "Accepted".
        - Các trạng thái khác (In Progress/Completed Pending Acceptance...) không bulk-ghi
          đè, vì submit_work_result() đã set "Completed" cho từng item riêng lẻ.
        """
        if not self.asset_list:
            return

        if self.status in ("New", "Assigned", "Accepted"):
            target_status = "Assigned"
            only_upgrade_from = "Not Assigned"
        elif self.status == "In Progress":
            target_status = "In Progress"
            only_upgrade_from = "Assigned"
        elif self.status in TERMINAL_WO_STATUSES:
            target_status = "Accepted"
            only_upgrade_from = None
        else:
            return

        # Không tự gọi frappe.db.commit() ở đây — hàm này chạy trong on_update (controller
        # hook), Frappe tự quản lý transaction cho toàn bộ request khi doc.save() hoàn tất.
        for row in self.asset_list:
            if only_upgrade_from is not None and row.work_status != only_upgrade_from:
                continue
            if row.work_status != target_status:
                frappe.db.set_value(
                    "Underground Work Order Asset", row.name, "work_status", target_status,
                    update_modified=False,
                )

    def _auto_resolve_source(self):
        """Khi WO đạt trạng thái cuối (Accepted Completed/Closed), kiểm tra các WO
        anh em cùng source_incident/source_inspection — nếu TẤT CẢ đã xong, tự
        chuyển Incident/Inspection nguồn sang Resolved/Closed. Thay thế cơ chế
        auto-resolve qua Plan trước đây."""
        if self.status not in TERMINAL_WO_STATUSES:
            return
        if self._prev_status in TERMINAL_WO_STATUSES:
            return  # đã resolve ở lần save trước đó, tránh chạy lại

        if self.source_incident:
            self._resolve_source_if_all_done("Underground Incident", self.source_incident, "source_incident")
        if self.source_inspection:
            self._resolve_source_if_all_done("Underground Inspection", self.source_inspection, "source_inspection")

    def _resolve_source_if_all_done(self, source_doctype, source_name, source_field):
        sibling_names = get_work_order_names_for_source(source_field, source_name)
        if not sibling_names:
            return
        sibling_statuses = frappe.get_all(
            "Underground Work Order",
            filters={"name": ["in", sibling_names], "status": ["!=", "Cancelled"]},
            pluck="status",
        )
        if not sibling_statuses or any(s not in TERMINAL_WO_STATUSES for s in sibling_statuses):
            return  # còn WO khác chưa xong, chưa resolve nguồn

        current_status = frappe.db.get_value(source_doctype, source_name, "status")
        resolved_statuses = ("Resolved", "Closed", "Cancelled")
        if current_status in resolved_statuses:
            return
        try:
            doc = frappe.get_doc(source_doctype, source_name)
            doc.status = "Resolved"
            # Luồng hệ thống (auto-resolve khi mọi WO đã xong) — không áp
            # khóa trạng thái/sở hữu của Incident/Inspection lên lần save này.
            doc.flags.ignore_status_lock = True
            # Không tự gọi frappe.db.commit() — chạy trong on_update (controller hook),
            # Frappe tự quản lý transaction cho toàn bộ request.
            doc.save(ignore_permissions=True)
        except Exception as e:
            frappe.log_error(
                f"Error auto-resolving {source_doctype} {source_name} from work order {self.name}: {e}",
                "Underground Work Order",
            )


def get_work_order_names_for_source(source_field, source_name):
    """Trả về tên (name) của mọi Work Order liên quan tới 1 Incident/Inspection —
    tính cả 2 đường: field header (source_incident/source_inspection trên chính
    WO) VÀ field cùng tên trên từng dòng asset_list (WO tạo từ trang
    /work-orders/create có thể gộp tài sản từ NHIỀU sự cố/phiếu kiểm tra, nhưng
    chỉ 1 cái được gắn làm header — các cái còn lại chỉ còn dấu vết ở asset_list).
    Không gộp cả 2 đường này thì các hàm tra cứu/auto-resolve sẽ bỏ sót WO."""
    header_names = frappe.get_all(
        "Underground Work Order",
        filters={source_field: source_name},
        pluck="name",
    )
    asset_parents = frappe.get_all(
        "Underground Work Order Asset",
        filters={source_field: source_name},
        pluck="parent",
        distinct=True,
    )
    return list(set(header_names) | set(asset_parents))


def get_permission_query_conditions(user=None):
    from appgeo.underground_infrastructure.permissions import get_permission_query_conditions_asset

    return get_permission_query_conditions_asset(user)


_SOURCE_DOCTYPES = {
    "incident": ("Underground Incident", "source_incident"),
    "inspection": ("Underground Inspection", "source_inspection"),
}


@frappe.whitelist(methods=["POST"])
def create_work_orders_from_source(source_type, source_name, assignments):
    """Tạo trực tiếp một hoặc nhiều Work Order từ 1 Sự cố (Incident) hoặc Phiếu
    kiểm tra (Inspection) — thay cho luồng cũ phải tạo Plan trước rồi mới tạo WO.

    source_type: "incident" | "inspection"
    assignments: list[{
        assigned_person, assigned_unit, asset_names: [str],
        planned_action, priority_level, expected_end_date
    }] — mỗi phần tử tạo ra đúng 1 Work Order riêng, cho phép giao nhiều người
    bằng cách chia tài sản cho nhiều nhóm.
    """
    if source_type not in _SOURCE_DOCTYPES:
        frappe.throw("source_type phải là 'incident' hoặc 'inspection'")
    source_doctype, source_field = _SOURCE_DOCTYPES[source_type]

    if not frappe.db.exists(source_doctype, source_name):
        frappe.throw(f"Không tìm thấy {source_doctype} '{source_name}'")

    source_doc = frappe.get_doc(source_doctype, source_name)
    check_infrastructure_access(source_doc.infrastructure_type)
    require_permission("work_orders:assign")

    if isinstance(assignments, str):
        assignments = json.loads(assignments)
    if not assignments:
        frappe.throw("Cần ít nhất một nhóm phân công")

    created_names = []
    for group in assignments:
        asset_names = group.get("asset_names") or []
        wo = frappe.get_doc({
            "doctype": "Underground Work Order",
            source_field: source_name,
            "infrastructure_type": source_doc.infrastructure_type,
            "work_type": group.get("planned_action"),
            "area": getattr(source_doc, "area", None) or getattr(source_doc, "affected_subzone", None),
            "catchment_zone": getattr(source_doc, "catchment_zone", None) or getattr(source_doc, "affected_catchment", None),
            "drainage_subzone": getattr(source_doc, "drainage_subzone", None) or getattr(source_doc, "affected_subzone", None),
            "assigned_unit": group.get("assigned_unit"),
            "assigned_person": group.get("assigned_person"),
            "issued_by": frappe.session.user,
            "issue_date": frappe.utils.now_datetime(),
            "expected_end_date": group.get("expected_end_date"),
            "priority_level": group.get("priority_level"),
            "status": "Assigned" if group.get("assigned_person") else "New",
            "asset_list": [
                {
                    "asset": asset_name,
                    "planned_action": group.get("planned_action"),
                    "target_component": "Toàn bộ",
                    "work_status": "Assigned" if group.get("assigned_person") else "Not Assigned",
                    "source_incident": source_name if source_type == "incident" else None,
                    "source_inspection": source_name if source_type == "inspection" else None,
                }
                for asset_name in asset_names
            ],
        })
        wo.insert(ignore_permissions=True)
        created_names.append(wo.name)

    frappe.db.commit()

    # Đưa sự cố/phiếu kiểm tra nguồn sang trạng thái "đang xử lý" (giữ hành vi cũ,
    # trước đây do tạo Plan kích hoạt, giờ gọi trực tiếp ở đây).
    try:
        if source_type == "incident" and source_doc.status in ("New",):
            frappe.db.set_value(source_doctype, source_name, "status", "Assigned", update_modified=False)
        elif source_type == "inspection" and source_doc.status in ("New",):
            frappe.db.set_value(source_doctype, source_name, "status", "Planned", update_modified=False)
        frappe.db.commit()
    except Exception as e:
        frappe.log_error(f"Error updating source status after WO creation: {e}", "Underground Work Order")

    return {"ok": True, "work_orders": created_names}


@frappe.whitelist()
def get_work_orders_for_source(source_type, source_name):
    """Trả về toàn bộ Work Order liên quan tới 1 Sự cố/Phiếu kiểm tra (qua
    source_incident/source_inspection trên chính WO HOẶC trên từng dòng
    asset_list — WO tạo từ trang tạo thủ công có thể gộp tài sản từ nhiều
    nguồn) — thay cho việc tra cứu gián tiếp qua Plan trước đây."""
    if frappe.session.user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    if source_type not in _SOURCE_DOCTYPES:
        frappe.throw("source_type phải là 'incident' hoặc 'inspection'")
    source_doctype, source_field = _SOURCE_DOCTYPES[source_type]

    if not frappe.db.exists(source_doctype, source_name):
        frappe.throw(f"Không tìm thấy {source_doctype} '{source_name}'")
    source_doc = frappe.get_doc(source_doctype, source_name)
    # Chặn user chỉ có quyền 1 loại hạ tầng (vd ELECTRIC_CABLE) tra cứu work order
    # của loại hạ tầng khác qua source_name của loại đó.
    check_infrastructure_access(source_doc.infrastructure_type)
    require_permission("work_orders:view")

    wo_names = get_work_order_names_for_source(source_field, source_name)
    if not wo_names:
        return []

    return frappe.get_all(
        "Underground Work Order",
        filters={"name": ["in", wo_names]},
        fields=[
            "name", "work_order_code", "work_type", "status",
            "assigned_unit", "assigned_person", "expected_end_date",
        ],
        order_by="creation asc",
        ignore_permissions=True,
    )

