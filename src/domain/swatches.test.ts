import { describe, expect, it } from 'vitest'
import { colorInfo, validColor } from './color'
import { photoColors, suggestSwatches } from './swatches'

function raster(fn: (x: number, y: number) => number[]) {
  const data = new Uint8ClampedArray(64 * 64 * 4)
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) data.set(fn(x, y), (y * 64 + x) * 4)
  return { width: 64, height: 64, data }
}
describe('Garment swatches', () => {
  it('uses actual pixels from dark fabric even against a pale surround', () => {
    const image = raster((x, y) =>
      x < 14 || x > 50 || y < 10 || y > 54 ? [229, 227, 224, 255] : [19, 25, 31, 255],
    )
    const picks = suggestSwatches(image)
    expect(picks).toEqual(['#13191f'])
  })
  it('identifies both colored stripes without averaging them into another color', () => {
    const image = raster((x, y) =>
      x < 14 || x > 50 || y < 10 || y > 54
        ? [230, 224, 219, 0]
        : x % 8 < 2
          ? [212, 101, 60, 255]
          : [25, 61, 102, 255],
    )
    expect(suggestSwatches(image)).toEqual(['#193d66', '#d4653c'])
  })
  it('does not invent colors for a transparent image or an accent for a flat garment', () => {
    expect(suggestSwatches(raster(() => [240, 239, 237, 0]))).toEqual([])
    expect(suggestSwatches(raster(() => [242, 241, 239, 255]))).toEqual(['#f2f1ef'])
  })
  it.each([
    ['#13191f', 'black'],
    ['#ffffff', 'white'],
    ['#193d66', 'blue'],
    ['#2a6639', 'green'],
    ['#b12322', 'red'],
    ['#ded9c9', 'beige'],
    ['#a1a1a1', 'gray'],
    ['#f3a5c9', 'pink'],
  ])('groups %s into %s for filters', (hex, group) => {
    expect(colorInfo(hex).family).toBe(group)
  })
  it('accepts six-digit hex colors only', () => {
    expect(validColor('#123ABC')).toBe(true)
    expect(validColor('#abcd')).toBe(false)
    expect(validColor('red')).toBe(false)
  })
})

describe('Avoiding background accents', () => {
  it('looks down the center for a narrow print on a large wooden door', () => {
    const image = raster((x, y) => {
      if (x < 6 || x > 57 || y < 4 || y > 59) return [202, 203, 208, 255]
      if (x < 26 || x > 37 || y < 6 || y > 57) return [140, 91, 58, 255]
      return (x + y) % 3 === 0 ? [220, 72, 136, 255] : [90, 13, 54, 255]
    })
    expect(suggestSwatches(image)).toEqual(['#5a0d36', '#dc4888'])
  })
  it('sees a small repeated red print against folds in the body fabric', () => {
    const image = raster((x, y) => {
      if (x < 14 || x > 49 || y < 3 || y > 60) return [0, 0, 0, 0]
      if (x % 8 < 2 && y % 9 < 2) return [155, 39, 50, 255]
      return x % 7 < 2 ? [153, 126, 110, 255] : [221, 206, 195, 255]
    })
    expect(suggestSwatches(image)).toEqual(['#ddcec3', '#9b2732'])
  })
  it('keeps a patterned backdrop at the edges out of the accent swatch', () => {
    const image = raster((x, y) => {
      if (x < 5 || x >= 59 || (x % 12 < 3 && y < 13)) return [229, 190, 54, 255]
      return (x + y) % 3 ? [109, 114, 117, 255] : [154, 153, 149, 255]
    })
    expect(suggestSwatches(image)).toEqual(['#6d7275'])
  })
  it('ignores a bright patch of floor between dark trouser legs', () => {
    const image = raster((x, y) => {
      if (x < 8 || x >= 56 || y < 3 || y >= 61) return [184, 134, 77, 255]
      if (y > 21 && x > 27 && x < 38) return [232, 220, 209, 255]
      return [18, 30, 46, 255]
    })
    expect(suggestSwatches(image)).toEqual(['#121e2e'])
    expect(colorInfo('#121e2e').family).toBe('blue')
  })
  it('does not count ordinary folds in a cream shirt as contrasting stripes', () => {
    const fabric = [
      [198, 192, 178, 255],
      [207, 201, 188, 255],
      [229, 219, 208, 255],
      [150, 145, 141, 255],
    ]
    const image = raster((x, y) => fabric[Math.floor(((x + 2 * y) % 24) / 6)])
    const [main, ...rest] = suggestSwatches(image)
    expect(rest).toEqual([])
    expect(colorInfo(main).l).toBeGreaterThan(0.73)
  })
})

