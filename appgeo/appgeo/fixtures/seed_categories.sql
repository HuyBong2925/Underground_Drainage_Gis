-- ============================================================
-- Seed data for tree_management category DocTypes
-- Generated: 2026-04-20
-- DB: PostgreSQL (Frappe)
-- Quy tắc: name = key tiếng Anh (không đổi), display field = tiếng Việt
-- Run: psql -h 127.0.0.1 -p 5432 -U frappe_dev -d <db_name> -f seed_categories.sql
-- ============================================================

-- ----------------------------------------------------------
-- tabAcceptance Result  |  result_name → tiếng Việt
-- ----------------------------------------------------------
INSERT INTO "tabAcceptance Result" (name, creation, modified, modified_by, owner, docstatus, idx, result_name, description, is_active)
VALUES
  ('Pass',             '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 1, 'Đạt',                 NULL, 1),
  ('Conditional Pass', '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 2, 'Đạt có điều kiện',    NULL, 1),
  ('Fail',             '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 3, 'Không đạt',           NULL, 1)
ON CONFLICT (name) DO UPDATE SET result_name = EXCLUDED.result_name;

-- ----------------------------------------------------------
-- tabIncident Source  |  incident_source → tiếng Việt
-- ----------------------------------------------------------
INSERT INTO "tabIncident Source" (name, creation, modified, modified_by, owner, docstatus, idx, incident_source, description, is_active)
VALUES
  ('Field Inspection',       '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 1, 'Kiểm tra thực địa',              NULL, 1),
  ('Citizen Report',         '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 2, 'Báo cáo từ người dân',           NULL, 1),
  ('Management Unit Report', '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 3, 'Báo cáo từ đơn vị quản lý',      NULL, 1),
  ('Camera Monitoring',      '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 4, 'Giám sát camera',                NULL, 1),
  ('Other',                  '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 5, 'Khác',                           NULL, 1)
ON CONFLICT (name) DO UPDATE SET incident_source = EXCLUDED.incident_source;

-- ----------------------------------------------------------
-- tabIncident Type  |  incident_type → tiếng Việt
-- ----------------------------------------------------------
INSERT INTO "tabIncident Type" (name, creation, modified, modified_by, owner, docstatus, idx, incident_type, description, is_active)
VALUES
  ('Leaning Tree',            '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 1, 'Cây nghiêng',              NULL, 1),
  ('Broken Branch',           '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 2, 'Gãy cành',                 NULL, 1),
  ('Fallen Tree',             '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 3, 'Cây đổ ngã',               NULL, 1),
  ('Trunk Decay',             '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 4, 'Thân cây mục ruỗng',       NULL, 1),
  ('Severe Pest Infestation', '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 5, 'Sâu bệnh nặng',            NULL, 1),
  ('Power Line Conflict',     '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 6, 'Vướng đường điện',         NULL, 1),
  ('Traffic Obstruction',     '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 7, 'Cản trở giao thông',       NULL, 1),
  ('Other',                   '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 8, 'Khác',                     NULL, 1)
ON CONFLICT (name) DO UPDATE SET incident_type = EXCLUDED.incident_type;

-- ----------------------------------------------------------
-- tabIncident Level  |  incident_level → tiếng Việt
-- ----------------------------------------------------------
INSERT INTO "tabIncident Level" (name, creation, modified, modified_by, owner, docstatus, idx, incident_level, description, is_active)
VALUES
  ('Normal',    '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 1, 'Bình thường', NULL, 1),
  ('High',      '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 2, 'Cao',         NULL, 1),
  ('Emergency', '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 3, 'Khẩn cấp',   NULL, 1)
ON CONFLICT (name) DO UPDATE SET incident_level = EXCLUDED.incident_level;

-- ----------------------------------------------------------
-- tabInspection Type  |  inspection_type → tiếng Việt
-- ----------------------------------------------------------
INSERT INTO "tabInspection Type" (name, creation, modified, modified_by, owner, docstatus, idx, inspection_type, description, is_active)
VALUES
  ('Periodic Inspection', '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 1, 'Kiểm tra định kỳ',   NULL, 1),
  ('Ad-hoc Inspection',   '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 2, 'Kiểm tra đột xuất',  NULL, 1),
  ('Post Complaint',      '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 3, 'Sau phản ánh',       NULL, 1),
  ('Post Construction',   '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 4, 'Sau thi công',       NULL, 1)
ON CONFLICT (name) DO UPDATE SET inspection_type = EXCLUDED.inspection_type;

-- ----------------------------------------------------------
-- tabTree Part Condition  |  condition_name → tiếng Việt
-- ----------------------------------------------------------
INSERT INTO "tabTree Part Condition" (name, creation, modified, modified_by, owner, docstatus, idx, condition_name, description, is_active)
VALUES
  ('Good',             '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 1, 'Tốt',           NULL, 1),
  ('Average',          '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 2, 'Trung bình',    NULL, 1),
  ('Poor',             '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 3, 'Kém',           NULL, 1),
  ('Severely Damaged', '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 4, 'Hư hại nặng',   NULL, 1)
ON CONFLICT (name) DO UPDATE SET condition_name = EXCLUDED.condition_name;

-- ----------------------------------------------------------
-- tabLeaning Status  |  leaning_status_name → tiếng Việt
-- ----------------------------------------------------------
INSERT INTO "tabLeaning Status" (name, creation, modified, modified_by, owner, docstatus, idx, leaning_status_name, description, is_active)
VALUES
  ('None',        '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 1, 'Không nghiêng',   NULL, 1),
  ('Slight Lean', '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 2, 'Nghiêng nhẹ',     NULL, 1),
  ('Clear Lean',  '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 3, 'Nghiêng rõ',      NULL, 1),
  ('Fall Risk',   '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 4, 'Nguy cơ đổ ngã',  NULL, 1)
ON CONFLICT (name) DO UPDATE SET leaning_status_name = EXCLUDED.leaning_status_name;

-- ----------------------------------------------------------
-- tabPest Status  |  pest_status_name → tiếng Việt
-- ----------------------------------------------------------
INSERT INTO "tabPest Status" (name, creation, modified, modified_by, owner, docstatus, idx, pest_status_name, description, is_active)
VALUES
  ('None',           '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 1, 'Không có',       NULL, 1),
  ('Signs Detected', '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 2, 'Có dấu hiệu',    NULL, 1),
  ('Severe',         '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 3, 'Nghiêm trọng',   NULL, 1)
ON CONFLICT (name) DO UPDATE SET pest_status_name = EXCLUDED.pest_status_name;

-- ----------------------------------------------------------
-- tabSafety Level  |  safety_level_name → tiếng Việt
-- ----------------------------------------------------------
INSERT INTO "tabSafety Level" (name, creation, modified, modified_by, owner, docstatus, idx, safety_level_name, description, is_active)
VALUES
  ('Normal',           '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 1, 'Bình thường',    NULL, 1),
  ('Needs Monitoring', '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 2, 'Cần theo dõi',   NULL, 1),
  ('Dangerous',        '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 3, 'Nguy hiểm',      NULL, 1),
  ('Emergency',        '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 4, 'Khẩn cấp',       NULL, 1)
ON CONFLICT (name) DO UPDATE SET safety_level_name = EXCLUDED.safety_level_name;

-- ----------------------------------------------------------
-- tabWork Action Type  |  action_type_name → tiếng Việt
-- (Hợp nhất từ: Work Log, Work Order, Plan Item, Inspection)
-- ----------------------------------------------------------
INSERT INTO "tabWork Action Type" (name, creation, modified, modified_by, owner, docstatus, idx, action_type_name, description, is_active)
VALUES
  ('Monitor',             '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0,  1, 'Theo dõi',                NULL, 1),
  ('Prune',               '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0,  2, 'Cắt tỉa',                 NULL, 1),
  ('Pest Treatment',      '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0,  3, 'Phòng trừ sâu bệnh',      NULL, 1),
  ('Support',             '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0,  4, 'Chống đỡ',                NULL, 1),
  ('Remove',              '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0,  5, 'Chặt hạ',                 NULL, 1),
  ('Replant',             '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0,  6, 'Trồng thay thế',          NULL, 1),
  ('Detailed Survey',     '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0,  7, 'Khảo sát chi tiết',       NULL, 1),
  ('Field Visit',         '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0,  8, 'Kiểm tra thực địa',       NULL, 1),
  ('Pruning',             '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0,  9, 'Tỉa cành',                NULL, 1),
  ('Branch Collection',   '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 10, 'Thu gom cành',            NULL, 1),
  ('Removal',             '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 11, 'Tháo dỡ',                 NULL, 1),
  ('Replanting',          '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 12, 'Trồng lại',               NULL, 1),
  ('Site Restoration',    '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 13, 'Khôi phục mặt bằng',      NULL, 1),
  ('Maintain',            '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 14, 'Bảo dưỡng',               NULL, 1),
  ('Emergency Treatment', '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 15, 'Xử lý khẩn cấp',          NULL, 1),
  ('Other',               '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 16, 'Khác',                    NULL, 1)
ON CONFLICT (name) DO UPDATE SET action_type_name = EXCLUDED.action_type_name;

-- ----------------------------------------------------------
-- tabPlan Type  |  plan_type_name → tiếng Việt
-- ----------------------------------------------------------
INSERT INTO "tabPlan Type" (name, creation, modified, modified_by, owner, docstatus, idx, plan_type_name, description, is_active)
VALUES
  ('Periodic Pruning',         '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 1, 'Cắt tỉa định kỳ',         NULL, 1),
  ('Periodic Maintenance',     '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 2, 'Bảo dưỡng định kỳ',       NULL, 1),
  ('Dangerous Tree Treatment', '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 3, 'Xử lý cây nguy hiểm',     NULL, 1),
  ('Post-Storm Treatment',     '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 4, 'Xử lý sau bão',           NULL, 1),
  ('Replacement Planting',     '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 5, 'Trồng thay thế',          NULL, 1)
ON CONFLICT (name) DO UPDATE SET plan_type_name = EXCLUDED.plan_type_name;

-- ----------------------------------------------------------
-- tabPriority Level  |  priority_level_name → tiếng Việt
-- ----------------------------------------------------------
INSERT INTO "tabPriority Level" (name, creation, modified, modified_by, owner, docstatus, idx, priority_level_name, description, is_active)
VALUES
  ('Low',    '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 1, 'Thấp',       NULL, 1),
  ('Medium', '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 2, 'Trung bình', NULL, 1),
  ('High',   '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 3, 'Cao',        NULL, 1),
  ('Urgent', '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 4, 'Khẩn cấp',  NULL, 1)
ON CONFLICT (name) DO UPDATE SET priority_level_name = EXCLUDED.priority_level_name;

-- ----------------------------------------------------------
-- tabTree Group  |  tree_group_name → tiếng Việt
-- ----------------------------------------------------------
INSERT INTO "tabTree Group" (name, creation, modified, modified_by, owner, docstatus, idx, tree_group_name, description, is_active)
VALUES
  ('Shade Tree',        '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 1, 'Cây bóng mát',    NULL, 1),
  ('Landscape Tree',    '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 2, 'Cây cảnh quan',   NULL, 1),
  ('Flowering Tree',    '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 3, 'Cây hoa',         NULL, 1),
  ('Conservation Tree', '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 4, 'Cây bảo tồn',     NULL, 1),
  ('Other',             '2026-04-20 00:00:00', '2026-04-20 00:00:00', 'Administrator', 'Administrator', 0, 5, 'Khác',            NULL, 1)
ON CONFLICT (name) DO UPDATE SET tree_group_name = EXCLUDED.tree_group_name;
