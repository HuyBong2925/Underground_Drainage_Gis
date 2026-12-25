import type { Metadata } from 'next'

import 'react-perfect-scrollbar/dist/css/styles.css'
import '@/app/globals.css'
import '@assets/iconify-icons/generated-icons.css'

const FRAPPE_URL = process.env.FRAPPE_URL || process.env.NEXT_PUBLIC_BACKEND_URL!

const FALLBACK_TITLE = 'Hạ tầng kỹ thuật | Quản lý hạ tầng ngầm'
const FALLBACK_DESCRIPTION = 'Hệ thống quản lý thoát nước đô thị'
const FALLBACK_LOGO = '/images/logohuongtra.png'

export async function generateMetadata(): Promise<Metadata> {
  let title = FALLBACK_TITLE
  let description = FALLBACK_DESCRIPTION
  let icon = FALLBACK_LOGO

  try {
    const res = await fetch(
      `${FRAPPE_URL}/api/method/appgeo.underground_infrastructure.api.settings.get_settings`,
      { headers: { Accept: 'application/json' }, cache: 'no-store' }
    )
    if (res.ok) {
      const data = await res.json()
      const settings = data?.message || {}
      title = settings.site_title || settings.system_name || FALLBACK_TITLE
      description = settings.system_description || FALLBACK_DESCRIPTION
      icon = settings.logo || FALLBACK_LOGO
    }
  } catch (err) {
    console.error('[layout] generateMetadata fetch error:', err)
  }

  return {
    title,
    description,
    icons: {
      icon,
      apple: icon,
      shortcut: icon,
    },
  }
}

export default function RootLayout({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <html id='__next' dir='ltr'>
      <body className='flex is-full min-bs-full flex-auto flex-col'>{children}</body>
    </html>
  )
}
