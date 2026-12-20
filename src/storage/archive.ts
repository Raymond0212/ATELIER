import { strFromU8, strToU8, unzipSync, type Zippable, zipSync } from 'fflate'
import * as v from 'valibot'
import { uniqueId } from '../domain/identity'
import { LocalizedError } from '../i18n'
import type { Storage } from './database'

const MiB = 1024 * 1024
const maxArchive = 128 * MiB
const maxEntry = 10 * MiB
const partBytes = 32 * MiB
const maxSet = 512 * MiB
const maxParts = 32
const index = 'wardrobe.json'
const marker = 'part.json'
const extensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}
const photoPath = /^photos\/([a-zA-Z0-9_-]{1,80})\.(webp|jpg|png)$/
const position = v.pipe(v.number(), v.safeInteger(), v.minValue(1), v.maxValue(maxParts))
const partSchema = v.strictObject({
  app: v.literal('ATELIER'),
  format: v.literal('parts-1'),
  id: v.pipe(v.string(), v.regex(/^[a-f0-9]{32}$/)),
  number: position,
  total: position,
})

type ImageFile = { key: string; name: string; bytes: number; type: string }
export interface Download {
  name: string
  size: number
  create: () => Promise<Blob>
}

// Our entry names are ASCII. Stored ZIPs have a 30-byte local header, a
// 46-byte directory entry and two copies of the name. No extra fields.
const entrySize = (name: string, size: number) => 76 + name.length * 2 + size
const sizeOf = (file: ImageFile) => entrySize(file.name, file.bytes)
const endRecord = 22

function groupsOf(images: ImageFile[], firstSize: number) {
  // Leave space for part.json, including a two-digit part count.
  const limit = partBytes - endRecord - entrySize(marker, 256)
  let used = firstSize
  let part: ImageFile[] = []
  const groups = [part]
  for (const image of images) {
    const size = sizeOf(image)
    if (used + size > limit || part.length >= 65_500) {
      used = 0
      part = []
      groups.push(part)
    }
    part.push(image)
    used += size
  }
  // Someone can explicitly request smaller files for a transfer.
  if (groups.length === 1 && images.length > 1) groups.push(part.splice(Math.ceil(part.length / 2)))
  return groups
}

export async function planArchive(
  json: Uint8Array,
  keys: string[],
  read: Storage['photo'],
  mode: 'selection' | 'single' | 'auto' | 'split',
  verify?: () => Promise<void>,
): Promise<Download[]> {
  const selection = mode === 'selection'
  const large = new LocalizedError(selection ? 'backup.selectionLarge' : 'backup.tooLarge')
  const maximum = selection || mode === 'single' ? maxArchive : maxSet
  if (json.length > maxEntry)
    throw new LocalizedError(selection ? 'backup.selectionLarge' : 'parts.entryLimit')
  const firstSize = entrySize(index, json.length)
  let size = firstSize + endRecord
  const images: ImageFile[] = []
  // Keep the fast path to one read per photo. For a set, discard the scan
  // as soon as we know it will be split. Build only the requested ZIP.
  const cache = new Map<string, Blob>()
  let split = mode === 'split' && keys.length > 1
  for (const key of keys) {
    const photo = await read(key)
    if (!photo || !Object.hasOwn(extensions, photo.type))
      throw new LocalizedError('backup.unreadablePhoto')
    if (photo.size > maxEntry)
      throw new LocalizedError(selection ? 'backup.selectionLarge' : 'parts.entryLimit')
    const name = `photos/${key}.${extensions[photo.type]}`
    const image = { name, key, bytes: photo.size, type: photo.type }
    images.push(image)
    size += sizeOf(image)
    if (size > maximum) throw maximum === maxSet ? new LocalizedError('parts.limit') : large
    if (!split && (size > maxArchive || images.length >= 65_534)) {
      if (maximum === maxArchive) throw large
      split = true
      cache.clear()
    }
    if (!split) cache.set(key, photo)
  }
  await verify?.()
  const groups = split ? groupsOf(images, firstSize) : [images]
  const total = groups.length
  const id = uniqueId()
  const day = new Date().toISOString().slice(0, 10)
  const prefix = selection ? 'atelier-pieces' : 'atelier'
  const pad = (num: number) => String(num).padStart(2, '0')
  const plans = groups.map((group, i) => {
    const number = i + 1
    const label = total > 1 ? `-${id.slice(0, 8)}-${pad(number)}-of-${pad(total)}` : ''
    const header =
      total > 1
        ? strToU8(JSON.stringify({ app: 'ATELIER', format: 'parts-1', id, number, total }))
        : null
    const size =
      endRecord +
      (header ? entrySize(marker, header.length) : 0) +
      (i === 0 ? firstSize : 0) +
      group.reduce((sum, item) => sum + sizeOf(item), 0)
    async function create() {
      const entries: Zippable = {}
      if (header) entries[marker] = header
      if (i === 0) entries[index] = json
      for (const image of group) {
        const blob = cache.get(image.key) ?? (await read(image.key))
        if (!blob || blob.size !== image.bytes || blob.type !== image.type)
          throw new LocalizedError('backup.unreadablePhoto')
        entries[image.name] = new Uint8Array(await blob.arrayBuffer())
      }
      // Reading different parts can span many minutes. Never assemble a
      // backup from different revisions (even if image IDs are reused).
      await verify?.()
      const bytes = zipSync(entries, { level: 0 })
      if (bytes.length !== size || bytes.length > maxArchive) throw large
      return new Blob([bytes], { type: 'application/zip' })
    }
    return { name: `${prefix}-${day}${label}.zip`, size, create }
  })
  if (total > maxParts || plans.reduce((sum, p) => sum + p.size, 0) > maxSet)
    throw new LocalizedError('parts.limit')
  return plans
}

