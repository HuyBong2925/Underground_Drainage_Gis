import { parseFrappeDatetime, formatDateTimeVN } from '@/utils/datetime'

export const DRAIN_ASSET_SUBTYPE_OPTIONS = [
  { value: 'Drain Pipe', label: 'Đường cống thoát nước' },
  { value: 'Catch Basin', label: 'Hố ga thu nước' },
  { value: 'Drain Inlet', label: 'Miệng thu nước' },
  { value: 'Drainage Channel', label: 'Mương/kênh thoát nước' },
  { value: 'Drainage Outfall', label: 'Cửa xả' },
  { value: 'Retention Pond', label: 'Hồ điều hòa' },
  { value: 'Pumping Station', label: 'Trạm bơm' },
  { value: 'Water Treatment Plant', label: 'Nhà máy xử lý nước thải' },
  { value: 'Wastewater Treatment Station', label: 'Trạm xử lý nước thải' },
];

export const WATER_SUPPLY_ASSET_SUBTYPE_OPTIONS = [
  { value: 'Water Pipe', label: 'Đường ống cấp nước' },
  { value: 'Water Valve', label: 'Van chặn' },
  { value: 'Water Hydrant', label: 'Trụ cứu hỏa' },
  { value: 'Air Valve', label: 'Van xả khí' },
  { value: 'PRV Valve', label: 'Van giảm áp' },
];

// Khớp asset_subtype đã seed ở backend (appgeo/patches/seed_gis_layers_cable.py)
export const ELECTRIC_CABLE_ASSET_SUBTYPE_OPTIONS = [
  { value: 'Electric Cable Line', label: 'Tuyến cáp điện ngầm' },
  { value: 'Cable Duct', label: 'Hào/hố cáp điện' },
  { value: 'Distribution Box', label: 'Tủ phân phối điện' },
  { value: 'Transformer Station', label: 'Trạm biến áp' },
  { value: 'Junction Box', label: 'Hộp nối cáp' },
];

export const TELECOM_CABLE_ASSET_SUBTYPE_OPTIONS = [
  { value: 'Telecom Cable Line', label: 'Tuyến cáp viễn thông' },
  { value: 'Manhole', label: 'Hố ga/hầm cáp viễn thông' },
  { value: 'Distribution Cabinet', label: 'Tủ phân phối viễn thông' },
  { value: 'Splice Closure', label: 'Hộp măng xông nối cáp quang' },
];

// Danh sách 4 loại hạ tầng ngầm dùng cho các select "Phân hệ" (sự cố, kiểm
// tra, phiếu công việc...) — khớp INFRASTRUCTURE_TYPES ở backend
// (appgeo/underground_infrastructure/infrastructure_types.py).
export const INFRASTRUCTURE_TYPE_SELECT_OPTIONS = [
  { value: 'DRAINAGE', label: 'Thoát nước' },
  { value: 'WATER_SUPPLY', label: 'Cấp nước' },
  { value: 'ELECTRIC_CABLE', label: 'Cáp điện ngầm' },
  { value: 'TELECOM_CABLE', label: 'Cáp viễn thông' },
] as const;

const INFRASTRUCTURE_TYPE_LABEL_MAP: Record<string, string> = Object.fromEntries(
  INFRASTRUCTURE_TYPE_SELECT_OPTIONS.map((o) => [o.value, o.label])
);

/** 'DRAINAGE'/'WATER_SUPPLY'/'ELECTRIC_CABLE'/'TELECOM_CABLE' -> nhãn tiếng Việt.
 * Thay cho ternary `=== 'WATER_SUPPLY' ? 'Cấp nước' : 'Thoát nước'` chỉ đúng cho 2 loại cũ. */
export function getInfrastructureTypeLabel(code?: string | null): string {
  if (!code) return '—';
  return INFRASTRUCTURE_TYPE_LABEL_MAP[code] || code;
}

