/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildShirtFrames, POSITIONS, startingPlace, type Position } from '@/features/garments/boys-shirt/placement'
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
