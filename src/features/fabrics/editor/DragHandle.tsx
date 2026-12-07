import { useRef } from 'react'
import type { Point } from '../processing/geometry'
import type { StageSize } from './PhotoStage'

interface Props {
  at: Point // fraction of the picture
  size: StageSize
  label: string
  onMove: (p: Point) => void
  onActive: (active: boolean) => void
}

const clamp = (v: number) => Math.min(1, Math.max(0, v))

/**
 * A 44px touch target. It moves by how far the finger moves (not to where the
 * finger is), so small corrections are easy.
 */
export default function DragHandle({ at, size, label, onMove, onActive }: Props) {
  const start = useRef<{ x: number; y: number; at: Point } | null>(null)

  const end = () => {
    start.current = null
    onActive(false)
  }

  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={label}
      className="pointer-events-auto cursor-grab outline-none"
      style={{ touchAction: 'none' }}
      transform={`translate(${at.x * size.width} ${at.y * size.height})`}
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId)
        start.current = { x: e.clientX, y: e.clientY, at }
        onActive(true)
      }}
      onPointerMove={e => {
        const s = start.current
        if (!s) return
        onMove({
          x: clamp(s.at.x + (e.clientX - s.x) / size.width),
          y: clamp(s.at.y + (e.clientY - s.y) / size.height),
        })
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={e => {
        const step: Record<string, [number, number]> = {
          ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
        }
        const d = step[e.key]
        if (!d) return
        e.preventDefault()
        onMove({ x: clamp(at.x + d[0] / size.width), y: clamp(at.y + d[1] / size.height) })
      }}
    >
      <circle r={22} fill="transparent" />
      <circle r={11} fill="rgba(255,255,255,0.35)" stroke="#fff" strokeWidth={4} />
      <circle r={11} fill="none" stroke="var(--color-accent)" strokeWidth={2} />
    </g>
  )
}
