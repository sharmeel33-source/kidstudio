import { RefreshCw } from 'lucide-react'
import { useAppUpdate } from './useAppUpdate'

/** "New version available — tap to update": shown only after a new version has been installed. */
export default function UpdatePrompt() {
  const { ready, reload } = useAppUpdate()
  if (!ready) return null
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-50 flex justify-center px-4 md:bottom-4"
    >
      <button
        type="button"
        onClick={reload}
        className="pointer-events-auto flex min-h-[44px] items-center gap-2 rounded-full bg-text px-5 text-sm font-medium text-white shadow-lg"
        style={{ fontFamily: 'var(--font-sans)' }}
      >
        <RefreshCw size={16} />
        New version available — tap to update
      </button>
    </div>
  )
}
