SET NAMES utf8mb4;
SET foreign_key_checks = 0;

-- ═══════════════════════════════════════════════════
-- 1. MASTER DATA (fixtures)
-- ═══════════════════════════════════════════════════
INSERT IGNORE INTO `tabTree Group` (name,creation,modified,modified_by,owner,docstatus,idx,tree_group_name,description,is_active) VALUES
  ('Shade Tree','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Cây bóng mát','',1),
  ('Landscape Tree','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Cây cảnh quan','',1),
  ('Flowering Tree','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Cây hoa','',1),
  ('Conservation Tree','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Cây bảo tồn','',1),
  ('Other','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Khác','',1);
INSERT IGNORE INTO `tabSafety Level` (name,creation,modified,modified_by,owner,docstatus,idx,safety_level_name,description,is_active) VALUES
  ('Normal','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Bình thường','',1),
  ('Needs Monitoring','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Cần theo dõi','',1),
  ('Dangerous','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Nguy hiểm','',1),
  ('Emergency','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Khẩn cấp','',1);
INSERT IGNORE INTO `tabIncident Level` (name,creation,modified,modified_by,owner,docstatus,idx,incident_level,description,is_active) VALUES
  ('Normal','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Bình thường','',1),
  ('High','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Cao','',1),
  ('Emergency','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Khẩn cấp','',1);
INSERT IGNORE INTO `tabIncident Type` (name,creation,modified,modified_by,owner,docstatus,idx,incident_type,description,is_active) VALUES
  ('Leaning Tree','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Cây nghiêng','',1),
  ('Broken Branch','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Gãy cành','',1),
  ('Fallen Tree','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Cây đổ ngã','',1),
  ('Trunk Decay','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Thân cây mục ruỗng','',1),
  ('Severe Pest Infestation','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Sâu bệnh nặng','',1),
  ('Power Line Conflict','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Vướng đường điện','',1),
  ('Traffic Obstruction','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Cản trở giao thông','',1),
  ('Other','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Khác','',1);
INSERT IGNORE INTO `tabIncident Source` (name,creation,modified,modified_by,owner,docstatus,idx,incident_source,description,is_active) VALUES
  ('Field Inspection','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Kiểm tra thực địa','',1),
  ('Citizen Report','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Báo cáo từ người dân','',1),
  ('Management Unit Report','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Báo cáo từ đơn vị quản lý','',1),
  ('Camera Monitoring','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Giám sát camera','',1),
  ('Other','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Khác','',1);
INSERT IGNORE INTO `tabInspection Type` (name,creation,modified,modified_by,owner,docstatus,idx,inspection_type,description,is_active) VALUES
  ('Periodic Inspection','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Kiểm tra định kỳ','',1),
  ('Ad-hoc Inspection','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Kiểm tra đột xuất','',1),
  ('Post Complaint','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Sau phản ánh','',1),
  ('Post Construction','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Sau thi công','',1);
INSERT IGNORE INTO `tabTree Part Condition` (name,creation,modified,modified_by,owner,docstatus,idx,condition_name,description,is_active) VALUES
  ('Good','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Tốt','',1),
  ('Average','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Trung bình','',1),
  ('Poor','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Kém','',1),
  ('Severely Damaged','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Hư hại nặng','',1);
INSERT IGNORE INTO `tabLeaning Status` (name,creation,modified,modified_by,owner,docstatus,idx,leaning_status_name,description,is_active) VALUES
  ('None','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Không nghiêng','',1),
  ('Slight Lean','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Nghiêng nhẹ','',1),
  ('Clear Lean','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Nghiêng rõ','',1),
  ('Fall Risk','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Nguy cơ đổ ngã','',1);
INSERT IGNORE INTO `tabPest Status` (name,creation,modified,modified_by,owner,docstatus,idx,pest_status_name,description,is_active) VALUES
  ('None','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Không có','',1),
  ('Signs Detected','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Có dấu hiệu','',1),
  ('Severe','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Nghiêm trọng','',1);
