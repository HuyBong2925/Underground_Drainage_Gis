import Providers from '@components/Providers'
import FrappeAuthGuard from '@/components/auth/FrappeAuthGuard'
import RouteGuard from '@/components/auth/RouteGuard'
import LayoutWrapper from '@layouts/LayoutWrapper'
import VerticalLayout from '@layouts/VerticalLayout'
import Navigation from '@/components/layout/vertical/Navigation'
import Navbar from '@/components/layout/vertical/Navbar'
import VerticalFooter from '@components/layout/vertical/Footer'
import VerticalMenu from '@/components/layout/vertical/VerticalMenu'
import { UserProvider } from '@/lib/store/UserContext'
import NextAuthSessionProvider from '@/components/auth/NextAuthSessionProvider'

import { ToastContainer } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css'

export const dynamic = 'force-dynamic'

const Layout = ({ children }: { children: React.ReactNode }): React.JSX.Element => {
  const direction = 'ltr'
  return (
    <NextAuthSessionProvider>
      <Providers direction={direction}>
        <UserProvider>
          <ToastContainer position="top-right" autoClose={3000} />
          <FrappeAuthGuard>
            <LayoutWrapper
              verticalLayout={
                <VerticalLayout navigation={<Navigation verticalMenu={VerticalMenu} />} navbar={<Navbar />} footer={<VerticalFooter />}>
                  <RouteGuard>{children}</RouteGuard>
                </VerticalLayout>
              }
            />
          </FrappeAuthGuard>
        </UserProvider>
      </Providers>
    </NextAuthSessionProvider>
  )
}

export default Layout

