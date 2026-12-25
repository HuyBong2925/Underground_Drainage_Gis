/** Validator dùng chung cho các form nhập liệu trong geo-drainage-web. */

/** Số điện thoại Việt Nam: 10 số bắt đầu bằng 0, hoặc dạng +84 theo sau 9 số. */
const VN_PHONE_REGEX = /^(0\d{9}|\+84\d{9})$/;

/** Trả về thông báo lỗi nếu số điện thoại không hợp lệ, rỗng nếu hợp lệ hoặc để trống. */
export function validatePhone(value: string | undefined | null, required = false): string {
  const v = (value || '').trim();
  if (!v) return required ? 'Vui lòng nhập số điện thoại' : '';
  if (!VN_PHONE_REGEX.test(v)) {
    return 'Số điện thoại không hợp lệ (VD: 0912345678 hoặc +84912345678)';
  }
  return '';
}

/** Trả về thông báo lỗi nếu ngày bắt đầu sau ngày kết thúc, rỗng nếu hợp lệ. */
export function validateDateRange(
  startValue: string | undefined | null,
  endValue: string | undefined | null
): string {
  if (!startValue || !endValue) return '';
  const start = new Date(startValue).getTime();
  const end = new Date(endValue).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return '';
  if (start > end) return 'Ngày kết thúc phải sau ngày bắt đầu';
  return '';
}
