// Chuẩn hóa hiển thị ngày giờ theo múi giờ Việt Nam (+7, Asia/Ho_Chi_Minh).
//
// Frappe trả datetime dạng chuỗi naive "YYYY-MM-DD HH:mm:ss[.ffffff]" (không có Z/offset),
// quy ước là giờ VN theo System Settings.time_zone (được ép Asia/Ho_Chi_Minh qua
// appgeo.setup.install.ensure_vn_timezone). Nếu để `new Date(chuỗi)` trần, trình duyệt
// sẽ hiểu theo múi giờ máy đang xem → lệch giờ âm thầm khi người xem không ở +7.
// Mọi chỗ hiển thị ngày giờ từ backend PHẢI đi qua các hàm này thay vì
// gọi trần `toLocaleString('vi-VN')` trên Date.

const VN_TZ = 'Asia/Ho_Chi_Minh'
const VN_OFFSET = '+07:00'

/**
 * Parse giá trị datetime từ backend Frappe thành Date đúng thời điểm tuyệt đối.
 * - Chuỗi naive "YYYY-MM-DD HH:mm[:ss][.ffffff]" (space hoặc T) → hiểu là giờ VN (+7).
 * - Chuỗi date-only "YYYY-MM-DD" → nửa đêm giờ VN.
 * - Chuỗi đã có Z/offset, hoặc Date object → giữ nguyên.
 */
export function parseFrappeDatetime(value: string | Date | null | undefined): Date | null {
  if (!value) return null
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value

  const s = value.trim()

  // Đã có offset/Z tường minh → để Date tự xử lý
  if (/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(s)) {
    const d = new Date(s)
    return isNaN(d.getTime()) ? null : d
  }

  // "YYYY-MM-DD HH:mm[:ss][.ffffff]" — chuỗi naive từ Frappe, quy ước giờ VN
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)(\.\d+)?$/)
  if (m) {
    const time = m[2].length === 5 ? `${m[2]}:00` : m[2]
    const ms = m[3] ? m[3].slice(0, 4) : '' // JS Date chỉ nhận tối đa 3 chữ số thập phân
    return new Date(`${m[1]}T${time}${ms}${VN_OFFSET}`)
  }

  // "YYYY-MM-DD" (date-only) → nửa đêm giờ VN
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(`${s}T00:00:00${VN_OFFSET}`)

  const d = new Date(s)
  return isNaN(d.getTime()) ? null : d
}

/** Hiển thị ngày + giờ theo giờ VN, vd "09:11:55 6/7/2026". Trả '—' nếu rỗng/không hợp lệ. */
export function formatDateTimeVN(value: string | Date | null | undefined): string {
  const d = parseFrappeDatetime(value)
  return d ? d.toLocaleString('vi-VN', { timeZone: VN_TZ }) : '—'
}

/** Hiển thị ngày theo giờ VN, vd "6/7/2026". Trả '—' nếu rỗng/không hợp lệ. */
export function formatDateVN(value: string | Date | null | undefined): string {
  const d = parseFrappeDatetime(value)
  return d ? d.toLocaleDateString('vi-VN', { timeZone: VN_TZ }) : '—'
}

/** Hiển thị giờ:phút theo giờ VN, vd "09:11". Trả '—' nếu rỗng/không hợp lệ. */
export function formatTimeVN(value: string | Date | null | undefined): string {
  const d = parseFrappeDatetime(value)
  return d ? d.toLocaleTimeString('vi-VN', { timeZone: VN_TZ, hour: '2-digit', minute: '2-digit' }) : '—'
}

/** Hiển thị ngày dd/mm/yyyy (luôn 2 chữ số) theo giờ VN. Trả '—' nếu rỗng/không hợp lệ. */
export function formatDateVNPadded(value: string | Date | null | undefined): string {
  const d = parseFrappeDatetime(value)
  if (!d) return '—'
  return d.toLocaleDateString('vi-VN', { timeZone: VN_TZ, day: '2-digit', month: '2-digit', year: 'numeric' })
}

/** Hiển thị ngày giờ dd/mm/yyyy HH:mm (luôn 2 chữ số) theo giờ VN. Trả '—' nếu rỗng/không hợp lệ. */
export function formatDateTimeVNPadded(value: string | Date | null | undefined): string {
  const d = parseFrappeDatetime(value)
  if (!d) return '—'
  return d.toLocaleString('vi-VN', {
    timeZone: VN_TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** Đổi chuỗi "YYYY-MM-DD" thuần (không phải datetime Frappe) sang "DD/MM/YYYY". Trả '' nếu rỗng. */
export function formatDateShortVN(dateStr: string): string {
  if (!dateStr) return ''
  const [y, m, d] = dateStr.split('-')
  return `${d}/${m}/${y}`
}

/** Khoảng ngày mặc định cho bộ lọc báo cáo, kết thúc hôm nay, lùi về theo days/months/years
 * (chỉ truyền 1 trong 3). Trả về { from_date, to_date } dạng "YYYY-MM-DD". */
export function getDefaultDateRange(
  opts: { days?: number; months?: number; years?: number } = { months: 3 }
): { from_date: string; to_date: string } {
  const now = new Date()
  const to = now.toISOString().slice(0, 10)
  const from = new Date(now)
  if (opts.days) from.setDate(from.getDate() - opts.days)
  if (opts.months) from.setMonth(from.getMonth() - opts.months)
  if (opts.years) from.setFullYear(from.getFullYear() - opts.years)
  return { from_date: from.toISOString().slice(0, 10), to_date: to }
}
