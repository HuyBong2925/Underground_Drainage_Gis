export interface DrainageAcceptanceImage {
  file_url?: string;
  attachment_name?: string;
  media_name?: string;
  image_label?: string;
}

export interface DrainageAcceptance {
  name: string;
  acceptance_code: string;
  work_order: string;
  acceptance_date?: string;
  accepted_by?: string;
  acceptance_unit?: string;
  blockage_percent_after?: number;
  sediment_depth_after_cm?: number;
  flow_test_passed?: 0 | 1;
  acceptance_result?: string;
  acceptance_note?: string;
  rework_required?: 0 | 1;
  rework_note?: string;
  close_work_order?: 0 | 1;
  acceptance_images?: DrainageAcceptanceImage[];
}
