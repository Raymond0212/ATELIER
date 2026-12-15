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
function usePhoto(key: string | null) {
  const [photo, setPhoto] = useState<{ key: string; url: string } | null>(null)
  const storage = useStorage()
  const source = studioPhoto(key)
  useEffect(() => {
    if (!key || source) return
    let alive = true
    let url = ''
    storage
      .photo(key)
      .then((blob) => {
        if (!alive) return
        if (blob) url = URL.createObjectURL(blob)
        setPhoto({ key, url })
      })
      .catch(() => {
        if (alive) setPhoto({ key, url: '' })
      })
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [key, source, storage])
  if (source) return source
  if (!key) return ''
  return photo?.key === key ? photo.url : null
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
  const src = usePhoto(piece.photo)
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
