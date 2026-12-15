import { describe, expect, it } from 'vitest'
import { fitDistance } from './cameraPresets'

describe('fitDistance', () => {
  it('keeps the usual distance when the shirt already fits above the buttons', () => {
    expect(fitDistance(1200, 900, 80)).toBe(2.8)
    expect(fitDistance(360, 304, 80)).toBe(2.8)
  })
  it('steps back on a short viewer so the hem clears the button bar', () => {
    expect(fitDistance(360, 200, 80)).toBeGreaterThan(2.8)
  })
  it('steps back on a narrow viewer so the sleeves fit', () => {
    expect(fitDistance(300, 450, 80)).toBeGreaterThan(2.8)
  })
  it('does not break before the viewer has a size', () => {
    expect(fitDistance(0, 0, 80)).toBe(2.8)
  })
})
