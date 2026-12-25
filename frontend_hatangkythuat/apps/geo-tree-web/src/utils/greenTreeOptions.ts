// ========================
// Green Tree Management - Select Options
// Chuẩn hóa toàn bộ Select/Option theo spec
// ========================

// --- Green Tree Species ---
export const TREE_GROUP_OPTIONS = [
  { value: 'Shade Tree', label: 'Cây bóng mát' },
  { value: 'Landscape Tree', label: 'Cây cảnh quan' },
  { value: 'Flowering Tree', label: 'Cây hoa' },
  { value: 'Conservation Tree', label: 'Cây bảo tồn' },
  { value: 'Other', label: 'Loại khác' },
];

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

// --- Green Tree Asset ---
export const LOCATION_TYPE_OPTIONS = [
  { value: 'Sidewalk', label: 'Vỉa hè' },
  { value: 'Median Strip', label: 'Dải phân cách' },
  { value: 'Park', label: 'Công viên' },
  { value: 'Institution Campus', label: 'Khuôn viên cơ quan' },
  { value: 'Residential Area', label: 'Khu dân cư' },
  { value: 'Other', label: 'Vị trí khác' },
];

export const TREE_STATUS_OPTIONS = [
  { value: 'Under Management', label: 'Đang quản lý', color: 'success' as const },
  { value: 'Under Observation', label: 'Đang theo dõi', color: 'info' as const },
  { value: 'Needs Treatment', label: 'Cần xử lý', color: 'warning' as const },
  { value: 'Dangerous', label: 'Nguy hiểm', color: 'error' as const },
  { value: 'Removed', label: 'Đã chặt hạ', color: 'default' as const },
  { value: 'Replaced', label: 'Đã thay thế', color: 'default' as const },
  { value: 'Monitoring Stopped', label: 'Ngừng theo dõi', color: 'default' as const },
];

export const ASSET_PRIORITY_OPTIONS = [
  { value: 'Low', label: 'Ưu tiên thấp', color: 'default' as const },
  { value: 'Medium', label: 'Ưu tiên trung bình', color: 'info' as const },
  { value: 'High', label: 'Ưu tiên cao', color: 'warning' as const },
  { value: 'Very High', label: 'Ưu tiên rất cao', color: 'error' as const },
];

// --- Green Tree Inspection ---
export const INSPECTION_TYPE_OPTIONS = [
  { value: 'Periodic Inspection', label: 'Kiểm tra định kỳ' },
  { value: 'Ad-hoc Inspection', label: 'Kiểm tra đột xuất' },
  { value: 'Post Complaint', label: 'Kiểm tra sau phản ánh' },
  { value: 'Post Construction', label: 'Kiểm tra sau thi công' },
];

export const LEANING_STATUS_OPTIONS = [
  { value: 'None', label: 'Không nghiêng' },
  { value: 'Slight Lean', label: 'Nghiêng nhẹ' },
  { value: 'Clear Lean', label: 'Nghiêng rõ' },
  { value: 'Fall Risk', label: 'Nguy cơ đổ' },
];

export const PEST_STATUS_OPTIONS = [
  { value: 'None', label: 'Không có sâu bệnh' },
  { value: 'Signs Detected', label: 'Có dấu hiệu sâu bệnh' },
  { value: 'Severe', label: 'Sâu bệnh nặng' },
];

export const TREE_PART_CONDITION_OPTIONS = [
  { value: 'Good', label: 'Tốt' },
  { value: 'Average', label: 'Trung bình' },
  { value: 'Poor', label: 'Kém' },
  { value: 'Severely Damaged', label: 'Hư hỏng nặng' },
];

export const SAFETY_LEVEL_OPTIONS = [
  { value: 'Normal', label: 'Bình thường', color: 'default' as const },
  { value: 'Needs Monitoring', label: 'Cần theo dõi', color: 'info' as const },
  { value: 'Dangerous', label: 'Nguy hiểm', color: 'warning' as const },
  { value: 'Emergency', label: 'Khẩn cấp', color: 'error' as const },
];