export const TREATMENT_TECHNOLOGY_OPTIONS = [
  { value: 'AAO', label: 'AAO (Anaerobic-Anoxic-Oxic)' },
  { value: 'MBR', label: 'MBR (Membrane Bioreactor)' },
  { value: 'SBR', label: 'SBR (Sequencing Batch Reactor)' },
  { value: 'MBBR', label: 'MBBR (Moving Bed Biofilm Reactor)' },
  { value: 'UASB', label: 'UASB (Upflow Anaerobic Sludge Blanket)' },
  { value: 'Activated Sludge', label: 'Bùn hoạt tính (Activated Sludge)' },
  { value: 'Constructed Wetland', label: 'Đất ngập nước nhân tạo' },
  { value: 'Oxidation Ditch', label: 'Mương oxy hóa' },
  { value: 'Trickling Filter', label: 'Bể lọc sinh học nhỏ giọt' },
  { value: 'Other', label: 'Công nghệ khác' },
];

export const DISCHARGE_STANDARD_OPTIONS = [
  { value: 'QCVN 14:2008 A', label: 'QCVN 14:2008/BTNMT — Cột A' },
  { value: 'QCVN 14:2008 B', label: 'QCVN 14:2008/BTNMT — Cột B' },
  { value: 'QCVN 40:2011 A', label: 'QCVN 40:2011/BTNMT — Cột A' },
  { value: 'QCVN 40:2011 B', label: 'QCVN 40:2011/BTNMT — Cột B' },
  { value: 'QCVN 11-MT:2015 A', label: 'QCVN 11-MT:2015 — Cột A (thủy sản)' },
  { value: 'QCVN 11-MT:2015 B', label: 'QCVN 11-MT:2015 — Cột B (thủy sản)' },
  { value: 'Other', label: 'Tiêu chuẩn khác' },
];

export const SLUDGE_TREATMENT_OPTIONS = [
  { value: 'Dewatering', label: 'Tách nước (ép bùn)' },
  { value: 'Composting', label: 'Ủ compost' },
  { value: 'Incineration', label: 'Đốt' },
  { value: 'Landfill', label: 'Chôn lấp' },
  { value: 'Drying Bed', label: 'Sân phơi bùn' },
  { value: 'Anaerobic Digestion', label: 'Phân hủy kỵ khí' },
  { value: 'Other', label: 'Phương pháp khác' },
];

export const AUTOMATION_LEVEL_OPTIONS = [
  { value: 'Manual', label: 'Thủ công' },
  { value: 'Semi-Auto', label: 'Bán tự động' },
  { value: 'Full-Auto', label: 'Tự động hoàn toàn' },
];

export const DRAIN_INCIDENT_STATUS_OPTIONS = [
  { value: 'New', label: 'Mới tiếp nhận', color: 'warning' as const },
  { value: 'Assigned', label: 'Đã phân công', color: 'info' as const },
  { value: 'In Progress', label: 'Đang xử lý', color: 'primary' as const },
  { value: 'Resolved', label: 'Đã xử lý', color: 'success' as const },
  { value: 'Closed', label: 'Đã đóng', color: 'default' as const },
  { value: 'Cancelled', label: 'Đã hủy', color: 'default' as const },
];

export const DRAIN_INCIDENT_ACTION_STATUS_OPTIONS = [
  { value: 'Received', label: 'Đã tiếp nhận' },
  { value: 'Coordinated', label: 'Đã điều phối' },
  { value: 'In Progress', label: 'Đang xử lý' },
  { value: 'Completed', label: 'Hoàn thành' },
  { value: 'Closed', label: 'Đã đóng' },
];

export const DEFECT_DESCRIPTION_OPTIONS = [
  { value: 'Tắc nghẽn', label: 'Tắc nghẽn' },
  { value: 'Hư hỏng kết cấu', label: 'Hư hỏng kết cấu' },
  { value: 'Mất nắp', label: 'Mất nắp' },
  { value: 'Tràn bờ', label: 'Tràn bờ' },
  { value: 'Xói mòn', label: 'Xói mòn' },
  { value: 'Khác', label: 'Khác' },
];

