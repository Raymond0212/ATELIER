import { describe, expect, it } from 'vitest'
import { colorInfo } from './color'
import { angularDistance, artistAngle, shadeOf, wheel } from './wheel'

describe('Traditional clothing color wheel', () => {
  it('uses 12 familiar families and wraps red through violet', () => {
    expect(wheel).toHaveLength(12)
    for (const [i, stop] of wheel.entries())
      expect(artistAngle(colorInfo(stop.hex).h)).toBeCloseTo(i * 30)
    expect(angularDistance(359, 1)).toEqual(2)
    expect(angularDistance(artistAngle(359), artistAngle(1))).toBeLessThan(4)
    expect(angularDistance(artistAngle(27), artistAngle(29))).toBeLessThan(6)
  })
  it.each([
    ['#ee4433', '#267746'],
    ['#19335a', '#d1772e'],
    ['#e5d134', '#874da1'],
    ['#ff0000', '#00ff00'],
    ['#0000ff', '#ff8000'],
    ['#ffff00', '#800080'],
  ])('maps artist opposites %s and %s despite uneven perceptual hue spacing', (a, b) => {
    const first = shadeOf(a),
      second = shadeOf(b)
    expect(first.angle).not.toBeNull()
    expect(second.angle).not.toBeNull()
    expect(angularDistance(first.angle ?? 0, second.angle ?? 0)).toBeGreaterThanOrEqual(155)
  })
  it('keeps value in near-neutrals while ruling out arbitrary hue pairings', () => {
    for (const hex of ['#121212', '#ebeae9', '#797879', '#fdfdfd', '#25272b']) {
      expect(shadeOf(hex).angle).toBeNull()
    }
    expect(shadeOf('#19335a').angle).not.toBeNull()
    expect(shadeOf('#ffff00').family).toBe('yellow')
    expect(shadeOf('#112233').hex).toBe('#112233')
  })
})
