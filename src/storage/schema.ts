import * as v from 'valibot'
import { validDay } from '../domain/calendar'
import { isEarlierLook, isSample, removeSamples, studioPhotos } from '../domain/collection'
import { samePiece } from '../domain/identity'
import { canSave, compatible } from '../domain/outfit'
import { validTripReferences } from '../domain/packing'
import { currencies, maxMinor } from '../domain/price'
import { pieceRecords, retainedLooks } from '../domain/references'
import {
  categories,
  climates,
  effects,
  intensities,
  occasions,
  palettes,
  seasons,
  styles,
  tones,
  type Wardrobe,
  warmthChoices,
} from '../domain/types'
import { t } from '../i18n'

const identifier = v.pipe(v.string(), v.regex(/^[a-zA-Z0-9_-]{1,80}$/))
// Through v2 the lower garment used a narrower name. Only category values
// and the outfit key change. User names, IDs and photo references stay intact.
const slot = v.pipe(
  v.picklist([...categories, 'pants'] as const),
  v.transform((value) => (value === 'pants' ? ('bottom' as const) : value)),
)
const swatch = v.pipe(v.string(), v.regex(/^#[0-9a-fA-F]{6}$/))
const piece = v.object({
  id: identifier,
  name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(80)),
  category: slot,
  photo: v.nullable(identifier),
  price: v.optional(
    v.strictObject({
      currency: v.picklist(currencies),
      minor: v.pipe(v.number(), v.safeInteger(), v.minValue(0), v.maxValue(maxMinor)),
    }),
  ),
  style: v.picklist(styles),
  tone: v.picklist(tones),
  weather: v.picklist(climates),
  colors: v.optional(v.pipe(v.array(swatch), v.minLength(1), v.maxLength(2))),
  seasons: v.optional(v.pipe(v.array(v.picklist(seasons)), v.maxLength(seasons.length))),
  occasions: v.optional(v.pipe(v.array(v.picklist(occasions)), v.maxLength(occasions.length))),
})
const preferences = v.object({
  style: v.picklist(['all', ...styles]),
  weather: v.picklist(['all', ...climates]),
  palette: v.optional(v.picklist(palettes)),
  occasion: v.optional(v.picklist(occasions)),
  season: v.optional(v.picklist(seasons)),
})
const look = v.object({
  id: identifier,
  name: v.pipe(v.string(), v.maxLength(80)),
  preferences,
  created: v.pipe(v.number(), v.safeInteger(), v.minValue(0)),
  pieces: v.pipe(v.array(piece), v.minLength(1), v.maxLength(5), v.check(canSave)),
})
const tripName = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(80))
const trip = v.strictObject({
  id: identifier,
  name: tripName,
  start: v.string(),
  end: v.string(),
  manual: v.array(identifier),
  packed: v.array(identifier),
  essentials: v.array(
    v.strictObject({
      id: identifier,
      name: tripName,
      quantity: v.pipe(v.number(), v.safeInteger(), v.minValue(1), v.maxValue(99)),
      packed: v.boolean(),
    }),
  ),
})
const selected = v.nullable(identifier)
const data = v.object({
  profile: v.optional(
    v.strictObject({
      swatch,
      effect: v.picklist(effects),
      warmth: v.picklist(warmthChoices),
      intensity: v.optional(v.picklist(intensities)),
    }),
  ),
  closet: v.array(piece),
  archived: v.optional(v.array(piece)),
  laundry: v.optional(v.array(piece)),
  trips: v.optional(v.array(trip)),
  saved: v.array(look),
  calendar: v.optional(
    v.array(
      v.strictObject({
        date: v.pipe(v.string(), v.check(validDay)),
        status: v.picklist(['planned', 'worn']),
        look,
      }),
    ),
  ),
  outfit: v.union([
    v.strictObject({
      hat: selected,
      outerwear: v.optional(selected, null),
      top: selected,
      bottom: selected,
      dress: selected,
      shoes: selected,
    }),
    v.pipe(
      v.strictObject({ hat: selected, top: selected, pants: selected, shoes: selected }),
      v.transform(({ pants, ...rest }) => ({
        ...rest,
        bottom: pants,
        dress: null,
        outerwear: null,
      })),
    ),
  ]),
  locks: v.pipe(v.array(slot), v.maxLength(5)),
  preferences,
})

function validReferences(state: Wardrobe) {
  if (
    state.calendar &&
    (new Set(state.calendar.map((d) => d.date)).size !== state.calendar.length ||
      state.calendar.some((d) => isEarlierLook(d.look)))
  )
    return false
  const pieces = new Map(state.closet.map((item) => [item.id, item]))
  if (
    (state.outfit.dress !== null && !compatible(state.outfit, 'dress')) ||
    pieces.size !== state.closet.length ||
    new Set(state.saved.map((item) => item.id)).size !== state.saved.length ||
    new Set(state.locks).size !== state.locks.length
  )
    return false
  for (const slot of categories) {
    const id = state.outfit[slot]
    if (id === null ? state.locks.includes(slot) : pieces.get(id)?.category !== slot) return false
  }
  for (const item of [...(state.archived ?? []), ...(state.laundry ?? [])]) {
    if (pieces.has(item.id) || isSample(item)) return false
    pieces.set(item.id, item)
  }
  for (const look of retainedLooks(state)) {
    const slots = new Set(look.pieces.map((item) => item.category))
    if (
      slots.size !== look.pieces.length ||
      (slots.has('dress') && (slots.has('top') || slots.has('bottom')))
    )
      return false
    for (const item of look.pieces) {
      const existing = pieces.get(item.id)
      if (existing && !samePiece(existing, item) && !studioPhotos.has(item.id)) return false
      pieces.set(item.id, item)
    }
  }
  return true
}

// Early wardrobes could use an original starter ID for a personal edit. Keep
// such archived edits distinct from the original, consistently across tabs.
// Valibot has already copied the records from the untrusted input.
function separateStarterEdits(state: Wardrobe) {
  const items = [...pieceRecords(state)]
  const used = new Set(items.map((p) => p.id))
  const edits = new Map<string, string>()
  let sequence = 0
  for (const [index, item] of items.entries()) {
    if (!studioPhotos.has(item.id) || isSample(item)) continue
    const key = JSON.stringify(item)
    let replacement = edits.get(key)
    if (!replacement) {
      do {
        replacement = `personal-${item.id}-${++sequence}`
      } while (used.has(replacement))
      used.add(replacement)
      edits.set(key, replacement)
    }
    if (index < state.closet.length && state.outfit[item.category] === item.id)
      state.outfit[item.category] = replacement
    item.id = replacement
  }
  return state
}
export const wardrobeSchema = v.pipe(
  data,
  v.check(validReferences),
  v.transform(separateStarterEdits),
  v.transform(removeSamples),
  v.check(validTripReferences),
)
const snapshotSchema = v.object({
  revision: v.pipe(v.number(), v.safeInteger(), v.minValue(0)),
  wardrobe: wardrobeSchema,
})

export class InvalidSnapshot extends Error {}
export function isDamaged(input: unknown) {
  return !v.safeParse(snapshotSchema, input, { abortEarly: true }).success
}
export function parseSnapshot(input: unknown) {
  const result = v.safeParse(snapshotSchema, input, { abortEarly: true })
  if (!result.success) throw new InvalidSnapshot(t('storage.unreadable'))
  return result.output
}
