import { Camera, Images } from 'lucide-react'
import { type ChangeEvent, useRef } from 'react'

interface CaptureProps {
  onFiles: (files: File[]) => void
  first?: boolean
  multiple?: boolean
  purpose?: 'garment' | 'skin' | 'fabric'
}

const formats = 'image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif'

export function PhotoPicker({ onFiles, first, multiple, purpose = 'garment' }: CaptureProps) {
  const skin = purpose === 'skin'
  const fabric = purpose === 'fabric'
  const camera = useRef<HTMLInputElement>(null)
  const library = useRef<HTMLInputElement>(null)
  function pick(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ''
    if (files.length) onFiles(files)
  }
  return (
    <div className={first ? 'capture-actions first-actions' : 'capture-actions'}>
      <input
        type="file"
        ref={camera}
        hidden
        accept="image/*"
        capture={skin ? 'user' : 'environment'}
        aria-label={skin ? 'Skin tone camera' : fabric ? 'Fabric camera' : 'Camera photo'}
        onChange={pick}
      />
      <input
        type="file"
        ref={library}
        hidden
        accept={formats}
        multiple={multiple}
        aria-label={skin ? 'Skin tone photo' : fabric ? 'Fabric photo' : 'Garment photo'}
        onChange={pick}
      />
      <button
        type="button"
        className={first || skin ? 'button solid' : 'button outline'}
        onClick={() => camera.current?.click()}
      >
        <Camera size={18} />
        {first ? 'Photograph your first piece' : skin ? 'Take a selfie' : 'Camera'}
      </button>
      <button type="button" className="button outline" onClick={() => library.current?.click()}>
        <Images size={18} />
        {first ? 'Choose from library' : 'Library'}
      </button>
    </div>
  )
}

// Stationery and fabric samples give an empty closet a visual identity
// without presenting anyone else's garments as the wearer's own.
function SwatchBook() {
  return (
    <div className="swatch-stage" aria-hidden="true">
      <div className="swatch-book">
        <div className="fabric indigo" />
        <div className="fabric clay" />
        <div className="fabric oat" />
        <div className="fabric sage" />
        <div className="paper-tag">
          <span>A</span>
          <small>ATELIER</small>
        </div>
      </div>
    </div>
  )
}

export function FirstPiece({
  onFiles,
  manual,
  archived,
}: Pick<CaptureProps, 'onFiles'> & { manual: () => void; archived?: () => void }) {
  return (
    <section className="welcome">
      <SwatchBook />
      <div className="welcome-copy">
        <span className="eyebrow">Your personal wardrobe</span>
        {archived ? (
          <>
            <h1>
              Bring a piece <em>back.</em>
            </h1>
            <p>
              All your pieces are archived. Restore a favorite to start a look or add something new.
            </p>
            <button className="button solid wide" type="button" onClick={archived}>
              View archived pieces
            </button>
            <button className="button manual-entry" type="button" onClick={manual}>
              Add a new piece
            </button>
          </>
        ) : (
          <>
            <h1>
              Start with <em>one piece.</em>
            </h1>
            <p>
              Add your clothes to see how their colors work together and build looks from what you
              own.
            </p>
            <PhotoPicker first multiple onFiles={onFiles} />
            <button className="button manual-entry" type="button" onClick={manual}>
              Add without a photo
            </button>
          </>
        )}
        <p className="privacy">Photos stay on this device.</p>
      </div>
    </section>
  )
}
