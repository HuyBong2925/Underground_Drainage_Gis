'use client'

import { useCallback, useRef, useState, useEffect } from 'react'

/**
 * Toggle "mở rộng toàn màn hình" cho 1 khối (bản đồ...) mà KHÔNG che sidebar/topbar
 * của layout chung. Nhờ tính toán tọa độ left và top động dựa trên kích thước thật
 * của sidebar (.ts-vertical-nav-root) và topbar (.ts-vertical-layout-header) tại thời điểm hiển thị,
 * bản đồ sẽ lấp đầy vùng hiển thị nội dung chính của trang mà không che khuất thanh điều hướng.
 */
export function useFullscreenBox<T extends HTMLElement = HTMLDivElement>() {
  const containerRef = useRef<T>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [layoutOffsets, setLayoutOffsets] = useState({ left: 300, top: 64 })

  const updateOffsets = useCallback(() => {
    const sidebarEl = document.querySelector('.ts-vertical-nav-root')
    const headerEl = document.querySelector('.ts-vertical-layout-header')

    let left = 0
    if (sidebarEl) {
      const rect = sidebarEl.getBoundingClientRect()
      // Nếu sidebar đang hiển thị trên màn hình
      if (rect.right > 0 && rect.left >= -50) {
        left = rect.right
      }
    }

    let top = 64
    if (headerEl) {
      const rect = headerEl.getBoundingClientRect()
      if (rect.bottom > 0) {
        top = rect.bottom
      }
    }

    setLayoutOffsets({ left, top })
  }, [])

  const toggleFullscreen = useCallback(() => {
    setIsFullscreen(prev => {
      if (!prev) {
        updateOffsets()
      }
      return !prev
    })
  }, [updateOffsets])

  // Cập nhật vị trí động khi thay đổi kích thước cửa sổ hoặc trạng thái sidebar
  useEffect(() => {
    if (!isFullscreen) return

    updateOffsets()

    window.addEventListener('resize', updateOffsets)

    // Theo dõi thay đổi class/style của sidebar để cập nhật khi mở rộng/thu gọn
    const observer = new MutationObserver(updateOffsets)
    const sidebarEl = document.querySelector('.ts-vertical-nav-root')
    if (sidebarEl) {
      observer.observe(sidebarEl, { attributes: true, attributeFilter: ['class', 'style'] })
    }

    return () => {
      window.removeEventListener('resize', updateOffsets)
      observer.disconnect()
    }
  }, [isFullscreen, updateOffsets])

  const fullscreenSx = isFullscreen
    ? {
        position: 'fixed' as const,
        top: layoutOffsets.top,
        left: layoutOffsets.left,
        right: 0,
        bottom: 0,
        width: `calc(100vw - ${layoutOffsets.left}px) !important`,
        height: `calc(100vh - ${layoutOffsets.top}px) !important`,
        zIndex: 999, // Thấp hơn z-index của header (1000) và sidebar (1001) để không che chúng
      }
    : undefined

  return { containerRef, isFullscreen, toggleFullscreen, fullscreenSx }
}
