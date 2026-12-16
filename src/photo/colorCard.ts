import { boardSize } from '../domain/board'
import { colorInfo } from '../domain/color'
import { labelFor, term } from '../domain/labels'
import type { contrastWithSkin } from '../domain/personal'
import { t } from '../i18n'
import { boardFonts, downloadBoard, papers } from './board'

export interface CardChip {
  hex: string
  contrast: ReturnType<typeof contrastWithSkin>
  description: string
}

// The image layer only accepts fabric colors and descriptions.
// No portraits, skin swatches, user labels or file identifiers enter a PNG.
export async function downloadColorCard(chips: CardChip[], closet: boolean) {
  const canvas = document.createElement('canvas')
  const { width, height } = boardSize
  if (!chips.length || chips.length > 6) throw new Error(t('card.noPalette'))
  canvas.width = width
  canvas.height = height
  try {
    await boardFonts()
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error(t('card.noCanvas'))
    const { ink, rule, base } = papers.Linen
    ctx.fillStyle = base
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = ink
    ctx.letterSpacing = '8px'
    ctx.font = '500 48px Bodoni'
    ctx.fillText('ATELIER', 56, 94)
    ctx.font = '550 24px "Instrument Sans"'
    ctx.letterSpacing = '4px'
    ctx.textAlign = 'right'
    ctx.fillText(closet ? t('card.fromCloset') : t('card.fromExamples'), 1024, 90)
    ctx.fillStyle = rule
    ctx.fillRect(56, 124, 968, 2)
    ctx.fillRect(56, 1218, 968, 2)
    ctx.fillStyle = ink
    ctx.textAlign = 'left'
    ctx.font = '96px "Instrument Serif"'
    ctx.letterSpacing = '-1px'
    ctx.fillText(t('card.title'), 56, 242)
    const rows = Math.ceil(chips.length / 2)
    const rowHeight = Math.floor(900 / rows)
    for (const [i, chip] of chips.entries()) {
      const x = i % 2 ? 556 : 56
      const y = 298 + Math.floor(i / 2) * rowHeight
      const w = i === chips.length - 1 && i % 2 === 0 ? 968 : 468
      ctx.fillStyle = chip.hex
      ctx.fillRect(x, y, w, rowHeight - 122)
      ctx.strokeStyle = '#1c19131a'
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, rowHeight - 123)
      ctx.fillStyle = ink
      ctx.letterSpacing = '0px'
      ctx.font = '50px "Instrument Serif"'
      const baseline = y + rowHeight - 66
      ctx.fillText(labelFor(colorInfo(chip.hex).name), x, baseline)
      ctx.font = '500 28px "Instrument Sans"'
      ctx.textAlign = 'right'
      ctx.letterSpacing = '1px'
      ctx.fillText(chip.hex.toUpperCase(), x + w, baseline - 4)
      ctx.textAlign = 'left'
      ctx.font = '500 24px "Instrument Sans"'
      ctx.letterSpacing = '0px'
      ctx.fillText(
        t('fabric.relation', { relation: chip.description, level: term(chip.contrast) }),
        x,
        baseline + 36,
        w,
      )
    }
    ctx.font = '500 27px "Instrument Sans"'
    ctx.letterSpacing = '0px'
    ctx.fillText(t('card.daylight'), 56, 1290)
    await downloadBoard(canvas, 'atelier-colors.png')
  } finally {
    canvas.width = canvas.height = 0
  }
}