it('recognizes a pale object on a floor with several similarly sized color bands', () => {
  const shoe = raster((x, y) => {
    const light = [
      [216, 212, 209],
      [204, 200, 191],
      [191, 183, 170],
    ]
    const floor = [
      [150, 136, 116],
      [120, 106, 94],
      [132, 114, 95],
      [152, 139, 120],
    ]
    const inside = ((x - 31) / 20) ** 2 + ((y - 31) / 11) ** 2 < 1
    return [...(inside ? light[(x + y) % 3] : floor[Math.floor((y + x / 8) / 15) % 4]), 255]
  })
  const [main] = suggestSwatches(shoe)
  expect(colorInfo(main).l).toBeGreaterThan(0.75)
})

describe('Color coverage after a cutout', () => {
  it('keeps bright stripes against a predominantly cream ground', () => {
    const image = raster((x, y) => {
      if (y < 6 || y >= 58 || x < 6 || x >= 58) return [0, 0, 0, 0]
      return x % 10 < 3 ? [202, 36, 48, 255] : [221, 217, 207, 255]
    })
    expect(suggestSwatches(image)).toEqual(['#ddd9cf', '#ca2430'])
  })
  it('uses the garment area, including a dark body around a bright chest logo', () => {
    const image = raster((x, y) => {
      if (x < 5 || x > 58 || y < 6 || y > 59) return [0, 0, 0, 0]
      if (x >= 18 && x <= 45 && y >= 18 && y <= 45) return [239, 203, 109, 255]
      return [19, 62, 40, 255]
    })
    expect(suggestSwatches(image)).toEqual(['#133e28', '#efcb6d'])
  })
  it('keeps a shadowed cream garment light even when the center is in shadow', () => {
    const image = raster((x, y) => {
      if (x < 7 || x > 56 || y < 8 || y > 55) return [0, 0, 0, 0]
      if (x > 21 && x < 42) return [104, 97, 84, 255]
      return y % 3 === 0 ? [225, 220, 209, 255] : [198, 195, 181, 255]
    })
    const colors = suggestSwatches(image)
    expect(colors).toHaveLength(1)
    expect(colorInfo(colors[0]).l).toBeGreaterThan(0.74)
  })
})

it('picks up a repeating chocolate and camel check on a background with similar hues', () => {
  const image = raster((x, y) => {
    if (x < 5 || x > 57 || y < 11) return [103, 51, 27, 255]
    return (Math.floor(x / 7) + Math.floor(y / 7)) % 2 ? [126, 96, 72, 255] : [64, 37, 27, 255]
  })
  expect(suggestSwatches(image).sort()).toEqual(['#40251b', '#7e6048'])
})

