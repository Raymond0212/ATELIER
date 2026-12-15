import { titleCase } from '../domain/labels'
import { sampleId } from '../domain/pairings'
import type { PaletteChoice } from '../domain/palette'
import { warmthOf } from '../domain/personal'
import type { Piece } from '../domain/types'
import { type Sample, type Shade, samples } from '../domain/wheel'

export function PaletteControls({
  palette,
  prefer,
}: {
  palette: PaletteChoice
  prefer: (next: PaletteChoice) => void
}) {
  return (
    <fieldset className="palette-choice">
      <legend className="eyebrow">Outfit palette</legend>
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
            {option === 'quiet' ? 'Quieter palette' : 'Stronger contrast'}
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
    .map(({ piece, accent, shade }) => `${piece.name} ${accent ? 'accent' : 'main'} ${shade.name}`)
    .join(', ')
  return (
    <div className="outfit-palette" role="img" aria-label={`Outfit palette, ${description}`}>
      {entries.map((sample) => (
        <span
          key={sampleId(sample)}
          style={{ backgroundColor: sample.shade.hex }}
          data-accent={sample.accent}
          title={`${sample.piece.name} · ${sample.shade.name} ${sample.shade.hex}`}
        />
      ))}
    </div>
  )
}

function description(shade: Shade) {
  const depth = shade.l < 0.42 ? 'Deep' : shade.l > 0.72 ? 'Light' : 'Medium'
  const chroma = shade.c < 0.065 ? 'muted' : shade.c > 0.15 ? 'vivid' : 'moderate chroma'
  const warmth = warmthOf(shade)
  return [depth, shade.angle === null ? 'neutral' : chroma, warmth].filter(Boolean).join(' · ')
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
      <fieldset className="outfit-palette" aria-label="Explore outfit colors">
        {entries.map((entry) => {
          const { piece, accent, shade } = entry
          const label = `${piece.name} · ${accent ? 'accent' : 'main'} · ${titleCase(shade.name)} ${shade.hex.toUpperCase()}`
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
                {titleCase(selected.shade.name)} · {selected.piece.name}
                {selected.accent ? ' accent' : ''}
              </strong>
              <span>{selected.shade.hex.toUpperCase()}</span>
            </div>
            <div className="between">
              <span>{description(selected.shade)}</span>
              <button type="button" onClick={() => choose()}>
                Full palette
              </button>
            </div>
          </>
        ) : (
          'Tap a color to see how it works in this look.'
        )}
      </div>
    </div>
  )
}
