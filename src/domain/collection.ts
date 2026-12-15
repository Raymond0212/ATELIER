import { samePiece } from './identity'
import { emptyOutfit } from './outfit'
import { categories, type Piece, type Wardrobe } from './types'

// Version-one records only. These are used to recognize an untouched
// starter, and to keep older saved outfits viewable after migration.
export const collection: Piece[] = [
  {
    id: 'h1',
    name: 'Charcoal Wool Cap',
    category: 'hat',
    tone: 'neutral',
    style: 'casual',
    weather: 'mild',
    photo: 'h1',
  },
  {
    id: 'h2',
    name: 'Oatmeal Cashmere Beanie',
    category: 'hat',
    tone: 'earth',
    style: 'smart',
    weather: 'cool',
    photo: 'h2',
  },
  {
    id: 'c1',
    name: 'Olive Twill Overshirt',
    category: 'top',
    tone: 'earth',
    style: 'casual',
    weather: 'mild',
    photo: 'c1',
  },
  {
    id: 'c2',
    name: 'Crisp White Oxford',
    category: 'top',
    tone: 'neutral',
    style: 'smart',
    weather: 'mild',
    photo: 'c2',
  },
  {
    id: 'c3',
    name: 'Heavyweight Black Tee',
    category: 'top',
    tone: 'neutral',
    style: 'street',
    weather: 'warm',
    photo: 'c3',
  },
  {
    id: 'c4',
    name: 'Navy Merino Crewneck',
    category: 'top',
    tone: 'cool',
    style: 'smart',
    weather: 'cool',
    photo: 'c4',
  },
  {
    id: 'p1',
    name: 'Sand Pleated Trousers',
    category: 'bottom',
    tone: 'earth',
    style: 'smart',
    weather: 'mild',
    photo: 'p1',
  },
  {
    id: 'p2',
    name: 'Raw Indigo Selvedge',
    category: 'bottom',
    tone: 'cool',
    style: 'casual',
    weather: 'cool',
    photo: 'p2',
  },
  {
    id: 's1',
    name: 'Off-White Leather Sneakers',
    category: 'shoes',
    tone: 'neutral',
    style: 'casual',
    weather: 'warm',
    photo: 's1',
  },
  {
    id: 's2',
    name: 'Espresso Suede Loafers',
    category: 'shoes',
    tone: 'earth',
    style: 'smart',
    weather: 'mild',
    photo: 's2',
  },
]

export const initial: Wardrobe = {
  closet: [],
  outfit: emptyOutfit(),
  locks: [],
  preferences: { style: 'all', weather: 'all' },
  saved: [],
}
export const studioPhotos = new Set(collection.map((piece) => piece.id))

export function isSample(piece: Piece) {
  return collection.some((sample) => samePiece(sample, piece))
}

export function removeSamples(state: Wardrobe): Wardrobe {
  const closet = state.closet.filter((piece) => !isSample(piece))
  if (closet.length === state.closet.length) return state
  const outfit = { ...state.outfit }
  const locks = state.locks.filter((slot) => closet.some((piece) => piece.id === outfit[slot]))
  for (const slot of categories) {
    if (outfit[slot] && !closet.some((piece) => piece.id === outfit[slot])) {
      outfit[slot] = closet.find((piece) => piece.category === slot)?.id ?? null
    }
  }
  return { ...state, closet, outfit, locks }
}

export function isEarlierLook(look: Wardrobe['saved'][number]) {
  return look.pieces.some(isSample)
}
