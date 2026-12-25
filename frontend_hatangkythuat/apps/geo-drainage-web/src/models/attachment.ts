export interface Attachment {
  name: string;
  attachment_code?: string;
  attachment_name?: string;
  attachment_group?: string;
  source_doctype?: string;
  source_name?: string;
  file_name?: string;
  file_url?: string;
  thumbnail_url?: string;
  file_extension?: string;
  file_size?: number;
  is_public?: boolean | 0 | 1;
  uploaded_at?: string;
}
