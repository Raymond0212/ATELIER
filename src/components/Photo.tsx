import { ImageOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { studioPhotos } from '../domain/collection'
import type { Piece } from '../domain/types'
import { useStorage } from '../storage/session'
import { FabricCard } from './FabricCard'
import { NearViewport } from './NearViewport'

export function studioPhoto(key: string | null) {
  return key && studioPhotos.has(key) ? `${import.meta.env.BASE_URL}garments/${key}.jpg` : null
}
// Views of the same immutable piece (runway, cover, detail and swipe
// neighbors) share one read and one browser image. A restored wardrobe can
// reuse a photo id with new bytes, so scope this to the actual piece object.
const visible = new WeakMap<Piece, { readers: number; source: Promise<string> }>()

function usePhoto(piece: Piece) {
  const [photo, setPhoto] = useState<{ piece: Piece; url: string } | null>(null)
  const storage = useStorage()
  const key = piece.photo
  const source = studioPhoto(key)
  useEffect(() => {
    if (!key || source) return
    let alive = true
    const shared = visible.get(piece) ?? {
      readers: 0,
      source: storage
        .photo(key)
        .then((blob) => (blob ? URL.createObjectURL(blob) : ''))
        .catch(() => ''),
    }
    shared.readers++
    visible.set(piece, shared)
    void shared.source.then((url) => {
      if (alive) setPhoto({ piece, url })
    })
    return () => {
      alive = false
      if (--shared.readers > 0) return
      visible.delete(piece)
      void shared.source.then((url) => {
        if (url) URL.revokeObjectURL(url)
      })
    }
  }, [key, piece, source, storage])
  if (source) return source
  if (!key) return ''
  return photo?.piece === piece ? photo.url : null
}

interface PhotoProps {
  piece: Piece
  lazy?: boolean
  priority?: boolean
  alt?: string
}

export function Photo(props: PhotoProps) {
  const { piece, lazy, alt } = props
  if (!piece.photo) return <FabricCard piece={piece} alt={alt ?? ''} />
  const stored = !studioPhotos.has(piece.photo)
  const image = <PhotoImage key={piece.photo} {...props} lazy={lazy && !stored} />
  return lazy && stored ? <NearViewport>{image}</NearViewport> : image
}

function PhotoImage({ piece, lazy, priority, alt = '' }: PhotoProps) {
  const src = usePhoto(piece)
  const [failed, setFailed] = useState('')
  if (src === null) return <span className="photo-loading" />
  if (!src || failed === src)
    return (
      <span className="photo-placeholder">
        <ImageOff aria-hidden="true" size={17} />
        <span>{piece.name}</span>
      </span>
    )
  return (
    <img
      className="garment-photo"
      data-studio={piece.photo && studioPhotos.has(piece.photo) ? piece.photo : undefined}
      src={src}
      alt={alt}
      draggable="false"
      fetchPriority={priority ? 'high' : 'auto'}
      loading={lazy ? 'lazy' : 'eager'}
      onError={() => setFailed(src)}
    />
  )
}
