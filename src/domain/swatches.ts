import { hexColor, type Lab, lab, squaredDistance } from './color'

interface Pixel extends Lab {
  weight: number
  edge: boolean
  index: number
  tile: number
  hex: string
}

interface Cluster {
  center: Lab
  pixels: Pixel[]
  weight: number
  edgeWeight: number
}

function nearest(centers: Lab[], pixel: Lab) {
  let best = 0
  let distance = Infinity
  for (let i = 0; i < centers.length; i++) {
    const center = centers[i]
    // Give chromatic changes more influence than local lighting variations.
    const d =
      (center.l - pixel.l) ** 2 + 4 * ((center.a - pixel.a) ** 2 + (center.b - pixel.b) ** 2)
    if (d < distance) {
      best = i
      distance = d
    }
  }
  return { best, distance }
}

// Deterministic farthest-point initialization, followed by weighted clustering
// on a small raster. Return observed pixels, never a synthesized average shade.
function cluster(pixels: Pixel[], count: number) {
  const centers: Lab[] = [pixels[Math.floor(pixels.length / 2)]]
  while (centers.length < count) {
    let farthest: Pixel | undefined
    let max = 0.055 ** 2
    for (const pixel of pixels) {
      const { distance } = nearest(centers, pixel)
      if (distance > max) {
        farthest = pixel
        max = distance
      }
    }
    if (!farthest) break
    centers.push(farthest)
  }
  let groups: Cluster[] = []
  for (let round = 0; round < 5; round++) {
    groups = centers.map((center) => ({ center, pixels: [], weight: 0, edgeWeight: 0 }))
    for (const pixel of pixels) {
      const group = groups[nearest(centers, pixel).best]
      group.pixels.push(pixel)
      group.weight += pixel.weight
      if (pixel.edge) group.edgeWeight += 1
    }
    for (const [i, group] of groups.entries()) {
      if (!group.weight) continue
      let l = 0,
        a = 0,
        b = 0
      for (const p of group.pixels) {
        const fraction = p.weight / group.weight
        l += p.l * fraction
        a += p.a * fraction
        b += p.b * fraction
      }
      centers[i] = group.center = { l, a, b }
    }
  }
  return groups.filter((group) => group.weight > 0)
}

type Raster = Pick<ImageData, 'width' | 'height' | 'data'>
function collect({ data, width, height }: Raster) {
  const pixels: Pixel[] = []
  let border = 0
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4
      if (data[offset + 3] < 180) continue
      const r = data[offset],
        g = data[offset + 1],
        b = data[offset + 2]
      const dx = (x + 0.5) / width - 0.5
      const dy = (y + 0.5) / height - 0.5
      const edge = Math.abs(dx) > 0.42 || Math.abs(dy) > 0.42
      // The crop is also the user's indication of the garment's location.
      // Competing colors across the border can belong to a floor or bedding.
      const weight = 0.08 + Math.exp(-16 * (dx * dx + dy * dy))
      if (edge) border++
      const tile = Math.floor((8 * y) / height) * 8 + Math.floor((8 * x) / width)
      pixels.push({
        ...lab(r, g, b),
        hex: hexColor(r, g, b),
        weight,
        edge,
        tile,
        index: offset / 4,
      })
    }
  const cutout = pixels.length < width * height * 0.93
  // A cutout supplies the garment region. Respect its actual color coverage
  // so a small central print cannot outweigh the surrounding fabric.
  if (cutout) for (const pixel of pixels) pixel.weight = 1
  return { cutout, pixels, border }
}
function ranked(pixels: Pixel[], cutout: boolean, border: number, count: number) {
  return cluster(pixels, count)
    .map((group) => {
      const fraction = group.edgeWeight / Math.max(1, border)
      const penalty = cutout ? 1 : Math.max(0.035, (1 - fraction) ** 2)
      const representative = group.pixels.reduce((best, pixel) =>
        squaredDistance(pixel, group.center) < squaredDistance(best, group.center) ? pixel : best,
      )
      const areas = new Uint16Array(64)
      for (const p of group.pixels) if (!p.edge) areas[p.tile]++
      // Break close ties in favor of the colored stripe over its neutral
      // thread. Limit the bonus so small bright details stay accents.
      const tie = 1 + Math.min(0.125, Math.hypot(group.center.a, group.center.b))
      // A long, narrow garment may cover less of the frame than the door
      // behind it. Count the shade in the two central columns of all four
      // middle rows. The minimum keeps a gap between trouser legs from
      // getting the same bonus as a continuous strip of fabric.
      const spine = cutout
        ? 0
        : Math.min(...[2, 3, 4, 5].map((row) => areas[row * 8 + 3] + areas[row * 8 + 4]))
      return {
        pixel: representative,
        weight: (group.weight * penalty + spine * 10) * tie,
        areas,
        borderShare: group.edgeWeight / group.pixels.length,
        points: group.pixels,
      }
    })
    .sort((a, b) => b.weight - a.weight)
}

