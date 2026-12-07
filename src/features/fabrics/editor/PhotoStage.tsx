import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Point } from '../processing/geometry'

export interface StageSize { width: number; height: number }

interface Props {
  image: HTMLCanvasElement
  /** point (fraction of the picture) to magnify while a finger covers it */
  loupe?: Point | null
  onTap?: (p: Point) => void
  /** SVG drawn over the picture, in screen pixels */
  children?: (size: StageSize) => ReactNode
}

const LOUPE = 112
const ZOOM = 3

/**
 * A picture sized to fit the screen exactly (no letterbox bars), so overlay
 * positions always match picture positions.
 */
export default function PhotoStage({ image, loupe, onTap, children }: Props) {
  const outer = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const loupeCanvas = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState<StageSize | null>(null)

  useEffect(() => {
    const element = outer.current
    if (!element) return
    const fit = () => {
      const scale = Math.min(element.clientWidth / image.width, (window.innerHeight * 0.5) / image.height)
      setSize({ width: image.width * scale, height: image.height * scale })
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(element)
    return () => observer.disconnect()
  }, [image])

  useEffect(() => {
    const target = canvas.current
    if (!target || !size) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    target.width = Math.round(size.width * dpr)
    target.height = Math.round(size.height * dpr)
    target.getContext('2d')?.drawImage(image, 0, 0, target.width, target.height)
  }, [image, size])

  useEffect(() => {
    const ctx = loupeCanvas.current?.getContext('2d')
    if (!ctx || !loupe || !size) return
    const span = (LOUPE / ZOOM) * (image.width / size.width)
    ctx.clearRect(0, 0, LOUPE, LOUPE)
    ctx.drawImage(
      image,
      loupe.x * image.width - span / 2, loupe.y * image.height - span / 2, span, span,
      0, 0, LOUPE, LOUPE,
    )
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(LOUPE / 2, LOUPE / 2 - 14); ctx.lineTo(LOUPE / 2, LOUPE / 2 + 14)
    ctx.moveTo(LOUPE / 2 - 14, LOUPE / 2); ctx.lineTo(LOUPE / 2 + 14, LOUPE / 2)
    ctx.stroke()
  }, [image, loupe, size])

  return (
    <div ref={outer} className="w-full flex justify-center select-none">
      {size && (
        <div className="relative" style={{ width: size.width, height: size.height }}>
          <canvas
            ref={canvas}
            className="block rounded-lg"
            style={{ width: size.width, height: size.height }}
            onClick={e => {
              const box = e.currentTarget.getBoundingClientRect()
              onTap?.({ x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height })
            }}
          />
          <svg
            className="absolute inset-0 overflow-visible pointer-events-none"
            width={size.width}
            height={size.height}
          >
            {children?.(size)}
          </svg>
          {loupe && (
            <canvas
              ref={loupeCanvas}
              width={LOUPE}
              height={LOUPE}
              className="absolute top-1 rounded-full border-2 pointer-events-none shadow-lg"
              style={{
                borderColor: 'var(--color-accent)',
                // stay on the side away from the finger
                ...(loupe.x < 0.5 ? { right: 4 } : { left: 4 }),
              }}
            />
          )}
        </div>
      )}
    </div>
  )
}
