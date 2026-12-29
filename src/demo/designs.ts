/**
 * Made-up designs for the public demo. The cloth and logos are drawn here in code:
 * nothing comes from the database, the client or an AI service.
 */
import type { LogoArt } from '@/features/logos/logoArt'
import { DEFAULT_TRIMS, type Trims } from '@/features/garments/boys-shirt/trims'
import type { ShirtSelection } from '@/features/garments/boys-shirt/config'
import type { FabricWithUrl } from '@/types/database'

const SIZE = 512

function draw(paint: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  paint(canvas.getContext('2d')!)
  return canvas
}

const gingham = (colour: string) => (ctx: CanvasRenderingContext2D) => {
  ctx.fillStyle = '#f7f5ef'
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.fillStyle = colour
  ctx.globalAlpha = 0.45
  for (let i = 0; i < SIZE; i += 128) {
    ctx.fillRect(i, 0, 64, SIZE)
    ctx.fillRect(0, i, SIZE, 64)
  }
}

const stripes = (ctx: CanvasRenderingContext2D) => {
  ctx.fillStyle = '#f2ead8'
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.fillStyle = '#3f7a5a'
  for (let x = 0; x < SIZE; x += 128) ctx.fillRect(x, 0, 48, SIZE)
  ctx.fillStyle = '#d98b3a'
  for (let x = 80; x < SIZE; x += 128) ctx.fillRect(x, 0, 12, SIZE)
}

const chambray = (ctx: CanvasRenderingContext2D) => {
  ctx.fillStyle = '#7f9bb8'
  ctx.fillRect(0, 0, SIZE, SIZE)
  for (let y = 0; y < SIZE; y += 6) {
    for (let x = (y / 6) % 2 ? 3 : 0; x < SIZE; x += 6) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)'
      ctx.fillRect(x, y, 3, 3)
    }
  }
}

function disc(background: string, ink: string, shape: (ctx: CanvasRenderingContext2D) => void): LogoArt {
  const canvas = draw(ctx => {
    ctx.fillStyle = background
    ctx.beginPath()
    ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = ink
    ctx.beginPath()
    shape(ctx)
    ctx.fill()
  })
  return { canvas, aspect: 1, reach: 0.5, opaque: false }
}

const star = (ctx: CanvasRenderingContext2D) => {
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 90 : 205
    const a = (i * Math.PI) / 5 - Math.PI / 2
    ctx.lineTo(SIZE / 2 + r * Math.cos(a), SIZE / 2 + r * Math.sin(a))
  }
}

const boat = (ctx: CanvasRenderingContext2D) => {
  ctx.moveTo(90, 300); ctx.lineTo(422, 300); ctx.lineTo(350, 390); ctx.lineTo(162, 390); ctx.closePath()
  ctx.moveTo(266, 90); ctx.lineTo(390, 272); ctx.lineTo(266, 272); ctx.closePath()
  ctx.moveTo(240, 140); ctx.lineTo(240, 272); ctx.lineTo(130, 272); ctx.closePath()
}

const sun = (ctx: CanvasRenderingContext2D) => {
  ctx.arc(SIZE / 2, SIZE / 2, 100, 0, Math.PI * 2)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    const at = (r: number, turn: number) => [SIZE / 2 + r * Math.cos(a + turn), SIZE / 2 + r * Math.sin(a + turn)] as const
    ctx.moveTo(...at(130, -0.17)); ctx.lineTo(...at(215, 0)); ctx.lineTo(...at(130, 0.17))
  }
}

export interface DemoDesign {
  id: string
  name: string
  note: string
  cloth: (ctx: CanvasRenderingContext2D) => void
  /** how much cloth the drawn square covers */
  tileCm: number
  logo: () => LogoArt
  position: 'left_chest' | 'right_chest' | 'centre_chest' | 'back_yoke'
  shirt: ShirtSelection
  trims: Trims
}

export const DEMO_DESIGNS: DemoDesign[] = [
  {
    id: 'harbour', name: 'Harbour Check', note: 'Navy gingham · long sleeves · paper boat',
    cloth: gingham('#22406b'), tileCm: 4, logo: () => disc('#ffffff', '#22406b', boat), position: 'left_chest',
    shirt: { sleeve: 'full', collar: 'regular' }, trims: DEFAULT_TRIMS,
  },
  {
    id: 'orchard', name: 'Orchard Stripe', note: 'Green stripe · half sleeves · mandarin collar',
    cloth: stripes, tileCm: 5, logo: () => disc('#d98b3a', '#fff7e8', sun), position: 'right_chest',
    shirt: { sleeve: 'half', collar: 'mandarin' }, trims: DEFAULT_TRIMS,
  },
  {
    id: 'skylark', name: 'Skylark Chambray', note: 'Blue chambray · two flap pockets · star',
    cloth: chambray, tileCm: 3, logo: () => disc('#f4c84a', '#3a4a63', star), position: 'left_chest',
    shirt: { sleeve: 'threequarter', collar: 'regular' },
    trims: { ...DEFAULT_TRIMS, pockets: 2, pocketStyle: 'flap', flapButton: true },
  },
]

export function demoFabric(design: DemoDesign): FabricWithUrl {
  return {
    id: design.id, user_id: 'demo', name: design.name, storage_path: '', imageUrl: draw(design.cloth).toDataURL('image/png'),
    repeat_width_cm: null, repeat_height_cm: null, original_path: null, edit_settings: null, is_plain: false,
    repeats_x: null, repeats_y: null, crop_width_cm: design.tileCm, crop_height_cm: design.tileCm, label_path: null,
    sort_ref_no: null, fabric_width: null, gsm: null, yarn_count: null, composition: null, supplier: null,
    pattern_description: null, created_at: '', updated_at: '',
  }
}
