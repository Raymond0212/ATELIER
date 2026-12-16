import { ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { samePiece, uniqueId } from '../domain/identity'
import { applyPhotoEdits, type PhotoEdit } from '../domain/photoEdits'
import type { ColorProfile, Piece, Wardrobe } from '../domain/types'
import { t } from '../i18n'
import { useUnloadWarning } from '../pwa/activation'
import { useStorage, type Write } from '../storage/session'
import { Thumbnail } from './CaptureQueue'
import { Dialog, DiscardChanges } from './Dialog'
import { NearViewport } from './NearViewport'
import { Photo, studioPhoto } from './Photo'
import { PhotoReview } from './PhotoReview'
import { PieceSwatches } from './PieceSwatches'
import type { PhotoBatch } from './useAutoCutout'

interface Draft extends PhotoEdit {
  file?: Blob
}

interface Props {
  pieces: Piece[]
  wardrobe: Wardrobe
  write: Write
  error: string
  close: () => void
  finish: () => void
}

interface EditorProps {
  piece: Piece
  group: PhotoBatch
  profile?: ColorProfile
  position?: string
  canReview: boolean
  advance: (edit?: Draft) => void
  cancel: () => void
}

// Opening a large selection reads only the current photograph. Never retain
// its source raster or a full-resolution mask after moving to the next one.
function Editor({ piece, group, profile, position, canReview, advance, cancel }: EditorProps) {
  const storage = useStorage()
  const [file, load] = useState<Blob>()
  const [error, fail] = useState('')
  const key = piece.photo
  useEffect(() => {
    let live = true
    async function open() {
      try {
        const url = studioPhoto(key)
        const image = url ? await (await fetch(url)).blob() : key && (await storage.photo(key))
        if (!image) throw new Error()
        if (live) load(image)
      } catch {
        if (live) fail(t('edits.unavailable'))
      }
    }
    void open()
    return () => {
      live = false
    }
  }, [key, storage])

  if (error || !file)
    return (
      <Dialog title={t('photo.edit')} close={cancel}>
        {error ? (
          <div className="confirm-body">
            <h3>{piece.name}</h3>
            <p role="alert">{error}</p>
            <button className="button outline wide" type="button" onClick={() => advance()}>
              {position ? t('photo.skip') : t('common.done')}
            </button>
          </div>
        ) : (
          <p role="status" className="preparing">
            {t('photo.opening')}
          </p>
        )}
      </Dialog>
    )

  return (
    <PhotoReview
      file={file}
      automatic={group.active}
      existing={{ piece, group, canReview }}
      profile={profile}
      position={position}
      fail={fail}
      skip={() => advance()}
      cancel={cancel}
      accept={({ blob, colors }) =>
        advance({
          piece,
          colors,
          ...(blob !== file ? { file: blob, key: uniqueId() } : {}),
        })
      }
    />
  )
}

function Compare({
  draft,
  include,
  outdated,
  toggle,
  disabled,
}: {
  draft: Draft
  include: boolean
  outdated: boolean
  toggle: () => void
  disabled: boolean
}) {
  const { piece, file, colors } = draft
  const newColors = !!colors?.length && colors.join() !== piece.colors?.join()
  return (
    <label className="photo-change" data-include={include}>
      <input
        type="checkbox"
        disabled={disabled}
        checked={include}
        onChange={toggle}
        aria-label={t('edits.apply', { name: piece.name })}
      />
      <span className="photo-pair" aria-hidden="true">
        <span className="shot">
          <Photo piece={piece} lazy />
        </span>
        <ArrowRight size={14} />
        <span className="shot">
          {file ? (
            <NearViewport>
              <Thumbnail file={file} />
            </NearViewport>
          ) : (
            <Photo piece={piece} lazy />
          )}
        </span>
      </span>
      <span className="photo-change-name">
        <strong>{piece.name}</strong>
        <span>
          {outdated
            ? t('edits.changed')
            : !file
              ? t('edits.colors')
              : newColors
                ? t('edits.both')
                : t('edits.photo')}
        </span>
        {newColors && (
          <span className="new-swatches">
            <PieceSwatches colors={piece.colors} />
            {!!piece.colors?.length && <ArrowRight aria-hidden="true" size={13} />}
            <PieceSwatches colors={colors} />
          </span>
        )}
      </span>
    </label>
  )
}

function Confirm({
  wardrobe,
  edits,
  write,
  error,
  finish,
  close,
}: Omit<Props, 'pieces'> & { edits: Draft[] }) {
  const [ignored, setIgnored] = useState(new Set<string>())
  const [busy, setBusy] = useState(false)
  const [discard, ask] = useState(false)
  const selected = edits.filter(({ piece }) => !ignored.has(piece.id))
  const count = selected.length
  const current = new Map(wardrobe.closet.map((piece) => [piece.id, piece]))
  const outdated = (piece: Piece) => {
    const other = current.get(piece.id)
    return !busy && (!other || !samePiece(other, piece))
  }
  const stale = selected.some(({ piece }) => outdated(piece))
  async function save() {
    if (busy || stale || !count) return
    const next = applyPhotoEdits(wardrobe, selected)
    if (next === wardrobe) return
    setBusy(true)
    const photos = new Map<string, Blob>()
    for (const { key, file } of selected) if (key && file) photos.set(key, file)
    if (
      await write(next, {
        photos,
        undo: () => (count === 1 ? t('notice.updated') : t('edits.updated', { count })),
      })
    )
      finish()
    else setBusy(false)
  }
  if (discard) return <DiscardChanges resume={() => ask(false)} discard={close} />
  return (
    <Dialog title={t('edits.review')} className="photo-changes" close={() => !busy && ask(true)}>
      <div className="photo-changes-body">
        <p>{t('edits.warning')}</p>
        {edits.map((draft) => (
          <Compare
            key={draft.piece.id}
            draft={draft}
            disabled={busy}
            outdated={outdated(draft.piece)}
            include={!ignored.has(draft.piece.id)}
            toggle={() => {
              const next = new Set(ignored)
              if (!next.delete(draft.piece.id)) next.add(draft.piece.id)
              setIgnored(next)
            }}
          />
        ))}
        <div className="finish-edits">
          {stale || error ? (
            <p role="alert" className="problem">
              {stale ? t('edits.conflict') : error}
            </p>
          ) : (
            <span className="hint" role="status">
              {t('edits.selected', { count, total: edits.length })}
            </span>
          )}
          <div className="form-end">
            <button type="button" className="button plain" disabled={busy} onClick={close}>
              {t('edits.discard')}
            </button>
            <button
              type="button"
              className="button solid"
              disabled={!count || busy || stale}
              onClick={() => void save()}
            >
              {busy ? t('common.saving') : t('common.saveChanges')}
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  )
}

export function EditPhotos({ pieces, ...props }: Props) {
  const [index, show] = useState(0)
  const [edits, stage] = useState<Draft[]>([])
  const [automatic, carry] = useState(false)
  useUnloadWarning(edits.length > 0)
  const piece = pieces[index]
  const total = pieces.length
  if (!piece) return <Confirm {...props} edits={edits} />
  const remaining = total - index - 1
  function review() {
    if (edits.length) show(total)
    else props.close()
  }
  function advance(edit?: Draft) {
    if (edit) stage([...edits, edit])
    if (!edit && !remaining) review()
    else show(index + 1)
  }
  return (
    <Editor
      key={piece.id}
      piece={piece}
      profile={props.wardrobe.profile}
      group={{ remaining, active: automatic, carry }}
      position={total > 1 ? t('photo.progress', { index: index + 1, total }) : undefined}
      canReview={edits.length > 0}
      advance={advance}
      cancel={review}
    />
  )
}
