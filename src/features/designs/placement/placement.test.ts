/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EXAMPLE_POCKET, POCKET_LIMITS } from '@/features/garments/boys-shirt/pocket'
import { DEFAULT_TRIMS } from '@/features/garments/boys-shirt/trims'
import { abovePocket, buildShirtFrames, POSITIONS, startingPlace, withPockets, type Position } from '@/features/garments/boys-shirt/placement'
import { locate, surfaceAt, type MeshData } from '@/features/garments/surface'
import { DEFAULT_REFERENCES, fit, insideBox, logoUvMatrix, offsets, type Box } from './measure'

/** Reads the real shirt model, so the tests check the file the app ships. */
function loadModel(): Record<string, MeshData> {
  const file = readFileSync('public/models/boys-shirt.glb')
  const jsonLength = file.readUInt32LE(12)
  const json = JSON.parse(file.subarray(20, 20 + jsonLength).toString())
  const bin = file.subarray(20 + jsonLength + 8)
  const read = (index: number): number[] => {
    const accessor = json.accessors[index]
    const view = json.bufferViews[accessor.bufferView]
    const parts = ({ SCALAR: 1, VEC2: 2, VEC3: 3 } as Record<string, number>)[accessor.type]
    const size = accessor.componentType === 5123 ? 2 : 4
    const stride = view.byteStride ?? parts * size
    const offset = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0)
    const out: number[] = []
    for (let i = 0; i < accessor.count; i++) {
      for (let c = 0; c < parts; c++) {
        const at = offset + i * stride + c * size
        out.push(accessor.componentType === 5126 ? bin.readFloatLE(at)
          : size === 2 ? bin.readUInt16LE(at) : bin.readUInt32LE(at))
      }
    }
    return out
  }
  const meshes: Record<string, MeshData> = {}
  for (const node of json.nodes) {
    if (node.mesh === undefined) continue
    const { attributes, indices } = json.meshes[node.mesh].primitives[0]
    meshes[node.name] = {
      positions: read(attributes.POSITION),
      normals: read(attributes.NORMAL),
      uvs: read(attributes.TEXCOORD_0),
      indices: read(indices),
    }
  }
  return meshes
}

const model = loadModel()
const frames = buildShirtFrames(model, 'full')

const boxAt = (position: Exclude<Position, 'custom'>, aspect = 1): { box: Box; area: keyof typeof frames } => {
  const place = startingPlace(position, frames)
  return {
    area: place.area,
    box: {
      x_mm: place.x, y_mm: place.y, width_mm: place.sizeMm,
      height_mm: place.sizeMm / aspect, rotation_deg: 0,
    },
  }
}

describe('starting positions on the real model', () => {
  const presets = POSITIONS.filter((p): p is Exclude<Position, 'custom'> => p !== 'custom')

  it.each(presets)('%s is fully on the cloth', position => {
    for (const sleeve of ['full', 'threequarter', 'half'] as const) {
      const sleeveFrames = buildShirtFrames(model, sleeve)
      const { box, area } = boxAt(position)
      expect(fit(sleeveFrames[area], box).offPanel).toBe(false)
    }
  })

  it('faces the right way', () => {
    const facing = (position: Exclude<Position, 'custom'>) => {
      const { box, area } = boxAt(position)
      const piece = frames[area].pieces.find(p => locate(p, box.x_mm, box.y_mm))!
      return surfaceAt(piece, box.x_mm, box.y_mm)
    }
    expect(facing('left_chest').normal[2]).toBeGreaterThan(0.5)
    expect(facing('left_chest').position[0]).toBeGreaterThan(0.05) // wearer's left is +x
    expect(facing('right_chest').position[0]).toBeLessThan(-0.05)
    expect(Math.abs(facing('centre_chest').position[0])).toBeLessThan(0.025)
    expect(facing('back_yoke').normal[2]).toBeLessThan(-0.5)
    expect(facing('left_sleeve').normal[0]).toBeGreaterThan(0.3)
    expect(facing('right_sleeve').normal[0]).toBeLessThan(-0.3)
  })

  it('warns about the placket only for the centre chest', () => {
    const { box } = boxAt('centre_chest')
    expect(fit(frames.front, box).crossesPlacket).toBe(true)
    expect(fit(frames.front, boxAt('left_chest').box).crossesPlacket).toBe(false)
  })
})

describe('distances', () => {
  it('measures from the high point of shoulder to the top edge, and from centre front to the middle', () => {
    const { box } = boxAt('left_chest')
    const result = offsets(frames.front, box, DEFAULT_REFERENCES)
    // centre is 200 mm down and the logo is 80 mm tall
    expect(result.downCm).toBeCloseTo(16, 1)
    expect(result.acrossCm).toBeCloseTo(10, 1)
    expect(result.acrossSide).toBe("wearer's left")
  })

  it('names the wearer’s side correctly from behind', () => {
    const box = { ...boxAt('back_yoke').box, x_mm: 50 }
    expect(offsets(frames.back, box, DEFAULT_REFERENCES).acrossSide).toBe("wearer's right")
  })

  it('can use the neck seam and the side edge instead', () => {
    const { box } = boxAt('left_chest')
    const result = offsets(frames.front, box, { down: 'neck_seam', across: 'side_edge' })
    expect(result.downCm).toBeLessThan(16)
    expect(result.acrossCm).toBeGreaterThan(3)
    expect(result.acrossCm).toBeLessThan(25)
  })

  it('carries on down the back across the yoke seam', () => {
    const box = { ...boxAt('back_yoke').box, y_mm: boxAt('back_yoke').box.y_mm + 55 }
    expect(fit(frames.back, box)).toMatchObject({ crossesYokeSeam: true, offPanel: false })
  })

  it('warns when a logo runs below a half sleeve', () => {
    const half = buildShirtFrames(model, 'half')
    const box = { ...boxAt('left_sleeve').box, y_mm: half.sleeve_left.highPointY(0) + 270 }
    expect(fit(half.sleeve_left, box).offPanel).toBe(true)
    expect(fit(frames.sleeve_left, box).offPanel).toBe(false)
  })
})

