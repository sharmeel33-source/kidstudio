import { createBrowserRouter, Navigate } from 'react-router-dom'
import AppShell from './AppShell'
import ProtectedRoute from './ProtectedRoute'
import LoginPage from '@/features/auth/LoginPage'
import DashboardPage from '@/features/dashboard/DashboardPage'
import FabricsPage from '@/features/fabrics/FabricsPage'
import LogosPage from '@/features/logos/LogosPage'
import TechPackPage from '@/features/techpack/TechPackPage'
import WelcomePage from '@/features/dashboard/WelcomePage'
import AboutPage from '@/features/about/AboutPage'

export const router = createBrowserRouter([
  { path: '/welcome', element: <WelcomePage /> },
  { path: '/login',   element: <LoginPage /> },
  {
    element: (
      <ProtectedRoute>
        <AppShell />
      </ProtectedRoute>
    ),
    children: [
      { path: '/',          element: <DashboardPage /> },
      { path: '/fabrics',   element: <FabricsPage /> },
      { path: '/logos',     element: <LogosPage /> },
      {
        path: '/designs',
        // the 3D viewer is large, so it is only downloaded when this page opens
        lazy: async () => ({ Component: (await import('@/features/designs/DesignsPage')).default }),
      },
      { path: '/techpack',  element: <TechPackPage /> },
      { path: '/about',     element: <AboutPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