export const RECOMMENDED_ACTION_OPTIONS = [
  { value: 'Monitor', label: 'Theo dõi' },
  { value: 'Prune', label: 'Cắt tỉa' },
  { value: 'Pest Treatment', label: 'Xử lý sâu bệnh' },
  { value: 'Support', label: 'Chống đỡ' },
  { value: 'Remove', label: 'Chặt hạ' },
  { value: 'Replant', label: 'Trồng thay thế' },
  { value: 'Detailed Survey', label: 'Khảo sát chuyên sâu' },
];

// --- Green Tree Plan ---
export const PLAN_TYPE_OPTIONS = [
  { value: 'Periodic Pruning', label: 'Cắt tỉa định kỳ' },
  { value: 'Periodic Maintenance', label: 'Chăm sóc định kỳ' },
  { value: 'Dangerous Tree Treatment', label: 'Xử lý cây nguy hiểm' },
  { value: 'Post-Storm Treatment', label: 'Xử lý sau mưa bão' },
  { value: 'Replacement Planting', label: 'Trồng thay thế' },
];

export const PLAN_PRIORITY_OPTIONS = [
  { value: 'Low', label: 'Ưu tiên thấp', color: 'default' as const },
  { value: 'Medium', label: 'Ưu tiên trung bình', color: 'info' as const },
  { value: 'High', label: 'Ưu tiên cao', color: 'warning' as const },
  { value: 'Urgent', label: 'Khẩn', color: 'error' as const },
];

export const PLAN_STATUS_OPTIONS = [
  { value: 'Draft', label: 'Nháp', color: 'default' as const },
  { value: 'Pending Approval', label: 'Chờ duyệt', color: 'warning' as const },
  { value: 'Approved', label: 'Đã duyệt', color: 'success' as const },
  { value: 'In Progress', label: 'Đang thực hiện', color: 'info' as const },
  { value: 'Completed', label: 'Hoàn thành', color: 'success' as const },
  { value: 'Cancelled', label: 'Hủy', color: 'error' as const },
];

// --- Green Tree Plan Item ---
export const PLANNED_ACTION_OPTIONS = [
  { value: 'Prune', label: 'Cắt tỉa' },
  { value: 'Maintain', label: 'Chăm sóc' },
  { value: 'Support', label: 'Chống đỡ' },
  { value: 'Pest Treatment', label: 'Xử lý sâu bệnh' },
  { value: 'Remove', label: 'Chặt hạ' },
  { value: 'Replant', label: 'Trồng thay thế' },
];

export const PLAN_ITEM_WORK_STATUS_OPTIONS = [
  { value: 'Not Assigned', label: 'Chưa giao', color: 'default' as const },
  { value: 'Assigned', label: 'Đã giao', color: 'info' as const },
  { value: 'In Progress', label: 'Đang làm', color: 'warning' as const },
  { value: 'Completed', label: 'Hoàn thành', color: 'success' as const },
  { value: 'Not Performed', label: 'Không thực hiện', color: 'default' as const },
];

// --- Green Tree Work Order ---
export const WORK_TYPE_OPTIONS = [
  { value: 'Prune', label: 'Cắt tỉa' },
  { value: 'Maintain', label: 'Chăm sóc' },
  { value: 'Remove', label: 'Chặt hạ' },
  { value: 'Replant', label: 'Trồng thay thế' },
  { value: 'Emergency Treatment', label: 'Xử lý khẩn cấp' },
];

export const WORK_ORDER_STATUS_OPTIONS = [
  { value: 'New', label: 'Chưa xử lý', color: 'default' as const },
  { value: 'Assigned', label: 'Đã giao', color: 'info' as const },
  { value: 'Accepted', label: 'Đã tiếp nhận', color: 'info' as const },
  { value: 'In Progress', label: 'Đang thực hiện', color: 'warning' as const },
  { value: 'On Hold', label: 'Tạm dừng', color: 'default' as const },
  { value: 'Completed Pending Acceptance', label: 'Chờ nghiệm thu', color: 'warning' as const },
  { value: 'Accepted Completed', label: 'Đã nghiệm thu đạt', color: 'success' as const },
  { value: 'Failed', label: 'Nghiệm thu không đạt', color: 'error' as const },
  { value: 'Closed', label: 'Đóng phiếu', color: 'default' as const },
];

