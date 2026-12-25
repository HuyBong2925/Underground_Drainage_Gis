import type { Metadata } from 'next'

import 'react-perfect-scrollbar/dist/css/styles.css'
import '@/app/globals.css'
import '@assets/iconify-icons/generated-icons.css'

export const metadata: Metadata = {
  title: 'Hệ thống Cấp điện & Chiếu sáng',
  description: 'Quản lý hạ tầng cấp điện và chiếu sáng đô thị — đường dây, cáp điện, trạm biến áp, chiếu sáng công cộng',
  icons: {
    icon: '/images/logohuongtra.png',
    apple: '/images/logohuongtra.png',
    shortcut: '/images/logohuongtra.png',
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html id='__next' dir='ltr'>
      <body className='flex is-full min-bs-full flex-auto flex-col'>{children}</body>
    </html>
  )
}
