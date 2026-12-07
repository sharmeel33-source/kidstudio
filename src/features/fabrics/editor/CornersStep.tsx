import { useState } from 'react'
import { applyMatrix, homography, isUsableQuad, type Quad } from '../processing/geometry'
import PhotoStage from './PhotoStage'
import DragHandle from './DragHandle'
import { Hint, StepButtons } from './controls'

interface Props {
  image: HTMLCanvasElement
  corners: Quad // fractions of the photo
  onChange: (corners: Quad) => void
  onBack: () => void
  onNext: () => void
}

const UNIT: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]
const NAMES = ['Top left', 'Top right', 'Bottom right', 'Bottom left']

export default function CornersStep({ image, corners, onChange, onBack, onNext }: Props) {
  const [active, setActive] = useState<number | null>(null)
  const usable = isUsableQuad(corners)

  return (
    <>
      <Hint>
        Drag the 4 corners onto the fabric so each side runs along a stripe or thread line.
        Leave out labels and the background.
      </Hint>
      <PhotoStage image={image} loupe={active === null ? null : corners[active]}>
        {size => {
          const px = (p: { x: number; y: number }) => `${p.x * size.width},${p.y * size.height}`
          const guides = usable ? homography(UNIT, corners) : null
          return (
            <>
              {guides && [0.2, 0.4, 0.6, 0.8].flatMap(t => [
                [{ x: t, y: 0 }, { x: t, y: 1 }],
                [{ x: 0, y: t }, { x: 1, y: t }],
              ]).map((line, i) => (
                <polyline key={i} fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth={1}
                  points={line.map(p => px(applyMatrix(guides, p))).join(' ')} />
              ))}
              <polygon points={corners.map(px).join(' ')} fill="none"
                stroke={usable ? 'var(--color-accent)' : 'var(--color-danger)'} strokeWidth={2} />
              {corners.map((corner, i) => (
                <DragHandle key={i} at={corner} size={size} label={`${NAMES[i]} corner`}
                  onActive={on => setActive(on ? i : null)}
                  onMove={p => onChange(corners.map((c, j) => (j === i ? p : c)) as Quad)} />
              ))}
            </>
          )
        }}
      </PhotoStage>
      {!usable && <Hint>The corners cross over each other. Move them back into a box shape.</Hint>}
      <StepButtons onBack={onBack} onNext={onNext} nextLabel="Straighten" disabled={!usable} />
    </>
  )
}