it('prefers the chromatic stripe when a check and its neutral thread cover nearly equal areas', () => {
  const image = raster((x, y) => {
    if (x < 8 || x >= 56 || y < 8 || y >= 56) return [0, 0, 0, 0]
    return x % 2 === 1 || (y === 15 && x % 4 === 0) ? [43, 45, 48, 255] : [134, 39, 44, 255]
  })
  const [main] = suggestSwatches(image)
  expect(main).toBe('#86272c')
})
describe('Alternatives for prints and trim', () => {
  it('separates a small emblem from a same-colored rug and points to the one on the fabric', () => {
    const image = raster((x, y) => {
      const central = x >= 12 && x < 52 && y >= 8 && y < 54
      if (!central || (x >= 24 && x < 30 && y >= 18 && y < 24)) return [250, 187, 20, 255]
      return [47, 85, 78, 255]
    })
    const emblem = photoColors(image).find((item) => item.hex === '#fabb14')
    if (!emblem) throw Error('Emblem missing')
    expect(emblem.index % 64).toBeGreaterThanOrEqual(24)
    expect(emblem.index % 64).toBeLessThan(30)
    expect(Math.floor(emblem.index / 64)).toBeLessThan(24)
  })
  it('suppresses open floor between the legs of trousers', () => {
    const image = raster((x, y) => {
      if (x < 6 || x > 57 || y < 5) return [182, 130, 90, 255]
      if (y > 23 && x >= 24 && x < 40) return [231, 204, 174, 255]
      return [15, 38, 72, 255]
    })
    expect(photoColors(image).map((item) => item.hex)).toEqual(['#0f2648'])
  })

  it('finds a small, saturated emblem in the garment region and points at a real pixel', () => {
    const image = raster((x, y) => {
      if (x < 8 || x > 55 || y < 12 || y > 52) return [242, 52, 61, 0]
      if (x >= 30 && x < 36 && y >= 23 && y < 29) return [248, 181, 49, 255]
      return [20, 83, 77, 255]
    })
    const choices = photoColors(image)
    expect(choices.map((color) => color.hex)).toEqual(['#14534d', '#f8b531'])
    for (const { index, hex } of choices) {
      expect(image.data[index * 4 + 3]).toBe(255)
      const rgb = [...image.data.slice(index * 4, index * 4 + 3)]
        .map((n) => n.toString(16).padStart(2, '0'))
        .join('')
      expect(hex).toBe(`#${rgb}`)
    }
    expect(suggestSwatches(image)).toEqual(['#14534d'])
  })
  it('keeps several distinct print colors while skipping small artifacts and transparent pixels', () => {
    const colors = [
      [46, 86, 114, 255],
      [89, 137, 73, 255],
      [218, 108, 126, 255],
      [241, 209, 169, 255],
    ]
    const image = raster((x, y) =>
      x === 0 && y === 0
        ? [255, 0, 255, 255]
        : y < 12
          ? [255, 0, 0, 0]
          : colors[(x + Math.floor(y / 5)) % 4],
    )
    expect(photoColors(image)).toHaveLength(4)
    expect(photoColors(image).every((item) => item.hex !== '#ff00ff')).toBe(true)
    expect(photoColors(raster(() => [28, 61, 68, 0]))).toEqual([])
  })
})

