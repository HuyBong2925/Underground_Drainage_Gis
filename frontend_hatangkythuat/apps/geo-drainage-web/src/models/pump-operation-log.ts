export interface PumpOperationLog {
  name: string;
  log_code: string;
  pumping_station: string;
  operation_start?: string;
  operation_end?: string;
  duration_hours?: number;
  trigger_type?: '' | 'Tự động (mực nước)' | 'Điều phối (lệnh)' | 'Khẩn cấp' | 'Kiểm tra';
  trigger_water_level_m?: number;
  pumps_activated?: number;
  total_flow_m3?: number;
  related_flood_event?: string;
  operator_name?: string;
  operation_notes?: string;
  issues_during_operation?: string;
}
