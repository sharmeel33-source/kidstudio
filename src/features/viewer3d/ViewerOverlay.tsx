import { RotateCcw } from 'lucide-react'
import type { PresetName } from './cameraPresets'

interface Props {
  activePreset: PresetName | null
  onPreset: (p: PresetName) => void
}

const PRESETS: { key: PresetName; label: string }[] = [
  { key: 'front', label: 'Front' },
  { key: 'back',  label: 'Back'  },
  { key: 'side',  label: 'Side'  },
]

export default function ViewerOverlay({ activePreset, onPreset }: Props) {
  const is360 = activePreset === 'auto'

  return (
    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2 py-1.5 rounded-full"
      style={{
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
          className="min-h-[44px] px-3.5 rounded-full text-xs font-medium transition-colors"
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
        className="flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-full text-xs font-medium transition-colors"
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
