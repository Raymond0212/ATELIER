import { describe, expect, it } from 'vitest'
import { bringForward, nameForPhoto } from './capture'

describe('Quick capture helpers', () => {
  it('suggests editable familiar color names and avoids case insensitive duplicates', () => {
    expect(nameForPhoto('bottom', '#254979', [])).toBe('Navy bottom')
    expect(
      nameForPhoto('bottom', '#254979', [' navy BOTTOM ', 'Navy bottom 2', 'Navy bottom 4']),
    ).toBe('Navy bottom 3')
    expect(nameForPhoto('top', '#000000', [])).toBe('Black top')
    expect(nameForPhoto('shoes', '#eeeeee', [])).toBe('White shoes')
    expect(nameForPhoto('top', 'oops', [])).toBe('')
    expect(nameForPhoto('top', undefined, [])).toBe('')
  })
  it('changes only the next unsaved entries when promoting one shot, even for duplicates', () => {
    const a = {},
      b = {},
      c = {}
    const order = [a, b, a, c]
    expect(bringForward(order, 2)).toEqual([a, a, b, c])
    expect(bringForward(order, 3)).toEqual([c, a, b, a])
    expect(bringForward(order, 3)[0]).toBe(c)
    expect(bringForward(order, -1)).toBe(order)
    expect(bringForward(order, 5)).toBe(order)
    expect(order).toEqual([a, b, a, c])
  })
})