describe('logo mapping', () => {
  const box: Box = { x_mm: 100, y_mm: 50, width_mm: 80, height_mm: 40, rotation_deg: 0 }
  const apply = (m: number[], u: number, v: number) => [m[0] * u + m[1] * v + m[2], m[3] * u + m[4] * v + m[5]]

  it('puts the logo corners exactly its size apart', () => {
    const m = logoUvMatrix(box, 10, -5)
    // frame (60, 30) is the top-left corner; uv = frame - offset
    expect(apply(m, 50, 35)).toEqual([expect.closeTo(0), expect.closeTo(0)])
    expect(apply(m, 130, 75)).toEqual([expect.closeTo(1), expect.closeTo(1)])
  })

  it('turns clockwise and keeps the same size', () => {
    const turned = { ...box, rotation_deg: 90 }
    // the picture's right edge now points down
    expect(apply(logoUvMatrix(turned, 0, 0), 100, 90)).toEqual([expect.closeTo(1), expect.closeTo(0.5)])
    expect(insideBox(turned, 100, 89)).toBe(true)
    expect(insideBox(turned, 139, 50)).toBe(false)
  })
})

describe('pockets on the real model', () => {
  const dressed = (pocketStyle: 'plain' | 'flap', pocketSize = EXAMPLE_POCKET) =>
    withPockets(frames, { ...DEFAULT_TRIMS, pockets: 2, pocketStyle, pocketSize })
  const square = (x: number, y: number, size: number): Box => ({ x_mm: x, y_mm: y, width_mm: size, height_mm: size, rotation_deg: 0 })

  it.each(['plain', 'flap'] as const)('starts a chest logo on the %s pocket, and can go above it', style => {
    const shirt = dressed(style)
    for (const position of ['left_chest', 'right_chest'] as const) {
      const on = startingPlace(position, shirt)
      expect(fit(shirt.front, square(on.x, on.y, on.sizeMm))).toMatchObject({ pocket: 'on', offPanel: false, crossesPlacket: false })
      const above = abovePocket(position, shirt)!
      const result = fit(shirt.front, square(above.x, above.y, above.sizeMm))
      expect(result.pocket).toBeUndefined()
      expect(result.offPanel).toBe(false)
    }
  })

  it('warns when a logo crosses an edge, the flap or the hem', () => {
    const plain = dressed('plain')
    const on = startingPlace('left_chest', plain)
    expect(fit(plain.front, square(on.x + 60, on.y, 50)).pocket).toBe('edge')
    expect(fit(plain.front, square(on.x, on.y - 60, 40)).pocket).toBe('hem')
    expect(fit(dressed('flap').front, square(on.x, on.y - 50, 50)).pocket).toBe('flap')
  })

  it('follows the chosen size and height', () => {
    const corners = [POCKET_LIMITS.width, POCKET_LIMITS.height, POCKET_LIMITS.shift]
    for (const width of [corners[0].min, corners[0].max]) {
      for (const height of [corners[1].min, corners[1].max]) {
        for (const shift of [corners[2].min, corners[2].max]) {
          for (const style of ['plain', 'flap'] as const) {
            const shirt = dressed(style, { width, height, shift })
            const on = startingPlace('left_chest', shirt)
            expect(fit(shirt.front, square(on.x, on.y, on.sizeMm))).toMatchObject({ pocket: 'on', offPanel: false })
            expect(fit(shirt.front, square(abovePocket('left_chest', shirt)!.x, abovePocket('left_chest', shirt)!.y, 55)).pocket).toBeUndefined()
          }
        }
      }
    }
  })

  it('warns once a smaller pocket no longer holds the logo', () => {
    const large = dressed('plain', { width: 126, height: 142, shift: 0 })
    const on = startingPlace('left_chest', large)
    expect(fit(large.front, square(on.x + 22, on.y, 65)).pocket).toBe('on')
    expect(fit(dressed('plain', { width: 96, height: 108, shift: 0 }).front, square(on.x + 22, on.y, 65)).pocket).toBe('edge')
  })

  it('knows where the model keeps each flap button', () => {
    for (const { side, button } of dressed('flap').front.pockets!) {
      const { positions } = model[`buttons_flap_${side}`]
      const centre = [0, 1, 2].map(k => {
        const values = Array.from({ length: positions.length / 3 }, (_, i) => positions[i * 3 + k])
        return (Math.min(...values) + Math.max(...values)) / 2
      })
      expect(Math.hypot(...centre.map((v, k) => v - button.from.position[k]))).toBeLessThan(0.004)
    }
  })

  it('leaves the shirt as it was without pockets', () => {
    expect(withPockets(frames, DEFAULT_TRIMS)).toBe(frames)
    expect(abovePocket('left_chest', frames)).toBeNull()
  })
})
