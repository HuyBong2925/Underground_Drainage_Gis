export interface DrainageWorkLogImage {
  file_url?: string;
  attachment_name?: string;
  media_name?: string;
  image_label?: string;
}

export interface DrainageWorkLog {
  name: string;
  work_log_code: string;
  work_order?: string;
  log_datetime?: string;
  executor_name?: string;
  execution_team?: string;
  action_type?: string;
  component_replaced?: string;
  component_replaced_type?: 'Underground Replaced Component';
  sediment_volume_m3?: number;
  material_used?: string;
  work_result?: string;
  progress_percent?: number;
  issue_found?: string;
  before_images?: DrainageWorkLogImage[];
  after_images?: DrainageWorkLogImage[];
}