// A small emblem and a rug can share a hue. On an unmasked photo, look
// for pixels flanked by garment colors along at least two different axes.
// Restrict the sample point to those occurrences, even within a cluster.
function fabricInterior(colors: Pixel[], pixels: Pixel[], width: number, height: number) {
  const fabric = new Uint8Array(width * height)
  for (const pixel of pixels) {
    if (
      colors.some(
        (color) =>
          Math.abs(pixel.l - color.l) < 0.15 &&
          Math.hypot(pixel.a - color.a, pixel.b - color.b) < 0.06,
      )
    )
      fabric[pixel.index] = 1
  }
  const reach = Math.max(3, Math.round(Math.min(width, height) * 0.09))
  const axes = [1, width, width - 1, width + 1]
  return ({ index }: Pixel) => {
    const x = index % width
    const y = Math.floor(index / width)
    if (x < reach || x >= width - reach || y < reach || y >= height - reach) return false
    let support = 0
    for (const step of axes) {
      let left = 0,
        right = 0
      for (let gap = 1; gap <= reach; gap++) {
        left += fabric[index - step * gap]
        right += fabric[index + step * gap]
      }
      if (left >= 2 && right >= 2 && ++support >= 2) return true
    }
    return false
  }
}

// When someone asks for more choices, look for small prints and trim.
// These optional swatches are always sampled pixels and never auto-applied.
export function photoColors(input: Raster) {
  const { pixels, cutout, border } = collect(input)
  if (!pixels.length) return []
  const groups = ranked(pixels, cutout, border, 11)
  const choices = suggestSwatches(input).flatMap((hex) => {
    const hits = pixels.filter((pixel) => pixel.hex === hex)
    return hits.length ? [hits[Math.floor(hits.length / 2)]] : []
  })
  const inside = cutout ? undefined : fabricInterior(choices, pixels, input.width, input.height)
  const options = groups.flatMap((group) => {
    if (!inside) return [group]
    const valid = group.points.filter(inside)
    if (valid.length < Math.max(4, pixels.length * 0.0018)) return []
    const sample = valid.reduce((closest, pixel) =>
      squaredDistance(pixel, group.pixel) < squaredDistance(closest, group.pixel) ? pixel : closest,
    )
    return [
      { ...group, pixel: sample, weight: valid.reduce((sum, pixel) => sum + pixel.weight, 0) },
    ]
  })
  for (let i = choices.length; i < 6; i++) {
    let best = 0
    let candidate: Pixel | undefined
    for (const { pixel, weight, points } of options) {
      if (points.length < Math.max(4, pixels.length * 0.005)) continue
      const chroma = Math.hypot(pixel.a, pixel.b)
      let difference = Infinity
      for (const color of choices) {
        const distance = Math.hypot(
          pixel.l - color.l,
          2.4 * (pixel.a - color.a),
          2.4 * (pixel.b - color.b),
        )
        if (distance < difference) difference = distance
      }
      if (difference < 0.128) continue
      const priority = weight ** 0.38 * Math.min(0.5, difference) * (1 + Math.min(0.19, chroma) * 3)
      if (priority > best) {
        best = priority
        candidate = pixel
      }
    }
    if (!candidate) break
    choices.push(candidate)
  }
  return choices.map(({ index, hex }) => ({ index, hex }))
}