export const DRAIN_INSPECTION_STATUS_OPTIONS = [
  { value: 'New', label: 'Mới tiếp nhận', color: 'warning' as const },
  { value: 'Planned', label: 'Đã lên kế hoạch', color: 'secondary' as const },
  { value: 'Assigned', label: 'Đã phân công', color: 'info' as const },
  { value: 'In Progress', label: 'Đang xử lý', color: 'primary' as const },
  { value: 'Resolved', label: 'Đã xử lý', color: 'success' as const },
  { value: 'Closed', label: 'Đã đóng', color: 'default' as const },
];

export const DRAIN_CONDITION_LEVEL_OPTIONS = [
  { value: 'Normal', label: 'Hoạt động bình thường', color: 'success' as const },
  { value: 'Needs Monitoring', label: 'Cần theo dõi', color: 'info' as const },
  { value: 'Needs Cleaning', label: 'Cần nạo vét/thông tắc', color: 'warning' as const },
  { value: 'Partially Blocked', label: 'Tắc nghẽn một phần', color: 'warning' as const },
  { value: 'Severely Blocked', label: 'Tắc nghẽn nặng', color: 'error' as const },
  { value: 'Structurally Damaged', label: 'Hư hỏng kết cấu', color: 'error' as const },
  { value: 'Emergency', label: 'Khẩn cấp', color: 'error' as const },
];

export const BLOCKAGE_TYPE_OPTIONS = [
  { value: 'Bùn cặn', label: 'Bùn cặn' },
  { value: 'Rác thải', label: 'Rác thải' },
  { value: 'Thực vật', label: 'Thực vật' },
  { value: 'Vật cứng', label: 'Vật cứng' },
  { value: 'Hỗn hợp', label: 'Hỗn hợp' },
  { value: 'Không tắc', label: 'Không tắc' },
];

export const URGENCY_LEVEL_OPTIONS = [
  { value: 'Không cấp bách', label: 'Không cấp bách', color: 'default' as const },
  { value: 'Trong 3 tháng', label: 'Trong 3 tháng', color: 'info' as const },
  { value: 'Trong 1 tháng', label: 'Trong 1 tháng', color: 'warning' as const },
  { value: 'Khẩn cấp', label: 'Khẩn cấp', color: 'error' as const },
];

export const DRAIN_PLAN_STATUS_OPTIONS = [
  { value: 'Draft', label: 'Bản nháp', color: 'default' as const },
  { value: 'Pending Approval', label: 'Chờ phê duyệt', color: 'warning' as const },
  { value: 'Approved', label: 'Đã phê duyệt', color: 'info' as const },
  { value: 'In Progress', label: 'Đang thực hiện', color: 'primary' as const },
  { value: 'Completed', label: 'Hoàn thành', color: 'success' as const },
  { value: 'Cancelled', label: 'Đã hủy', color: 'default' as const },
];

export const DRAIN_PLAN_ITEM_STATUS_OPTIONS = [
  { value: 'Not Assigned', label: 'Chưa phân công' },
  { value: 'Assigned', label: 'Đã phân công' },
  { value: 'In Progress', label: 'Đang thực hiện' },
  { value: 'Completed', label: 'Đã xong' },
  { value: 'Accepted', label: 'Đã nghiệm thu' },
  { value: 'Not Performed', label: 'Không thực hiện' },
];

export const DRAIN_WORK_ORDER_STATUS_OPTIONS = [
  { value: 'New', label: 'Chưa xử lý', color: 'default' as const },
  { value: 'Assigned', label: 'Đã phân công', color: 'info' as const },
  { value: 'Accepted', label: 'Đã tiếp nhận', color: 'info' as const },
  { value: 'In Progress', label: 'Đang thi công', color: 'primary' as const },
  { value: 'On Hold', label: 'Tạm dừng', color: 'warning' as const },
  { value: 'Completed Pending Acceptance', label: 'Chờ nghiệm thu', color: 'warning' as const },
  { value: 'Accepted Completed', label: 'Đã nghiệm thu', color: 'success' as const },
  { value: 'Failed', label: 'Không đạt', color: 'error' as const },
  { value: 'Closed', label: 'Đã đóng', color: 'default' as const },
];

