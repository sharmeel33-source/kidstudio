import { RotateCcw } from 'lucide-react'
import type { PresetName } from './cameraPresets'

interface Props {
  activePreset: PresetName | null
  onPreset: (p: PresetName) => void
  /** smaller buttons, used in full screen */
  compact?: boolean
}

const PRESETS: { key: PresetName; label: string }[] = [
  { key: 'front', label: 'Front' },
  { key: 'back',  label: 'Back'  },
  { key: 'side',  label: 'Side'  },
]

/** Height of the bar plus the gap under it, in px. The 3D view keeps the shirt clear of this strip. */
export const BAR_RESERVE = 72
export const BAR_RESERVE_COMPACT = 62

export default function ViewerOverlay({ activePreset, onPreset, compact = false }: Props) {
  const is360 = activePreset === 'auto'

  return (
    <div className={`absolute left-1/2 -translate-x-1/2 flex items-center rounded-full py-1.5 ${compact ? 'gap-1 px-1.5' : 'gap-1.5 px-2'}`}
      style={{
        bottom: `max(${compact ? '0.625rem' : '1rem'}, env(safe-area-inset-bottom))`,
        backgroundColor: 'rgba(250,247,242,0.88)',
        backdropFilter: 'blur(8px)',
        boxShadow: '0 2px 12px rgba(0,0,0,0.12)',
        fontFamily: 'var(--font-sans)',
      }}>

      {PRESETS.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          onClick={() => onPreset(key)}
          className={`${compact ? 'min-h-[40px] px-3' : 'min-h-[44px] px-3.5'} rounded-full text-xs font-medium transition-colors`}
          style={{
            backgroundColor: activePreset === key ? 'var(--color-accent)' : 'transparent',
            color: activePreset === key ? '#fff' : 'var(--color-text-muted)',
          }}>
          {label}
        </button>
      ))}

      <div className="w-px h-4 mx-0.5 rounded-full" style={{ backgroundColor: 'var(--color-border)' }} />

      <button
        type="button"
        onClick={() => onPreset(is360 ? 'front' : 'auto')}
        className={`flex items-center gap-1.5 ${compact ? 'min-h-[40px] px-3' : 'min-h-[44px] px-3.5'} rounded-full text-xs font-medium transition-colors`}
        style={{
          backgroundColor: is360 ? 'var(--color-accent)' : 'transparent',
          color: is360 ? '#fff' : 'var(--color-text-muted)',
        }}>
        <RotateCcw size={11} />
        360°
      </button>
    </div>
  )
}
