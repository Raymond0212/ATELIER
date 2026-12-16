import { labelFor, term } from '../domain/labels'
import { sampleId } from '../domain/pairings'
import type { PaletteChoice } from '../domain/palette'
import { warmthOf } from '../domain/personal'
import type { Piece } from '../domain/types'
import { type Sample, type Shade, samples } from '../domain/wheel'
import { t } from '../i18n'

export function PaletteControls({
  palette,
  prefer,
}: {
  palette: PaletteChoice
  prefer: (next: PaletteChoice) => void
}) {
  return (
    <fieldset className="palette-choice">
      <legend className="eyebrow">{t('palette.title')}</legend>
      <div>
        {(['quiet', 'contrast'] as const).map((option) => (
          <button
            type="button"
            key={option}
            aria-pressed={palette === option}
            onClick={() => {
              if (palette !== option) prefer(option)
            }}
          >
            {option === 'quiet' ? t('palette.quiet') : t('palette.strong')}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function OutfitPalette({ pieces }: { pieces: Piece[] }) {
  const entries = samples(pieces)
  if (!entries.length) return null
  const description = entries
    .map(({ piece, accent, shade }) =>
      t('color.pieceRole', {
        name: piece.name,
        role: term(accent ? 'accent' : 'main'),
        color: term(shade.name),
      }),
    )
    .join(t('list.separator'))
  return (
    <div
      className="outfit-palette"
      role="img"
      aria-label={t('palette.description', { description })}
    >
      {entries.map((sample) => (
        <span
          key={sampleId(sample)}
          style={{ backgroundColor: sample.shade.hex }}
          data-accent={sample.accent}
          title={`${sample.piece.name} · ${term(sample.shade.name)} ${sample.shade.hex}`}
        />
      ))}
    </div>
  )
}

function description(shade: Shade) {
  const depth =
    shade.l < 0.42 ? t('depth.deep') : shade.l > 0.72 ? t('depth.light') : t('depth.medium')
  const chroma =
    shade.c < 0.065 ? term('muted') : shade.c > 0.15 ? term('vivid') : t('palette.moderate')
  const warmth = warmthOf(shade)
  return [depth, shade.angle === null ? term('neutral') : chroma, warmth && term(warmth)]
    .filter(Boolean)
    .join(' · ')
}

export function ExplorePalette({
  entries,
  selected,
  choose,
}: {
  entries: Sample[]
  selected?: Sample
  choose: (id?: string) => void
}) {
  return (
    <div className="explore-palette">
      <fieldset className="outfit-palette" aria-label={t('palette.explore')}>
        {entries.map((entry) => {
          const { piece, accent, shade } = entry
          const label = `${piece.name} · ${term(accent ? 'accent' : 'main')} · ${labelFor(shade.name)} ${shade.hex.toUpperCase()}`
          return (
            <button
              key={sampleId(entry)}
              className="explore-color"
              type="button"
              aria-label={label}
              title={label}
              aria-pressed={entry === selected}
              onClick={() => choose(entry === selected ? undefined : sampleId(entry))}
              style={{ backgroundColor: shade.hex }}
              data-accent={accent}
            />
          )
        })}
      </fieldset>
      <div role="status" className="swatch-reading">
        {selected ? (
          <>
            <div className="between">
              <strong>
                {labelFor(selected.shade.name)} ·{' '}
                {selected.accent
                  ? t('color.pieceAccent', { name: selected.piece.name })
                  : selected.piece.name}
              </strong>
              <span>{selected.shade.hex.toUpperCase()}</span>
            </div>
            <div className="between">
              <span>{description(selected.shade)}</span>
              <button type="button" onClick={() => choose()}>
                {t('palette.all')}
              </button>
            </div>
          </>
        ) : (
          t('palette.hint')
        )}
      </div>
    </div>
  )
}
