// ========================
// Streetlight Management - Select Options
// ========================

// --- Area ---
export const AREA_TYPE_OPTIONS = [
  { value: 'Road Segment', label: 'Đoạn đường' },
  { value: 'Park', label: 'Công viên' },
  { value: 'Median Strip', label: 'Dải phân cách' },
  { value: 'Residential Area', label: 'Khu dân cư' },
  { value: 'Other Public Area', label: 'Khu công cộng khác' },
];

// --- Unit ---
export const UNIT_TYPE_OPTIONS = [
  { value: 'Government Management Office', label: 'Cơ quan quản lý nhà nước' },
  { value: 'Management Unit', label: 'Đơn vị quản lý' },
  { value: 'Execution Unit', label: 'Đơn vị thi công' },
  { value: 'Supervision Unit', label: 'Đơn vị giám sát' },
];

// --- Route ---
export const ROUTE_TYPE_OPTIONS = [
  { value: 'Main Road', label: 'Đường chính' },
  { value: 'Branch Road', label: 'Đường nhánh' },
  { value: 'Alley', label: 'Hẻm/Ngõ' },
  { value: 'Median Strip', label: 'Dải phân cách' },
];

// --- Streetlight Mapping ---
export const LOCATION_TYPE_OPTIONS = [
  { value: 'Sidewalk', label: 'Vỉa hè' },
  { value: 'Median Strip', label: 'Dải phân cách' },
  { value: 'Park', label: 'Công viên' },
  { value: 'Institution Campus', label: 'Khuôn viên cơ quan' },
  { value: 'Residential Area', label: 'Khu dân cư' },
  { value: 'Other', label: 'Vị trí khác' },
];

export const STREETLIGHT_STATUS_OPTIONS = [
  { value: 'Under Management', label: 'Đang quản lý', color: 'success' as const },
  { value: 'Under Observation', label: 'Đang theo dõi', color: 'info' as const },
  { value: 'Needs Repair', label: 'Cần sửa chữa', color: 'warning' as const },
  { value: 'Faulty', label: 'Hư hỏng', color: 'error' as const },
  { value: 'Removed', label: 'Đã tháo dỡ', color: 'default' as const },
  { value: 'Replaced', label: 'Đã thay thế', color: 'default' as const },
  { value: 'Monitoring Stopped', label: 'Ngừng theo dõi', color: 'default' as const },
];

export const ASSET_PRIORITY_OPTIONS = [
  { value: 'Low', label: 'Ưu tiên thấp', color: 'default' as const },
  { value: 'Medium', label: 'Ưu tiên trung bình', color: 'info' as const },
  { value: 'High', label: 'Ưu tiên cao', color: 'warning' as const },
  { value: 'Very High', label: 'Ưu tiên rất cao', color: 'error' as const },
];

// --- Streetlight Inspection ---
export const INSPECTION_TYPE_OPTIONS = [
  { value: 'Routine', label: 'Kiểm tra định kỳ' },
  { value: 'Emergency', label: 'Kiểm tra khẩn cấp' },
  { value: 'Periodic', label: 'Kiểm tra chu kỳ' },
  { value: 'Handover', label: 'Kiểm tra bàn giao' },
];

export const ELECTRICAL_STATUS_OPTIONS = [
  { value: 'Good', label: 'Hoạt động tốt' },
  { value: 'Dim', label: 'Đèn mờ' },
  { value: 'Flickering', label: 'Nhấp nháy' },
  { value: 'Out', label: 'Không sáng' },
  { value: 'Damaged', label: 'Hư hỏng' },
];

export const POLE_CONDITION_OPTIONS = [
  { value: 'Good', label: 'Tốt' },
  { value: 'Rust', label: 'Gỉ sét' },
  { value: 'Damaged', label: 'Hư hỏng' },
  { value: 'Leaning', label: 'Nghiêng' },
  { value: 'Broken', label: 'Gãy' },
];

export const WIRING_CONDITION_OPTIONS = [
  { value: 'Good', label: 'Tốt' },
  { value: 'Worn', label: 'Mòn' },
  { value: 'Exposed', label: 'Hở điện' },
  { value: 'Damaged', label: 'Hư hỏng' },
];

export const SAFETY_LEVEL_OPTIONS = [
  { value: 'Good', label: 'Tốt', color: 'success' as const },
  { value: 'Needs Attention', label: 'Cần chú ý', color: 'info' as const },
  { value: 'Faulty', label: 'Hư hỏng', color: 'warning' as const },
  { value: 'Critical', label: 'Nguy hiểm', color: 'error' as const },
];

