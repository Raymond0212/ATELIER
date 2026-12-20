import type { Price } from './price'

export const categories = ['hat', 'top', 'bottom', 'dress', 'outerwear', 'shoes'] as const
export const styles = ['smart', 'casual', 'street'] as const
export const tones = ['neutral', 'earth', 'cool', 'warm'] as const
export const climates = ['warm', 'mild', 'cool'] as const
export const seasons = ['spring', 'summer', 'autumn', 'winter'] as const
export const occasions = ['everyday', 'work', 'evening', 'active', 'travel', 'formal'] as const
export const palettes = ['quiet', 'contrast'] as const
export type Category = (typeof categories)[number]
export type Style = (typeof styles)[number]
export type Tone = (typeof tones)[number]
export type Climate = (typeof climates)[number]
export type Season = (typeof seasons)[number]
export type Occasion = (typeof occasions)[number]

export interface Piece {
  id: string
  name: string
  category: Category
  tone: Tone
  style: Style
  weather: Climate
  photo: string | null
  price?: Price
  colors?: string[]
  seasons?: Season[]
  occasions?: Occasion[]
}
export interface Preferences {
  style: Style | 'all'
  weather: Climate | 'all'
  palette?: (typeof palettes)[number]
  occasion?: Occasion
  season?: Season
}
export type Outfit = Record<Category, string | null>
export const effects = ['soft', 'balanced', 'bold'] as const
export const warmthChoices = ['any', 'warm', 'cool'] as const
export const intensities = ['muted', 'clear'] as const
export interface ColorProfile {
  swatch: string
  effect: (typeof effects)[number]
  warmth: (typeof warmthChoices)[number]
  intensity?: (typeof intensities)[number]
}

export interface Selection {
  profile?: ColorProfile
  outfit: Outfit
  locks: Category[]
  preferences: Preferences
}
export interface Look {
  id: string
  name: string
  pieces: Piece[]
  preferences: Preferences
  created: number
}
export interface CalendarEntry {
  date: string
  status: 'planned' | 'worn'
  look: Look
}
export interface Essential {
  id: string
  name: string
  quantity: number
  packed: boolean
}
export interface Trip {
  id: string
  name: string
  start: string
  end: string
  manual: string[]
  packed: string[]
  essentials: Essential[]
}

export interface Wardrobe extends Selection {
  trips?: Trip[]
  calendar?: CalendarEntry[]
  closet: Piece[]
  archived?: Piece[]
  laundry?: Piece[]
  saved: Look[]
}
