import Providers from '@components/Providers'
import BlankLayout from '@layouts/BlankLayout'
import NextAuthSessionProvider from '@/components/auth/NextAuthSessionProvider'

const Layout = ({ children }: { children: React.ReactNode }): React.JSX.Element => {
  const direction = 'ltr'
  return (
    <NextAuthSessionProvider>
      <Providers direction={direction}>
        <BlankLayout>{children}</BlankLayout>
      </Providers>
    </NextAuthSessionProvider>
  )
}

export default Layout