export const TARGET_COMPONENT_OPTIONS = [
  { value: 'Thân cống', label: 'Thân cống' },
  { value: 'Nắp hố ga', label: 'Nắp hố ga' },
  { value: 'Khung thu', label: 'Khung thu' },
  { value: 'Thành kênh', label: 'Thành kênh' },
  { value: 'Mối nối', label: 'Mối nối' },
  { value: 'Van cửa xả', label: 'Van cửa xả' },
  { value: 'Máy bơm', label: 'Máy bơm' },
  { value: 'Toàn bộ', label: 'Toàn bộ' },
];

export const WATER_SUPPLY_TARGET_COMPONENT_OPTIONS = [
  { value: 'Đường ống', label: 'Đường ống' },
  { value: 'Van chặn', label: 'Van chặn' },
  { value: 'Van xả khí', label: 'Van xả khí' },
  { value: 'Van giảm áp', label: 'Van giảm áp' },
  { value: 'Trụ cứu hỏa', label: 'Trụ cứu hỏa' },
  { value: 'Đồng hồ đo', label: 'Đồng hồ đo' },
  { value: 'Khớp nối / Tê / Co', label: 'Khớp nối / Tê / Co' },
  { value: 'Toàn bộ', label: 'Toàn bộ' },
  { value: 'Khác', label: 'Khác' },
];


export const FLOOD_EVENT_STATUS_OPTIONS = [
  { value: 'Active', label: 'Đang ngập', color: 'error' as const },
  { value: 'Receding', label: 'Đang rút', color: 'warning' as const },
  { value: 'Resolved', label: 'Đã rút', color: 'success' as const },
  { value: 'Closed', label: 'Đã đóng', color: 'default' as const },
];

export const ASSET_STATUS_DURING_FLOOD_OPTIONS = [
  { value: 'Hoạt động bình thường', label: 'Hoạt động bình thường' },
  { value: 'Quá tải', label: 'Quá tải' },
  { value: 'Ngưng hoạt động', label: 'Ngưng hoạt động' },
  { value: 'Hư hỏng', label: 'Hư hỏng' },
];

export const PUMP_TRIGGER_TYPE_OPTIONS = [
  { value: 'Tự động (mực nước)', label: 'Tự động (mực nước)' },
  { value: 'Điều phối (lệnh)', label: 'Điều phối (lệnh)' },
  { value: 'Khẩn cấp', label: 'Khẩn cấp' },
  { value: 'Kiểm tra', label: 'Kiểm tra' },
];

export const DRAIN_INSPECTION_TYPE_OPTIONS = [
  { value: 'Periodic Inspection', label: 'Kiểm tra định kỳ' },
  { value: 'Ad-hoc Inspection', label: 'Kiểm tra đột xuất' },
  { value: 'Post Complaint', label: 'Kiểm tra sau phản ánh' },
  { value: 'Post Rain Inspection', label: 'Kiểm tra sau mưa' },
  { value: 'Post Incident Inspection', label: 'Kiểm tra sau sự cố' },
];

export const DRAIN_INCIDENT_TYPE_OPTIONS = [
  { value: 'Flooding', label: 'Ngập lụt' },
  { value: 'Blockage', label: 'Tắc nghẽn' },
  { value: 'Structural Damage', label: 'Hư hỏng kết cấu' },
  { value: 'Cover Missing', label: 'Mất nắp hố ga' },
  { value: 'Overflow', label: 'Tràn bờ' },
  { value: 'Erosion', label: 'Xói mòn' },
  { value: 'Pump Failure', label: 'Hỏng máy bơm' },
  { value: 'Other', label: 'Khác' },
];

export const DRAIN_INCIDENT_LEVEL_OPTIONS = [
  { value: 'Minor', label: 'Nhỏ', color: 'default' as const },
  { value: 'Moderate', label: 'Trung bình', color: 'info' as const },
  { value: 'Major', label: 'Nghiêm trọng', color: 'warning' as const },
  { value: 'Emergency', label: 'Khẩn cấp', color: 'error' as const },
];

export function getOptionLabel(options: { value: string; label: string }[], value: string): string {
  return options.find(o => o.value === value)?.label || value;
}