export async function startDownload(plan: Download) {
  const file = await plan.create()
  const link = document.createElement('a')
  link.download = plan.name
  link.href = URL.createObjectURL(file)
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

function detectType(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
    return 'image/png'
  if (strFromU8(bytes.subarray(0, 4)) === 'RIFF' && strFromU8(bytes.subarray(8, 12)) === 'WEBP')
    return 'image/webp'
  return null
}

async function unpack(input: Blob) {
  const names = new Set<string>()
  let total = 0
  const invalid = new LocalizedError('backup.incomplete')
  return unzipSync(new Uint8Array(await input.arrayBuffer()), {
    filter({ name, compression, size, originalSize }) {
      total += size
      if (
        compression !== 0 ||
        size !== originalSize ||
        size > maxEntry ||
        total > input.size ||
        names.has(name)
      )
        throw invalid
      if (name === marker ? size > 256 : name !== index && !photoPath.test(name)) throw invalid
      names.add(name)
      return true
    },
  })
}

export async function readArchive(input: Blob | readonly Blob[]) {
  const parts: readonly Blob[] = Array.isArray(input) ? input : [input]
  if (parts.some((file) => file.size > maxArchive)) throw new LocalizedError('backup.limit')
  if (parts.length > maxParts || parts.reduce((sum, file) => sum + file.size, 0) > maxSet)
    throw new LocalizedError('parts.limit')
  const invalid = new LocalizedError('backup.incomplete')
  const mismatch = new LocalizedError('parts.mixed')
  let set: string | undefined
  let json: Uint8Array | undefined
  const seen = new Set<number>()
  const photos = new Map<string, Blob>()
  // File picker order and user-visible filenames are irrelevant. Only the
  // first part may contain the wardrobe. Require a complete, unique set.
  for (const input of parts) {
    const files = await unpack(input)
    const header = files[marker]
    if (header) {
      const part = v.parse(partSchema, JSON.parse(strFromU8(header)), { abortEarly: true })
      if (
        part.total < 2 ||
        part.number > part.total ||
        seen.has(part.number) ||
        (set && set !== part.id)
      )
        throw mismatch
      if (part.total !== parts.length) throw new LocalizedError('parts.missing')
      if ((part.number === 1) !== !!files[index]) throw invalid
      if (!Object.keys(files).some((name) => photoPath.test(name))) throw invalid
      set = part.id
      seen.add(part.number)
    } else if (parts.length !== 1) throw mismatch
    if (files[index]) json = files[index]
    for (const [name, data] of Object.entries(files)) {
      if (name === marker || name === index) continue
      const match = photoPath.exec(name)
      if (!match || photos.has(match[1])) throw invalid
      const type = detectType(data)
      if (!type || match[2] !== extensions[type]) throw invalid
      photos.set(match[1], new Blob([new Uint8Array(data)], { type }))
    }
  }
  if (!json) throw invalid
  return { json, photos, multipart: !!set }
}
