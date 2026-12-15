import { describe, expect, it } from 'vitest'
import { fitDistance } from './cameraPresets'

describe('fitDistance', () => {
  it('keeps the usual distance on wide screens', () => {
    expect(fitDistance(1200, 900, 80)).toBe(2.8)
  })
  it('comes closer on a phone so the shirt fills the viewer', () => {
    const near = fitDistance(360, 340, 72)
    expect(near).toBeLessThan(2.8)
    expect(near).toBeGreaterThanOrEqual(1.9)
  })
  it('steps back on a short viewer so the hem clears the button bar', () => {
    expect(fitDistance(360, 200, 80)).toBeGreaterThan(fitDistance(360, 340, 80))
  })
  it('steps back on a very narrow viewer so the sleeves fit', () => {
    expect(fitDistance(300, 450, 80)).toBeGreaterThan(fitDistance(360, 450, 80))
  })
  it('does not break before the viewer has a size', () => {
    expect(fitDistance(0, 0, 80)).toBe(2.8)
  })
})
