export type StreetlightWorkLogActionType =
  | 'Field Visit'
  | 'Lamp Replacement'
  | 'Pole Repair'
  | 'Wiring Repair'
  | 'Electrical Check'
  | 'Removal'
  | 'New Installation'
  | 'Site Restoration'
  | 'Other';

export interface StreetlightWorkLogImage {
  name?: string;
  file_url: string;
  attachment_name?: string;
  media_name?: string;
  image_label?: string;
}

export interface StreetlightWorkLog {
  name?: string;
  work_log_code: string;
  work_order?: string;
  log_datetime?: string;
  executor_name?: string;
  execution_team?: string;
  action_type?: StreetlightWorkLogActionType;
  work_result?: string;
  progress_percent?: number;
  issue_found?: string;
  before_images?: StreetlightWorkLogImage[];
  after_images?: StreetlightWorkLogImage[];
}
