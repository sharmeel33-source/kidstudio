/**
 * Makes new deploys reach phones. The service worker already takes over by itself (skipWaiting +
 * clientsClaim in vite.config.ts), but the page on screen keeps running the OLD code until it is
 * reloaded. So: look for a new version whenever the app opens, comes back to the foreground or
 * regains the network (and every 30 minutes while open), and tell the user when one has arrived.
 * Reloading is the user's choice, so unsaved work is never lost by surprise.
 */
import { useEffect, useState } from 'react'

const CHECK_EVERY_MS = 30 * 60 * 1000

export function useAppUpdate() {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return

    // a first-ever install also changes the controller; only a CHANGE of an existing one is an update
    const hadController = !!navigator.serviceWorker.controller
    const onControllerChange = () => { if (hadController) setReady(true) }
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)

    const check = () => {
      navigator.serviceWorker.getRegistration().then(registration => registration?.update()).catch(() => {})
    }
    const onVisible = () => { if (document.visibilityState === 'visible') check() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', check)
    window.addEventListener('online', check)
    check()
    const timer = window.setInterval(check, CHECK_EVERY_MS)

    // After an update the old page may ask for a file that no longer exists: reload once to recover.
    const onPreloadError = () => {
      const last = Number(sessionStorage.getItem('kidstudio.preload-reload') ?? 0)
      if (Date.now() - last < 10_000) return // never loop
      sessionStorage.setItem('kidstudio.preload-reload', String(Date.now()))
      window.location.reload()
    }
    window.addEventListener('vite:preloadError', onPreloadError)

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', check)
      window.removeEventListener('online', check)
      window.removeEventListener('vite:preloadError', onPreloadError)
      window.clearInterval(timer)
    }
  }, [])

  return { ready, reload: () => window.location.reload() }
}
