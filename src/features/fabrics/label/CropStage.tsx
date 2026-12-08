/** Drag the corners of a box around the part of the photo to read. */
import { useState } from 'react'
import DragHandle from '../editor/DragHandle'
import PhotoStage from '../editor/PhotoStage'
import type { Area } from './label'

const MIN_SIDE = 0.08

const CORNERS = [
  { name: 'Top left', x: 'left', y: 'top' },
  { name: 'Top right', x: 'right', y: 'top' },
  { name: 'Bottom right', x: 'right', y: 'bottom' },
  { name: 'Bottom left', x: 'left', y: 'bottom' },
] as const

interface Props {
  image: HTMLCanvasElement
  area: Area
  onChange: (area: Area) => void
}

export default function CropStage({ image, area, onChange }: Props) {
  const [active, setActive] = useState<number | null>(null)

  const move = (corner: (typeof CORNERS)[number], p: { x: number; y: number }) => onChange({
    ...area,
    [corner.x]: corner.x === 'left' ? Math.min(p.x, area.right - MIN_SIDE) : Math.max(p.x, area.left + MIN_SIDE),
    [corner.y]: corner.y === 'top' ? Math.min(p.y, area.bottom - MIN_SIDE) : Math.max(p.y, area.top + MIN_SIDE),
  })

  const at = (corner: (typeof CORNERS)[number]) => ({ x: area[corner.x], y: area[corner.y] })

  return (
    <PhotoStage image={image} loupe={active === null ? null : at(CORNERS[active])}>
      {size => {
        const x = area.left * size.width
        const y = area.top * size.height
        const right = area.right * size.width
        const bottom = area.bottom * size.height
        return (
          <>
            {/* everything outside the box is dimmed: it is not sent */}
            <path
              fill="rgba(0,0,0,0.55)"
              fillRule="evenodd"
              d={`M0 0H${size.width}V${size.height}H0Z M${x} ${y}H${right}V${bottom}H${x}Z`}
            />
            <rect x={x} y={y} width={right - x} height={bottom - y} fill="none" stroke="var(--color-accent)" strokeWidth={2} />
            {CORNERS.map((corner, i) => (
              <DragHandle
                key={corner.name}
                at={at(corner)}
                size={size}
                label={`${corner.name} corner`}
                onActive={on => setActive(on ? i : null)}
                onMove={p => move(corner, p)}
              />
            ))}
          </>
        )
      }}
    </PhotoStage>
  )
}