// Once there is an opacity mask, the area of a dye is more meaningful
// than its distance from the middle. Count related hues together so the
// same thread in three lighting conditions can outrank a dark check.
//
// Pick a real pixel near a typical well-lit part of each group. The slight
// preference for clear color only influences which pixel is picked. It
// never changes that pixel, the stored photograph or a manual swatch.
function representative(sorted: Pixel[], kind: 'light' | 'muted' | 'vivid') {
  const quantile = kind === 'light' ? 0.62 : kind === 'muted' ? 0.58 : 0.7
  const clarity = kind === 'light' ? 1 : 1.15
  let a = 0,
    b = 0
  let weight = 0
  for (const pixel of sorted) {
    // In a mixed band of muted threads, weight a consistent hue more
    // than gray pixels between threads. Keep a floor for actual neutrals.
    const w = kind === 'muted' ? 0.025 ** 2 + pixel.a ** 2 + pixel.b ** 2 : 1
    a += w * pixel.a
    b += w * pixel.b
    weight += w
  }
  const center = {
    l: sorted[Math.floor(sorted.length * quantile)].l,
    a: (clarity * a) / weight,
    b: (clarity * b) / weight,
  }
  return sorted.reduce((best, pixel) =>
    squaredDistance(pixel, center) < squaredDistance(best, center) ? pixel : best,
  )
}

function maskedSwatches(pixels: Pixel[]) {
  // Muted fabrics have unreliable hue. Use three value bands for them
  // and twelve circular 30° sectors for stronger colors.
  const bands = Array.from({ length: 15 }, () => [] as Pixel[])
  for (const p of pixels) {
    const sector = Math.round((Math.atan2(p.b, p.a) * 6) / Math.PI)
    const band =
      Math.hypot(p.a, p.b) > 0.07 ? 3 + ((sector + 12) % 12) : p.l < 0.37 ? 0 : p.l < 0.68 ? 1 : 2
    bands[band].push(p)
  }
  function measure(points: Pixel[], vivid: boolean) {
    const pixel = representative(points, vivid ? 'vivid' : 'muted')
    const c = Math.hypot(pixel.a, pixel.b)
    // In near ties let a colorful stripe lead. A small bright badge
    // still cannot displace the body of the garment.
    const score = points.length * (1 + Math.min(0.13, c) * 4)
    return { points, pixel, c, score }
  }
  const groups = bands
    .flatMap((points, index) => {
      if (!points.length) return []
      points.sort((a, b) => a.l - b.l)
      // A clear gap, e.g. two blue stripes, is different from a smooth fold.
      const min = Math.ceil(pixels.length * 0.1)
      for (let i = min; i <= points.length - min; i++) {
        if (points[i].l - points[i - 1].l > 0.14) {
          return [measure(points.slice(0, i), index >= 3), measure(points.slice(i), index >= 3)]
        }
      }
      return [measure(points, index >= 3)]
    })
    .sort((a, b) => b.score - a.score)
  const [main, ...others] = groups
  let accent: Pixel | undefined
  let best = 0
  for (const { pixel, points, score, c } of others) {
    // A small pop should repeat inside the garment. Hardware or a hanger
    // left on the edge of a cutout is rarely part of its palette.
    const size = points.length / pixels.length
    if (size < 0.012) continue
    if (size < 0.05 && points.filter((p) => p.tile < 16 || p.edge).length > points.length * 0.8)
      continue
    if (score < main.score * 0.125) {
      if (c < 0.09 || main.c > 0.08) continue
      const counts = new Uint16Array(64)
      for (const p of points) if (!p.edge) counts[p.tile]++
      const tiles = Array.from(counts.keys()).filter((i) => counts[i] >= 2)
      const rows = new Set(tiles.map((i) => Math.floor(i / 8)))
      const columns = new Set(tiles.map((i) => i % 8))
      if (Math.max(rows.size, columns.size) < 3) continue
    }
    const hue = Math.hypot(pixel.a - main.pixel.a, pixel.b - main.pixel.b)
    const value = Math.abs(pixel.l - main.pixel.l)
    if (hue < 0.05 && value < 0.19) continue
    if (squaredDistance(main.pixel, pixel) < 0.1 ** 2) continue
    const difference = Math.min(0.65, Math.hypot(value, 3 * hue))
    const print = c > 0.085 ? (main.c < 0.07 ? 4 : 1.5) : 1
    const priority = Math.sqrt(score) * difference * print * (1 + Math.min(0.2, c) * 3)
    if (priority > best) {
      best = priority
      accent = pixel
    }
  }
  return accent ? [main.pixel.hex, accent.hex] : [main.pixel.hex]
}

