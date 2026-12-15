import { RouterProvider } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AuthProvider } from '@/app/AuthProvider'
import { router } from '@/app/router'
import UpdatePrompt from '@/app/UpdatePrompt'

export default function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
      <UpdatePrompt />
      <Toaster
        position="top-center"
        richColors
        toastOptions={{
          style: { fontFamily: 'var(--font-sans)', borderRadius: '12px' },
        }}
      />
    </AuthProvider>
  )
}
