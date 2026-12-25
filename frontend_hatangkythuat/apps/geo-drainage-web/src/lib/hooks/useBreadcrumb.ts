import { useEffect } from 'react'
import { useBreadcrumbStore } from '../store/BreadcrumbStore'

export function useBreadcrumb(title: string | null | undefined) {
  const setCustomTitle = useBreadcrumbStore((state) => state.setCustomTitle)

  useEffect(() => {
    if (title) {
      setCustomTitle(title)
    }
    
    return () => {
      setCustomTitle(null)
    }
  }, [title, setCustomTitle])
}
