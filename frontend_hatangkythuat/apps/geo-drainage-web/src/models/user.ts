export interface User {
  name: string;
  email?: string;
  full_name?: string;
  first_name?: string;
  last_name?: string;
  username?: string;
  role_profile_name?: string;
  enabled?: 0 | 1;
}
export type { FrappeListResponse, FrappeDocResponse } from './frappe-response';
