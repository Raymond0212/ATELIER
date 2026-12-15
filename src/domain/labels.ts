export const labels = { hat: 'Hat', top: 'Top', bottom: 'Bottom', dress: 'Dress', shoes: 'Shoes' }
export const plurals = {
  hat: 'Hats',
  top: 'Tops',
  bottom: 'Bottoms',
  dress: 'Dresses',
  shoes: 'Shoes',
}

export function titleCase(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
export function numberTag(n: number) {
  return String(n).padStart(2, '0')
}

export function pieceCount(count: number) {
  return `${count} ${count === 1 ? 'piece' : 'pieces'}`
}