// ---- Lịch sử thay đổi (audit trail) — dịch label/value tiếng Anh từ backend (schema Frappe dùng
// tên field/label tiếng Anh) sang tiếng Việt bằng đúng các bảng option đã có ở trên, thay vì lặp
// lại các bảng dịch này ở backend Python (dễ lệch khi 1 bên đổi mà bên kia quên đổi theo).

/** Field name (dùng chung nhiều doctype) -> nhãn tiếng Việt hiển thị trong lịch sử thay đổi. */
const CHANGE_FIELD_LABELS_VI: Record<string, string> = {
  status: 'Trạng thái',
  incident_type: 'Loại sự cố',
  incident_level: 'Mức độ sự cố',
  incident_datetime: 'Thời gian xảy ra',
  reporter_name: 'Người báo cáo',
  reporter_phone: 'SĐT người báo cáo',
  inspection_type: 'Loại kiểm tra',
  inspection_date: 'Ngày kiểm tra',
  condition_level: 'Mức độ hiện trạng',
  urgency_level: 'Mức độ khẩn cấp',
  recommended_action: 'Đề xuất xử lý',
  work_type: 'Loại công việc',
  planned_action: 'Phương án xử lý',
  priority_level: 'Mức độ ưu tiên',
  assigned_person: 'Người phụ trách',
  assigned_unit: 'Đơn vị phụ trách',
  expected_end_date: 'Hạn hoàn thành',
  completion_date: 'Ngày hoàn thành',
  accepted_date: 'Ngày nghiệm thu',
  target_component: 'Hạng mục xử lý',
  acceptance_date: 'Ngày nghiệm thu',
  accepted_by: 'Người nghiệm thu',
  acceptance_unit: 'Đơn vị nghiệm thu',
  acceptance_result: 'Kết quả nghiệm thu',
  acceptance_note: 'Ghi chú nghiệm thu',
  rework_required: 'Yêu cầu làm lại',
  rework_note: 'Ghi chú làm lại',
  close_work_order: 'Đóng phiếu công việc',
  flow_test_passed: 'Đạt kiểm tra dòng chảy',
  asset_name: 'Tên tài sản',
  asset_code: 'Mã tài sản',
  asset_subtype: 'Loại tài sản',
};

/** Field name -> bảng option tiếng Việt tương ứng, RIÊNG theo từng doctype (vd cùng field "status"
 * nhưng Incident/Inspection/Work Order có 3 tập trạng thái khác nhau). */
const CHANGE_FIELD_OPTIONS_BY_DOCTYPE: Record<string, Record<string, { value: string; label: string }[]>> = {
  'Underground Incident': {
    status: DRAIN_INCIDENT_STATUS_OPTIONS,
    incident_type: DRAIN_INCIDENT_TYPE_OPTIONS,
    incident_level: DRAIN_INCIDENT_LEVEL_OPTIONS,
  },
  'Underground Inspection': {
    status: DRAIN_INSPECTION_STATUS_OPTIONS,
    inspection_type: DRAIN_INSPECTION_TYPE_OPTIONS,
    condition_level: DRAIN_CONDITION_LEVEL_OPTIONS,
    urgency_level: URGENCY_LEVEL_OPTIONS,
  },
  'Underground Work Order': {
    status: DRAIN_WORK_ORDER_STATUS_OPTIONS,
    target_component: TARGET_COMPONENT_OPTIONS,
  },
};

const BOOLEAN_FIELDS = new Set(['rework_required', 'close_work_order', 'flow_test_passed']);
const DATETIME_LIKE = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/;

function formatChangeValue(fieldname: string, value: any, options?: { value: string; label: string }[]): string {
  if (value === null || value === undefined || value === '') return '—';
  if (options) return getOptionLabel(options, String(value));
  if (BOOLEAN_FIELDS.has(fieldname)) return value === 1 || value === '1' || value === true ? 'Có' : 'Không';
  if (typeof value === 'string' && DATETIME_LIKE.test(value)) {
    const d = parseFrappeDatetime(value);
    if (d) return formatDateTimeVN(d);
  }
  return String(value);
}

