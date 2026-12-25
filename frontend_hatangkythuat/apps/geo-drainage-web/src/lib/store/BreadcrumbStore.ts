import { create } from 'zustand'

interface BreadcrumbStore {
  customTitle: string | null
  setCustomTitle: (title: string | null) => void
}

export const useBreadcrumbStore = create<BreadcrumbStore>()((set) => ({
  customTitle: null,
  setCustomTitle: (title) => set({ customTitle: title }),
}))
