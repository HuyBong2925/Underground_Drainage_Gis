"""
Trạng thái nghiệp vụ dùng chung cho module Quản lý chiếu sáng (Streetlight).

Các giá trị PHẢI khớp chính xác với option `status` / `acceptance_result`
khai báo trong JSON của từng DocType tương ứng. Sửa ở đây mà không cập nhật
JSON (hoặc ngược lại) sẽ làm logic chuyển trạng thái sai lệch.
"""

# Streetlight Plan
PLAN_DRAFT = "Nháp"
PLAN_PENDING = "Chờ duyệt"
PLAN_APPROVED = "Đã duyệt"
PLAN_IN_PROGRESS = "Đang xử lý"
PLAN_COMPLETED = "Hoàn thành"
PLAN_CANCELLED = "Hủy"

# Streetlight Work Order
WO_PENDING = "Chưa xử lý"
WO_IN_PROGRESS = "Đang thực hiện"
WO_PENDING_ACCEPTANCE = "Chờ nghiệm thu"
WO_ACCEPTED = "Đã nghiệm thu đạt"
WO_FAILED = "Nghiệm thu không đạt"

# Incident
INCIDENT_NEW = "Mới tiếp nhận"
INCIDENT_PLANNED = "Đã lên kế hoạch"
INCIDENT_ASSIGNED = "Đã phân công"
INCIDENT_IN_PROGRESS = "Đang xử lý"
INCIDENT_RESOLVED = "Đã xử lý"
INCIDENT_CLOSED = "Đã đóng"
INCIDENT_CANCELLED = "Hủy"

# Inspection
INSPECTION_NEW = "Mới tiếp nhận"
INSPECTION_PLANNED = "Đã lên kế hoạch"
INSPECTION_ASSIGNED = "Đã phân công"
INSPECTION_RESOLVED = "Đã xử lý"
INSPECTION_CLOSED = "Đã đóng"

# Acceptance results coi là "đạt"
PASS_RESULTS = {"Đạt", "Đạt có điều kiện"}


INCIDENT_STATUS_ALIASES = {
    "Reported": INCIDENT_NEW,
    "Confirmed": INCIDENT_PLANNED,
    "Assigned": INCIDENT_ASSIGNED,
    "In Progress": INCIDENT_IN_PROGRESS,
    "Resolved": INCIDENT_RESOLVED,
    "Closed": INCIDENT_CLOSED,
    "Cancelled": INCIDENT_CANCELLED,
    "Canceled": INCIDENT_CANCELLED,
}

PLAN_STATUS_ALIASES = {
    "Draft": PLAN_DRAFT,
    "Pending Approval": PLAN_PENDING,
    "Approved": PLAN_APPROVED,
    "In Progress": PLAN_IN_PROGRESS,
    "Completed": PLAN_COMPLETED,
    "Cancelled": PLAN_CANCELLED,
    "Canceled": PLAN_CANCELLED,
}

WO_STATUS_ALIASES = {
    "New": WO_PENDING,
    "Assigned": WO_PENDING,
    "In Progress": WO_IN_PROGRESS,
    "Completed Pending Acceptance": WO_PENDING_ACCEPTANCE,
    "Accepted Completed": WO_ACCEPTED,
    "Closed": WO_ACCEPTED,
    "Failed": WO_FAILED,
}

ACCEPTANCE_RESULT_ALIASES = {
    "Pass": "Đạt",
    "Conditional Pass": "Đạt có điều kiện",
    "Fail": "Không đạt",
}


def normalize_incident_status(status: str | None) -> str | None:
    return INCIDENT_STATUS_ALIASES.get(status, status)


def normalize_plan_status(status: str | None) -> str | None:
    return PLAN_STATUS_ALIASES.get(status, status)


def normalize_work_order_status(status: str | None) -> str | None:
    return WO_STATUS_ALIASES.get(status, status)


def normalize_acceptance_result(result: str | None) -> str | None:
    return ACCEPTANCE_RESULT_ALIASES.get(result, result)
