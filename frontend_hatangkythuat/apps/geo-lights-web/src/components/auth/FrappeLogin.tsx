'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { signIn } from 'next-auth/react'
import Image from 'next/image'

export default function FrappeLogin() {
  const router = useRouter()
  const [usr, setUsr] = useState('')
  const [pwd, setPwd] = useState('')
  const [loading, setLoading] = useState(false)
  const [keycloakLoading, setKeycloakLoading] = useState(false)
  const [error, setError] = useState('')

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''
      const res = await fetch(`${basePath}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usr, pwd }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.message || 'Đăng nhập thất bại')
        return
      }

      router.push('/')
      router.refresh()
    } catch {
      setError('Lỗi kết nối. Vui lòng thử lại.')
    } finally {
      setLoading(false)
    }
  }

  async function onKeycloakLogin() {
    setKeycloakLoading(true)
    setError('')
    try {
      await signIn('keycloak', { callbackUrl: '/' })
    } catch {
      setError('Không thể kết nối Keycloak. Vui lòng thử lại.')
      setKeycloakLoading(false)
    }
  }

  const isKeycloakEnabled = process.env.NEXT_PUBLIC_KEYCLOAK_ENABLED === 'true'
  const logoUrl = process.env.NEXT_PUBLIC_LOGO_URL || '/images/logohuongtra.png'

  return (
    <div className='flex h-screen bg-gradient-to-br from-amber-50 to-amber-100'>
      {/* Left Side - Branding Panel */}
      <div className='hidden lg:flex lg:w-1/2 bg-gradient-to-br from-amber-700 to-amber-900 text-white flex-col justify-between p-12 relative overflow-hidden'>
        <div className='absolute top-0 right-0 w-96 h-96 bg-white opacity-5 rounded-full -mr-40 -mt-40'></div>
        <div className='absolute bottom-0 left-0 w-72 h-72 bg-white opacity-5 rounded-full -ml-32 -mb-32'></div>

        <div className='relative z-10'>
          <div className='flex items-center gap-3 mb-16'>
            <div className='w-12 h-12 bg-white bg-opacity-20 rounded-lg flex items-center justify-center backdrop-blur-sm'>
              <span className='text-2xl'>💡</span>
            </div>
            <div>
              <h2 className='text-lg font-bold'>Quản lý Đèn Đường</h2>
              <p className='text-sm text-amber-200'>Hương Trà Đô thị</p>
            </div>
          </div>

          <div>
            <h1 className='text-5xl font-bold mb-6 leading-tight'>Quản lý toàn diện hệ thống chiếu sáng đô thị</h1>
            <p className='text-amber-100 text-lg leading-relaxed'>
              Nền tảng tích hợp cho phép theo dõi, vận hành và bảo trì hệ thống đèn đường với hiệu quả cao nhất.
            </p>
          </div>
        </div>

        <div className='relative z-10 flex gap-4'>
          <div className='flex-1 bg-white bg-opacity-10 backdrop-blur-md rounded-lg p-4 border border-white border-opacity-20'>
            <p className='text-2xl font-bold'>📍</p>
            <p className='text-sm font-medium mt-2'>Bản đồ số</p>
          </div>
          <div className='flex-1 bg-white bg-opacity-10 backdrop-blur-md rounded-lg p-4 border border-white border-opacity-20'>
            <p className='text-2xl font-bold'>🔧</p>
            <p className='text-sm font-medium mt-2'>Theo dõi sự cố</p>
          </div>
          <div className='flex-1 bg-white bg-opacity-10 backdrop-blur-md rounded-lg p-4 border border-white border-opacity-20'>
            <p className='text-2xl font-bold'>📊</p>
            <p className='text-sm font-medium mt-2'>Báo cáo thống kê</p>
          </div>
        </div>
      </div>

      {/* Right Side - Login Form */}
      <div className='w-full lg:w-1/2 flex flex-col justify-center items-center px-6 sm:px-8 py-12'>
        <div className='w-full max-w-md'>
          <div className='text-center mb-12'>
            <div className='flex justify-center mb-6'>
              <div className='w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center shadow-lg'>
                <Image
                  src={logoUrl}
                  alt='Logo'
                  width={60}
                  height={60}
                  className='w-14 h-14 object-cover'
                  onError={(e) => {
                    const img = e.target as HTMLImageElement
                    img.style.display = 'none'
                  }}
                />
              </div>
            </div>
            <h1 className='text-3xl font-bold text-gray-900'>Hương Trà</h1>
            <p className='text-gray-600 text-sm mt-2'>Hệ thống quản lý đèn đường đô thị</p>
          </div>

          <div className='bg-white rounded-2xl shadow-2xl border border-gray-100 p-8'>
            <div className='mb-8'>
              <h2 className='text-2xl font-bold text-gray-900 mb-2'>Đăng nhập</h2>
              <p className='text-gray-600 text-sm'>Nhập thông tin tài khoản để tiếp tục</p>
            </div>

            {isKeycloakEnabled && (
              <>
                <button
                  type='button'
                  onClick={onKeycloakLogin}
                  disabled={keycloakLoading || loading}
                  className='w-full flex items-center justify-center gap-2 bg-gradient-to-r from-amber-700 to-amber-600 hover:from-amber-800 hover:to-amber-700 disabled:from-amber-400 disabled:to-amber-400 text-white font-semibold rounded-lg py-2.5 text-sm transition-all duration-200 mb-5 shadow-md hover:shadow-lg'
                >
                  <svg width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.5'>
                    <rect x='3' y='11' width='18' height='11' rx='2' ry='2' />
                    <path d='M7 11V7a5 5 0 0 1 10 0v4' />
                  </svg>
                  {keycloakLoading ? 'Đang chuyển hướng...' : 'Đăng nhập bằng SSO'}
                </button>

                <div className='flex items-center gap-3 mb-6'>
                  <div className='flex-1 h-px bg-gray-200' />
                  <span className='text-xs text-gray-400 font-medium'>hoặc</span>
                  <div className='flex-1 h-px bg-gray-200' />
                </div>
              </>
            )}

            <form onSubmit={onSubmit} className='flex flex-col gap-4'>
              <div>
                <label className='block text-sm font-semibold text-gray-700 mb-2'>
                  Tên đăng nhập / Email
                </label>
                <input
                  type='text'
                  value={usr}
                  onChange={e => setUsr(e.target.value)}
                  required
                  disabled={loading}
                  placeholder='Nhập tài khoản'
                  className='w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent disabled:bg-gray-50 transition-all'
                />
              </div>

              <div>
                <label className='block text-sm font-semibold text-gray-700 mb-2'>Mật khẩu</label>
                <input
                  type='password'
                  value={pwd}
                  onChange={e => setPwd(e.target.value)}
                  required
                  disabled={loading}
                  placeholder='Nhập mật khẩu'
                  className='w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent disabled:bg-gray-50 transition-all'
                />
              </div>

              {error && (
                <div className='bg-red-50 border border-red-200 rounded-lg px-4 py-3 flex items-start gap-3'>
                  <svg width='18' height='18' viewBox='0 0 24 24' fill='currentColor' className='text-red-500 flex-shrink-0 mt-0.5'>
                    <circle cx='12' cy='12' r='10' />
                    <text x='50%' y='50%' textAnchor='middle' fill='white' fontSize='14' fontWeight='bold' dy='.3em'>!</text>
                  </svg>
                  <span className='text-red-700 text-sm'>{error}</span>
                </div>
              )}

              <button
                type='submit'
                disabled={loading}
                className='w-full bg-gradient-to-r from-amber-700 to-amber-600 hover:from-amber-800 hover:to-amber-700 disabled:from-amber-400 disabled:to-amber-400 text-white font-semibold rounded-lg py-2.5 text-sm transition-all duration-200 flex items-center justify-center gap-2 shadow-md hover:shadow-lg disabled:shadow-none'
              >
                {loading ? (
                  <>
                    <svg className='animate-spin h-4 w-4' fill='none' viewBox='0 0 24 24'>
                      <circle className='opacity-25' cx='12' cy='12' r='10' stroke='currentColor' strokeWidth='4'></circle>
                      <path className='opacity-75' fill='currentColor' d='M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z'></path>
                    </svg>
                    Đang đăng nhập...
                  </>
                ) : (
                  'Đăng nhập'
                )}
              </button>
            </form>

            <div className='mt-8 pt-6 border-t border-gray-200 text-center text-xs text-gray-500'>
              <p>
                Cần hỗ trợ? <button type='button' className='text-amber-700 hover:text-amber-800 font-semibold transition'>Liên hệ quản trị</button>
              </p>
            </div>
          </div>
        </div>

        <div className='lg:hidden w-full max-w-md mt-8 bg-amber-50 rounded-lg p-4 text-center text-sm text-amber-900 border border-amber-200'>
          <p className='font-medium'>💡 Hệ thống quản lý đèn đường đô thị Hương Trà</p>
        </div>
      </div>
    </div>
  )
}