/** Dịch label/value 1 field đơn (không phải diff old->new) sang tiếng Việt bằng đúng bảng
 * label/option đã dùng cho lịch sử thay đổi — dùng cho màn xem chi tiết bản ghi trong
 * Thùng rác (mỗi field chỉ có 1 giá trị hiện tại, không có old/new để so sánh). */
export function formatFieldValue(doctype: string, fieldname: string, fallbackLabel: string, value: any): { label: string; value: string } {
  const optionsMap = CHANGE_FIELD_OPTIONS_BY_DOCTYPE[doctype] || {};
  const label = CHANGE_FIELD_LABELS_VI[fieldname] || fallbackLabel;
  const options = optionsMap[fieldname];
  return { label, value: formatChangeValue(fieldname, value, options) };
}

export interface ChangeHistoryEntry {
  fieldname: string;
  label: string;
  old: any;
  new: any;
}

/** Ghép danh sách thay đổi thô (từ appgeo.underground_infrastructure.api.audit.get_change_history)
 * thành 1 chuỗi note nhiều dòng, đã dịch label/value sang tiếng Việt khi có bảng option tương ứng —
 * dùng cho tab "Lịch sử thay đổi" ở các trang chi tiết (DetailTimeline). */
export function formatChangeHistoryNote(doctype: string, changes: ChangeHistoryEntry[]): string {
  const optionsMap = CHANGE_FIELD_OPTIONS_BY_DOCTYPE[doctype] || {};
  return changes
    .map((c) => {
      const label = CHANGE_FIELD_LABELS_VI[c.fieldname] || c.label;
      const options = optionsMap[c.fieldname];
      if (c.old === null && typeof c.new === 'string' && c.new.startsWith('(')) {
        // Trường hợp field JSON/text dài "(đã cập nhật)" — không có old/new cụ thể để dịch.
        return `${label}: ${c.new}`;
      }
      const oldDisplay = formatChangeValue(c.fieldname, c.old, options);
      const newDisplay = formatChangeValue(c.fieldname, c.new, options);
      return `${label}: ${oldDisplay} → ${newDisplay}`;
    })
    .join('\n');
}

export function generateCode(prefix: string): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = String(now.getFullYear()) + pad(now.getMonth() + 1) + pad(now.getDate());
  const time = pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds());
  return `${prefix}-${date}-${time}`;
}

export const AREA_TYPE_OPTIONS = [
  { value: 'Road Segment', label: 'Đoạn đường' },
  { value: 'Park', label: 'Công viên' },
  { value: 'Median Strip', label: 'Dải phân cách' },
  { value: 'Residential Area', label: 'Khu dân cư' },
  { value: 'Other Public Area', label: 'Khu công cộng khác' },
];

export const UNIT_TYPE_OPTIONS = [
  { value: 'Government Management Office', label: 'Cơ quan quản lý nhà nước' },
  { value: 'Management Unit', label: 'Đơn vị quản lý' },
  { value: 'Execution Unit', label: 'Đơn vị thi công' },
  { value: 'Supervision Unit', label: 'Đơn vị giám sát' },
];

export const ROUTE_TYPE_OPTIONS = [
  { value: 'Main Road', label: 'Đường chính' },
  { value: 'Branch Road', label: 'Đường nhánh' },
  { value: 'Alley', label: 'Hẻm/Ngõ' },
  { value: 'Median Strip', label: 'Dải phân cách' },
];

export const ATTACHMENT_GROUP_OPTIONS = [
  { value: 'Drainage Image', label: 'Ảnh hiện trạng thoát nước' },
  { value: 'Inspection Image', label: 'Ảnh kiểm tra' },
  { value: 'Incident Image', label: 'Ảnh sự cố' },
  { value: 'Work Log Image', label: 'Ảnh thi công' },
  { value: 'Acceptance Image', label: 'Ảnh nghiệm thu' },
  { value: 'Technical File', label: 'Tài liệu kỹ thuật' },
  { value: '3D Model', label: 'Mô hình 3D' },
  { value: 'Related Document', label: 'Tài liệu liên quan' },
];