export const RECOMMENDED_ACTION_OPTIONS = [
  { value: 'None', label: 'Không cần xử lý' },
  { value: 'Clean', label: 'Vệ sinh' },
  { value: 'Repair', label: 'Sửa chữa' },
  { value: 'Replace', label: 'Thay thế' },
  { value: 'Urgent Replacement', label: 'Thay thế khẩn cấp' },
];

// --- Streetlight Plan ---
export const PLAN_TYPE_OPTIONS = [
  { value: 'Periodic Maintenance', label: 'Bảo trì định kỳ' },
  { value: 'Repair & Replacement', label: 'Sửa chữa & Thay thế' },
  { value: 'Upgrade', label: 'Nâng cấp' },
  { value: 'Post-Incident Treatment', label: 'Xử lý sau sự cố' },
  { value: 'New Installation', label: 'Lắp đặt mới' },
];

export const PLAN_PRIORITY_OPTIONS = [
  { value: 'Low', label: 'Ưu tiên thấp', color: 'default' as const },
  { value: 'Medium', label: 'Ưu tiên trung bình', color: 'info' as const },
  { value: 'High', label: 'Ưu tiên cao', color: 'warning' as const },
  { value: 'Urgent', label: 'Khẩn', color: 'error' as const },
];

export const PLAN_STATUS_OPTIONS = [
  { value: 'Nháp', label: 'Nháp', color: 'default' as const },
  { value: 'Chờ duyệt', label: 'Chờ duyệt', color: 'warning' as const },
  { value: 'Đã duyệt', label: 'Đã duyệt', color: 'success' as const },
  { value: 'Đang xử lý', label: 'Đang xử lý', color: 'info' as const },
  { value: 'Hoàn thành', label: 'Hoàn thành', color: 'success' as const },
  { value: 'Hủy', label: 'Hủy', color: 'error' as const },
];

// --- Streetlight Plan Item ---
export const PLANNED_ACTION_OPTIONS = [
  { value: 'Inspect', label: 'Kiểm tra' },
  { value: 'Repair', label: 'Sửa chữa' },
  { value: 'Replace', label: 'Thay thế' },
  { value: 'Clean', label: 'Vệ sinh' },
  { value: 'Upgrade', label: 'Nâng cấp' },
];

export const PLAN_ITEM_WORK_STATUS_OPTIONS = [
  { value: 'Not Assigned', label: 'Chưa giao', color: 'default' as const },
  { value: 'Assigned', label: 'Đã giao', color: 'info' as const },
  { value: 'In Progress', label: 'Đang làm', color: 'warning' as const },
  { value: 'Completed', label: 'Hoàn thành', color: 'success' as const },
  { value: 'Not Performed', label: 'Không thực hiện', color: 'default' as const },
];

// --- Streetlight Work Order ---
export const WORK_TYPE_OPTIONS = [
  { value: 'Repair', label: 'Sửa chữa' },
  { value: 'Replace', label: 'Thay thế' },
  { value: 'Inspect', label: 'Kiểm tra' },
  { value: 'Clean', label: 'Vệ sinh' },
  { value: 'Upgrade', label: 'Nâng cấp' },
  { value: 'Install', label: 'Lắp đặt' },
  { value: 'Decommission', label: 'Tháo dỡ' },
];

export const WORK_ORDER_STATUS_OPTIONS = [
  { value: 'Chưa xử lý', label: 'Chưa xử lý', color: 'default' as const },
  { value: 'Đang thực hiện', label: 'Đang thực hiện', color: 'warning' as const },
  { value: 'Chờ nghiệm thu', label: 'Chờ nghiệm thu', color: 'warning' as const },
  { value: 'Đã nghiệm thu đạt', label: 'Đã nghiệm thu đạt', color: 'success' as const },
  { value: 'Nghiệm thu không đạt', label: 'Nghiệm thu không đạt', color: 'error' as const },
];

export const INSPECTION_STATUS_OPTIONS = [
  { value: 'Mới tiếp nhận', label: 'Mới tiếp nhận', color: 'default' as const },
  { value: 'Đã lên kế hoạch', label: 'Đã lên kế hoạch', color: 'info' as const },
  { value: 'Đã phân công', label: 'Đã phân công', color: 'warning' as const },
  { value: 'Đã xử lý', label: 'Đã xử lý', color: 'success' as const },
  { value: 'Đã đóng', label: 'Đã đóng', color: 'default' as const },
];

