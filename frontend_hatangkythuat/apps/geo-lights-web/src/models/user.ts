// File: src/models/user.ts

export interface User {
  name: string; // Tương đương với ID của User trong Frappe (thường là email)
  email: string;
  first_name?: string;
  middle_name?: string;
  last_name?: string;
  full_name?: string;
  username?: string;
  enabled?: boolean | number;
  user_type?: string;
  user_image?: string;
  language?: string;
  time_zone?: string;
  mobile_no?: string;
  phone?: string;
  gender?: string;
  birth_date?: string;
  location?: string;
  bio?: string;
  // Bạn có thể thêm các field khác từ user.json nếu cần thiết sau này
}

// Định nghĩa chung cho API Response nếu bạn chưa có file base chung
export interface FrappeListResponse<T> {
  data: T[];
}

export interface FrappeDocResponse<T> {
  data: T;
}