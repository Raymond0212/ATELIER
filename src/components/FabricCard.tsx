import type { Piece } from '../domain/types'

// A photo-free entry is a swatch with a paper label. It makes no assumption
// about the garment's shape, pattern or cut.
export function FabricCard({ piece, alt }: { piece: Piece; alt: string }) {
  const [main, accent] = piece.colors ?? []
  return (
    <span
      className="garment-photo fabric-card"
      data-tone={piece.tone}
      role="img"
      aria-label={alt || undefined}
      aria-hidden={!alt}
    >
      <span className="swatch-cloth" style={{ backgroundColor: main }}>
        {accent && <span className="swatch-trim" style={{ backgroundColor: accent }} />}
        <span className="label-card" aria-hidden="true">
          A
        </span>
      </span>
    </span>
  )
}
