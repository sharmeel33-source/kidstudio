import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

// the public demo is loaded on its own, so it never starts the sign-in or database code
const demo = /^\/demo\/?$/.test(window.location.pathname)
const load = demo ? import('./demo/DemoApp.tsx') : import('./App.tsx')

load.then(({ default: Root }) => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  )
})