INSERT IGNORE INTO `tabWork Action Type` (name,creation,modified,modified_by,owner,docstatus,idx,action_type_name,description,is_active) VALUES
  ('Monitor','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Theo dõi','',1),
  ('Prune','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Cắt tỉa','',1),
  ('Pest Treatment','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Phòng trừ sâu bệnh','',1),
  ('Support','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Chống đỡ','',1),
  ('Remove','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Chặt hạ','',1),
  ('Replant','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Trồng thay thế','',1),
  ('Detailed Survey','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Khảo sát chi tiết','',1),
  ('Field Visit','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Kiểm tra thực địa','',1),
  ('Pruning','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Tỉa cành','',1),
  ('Branch Collection','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Thu gom cành','',1),
  ('Removal','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Tháo dỡ','',1),
  ('Replanting','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Trồng lại','',1),
  ('Site Restoration','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Khôi phục mặt bằng','',1),
  ('Maintain','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Bảo dưỡng','',1),
  ('Emergency Treatment','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Xử lý khẩn cấp','',1),
  ('Other','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Khác','',1);
INSERT IGNORE INTO `tabPlan Type` (name,creation,modified,modified_by,owner,docstatus,idx,plan_type_name,description,is_active) VALUES
  ('Periodic Pruning','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Cắt tỉa định kỳ','',1),
  ('Periodic Maintenance','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Bảo dưỡng định kỳ','',1),
  ('Dangerous Tree Treatment','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Xử lý cây nguy hiểm','',1),
  ('Post-Storm Treatment','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Xử lý sau bão','',1),
  ('Replacement Planting','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Trồng thay thế','',1);
INSERT IGNORE INTO `tabPriority Level` (name,creation,modified,modified_by,owner,docstatus,idx,priority_level_name,description,is_active) VALUES
  ('Low','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Thấp','',1),
  ('Medium','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Trung bình','',1),
  ('High','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Cao','',1),
  ('Urgent','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Khẩn cấp','',1);
