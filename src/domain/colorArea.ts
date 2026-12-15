// A fixed reference prevents a slow gradient from carrying a selection
// across the entire photo. Only neighboring pixels can join the area.
// Work on the edit layer (at most 768 x 768) with bounded typed arrays.
export function colorArea(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  range: number,
) {
  const size = width * height
  const first = Math.floor(y) * width + Math.floor(x)
  if (
    x < 0 ||
    y < 0 ||
    x >= width ||
    y >= height ||
    !Number.isFinite(first) ||
    rgba.length !== 4 * size ||
    rgba[first * 4 + 3] < 32
  )
    return new Uint32Array(0)
  const r = rgba[first * 4],
    g = rgba[first * 4 + 1],
    b = rgba[first * 4 + 2]
  const visited = new Uint8Array(size)
  const queue = new Uint32Array(size)
  // Relative channel range in the source sRGB photo. Heavier green weight
  // limits spill between patches of slightly different brightness.
  const limit = 9 * (range * 2.55) ** 2
  let count = 0
  function visit(i: number) {
    if (visited[i]) return
    visited[i] = 1
    const offset = 4 * i
    if (rgba[offset + 3] < 32) return
    const dr = rgba[offset] - r,
      dg = rgba[offset + 1] - g,
      db = rgba[offset + 2] - b
    if (2 * dr * dr + 4 * dg * dg + 3 * db * db <= limit) queue[count++] = i
  }
  visit(first)
  for (let i = 0; i < count; i++) {
    const pos = queue[i],
      col = pos % width
    if (col > 0) visit(pos - 1)
    if (col < width - 1) visit(pos + 1)
    if (pos >= width) visit(pos - width)
    if (pos < size - width) visit(pos + width)
  }
  return queue.subarray(0, count)
}

// A pale garment against a light floor may have no color boundary at all.
// A large restore reaching all sides is likely to bring back the backdrop.
export function coversBackground(area: Uint32Array, width: number, height: number) {
  if (area.length < width * height * 0.32) return false
  let edges = 0
  for (let i = 0; i < area.length; i++) {
    const col = area[i] % width
    if (col === 0) edges |= 1
    if (col === width - 1) edges |= 2
    if (area[i] < width) edges |= 4
    if (area[i] >= (height - 1) * width) edges |= 8
    if (edges === 15) return true
  }
  return false
}