// --- Streetlight Work Log ---
export const WORK_LOG_ACTION_TYPE_OPTIONS = [
  { value: 'Field Visit', label: 'Ra hiện trường' },
  { value: 'Lamp Replacement', label: 'Thay bóng đèn' },
  { value: 'Wiring Repair', label: 'Sửa dây điện' },
  { value: 'Pole Repair', label: 'Sửa cột đèn' },
  { value: 'Full Unit Replacement', label: 'Thay thế toàn bộ đèn' },
  { value: 'Site Restoration', label: 'Hoàn trả mặt bằng' },
  { value: 'Other', label: 'Khác' },
];

// --- Streetlight Acceptance ---
export const ACCEPTANCE_RESULT_OPTIONS = [
  { value: 'Đạt', label: 'Đạt', color: 'success' as const },
  { value: 'Đạt có điều kiện', label: 'Đạt có điều kiện', color: 'warning' as const },
  { value: 'Không đạt', label: 'Không đạt', color: 'error' as const },
];

// Alias for backward compat
export const ACCEPTANCE_RESULT_DOCTYPE_OPTIONS = ACCEPTANCE_RESULT_OPTIONS;

// --- Streetlight Incident ---
export const INCIDENT_SOURCE_OPTIONS = [
  { value: 'Field', label: 'Kiểm tra hiện trường' },
  { value: 'Report', label: 'Báo cáo đơn vị' },
  { value: 'Sensor', label: 'Cảm biến/Giám sát' },
  { value: 'Citizen', label: 'Phản ánh người dân' },
  { value: 'Patrol', label: 'Tuần tra' },
];

export const INCIDENT_SEVERITY_OPTIONS = [
  { value: 'Low', label: 'Thấp', color: 'default' as const },
  { value: 'Medium', label: 'Trung bình', color: 'info' as const },
  { value: 'High', label: 'Cao', color: 'warning' as const },
  { value: 'Critical', label: 'Nghiêm trọng', color: 'error' as const },
];

export const INCIDENT_STATUS_OPTIONS = [
  { value: 'Mới tiếp nhận', label: 'Mới tiếp nhận', color: 'default' as const },
  { value: 'Đã lên kế hoạch', label: 'Đã lên kế hoạch', color: 'info' as const },
  { value: 'Đã phân công', label: 'Đã phân công', color: 'warning' as const },
  { value: 'Đang xử lý', label: 'Đang xử lý', color: 'warning' as const },
  { value: 'Đã xử lý', label: 'Đã xử lý', color: 'success' as const },
  { value: 'Đã đóng', label: 'Đã đóng', color: 'default' as const },
  { value: 'Hủy', label: 'Hủy', color: 'error' as const },
];

// Incident type is a Data field — CategorySelect is OK here (no Select constraint)
// Common incident types for display/filtering in reports (not DocType Select)
export const INCIDENT_TYPE_OPTIONS = [
  { value: 'Lamp Out', label: 'Đèn không sáng' },
  { value: 'Flickering', label: 'Đèn nhấp nháy' },
  { value: 'Flickering Lamp', label: 'Đèn nhấp nháy' },
  { value: 'Dim Light', label: 'Đèn mờ' },
  { value: 'Pole Damaged', label: 'Cột đèn hư hỏng' },
  { value: 'Cable Exposed', label: 'Dây điện hở' },
  { value: 'Controller Fault', label: 'Lỗi tủ điều khiển' },
  { value: 'Accident Impact', label: 'Va chạm/tai nạn' },
  { value: 'Wiring Fault', label: 'Lỗi dây điện' },
  { value: 'Broken Fixture', label: 'Hỏng bộ đèn' },
  { value: 'Damaged Pole', label: 'Cột đèn hư hỏng' },
  { value: 'Other', label: 'Khác' },
  { value: 'Đèn không sáng', label: 'Đèn không sáng' },
  { value: 'Đèn nhấp nháy', label: 'Đèn nhấp nháy' },
  { value: 'Đèn mờ', label: 'Đèn mờ' },
  { value: 'Cột đèn hư', label: 'Cột đèn hư' },
  { value: 'Dây điện hở', label: 'Dây điện hở' },
  { value: 'Khác', label: 'Khác' },
];