// --- Green Tree Work Log ---
export const WORK_LOG_ACTION_TYPE_OPTIONS = [
  { value: 'Field Visit', label: 'Ra hiện trường' },
  { value: 'Pruning', label: 'Cắt tỉa' },
  { value: 'Branch Collection', label: 'Thu gom cành' },
  { value: 'Support', label: 'Chống đỡ' },
  { value: 'Removal', label: 'Chặt hạ' },
  { value: 'Replanting', label: 'Trồng thay thế' },
  { value: 'Site Restoration', label: 'Hoàn trả mặt bằng' },
  { value: 'Other', label: 'Khác' },
];

// --- Green Tree Acceptance ---
export const ACCEPTANCE_RESULT_OPTIONS = [
  { value: 'Pass', label: 'Đạt', color: 'success' as const },
  { value: 'Conditional Pass', label: 'Đạt có điều kiện', color: 'warning' as const },
  { value: 'Fail', label: 'Không đạt', color: 'error' as const },
];

// --- Green Tree Incident ---
export const INCIDENT_SOURCE_OPTIONS = [
  { value: 'Field Inspection', label: 'Kiểm tra hiện trường' },
  { value: 'Citizen Report', label: 'Phản ánh người dân' },
  { value: 'Management Unit Report', label: 'Đơn vị quản lý báo cáo' },
  { value: 'Camera Monitoring', label: 'Camera/Giám sát' },
  { value: 'Other', label: 'Nguồn khác' },
];

export const INCIDENT_TYPE_OPTIONS = [
  { value: 'Leaning Tree', label: 'Cây nghiêng' },
  { value: 'Broken Branch', label: 'Gãy cành' },
  { value: 'Fallen Tree', label: 'Cây đổ' },
  { value: 'Trunk Decay', label: 'Mục thân' },
  { value: 'Severe Pest Infestation', label: 'Sâu bệnh nặng' },
  { value: 'Power Line Conflict', label: 'Vướng điện' },
  { value: 'Traffic Obstruction', label: 'Cản trở giao thông' },
  { value: 'Other', label: 'Loại khác' },
];

export const INCIDENT_LEVEL_OPTIONS = [
  { value: 'Normal', label: 'Thông thường', color: 'info' as const },
  { value: 'High', label: 'Mức cao', color: 'warning' as const },
  { value: 'Emergency', label: 'Khẩn cấp', color: 'error' as const },
];

export const INCIDENT_STATUS_OPTIONS = [
  { value: 'New', label: 'Mới tiếp nhận', color: 'default' as const },
  { value: 'Planned', label: 'Đã lên kế hoạch', color: 'info' as const },
  { value: 'Assigned', label: 'Đã phân công', color: 'warning' as const },
  { value: 'In Progress', label: 'Đang xử lý', color: 'warning' as const },
  { value: 'Resolved', label: 'Đã xử lý', color: 'success' as const },
  { value: 'Closed', label: 'Đã đóng', color: 'default' as const },
  { value: 'Cancelled', label: 'Hủy', color: 'error' as const },
];

export const INSPECTION_STATUS_OPTIONS = [
  { value: 'New', label: 'Mới tiếp nhận', color: 'default' as const },
  { value: 'Planned', label: 'Đã lên kế hoạch', color: 'info' as const },
  { value: 'Assigned', label: 'Đã phân công', color: 'warning' as const },
  { value: 'Resolved', label: 'Đã xử lý', color: 'success' as const },
  { value: 'Closed', label: 'Đã đóng', color: 'default' as const },
];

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
  { value: 'Tree Image', label: 'Ảnh hiện trạng cây' },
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
  return options.find(o => o.value === value)?.label || value;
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
