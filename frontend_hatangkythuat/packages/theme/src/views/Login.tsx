'use client'

// React Imports
import { useEffect, useState } from 'react'

// Next Imports
import { useRouter } from 'next/navigation'

// MUI Imports
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Box from '@mui/material/Box'

// Type Imports
import type { Mode } from '@core/types'

// Component Imports
import Logo from '@components/layout/shared/Logo'
import Illustrations from '@components/Illustrations'

// Keycloak Imports
import { initKeycloak, login } from '@lib/keycloak'

// Hook Imports
import { useImageVariant } from '@core/hooks/useImageVariant'

const Login = ({ mode }: { mode: Mode }) => {
  // States
  const [loading, setLoading] = useState(true)

  // Vars
  const darkImg = '/images/pages/auth-v1-mask-dark.png'
  const lightImg = '/images/pages/auth-v1-mask-light.png'

  // Hooks
  const router = useRouter()
  const authBackground = useImageVariant(mode, lightImg, darkImg)

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const authenticated = await initKeycloak()

        if (authenticated) {
          // Already logged in → redirect to home
          router.replace('/')
        } else {
          // Not logged in → show login button
          setLoading(false)
        }
      } catch (error) {
        console.error('Keycloak init error:', error)
        setLoading(false)
      }
    }

    checkAuth()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (loading) {
    return (
      <Box className='flex justify-center items-center min-bs-[100dvh]'>
        <CircularProgress />
      </Box>
    )
  }

  return (
    <div className='flex flex-col justify-center items-center min-bs-[100dvh] relative p-6'>
      <Card className='flex flex-col sm:is-[450px]'>
        <CardContent className='p-6 sm:!p-12'>
          <div className='flex justify-center items-center mbe-6'>
            <Logo />
          </div>
          <div className='flex flex-col gap-5'>
            <div className='text-center'>
              <Typography variant='h4'>Xin chào! 👋🏻</Typography>
              <Typography className='mbs-1'>Vui lòng đăng nhập để tiếp tục</Typography>
            </div>
            <Button fullWidth variant='contained' size='large' onClick={login}>
              Đăng nhập với SSO
            </Button>
          </div>
        </CardContent>
      </Card>
      <Illustrations maskImg={{ src: authBackground }} />
    </div>
  )
}

export default Login
