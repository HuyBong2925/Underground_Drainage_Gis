export type WorkLogActionType =
  | 'Field Visit'
  | 'Pruning'
  | 'Branch Collection'
  | 'Support'
  | 'Removal'
  | 'Replanting'
  | 'Site Restoration'
  | 'Other';

export interface GreenTreeWorkLogImage {
  name?: string;
  file_url: string;
  attachment_name?: string;
  media_name?: string;
  image_label?: string;
}

export interface GreenTreeWorkLog {
  name?: string;
  work_log_code: string;
  work_order?: string;
  log_datetime?: string;
  executor_name?: string;
  execution_team?: string;
  action_type?: WorkLogActionType;
  work_result?: string;
  progress_percent?: number;
  issue_found?: string;
  before_images?: GreenTreeWorkLogImage[];
  after_images?: GreenTreeWorkLogImage[];
}
