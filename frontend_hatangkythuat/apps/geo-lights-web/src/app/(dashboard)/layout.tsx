import Providers from '@components/Providers'
import FrappeAuthGuard from '@/components/auth/FrappeAuthGuard'
import LayoutWrapper from '@layouts/LayoutWrapper'
import VerticalLayout from '@layouts/VerticalLayout'
import Navigation from '@/components/layout/vertical/Navigation'
import VerticalFooter from '@components/layout/vertical/Footer'
import VerticalMenu from '@/components/layout/vertical/VerticalMenu'
import { UserProvider } from '@/lib/store/UserContext'
import NextAuthSessionProvider from '@/components/auth/NextAuthSessionProvider'
import PageHeader from '@/components/layout/PageHeader'

import { ToastContainer } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css'

export const dynamic = 'force-dynamic'

const Layout = ({ children }: { children: React.ReactNode }) => {
  const direction = 'ltr'
  return (
    <NextAuthSessionProvider>
      <Providers direction={direction}>
        <UserProvider>
          <FrappeAuthGuard>
            <ToastContainer position="top-right" autoClose={3000} />
            <LayoutWrapper
              verticalLayout={
                <VerticalLayout navigation={<Navigation verticalMenu={VerticalMenu} />} footer={<VerticalFooter />}>
                  <PageHeader />
                  {children}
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

