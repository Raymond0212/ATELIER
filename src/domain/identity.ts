import type { Piece } from './types'

export function uniqueId() {
  // getRandomValues also works on local network previews without HTTPS.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

export function samePiece(a: Piece, b: Piece) {
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.photo === b.photo &&
    a.price?.currency === b.price?.currency &&
    a.price?.minor === b.price?.minor &&
    a.style === b.style &&
    a.tone === b.tone &&
    a.category === b.category &&
    a.weather === b.weather &&
    a.colors?.join() === b.colors?.join() &&
    a.seasons?.join() === b.seasons?.join() &&
    a.occasions?.join() === b.occasions?.join()
  )
}
