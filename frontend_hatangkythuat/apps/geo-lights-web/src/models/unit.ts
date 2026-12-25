export type UnitType =
  | 'Government Management Office'
  | 'Management Unit'
  | 'Execution Unit'
  | 'Supervision Unit';

export interface Unit {
  name?: string;
  unit_code: string;
  unit_name: string;
  unit_type?: UnitType;
  contact_person?: string;
  phone_number?: string;
  email?: string;
  address?: string;
  service_scope?: string;
  is_active?: boolean;
  app_name?: string;
}
