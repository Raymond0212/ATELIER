import { Search } from 'lucide-react'
import { colorInfo } from '../domain/color'
import { term } from '../domain/labels'
import { nearShade } from '../domain/search'
import type { Piece } from '../domain/types'
import type { Sample } from '../domain/wheel'
import { t } from '../i18n'

export function PieceSwatches({ colors }: { colors?: string[] }) {
  if (!colors?.length) return null
  return (
    <span className="piece-swatches">
      {colors.map((hex, i) => (
        <span key={i === 0 ? 'main' : 'accent'} style={{ backgroundColor: hex }}>
          <span className="sr-only">
            {i === 0 ? t('color.main') : t('color.accent')} {term(colorInfo(hex).family)}
          </span>
        </span>
      ))}
    </span>
  )
}

interface FindProps {
  closet: Piece[]
  sample: Sample
  find: (hex: string) => void
}

export function FindShade({ closet, sample, find }: FindProps) {
  const similar = nearShade(sample.shade.hex)
  if (!closet.some((piece) => piece.id !== sample.piece.id && similar(piece))) return null
  return (
    <button className="note-link" type="button" onClick={() => find(sample.shade.hex)}>
      {t('piece.similar')} <Search size={15} />
    </button>
  )
}
