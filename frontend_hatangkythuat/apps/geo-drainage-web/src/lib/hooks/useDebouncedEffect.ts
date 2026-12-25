import { useEffect } from 'react'

/**
 * Chạy `effect` sau `delay`ms kể từ lần đổi dependency cuối cùng — hủy timer cũ nếu deps
 * đổi tiếp trước khi kịp chạy. Thay cho pattern `useRef<NodeJS.Timeout>` + setTimeout/clearTimeout
 * thủ công đang bị lặp lại ở nhiều trang báo cáo.
 */
export function useDebouncedEffect(effect: () => void, deps: React.DependencyList, delay = 500) {
  useEffect(() => {
    const timer = setTimeout(effect, delay)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