export function suggestSwatches(input: Raster) {
  const { width, height } = input
  const { pixels, cutout, border } = collect(input)
  if (!pixels.length) return []
  // Low-contrast neutrals often split into separate clusters for a single
  // fabric's folds. Prefer a representative mid-light pixel in this case.
  const center = cutout
    ? pixels
    : pixels.filter(({ index }) => {
        const x = ((index % width) + 0.5) / width
        const y = (Math.floor(index / width) + 0.5) / height
        return Math.abs(x - 0.5) < 0.23 && Math.abs(y - 0.5) < 0.23
      })
  const neutral = center.filter((p) => p.a * p.a + p.b * p.b < 0.05 ** 2)
  const light = neutral.filter((p) => p.l > 0.59)
  if (
    light.length &&
    neutral.length > center.length * 0.9 &&
    light.length > center.length * 0.55 &&
    center.filter((p) => p.a * p.a + p.b * p.b > 0.087 ** 2).length < center.length * 0.018 &&
    center.filter((p) => p.l < 0.35).length < center.length * 0.025
  ) {
    light.sort((a, b) => a.l - b.l)
    return [
      cutout ? representative(light, 'light').hex : light[Math.floor(light.length * 0.62)].hex,
    ]
  }
  if (cutout) return maskedSwatches(pixels)
  const colors = ranked(pixels, false, border, 7)
  const main = colors[0]
  // Without a mask, isolated areas of flooring or bedding are easy to
  // confuse with accents. A fabric pattern recurs alongside the main color.
  const tileThreshold = Math.max(1, Math.floor(((width * height) / 64) * 0.08))
  const occupied = main.areas.filter((n) => n >= tileThreshold).length
  const mainPixels = new Uint8Array(width * height)
  for (const point of main.points) mainPixels[point.index] = 1
  const neighbors = [-1, 1, width, -width, -2, 2, width * 2, -width * 2]
  // A small, saturated print can be more useful than a much larger
  // shadow on a light neutral fabric. Require repeat coverage across the
  // garment, and check proximity to the main color on uncut photos.
  const neutralMain = Math.hypot(main.pixel.a, main.pixel.b) < 0.06
  function isPrint(item: typeof main) {
    if (
      !neutralMain ||
      item.borderShare > 0.35 ||
      item.points.length < pixels.length * 0.01 ||
      Math.hypot(item.pixel.a, item.pixel.b) < 0.087
    )
      return false
    return item.areas.filter((count, i) => count >= 2 && main.areas[i] >= tileThreshold).length >= 3
  }
  const accents = colors.filter((item) => {
    if (item.weight < main.weight * 0.13 && !isPrint(item)) return false
    const hueDifference = Math.hypot(item.pixel.a - main.pixel.a, item.pixel.b - main.pixel.b)
    const lightDifference = Math.abs(item.pixel.l - main.pixel.l)
    const check = item.weight > main.weight * 0.5 && lightDifference > 0.19
    if (!check && hueDifference < 0.048 && lightDifference < 0.235) return false
    if (squaredDistance(main.pixel, item.pixel) < 0.1 ** 2) return false
    const shared = item.areas.filter(
      (n, i) => n >= tileThreshold && main.areas[i] >= tileThreshold,
    ).length
    if (!isPrint(item) && shared < Math.max(4, occupied * 0.23)) return false
    const interior = item.points.filter((point) => !point.edge)
    const mixed = interior.filter((point) =>
      neighbors.some((offset) => mainPixels[point.index + offset]),
    ).length
    return mixed > interior.length * (check && shared >= occupied * 0.45 ? 0.34 : 0.45)
  })
  const accent = accents.find(isPrint) ?? accents[0]
  return accent ? [main.pixel.hex, accent.pixel.hex] : [main.pixel.hex]
}
