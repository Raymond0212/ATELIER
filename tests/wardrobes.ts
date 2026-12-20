import { collection } from '../src/domain/collection'
import type { Wardrobe } from '../src/domain/types'

// Fixtures for the pre-personal release and a populated personal wardrobe.
// These are never loaded into the application.
export const prototype: Wardrobe = {
  closet: collection,
  outfit: { outerwear: null, hat: 'h1', top: 'c1', bottom: 'p1', dress: null, shoes: 's1' },
  locks: [],
  preferences: { style: 'all', weather: 'all' },
  saved: [],
}
export const owned: Wardrobe = {
  ...prototype,
  closet: collection.map((piece) => ({ ...piece, id: `owned-${piece.id}` })),
  outfit: {
    outerwear: null,
    hat: 'owned-h1',
    top: 'owned-c1',
    bottom: 'owned-p1',
    dress: null,
    shoes: 'owned-s1',
  },
}
