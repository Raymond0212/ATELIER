import type { Category, Outfit, Piece } from './types'

export const separateRows = ['hat', 'top', 'bottom', 'shoes'] as const
const dressRows = ['hat', 'dress', 'shoes'] as const

export function rowsFor(outfit: Outfit, showLayer = !!outfit.outerwear): readonly Category[] {
  const base = outfit.dress ? dressRows : separateRows
  return showLayer ? ['hat', 'outerwear', ...base.slice(1)] : base
}

export function optionalRow(category: Category) {
  return category === 'hat' || category === 'outerwear'
}

export function emptyOutfit(): Outfit {
  return { hat: null, outerwear: null, top: null, bottom: null, dress: null, shoes: null }
}

export function conflicts(category: Category, other: Category) {
  return (
    (category === 'dress' && (other === 'top' || other === 'bottom')) ||
    (other === 'dress' && (category === 'top' || category === 'bottom'))
  )
}

export function compatible(outfit: Outfit, category: Category) {
  return category === 'dress'
    ? !outfit.top && !outfit.bottom
    : !outfit.dress || !conflicts(category, 'dress')
}

export function canSave(pieces: Piece[]) {
  if (pieces.length < 2) return pieces[0]?.category === 'dress'
  const slots = new Set(pieces.map((piece) => piece.category))
  return (
    slots.size === pieces.length &&
    !(slots.has('dress') && (slots.has('top') || slots.has('bottom')))
  )
}