const STREETLIGHT_CATEGORY_LABELS: Record<string, string> = {
  'Accident Impact': 'Va chạm/tai nạn',
  'Cable Exposed': 'Dây điện hở',
  'Controller Fault': 'Lỗi tủ điều khiển',
  'Flickering': 'Đèn nhấp nháy',
  'Flickering Lamp': 'Đèn nhấp nháy',
  'Lamp Out': 'Đèn không sáng',
  'Pole Damaged': 'Cột đèn hư hỏng',
  'Wiring Fault': 'Lỗi dây điện',
  'Broken Fixture': 'Hỏng bộ đèn',
  'Damaged Pole': 'Cột đèn hư hỏng',
  'Dim Light': 'Đèn mờ',
  'Other': 'Khác',
  Field: 'Nhân viên hiện trường',
  Report: 'Phản ánh nội bộ',
  Sensor: 'Cảm biến/IoT',
  Citizen: 'Người dân phản ánh',
  Patrol: 'Tuần tra định kỳ',
  Routine: 'Kiểm tra thường xuyên',
  Emergency: 'Kiểm tra khẩn cấp',
  Periodic: 'Kiểm tra định kỳ',
  Handover: 'Kiểm tra bàn giao',
  Low: 'Thấp',
  Medium: 'Trung bình',
  High: 'Cao',
  Critical: 'Nghiêm trọng',
  Urgent: 'Khẩn cấp',
  'Very High': 'Rất cao',
  'Needs Attention': 'Cần chú ý',
  Faulty: 'Hư hỏng',
  None: 'Không cần xử lý',
  Clean: 'Vệ sinh',
  Repair: 'Sửa chữa',
  Replace: 'Thay thế',
  Inspect: 'Kiểm tra',
  Upgrade: 'Nâng cấp',
  Install: 'Lắp đặt',
  Decommission: 'Tháo dỡ',
  'Urgent Replacement': 'Thay thế khẩn cấp',
  'Periodic Maintenance': 'Bảo trì định kỳ',
  'Routine Maintenance': 'Bảo trì định kỳ',
  'Repair & Replacement': 'Sửa chữa & Thay thế',
  'Repair Campaign': 'Đợt sửa chữa',
  'LED Upgrade': 'Nâng cấp LED',
  'Emergency Response': 'Xử lý khẩn cấp',
  'Shared Infra Maintenance': 'Bảo trì hạ tầng dùng chung',
  'Transformer Overhaul': 'Đại tu máy biến áp',
  'Cable Replacement': 'Thay thế cáp điện',
  'Post-Incident Treatment': 'Xử lý sau sự cố',
  'New Installation': 'Lắp đặt mới',
  Pass: 'Đạt',
  Fail: 'Không đạt',
  'Conditional Pass': 'Đạt có điều kiện',
  'Field Visit': 'Ra hiện trường',
  'Lamp Replacement': 'Thay bóng đèn',
  'Wiring Repair': 'Sửa dây điện',
  'Pole Repair': 'Sửa cột đèn',
  'Full Unit Replacement': 'Thay thế toàn bộ đèn',
  'Site Restoration': 'Hoàn trả mặt bằng',
  Received: 'Đã tiếp nhận',
  Coordinated: 'Đã điều phối',
  'In Progress': 'Đang xử lý',
  Completed: 'Hoàn thành',
  Closed: 'Đã đóng',
  Assigned: 'Đã giao',
  'Not Assigned': 'Chưa giao',
  'Not Performed': 'Không thực hiện',
  Good: 'Tốt',
  Dim: 'Đèn mờ',
  Out: 'Không sáng',
  Damaged: 'Hư hỏng',
  Rust: 'Gỉ sét',
  Leaning: 'Nghiêng',
  Broken: 'Gãy',
  Worn: 'Mòn',
  Exposed: 'Hở điện',
};

