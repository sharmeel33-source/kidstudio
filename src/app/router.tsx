import { createBrowserRouter } from 'react-router-dom'
import AppShell from './AppShell'
import DashboardPage from '@/features/dashboard/DashboardPage'
import FabricsPage from '@/features/fabrics/FabricsPage'
import LogosPage from '@/features/logos/LogosPage'
import DesignsPage from '@/features/designs/DesignsPage'
import TechPackPage from '@/features/techpack/TechPackPage'
import WelcomePage from '@/features/dashboard/WelcomePage'

export const router = createBrowserRouter([
  {
    path: '/welcome',
    element: <WelcomePage />,
  },
  {
    element: <AppShell />,
    children: [
      { path: '/', element: <DashboardPage /> },
      { path: '/fabrics', element: <FabricsPage /> },
      { path: '/logos', element: <LogosPage /> },
      { path: '/designs', element: <DesignsPage /> },
      { path: '/techpack', element: <TechPackPage /> },
    ],
  },
])
