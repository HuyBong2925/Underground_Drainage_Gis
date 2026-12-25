export interface Unit {
  name: string;
  unit_code?: string;
  unit_name?: string;
  unit_type?: string;
  contact_person?: string;
  phone_number?: string;
  email?: string;
  address?: string;
  service_scope?: string;
  description?: string;
  is_active?: boolean | 0 | 1;
}