INSERT IGNORE INTO `tabAcceptance Result` (name,creation,modified,modified_by,owner,docstatus,idx,result_name,description,is_active) VALUES
  ('Pass','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Đạt','',1),
  ('Conditional Pass','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Đạt có điều kiện','',1),
  ('Fail','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'Không đạt','',1);
INSERT IGNORE INTO `tabAttachment Group` (name,creation,modified,modified_by,owner,docstatus,idx,attachment_group_code,attachment_group_name,description,is_active) VALUES
  ('image','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'image','Hình ảnh','',1),
  ('document','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'document','Tài liệu','',1),
  ('model_3d','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'model_3d','Model 3D','',1),
  ('icon','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'icon','Icon','',1);
INSERT IGNORE INTO `tabUnit` (name,creation,modified,modified_by,owner,docstatus,idx,unit_code,unit_name,unit_type,contact_person,phone_number,email,is_active) VALUES
  ('DV-QL','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'DV-QL','Ban Quản lý Cây xanh Đô thị','Government Management Office','Nguyễn Văn An','0905-111-222','bql@cayxanh.vn',1),
  ('MT1','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'MT1','Công ty TNHH Cây xanh Đô thị A','Execution Unit','Trần Thị Bình','0905-333-444','ctyA@cayxanh.vn',1),
  ('MT2','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'MT2','Công ty CP Cây xanh Đô thị B','Execution Unit','Lê Văn Cường','0905-555-666','ctyB@cayxanh.vn',1),
  ('MT3','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'MT3','HTX Cây xanh Phường','Execution Unit','Phạm Thị Dung','0905-777-888','htx@cayxanh.vn',1);
INSERT IGNORE INTO `tabArea` (name,creation,modified,modified_by,owner,docstatus,idx,area_code,area_name,area_type,ward_name,province_name,management_unit,is_active) VALUES
  ('KHV1','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'KHV1','Phường Hương Trà','Road Segment','Hương Trà','Quảng Ngãi','DV-QL',1);
INSERT IGNORE INTO `tabRoute` (name,creation,modified,modified_by,owner,docstatus,idx,route_code,route_name,route_type,ward_name,length_km,is_active) VALUES
  ('RT-001','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-001','Đường Lê Lợi','Main Road','Hương Trà',4.2,1),
  ('RT-002','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-002','Đường Trần Hưng Đạo','Main Road','Hương Trà',3.8,1),
  ('RT-003','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-003','Đường Nguyễn Huệ','Main Road','Hương Trà',6.1,1),
  ('RT-004','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-004','Đường Hùng Vương','Main Road','Hương Trà',9.3,1),
  ('RT-005','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-005','Đường Quang Trung','Main Road','Hương Trà',5.5,1),
  ('RT-006','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-006','Đường Hai Bà Trưng','Branch Road','Hương Trà',3.9,1),
  ('RT-007','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-007','Đường Phan Đình Phùng','Branch Road','Hương Trà',6.7,1),
  ('RT-008','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-008','Đường Đinh Tiên Hoàng','Branch Road','Hương Trà',4.1,1),
  ('RT-009','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-009','Đường Nguyễn Nghiêm','Branch Road','Hương Trà',6.3,1),
  ('RT-010','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-010','Đường Chu Văn An','Branch Road','Hương Trà',3.6,1),
  ('RT-011','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-011','Đường Lý Tự Trọng','Branch Road','Hương Trà',1.6,1),
  ('RT-012','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-012','Đường Ngô Quyền','Branch Road','Hương Trà',1.5,1),
  ('RT-013','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-013','Đường Tô Hiệu','Alley','Hương Trà',1.6,1),
  ('RT-014','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-014','Đường Trần Phú','Branch Road','Hương Trà',1.6,1),
  ('RT-015','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-015','Đường Phan Bội Châu','Branch Road','Hương Trà',1.6,1),
  ('RT-016','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-016','Đường Nguyễn Văn Linh','Branch Road','Hương Trà',0.6,1),
  ('RT-017','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-017','Đường Võ Thị Sáu','Alley','Hương Trà',1.6,1),
  ('RT-018','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-018','Đường Đặng Tất','Alley','Hương Trà',1.8,1),
  ('RT-019','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-019','Đường Trịnh Công Sơn','Alley','Hương Trà',1.8,1),
  ('RT-020','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'RT-020','Đường Yết Kiêu','Alley','Hương Trà',1.6,1);
INSERT IGNORE INTO `tabGreen Tree Species` (name,creation,modified,modified_by,owner,docstatus,idx,species_code,species_name,scientific_name,tree_group,average_height,average_canopy_diameter,default_model_3d_url,is_active,default_3d_properties,default_2d) VALUES
  ('SP20260420144919','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'SP20260420144919','Cẩm lai / Gỗ hương','Pterocarpus indicus','Shade Tree',8.0,6.0,'https://s3.dthub.cloud/appgis/models/urban-admin-web/a081b060-ceeb-47d3-afda-70e3a4b481d9.png',1,'{"scale":1,"bearing":0,"elevation":0}','https://s3.dthub.cloud/appgis/models/urban-admin-web/a081b060-ceeb-47d3-afda-70e3a4b481d9.png'),
  ('SP-BANG','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'SP-BANG','Bàng','Terminalia catappa','Shade Tree',10.0,8.0,'https://s3.dthub.cloud/appgis/media/image/5eafe6cb55dbd3228052fe07.glb',1,'{"scale":1,"bearing":0,"elevation":0}','https://s3.dthub.cloud/appgis/models/urban-admin-web/a081b060-ceeb-47d3-afda-70e3a4b481d9.png'),
  ('SP-PHUONG','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'SP-PHUONG','Phượng vĩ','Delonix regia','Flowering Tree',12.0,10.0,'https://s3.dthub.cloud/appgis/media/image/5eafe6df55dbd3228052fe0b.glb',1,'{"scale":1,"bearing":0,"elevation":0}','https://s3.dthub.cloud/appgis/models/urban-admin-web/a081b060-ceeb-47d3-afda-70e3a4b481d9.png'),
  ('SP-LONG','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'SP-LONG','Long não','Cinnamomum camphora','Shade Tree',15.0,12.0,'https://s3.dthub.cloud/appgis/media/image/5eafe597a72149139c3566d9.glb',1,'{"scale":1,"bearing":0,"elevation":0}','https://s3.dthub.cloud/appgis/models/urban-admin-web/a081b060-ceeb-47d3-afda-70e3a4b481d9.png'),
  ('SP-SANH','2026-04-21 08:00:00','2026-04-21 08:00:00','Administrator','Administrator',0,0,'SP-SANH','Sanh','Ficus benjamina','Landscape Tree',10.0,9.0,'https://s3.dthub.cloud/appgis/media/image/5f716410f78ae54d76851a55.glb',1,'{"scale":1,"bearing":0,"elevation":0}','https://s3.dthub.cloud/appgis/models/urban-admin-web/a081b060-ceeb-47d3-afda-70e3a4b481d9.png');