const STREETLIGHT_CATEGORY_LABELS_BY_DOCTYPE: Record<string, Record<string, string>> = {
  'Incident Type Light': STREETLIGHT_CATEGORY_LABELS,
  'Streetlight Incident Type': STREETLIGHT_CATEGORY_LABELS,
  'Incident Source Light': STREETLIGHT_CATEGORY_LABELS,
  'Streetlight Incident Source': STREETLIGHT_CATEGORY_LABELS,
  'Inspection Type Light': STREETLIGHT_CATEGORY_LABELS,
  'Inspection Type': STREETLIGHT_CATEGORY_LABELS,
  'Streetlight Inspection Type': STREETLIGHT_CATEGORY_LABELS,
  'Plan Type Light': STREETLIGHT_CATEGORY_LABELS,
  'Streetlight Plan Type': STREETLIGHT_CATEGORY_LABELS,
  'Work Action Type Light': STREETLIGHT_CATEGORY_LABELS,
  'Work Action Type': STREETLIGHT_CATEGORY_LABELS,
  'Streetlight Work Action Type': STREETLIGHT_CATEGORY_LABELS,
  'Priority Level Light': STREETLIGHT_CATEGORY_LABELS,
  'Priority Level': STREETLIGHT_CATEGORY_LABELS,
  'Incident Level Light': STREETLIGHT_CATEGORY_LABELS,
  'Incident Level': STREETLIGHT_CATEGORY_LABELS,
  'Safety Level Light': {
    ...STREETLIGHT_CATEGORY_LABELS,
    Good: 'An toàn',
    Faulty: 'Có lỗi',
    Critical: 'Nguy hiểm',
    'Needs Attention': 'Cần theo dõi',
  },
  'Safety Level': {
    ...STREETLIGHT_CATEGORY_LABELS,
    Good: 'An toàn',
    Faulty: 'Có lỗi',
    Critical: 'Nguy hiểm',
    'Needs Attention': 'Cần theo dõi',
  },
  'Streetlight Electrical Status': {
    ...STREETLIGHT_CATEGORY_LABELS,
    Good: 'Hệ thống điện tốt',
    Dim: 'Ánh sáng yếu',
    Flickering: 'Chập chờn',
    Out: 'Không sáng',
    Damaged: 'Hư hỏng',
  },
  'Streetlight Pole Condition': {
    ...STREETLIGHT_CATEGORY_LABELS,
    Good: 'Cột tốt',
    Rust: 'Gỉ sét',
    Damaged: 'Hư hỏng',
    Leaning: 'Nghiêng',
    Broken: 'Gãy/đổ',
  },
  'Streetlight Wiring Condition': {
    ...STREETLIGHT_CATEGORY_LABELS,
    Good: 'Dây dẫn tốt',
    Worn: 'Cũ/mòn',
    Exposed: 'Hở dây',
    Damaged: 'Hư hỏng',
  },
  'Acceptance Result Light': STREETLIGHT_CATEGORY_LABELS,
  'Acceptance Result': STREETLIGHT_CATEGORY_LABELS,
};

// Alias for backward compat with reports/incidents/page.tsx import
export const INCIDENT_LEVEL_OPTIONS = INCIDENT_SEVERITY_OPTIONS;

// --- Incident Action ---
export const INCIDENT_ACTION_STATUS_OPTIONS = [
  { value: 'Received', label: 'Đã tiếp nhận', color: 'default' as const },
  { value: 'Coordinated', label: 'Đã điều phối', color: 'info' as const },
  { value: 'In Progress', label: 'Đang xử lý', color: 'warning' as const },
  { value: 'Completed', label: 'Hoàn thành', color: 'success' as const },
  { value: 'Closed', label: 'Đóng', color: 'default' as const },
];

// --- Attachment Group ---
export const ATTACHMENT_GROUP_OPTIONS = [
  { value: 'Streetlight Image', label: 'Ảnh hiện trạng đèn' },
  { value: 'Inspection Image', label: 'Ảnh kiểm tra' },
  { value: 'Incident Image', label: 'Ảnh sự cố' },
  { value: 'Work Log Image', label: 'Ảnh thi công' },
  { value: 'Acceptance Image', label: 'Ảnh nghiệm thu' },
  { value: 'Technical File', label: 'Tài liệu kỹ thuật' },
  { value: '3D Model', label: 'Mô hình 3D' },
  { value: 'Related Document', label: 'Tài liệu liên quan' },
];

// --- Helper ---
export function getOptionLabel(options: { value: string; label: string }[], value: string): string {
  return options.find(o => o.value === value)?.label || STREETLIGHT_CATEGORY_LABELS[value] || value;
}

export function getStreetlightCategoryLabel(value?: string | null, doctype?: string): string {
  if (!value) return '';
  return (doctype ? STREETLIGHT_CATEGORY_LABELS_BY_DOCTYPE[doctype]?.[value] : undefined) || STREETLIGHT_CATEGORY_LABELS[value] || value;
}

export function getOptionColor(options: { value: string; label: string; color?: string }[], value: string): string {
  return (options.find(o => o.value === value) as any)?.color || 'default';
}

// --- Auto-generate code: PREFIX + YYYYMMDD + HHmmss ---
export function generateCode(prefix: string): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const date =
    String(now.getFullYear()) +
    pad(now.getMonth() + 1) +
    pad(now.getDate());
  const time =
    pad(now.getHours()) +
    pad(now.getMinutes()) +
    pad(now.getSeconds());
  return `${prefix}${date}${time}`;
}
