export interface Attachment {
  name?: string;
  attachment_code?: string;
  attachment_name?: string;
  attachment_group?: string;
  source_doctype?: string;
  source_name?: string;
  file_name?: string;
  file_extension?: string;
  mime_type?: string;
  file_size?: number;
  s3_bucket?: string;
  s3_object_key?: string;
  file_url?: string;
  thumbnail_url?: string;
  preview_url?: string;
  is_public?: boolean;
  is_primary?: boolean;
  sort_order?: number;
  description?: string;
  uploaded_by?: string;
  uploaded_unit_id?: string;
  uploaded_at?: string;
  capture_datetime?: string;
  is_active?: boolean;
  note?: string;
}
