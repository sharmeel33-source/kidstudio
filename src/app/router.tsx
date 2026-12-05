import { createBrowserRouter } from 'react-router-dom'
import WelcomePage from '@/features/dashboard/WelcomePage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <WelcomePage />,
  },
])