describe('Cutout patterns under changing light', () => {
  const clear = [0, 0, 0, 0]
  it('counts the same red thread across shadows as one color, with a second dark thread', () => {
    // This repeating check sees three different exposures of the same dye.
    const dye = [
      [127, 32, 34, 255],
      [175, 51, 50, 255],
      [216, 75, 74, 255],
    ]
    for (const shift of [0, 1, 3, 6]) {
      const image = raster((x, y) => {
        if (x < 8 + shift || x >= 51 + shift || y < 6 || y > 56) return clear
        if ((x + 2 * y) % 8 < 3) return [26, 29, 38, 255]
        return dye[Math.floor(y / 3) % 3]
      })
      const [main, accent] = suggestSwatches(image)
      expect(colorInfo(main).family).toBe('red')
      expect(accent).toBe('#1a1d26')
    }
  })

  it('chooses the second dye in a print rather than a shadow of the first', () => {
    const colors = [
      [91, 15, 58],
      [184, 21, 95],
      [207, 38, 107],
      [92, 15, 54],
      [22, 51, 121],
      [41, 53, 116],
    ]
    const image = raster((x, y) =>
      x < 8 || x >= 56 || y < 5 || y >= 59 ? clear : [...colors[(x + y) % 6], 255],
    )
    const [main, accent] = suggestSwatches(image)
    expect(colorInfo(main).family).toBe('pink')
    expect(colorInfo(accent).name).toBe('navy')
    expect(
      photoColors(image)
        .slice(0, 2)
        .map(({ hex }) => hex),
    ).toEqual([main, accent])
  })

  it('rejects small flecks of hanger color concentrated on the top edge of a cutout', () => {
    const image = raster((x, y) => {
      if (y < 4 && x > 15 && x < 48) return [233, 174, 61, 255]
      return x >= 8 && x < 56 && y >= 4 && y < 59 ? [49, 55, 63, 255] : clear
    })
    expect(suggestSwatches(image)).toEqual(['#31373f'])
  })

  it('keeps two strong stripes of the same hue when their values differ', () => {
    const image = raster((x, y) => {
      if (x < 8 || x >= 56 || y < 6 || y >= 58) return clear
      return x % 6 < 4 ? [22, 49, 133, 255] : [70, 147, 235, 255]
    })
    expect(suggestSwatches(image)).toEqual(['#163185', '#4693eb'])
  })

  it('does not promote narrow saturated trim ahead of the base color', () => {
    const image = raster((x, y) =>
      x < 5 || x >= 59 || y < 5 || y >= 59
        ? clear
        : x % 7 < 2
          ? [238, 32, 46, 255]
          : [200, 202, 199, 255],
    )
    expect(suggestSwatches(image)).toEqual(['#c8cac7', '#ee202e'])
  })

  it('keeps magenta around the hue seam and deep wine red distinct', () => {
    for (const hex of ['#b41663', '#bc1e6c', '#c0196b']) expect(colorInfo(hex).name).toBe('magenta')
    expect(colorInfo('#660a3d').name).toBe('burgundy')
    expect(colorInfo('#cf252c').name).toBe('red')
  })
})

it('distinguishes olive and khaki fabric from brighter yellows', () => {
  for (const hex of ['#808000', '#3f3a1d', '#888268']) expect(colorInfo(hex).name).toBe('olive')
  for (const hex of ['#ffca21', '#f1d544', '#efcb6d']) expect(colorInfo(hex).name).toBe('yellow')
  expect(colorInfo('#cbb99b').family).toBe('beige')
  expect(colorInfo('#838383').family).toBe('gray')
})

it('groups a muted lilac on either side of the pink seam under purple', () => {
  expect(colorInfo('#bd9fba').family).toBe('purple')
  expect(colorInfo('#c8a4c6').family).toBe('purple')
  expect(colorInfo('#f3a5c9').family).toBe('pink')
})

it('rejects a small brown hanger supported only at the neck', () => {
  const image = raster((x, y) => {
    if (y === 9 || y === 10) return x >= 14 && x < 50 ? [157, 94, 41, 255] : [0, 0, 0, 0]
    return x > 7 && x <= 55 && y >= 12 && y < 62 ? [179, 150, 176, 255] : [0, 0, 0, 0]
  })
  expect(suggestSwatches(image)).toEqual(['#b396b0'])
})

it('keeps the muted dye in a mix of similar-value threads instead of matching gray in between', () => {
  const threads = [
    [204, 167, 203, 255],
    [187, 197, 189, 255],
    [191, 181, 195, 255],
  ]
  const cloth = raster((x, y) =>
    x < 6 || x >= 58 || y < 5 || y >= 59
      ? [0, 0, 0, 0]
      : threads[x % 5 < 2 ? 0 : x % 5 < 4 ? 1 : 2],
  )
  expect(suggestSwatches(cloth)).toEqual(['#cca7cb'])
})
