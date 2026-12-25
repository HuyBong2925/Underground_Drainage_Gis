import type { Metadata } from 'next'

import 'react-perfect-scrollbar/dist/css/styles.css'
import '@/app/globals.css'
import '@assets/iconify-icons/generated-icons.css'

export const metadata: Metadata = {
  title: 'Hương Trà — Hệ thống quản lý cây xanh',
  description: 'Hệ thống quản lý cây xanh & đất đai thành phố Hương Trà',
  icons: {
    icon: [
      {
        url: process.env.NEXT_PUBLIC_FAVICON_URL || 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y="75" font-size="75">🌳</text></svg>',
        type: 'image/x-icon',
      },
    ],
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html id='__next' dir='ltr'>
      <body className='flex is-full min-bs-full flex-auto flex-col'>{children}</body>
    </html>
  )
}
