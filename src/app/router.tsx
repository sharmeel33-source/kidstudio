import { createBrowserRouter, Navigate } from 'react-router-dom'
import AppShell from './AppShell'
import ProtectedRoute from './ProtectedRoute'
import LoginPage from '@/features/auth/LoginPage'
import DashboardPage from '@/features/dashboard/DashboardPage'
import FabricsPage from '@/features/fabrics/FabricsPage'
import LogosPage from '@/features/logos/LogosPage'
import StandardsPage from '@/features/logos/standards/StandardsPage'
import DesignsPage from '@/features/designs/DesignsPage'
import TechPackPage from '@/features/techpack/TechPackPage'
import MarketingPage from '@/features/marketing/MarketingPage'
import WelcomePage from '@/features/dashboard/WelcomePage'
import AboutPage from '@/features/about/AboutPage'
import SettingsPage from '@/features/settings/SettingsPage'
import SizeChartsPage from '@/features/sizing/SizeChartsPage'
import SizeChartPage from '@/features/sizing/SizeChartPage'
import AccountProvider from '@/features/account/AccountProvider'
import ApprovalGate from '@/features/account/ApprovalGate'
import AdminPage from '@/features/account/AdminPage'

export const router = createBrowserRouter([
  { path: '/welcome', element: <WelcomePage /> },
  { path: '/login',   element: <LoginPage /> },
  {
    element: (
      <ProtectedRoute>
        <AccountProvider>
          <ApprovalGate>
            <AppShell />
          </ApprovalGate>
        </AccountProvider>
      </ProtectedRoute>
    ),
    children: [
      { path: '/',          element: <DashboardPage /> },
      { path: '/fabrics',   element: <FabricsPage /> },
      { path: '/logos',     element: <LogosPage /> },
      { path: '/designs',   element: <DesignsPage /> },
      {
        path: '/designs/:id', // "new" or a saved design
        // the 3D viewer is large, so it is only downloaded when this page opens
        lazy: async () => ({ Component: (await import('@/features/designs/StudioPage')).default }),
      },
      { path: '/sizes',     element: <SizeChartsPage /> },
      { path: '/sizes/:chartId', element: <SizeChartPage /> },
      { path: '/standards', element: <StandardsPage /> },
      { path: '/techpack',  element: <TechPackPage /> },
      { path: '/marketing', element: <MarketingPage /> },
      { path: '/about',     element: <AboutPage /> },
      { path: '/settings',  element: <SettingsPage /> },
      { path: '/admin',     element: <AdminPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
