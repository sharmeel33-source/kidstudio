import { describe, expect, it } from 'vitest'
import { assignRefs, callouts, drawingPointIds, logoMarks, shapes, VIEW, type DrawingInput } from './drawing'

const input = (over: Partial<DrawingInput> = {}): DrawingInput => ({
  sleeve: 'full', collar: 'regular', pockets: 0, pocketStyle: 'plain', refs: {}, logos: [], ...over,
})

describe('drawing points and letters', () => {
  it('uses the sleeve point that matches the design and the cuff only on long sleeves', () => {
    expect(drawingPointIds('full', 0)).toContain('sleeve_long')
    expect(drawingPointIds('full', 0)).toContain('cuff')
    expect(drawingPointIds('half', 0)).toContain('sleeve_half')
    expect(drawingPointIds('half', 0)).not.toContain('cuff')
    expect(drawingPointIds('half', 0)).not.toContain('sleeve_long')
  })
  it('has pocket points only with pockets', () => {
    expect(drawingPointIds('full', 0)).not.toContain('pocket_width')
    expect(drawingPointIds('full', 2)).toContain('pocket_height')
  })
  it('gives letters A, B, C… only to points that are in the table', () => {
    const refs = assignRefs(['hem_width', 'chest', 'collar'], 'full', 0)
    expect(refs).toEqual({ chest: 'A', collar: 'B', hem_width: 'C' })
  })
})

describe('shapes and callouts', () => {
  it('draws two sleeves, shorter for half sleeves', () => {
    const ys = (s: ReturnType<typeof shapes>) => s.filter(x => x.kind === 'path').length
    expect(ys(shapes(input()))).toBe(ys(shapes(input({ sleeve: 'half' }))))
    const full = shapes(input()).map(s => s.d).join(' ')
    const half = shapes(input({ sleeve: 'half' })).map(s => s.d).join(' ')
    expect(full).not.toBe(half)
  })
  it('draws a regular collar as two pieces and a mandarin collar as one', () => {
    const count = (collar: 'regular' | 'mandarin') => shapes(input({ collar })).filter(s => s.kind === 'path').length
    expect(count('regular') - count('mandarin')).toBe(1)
  })
  it('adds pockets and flaps', () => {
    const count = (o: Partial<DrawingInput>) => shapes(input(o)).filter(s => s.kind === 'path').length
    expect(count({ pockets: 1 })).toBe(count({}) + 1)
    expect(count({ pockets: 2 })).toBe(count({}) + 2)
    expect(count({ pockets: 1, pocketStyle: 'flap' })).toBe(count({ pockets: 1 }) + 1)
  })
  it('draws a callout only for points that have a letter', () => {
    const list = callouts(input({ refs: { chest: 'A', pocket_width: 'B', unknown_point: 'C' } }))
    expect(list.map(c => c.pointId)).toEqual(['chest', 'pocket_width'])
  })
  it('keeps everything inside the picture', () => {
    const refs = assignRefs(drawingPointIds('full', 2), 'full', 2)
    for (const c of callouts(input({ pockets: 2, refs }))) {
      for (const [x, y] of [c.from, c.to, c.badge]) {
        expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(VIEW.width)
        expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(VIEW.height)
      }
    }
  })
})

describe('pocket position and logo marks', () => {
  it('draws the pocket distances only when the table has them, keyed to letters', () => {
    const refs = assignRefs(['chest', 'pocket_width', 'pocket_height', 'pocket_down', 'pocket_across'], 'full', 1)
    const ids = callouts(input({ pockets: 1, refs })).map(c => c.pointId)
    expect(ids).toContain('pocket_down')
    expect(ids).toContain('pocket_across')
    expect(callouts(input({ pockets: 1, refs: assignRefs(['chest'], 'full', 1) })).map(c => c.pointId)).not.toContain('pocket_down')
  })
  it('tags front logos on the drawing and lists the others as not shown', () => {
    const { marks, notShown } = logoMarks(input({
      logos: [{ tag: 'L1', position: 'left_chest' }, { tag: 'L2', position: 'back_yoke' }, { tag: 'L3', position: 'right_sleeve' }],
    }))
    expect(marks.map(m => m.tag)).toEqual(['L1', 'L3'])
    expect(notShown).toEqual([{ tag: 'L2', position: 'back_yoke' }])
    expect(marks[0].x).toBeGreaterThan(VIEW.width / 2) // the wearer's left is on the right of the picture
    expect(marks[1].x).toBeLessThan(VIEW.width / 2)
  })
})
