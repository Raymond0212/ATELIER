import { Crop, Pipette, Trash2 } from 'lucide-react'
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { nameForPhoto } from '../domain/capture'
import { colorInfo, validColor } from '../domain/color'
import type { Frame } from '../domain/framing'
import { samePiece, uniqueId } from '../domain/identity'
import type { TagSet } from '../domain/organize'
import { type Category, categories, climates, type Piece, styles, tones } from '../domain/types'
import { useStorage } from '../storage/session'
import { PhotoPicker } from './Capture'
import { CaptureQueue, type Queue, QueueButton, shots } from './CaptureQueue'
import { ColorFields } from './ColorFields'
import { ColorSampler } from './ColorSampler'
import { Dialog, DiscardChanges } from './Dialog'
import { Dropdown } from './Dropdown'
import { Photo, studioPhoto } from './Photo'
import { PhotoReview, type ReviewedPhoto } from './PhotoReview'
import { PieceTags } from './Tags'

interface Props {
  existing: Piece[]
  piece?: Piece
  category: Category
  close: () => void
  save: (piece: Piece, photos?: Map<string, Blob>) => Promise<boolean>
  error: string
  conflict: string
}
export function PieceForm({ files, ...props }: Props & { files?: File[] }) {
  const [file, setFile] = useState(files?.[0])
  const [pending, change] = useState(() => shots(files?.slice(1) ?? []))
  const [index, setIndex] = useState(0)
  const [tags, carry] = useState<TagSet>()
  function next() {
    if (!pending.length) return props.close()
    setFile(pending[0].file)
    change(pending.slice(1))
    setIndex(index + 1)
  }
  const total = index + 1 + pending.length
  return (
    <PieceEntry
      key={index}
      {...props}
      file={file}
      next={next}
      position={total > 1 ? `Piece ${index + 1} of ${total}` : undefined}
      queue={{ pending, change }}
      tags={tags}
      carry={carry}
    />
  )
}
interface EntryProps extends Props {
  file?: File
  position?: string
  next: () => void
  queue: Queue
  tags?: TagSet
  carry: (tags?: TagSet) => void
}
function PieceEntry({
  piece,
  category,
  close,
  save,
  error,
  conflict,
  file,
  position,
  next,
  existing,
  queue,
  tags,
  carry,
}: EntryProps) {
  const storage = useStorage()
  const [review, setReview] = useState<Blob | undefined>(file)
  const [source, setSource] = useState<Blob>()
  const [frame, setFrame] = useState<Frame>()
  const [mask, setMask] = useState<HTMLCanvasElement>()
  const [sample, setSample] = useState<Blob>()
  const [manualColors, setManualColors] = useState(!!piece?.colors?.length)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [draft, setDraft] = useState<Piece>(
    () =>
      piece ?? {
        id: uniqueId(),
        category,
        name: '',
        photo: null,
        tone: 'neutral',
        style: 'casual',
        weather: 'mild',
        ...tags,
      },
  )
  const original = useRef(draft)
  const [typed, rename] = useState(false)
  const [adding, showQueue] = useState(false)
  const [repeat, repeatTags] = useState(!!tags)
  const names = useMemo(() => existing.map((p) => p.name), [existing])
  const suggestedName =
    !piece && !typed && draft.colors?.[0]
      ? nameForPhoto(draft.category, draft.colors[0], names)
      : ''
  const [discard, setDiscard] = useState(false)
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [preview, setPreview] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [writing, setWriting] = useState(false)
  const name = photo && suggestedName ? suggestedName : draft.name
  useEffect(() => {
    if (!photo) {
      setPreview('')
      return
    }
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  function upload([first, ...rest]: File[]) {
    if (!first) return
    setProblem('')
    setReview(first)
    if (rest.length && !piece) queue.change([...queue.pending, ...shots(rest)])
  }
  async function openPhoto(mode: 'frame' | 'color') {
    const show = mode === 'frame' ? setReview : setSample
    const local = mode === 'frame' ? source : photo
    if (local) return show(local)
    if (!draft.photo) return
    setBusy(true)
    try {
      const path = studioPhoto(draft.photo)
      const file = path ? await (await fetch(path)).blob() : await storage.photo(draft.photo)
      if (!file) throw new Error()
      show(file)
    } catch {
      setProblem('This photo is unavailable. Choose a replacement or keep the current entry.')
    } finally {
      setBusy(false)
    }
  }
  function accept({ blob, colors, frame, mask }: ReviewedPhoto) {
    setFrame(frame)
    setMask(mask)
    setSource(review)
    setSuggestions(colors)
    setPhoto(blob)
    if (!manualColors && colors.length)
      setDraft({ ...draft, colors, tone: colorInfo(colors[0]).tone })
    setReview(undefined)
    setProblem('')
  }
  function changeColors(colors: string[]) {
    setManualColors(true)
    setDraft({ ...draft, colors: colors.length ? colors : undefined })
  }
  const validColors = !draft.colors || draft.colors.every(validColor)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (writing || busy || problem || conflict || !name.trim() || !validColors) return
    setWriting(true)
    const newKey = uniqueId()
    const saved = await save(
      {
        ...draft,
        name: name.trim(),
        photo: photo ? newKey : draft.photo,
        tone: draft.colors?.[0] ? colorInfo(draft.colors[0]).tone : draft.tone,
      },
      photo ? new Map([[newKey, photo]]) : undefined,
    )
    if (saved) {
      const { seasons, occasions } = draft
      carry(repeat && (seasons?.length || occasions?.length) ? { seasons, occasions } : undefined)
      next()
    } else setWriting(false)
  }
  function dismiss() {
    if (writing) return
    if (busy || photo || position || !samePiece(draft, original.current)) setDiscard(true)
    else close()
  }
  if (discard) return <DiscardChanges resume={() => setDiscard(false)} discard={close} />
  if (adding && photo)
    return <CaptureQueue current={photo} {...queue} close={() => showQueue(false)} />
  if (review)
    return (
      <PhotoReview
        file={review}
        queue={piece ? undefined : queue}
        initialFrame={review === source ? frame : undefined}
        initialMask={review === source ? mask : undefined}
        skip={next}
        position={position}
        cancel={() => setReview(undefined)}
        accept={accept}
        fail={(message) => {
          setProblem(message)
          setReview(undefined)
        }}
      />
    )
  if (sample)
    return (
      <ColorSampler
        file={sample}
        main={draft.colors?.[0]}
        close={() => setSample(undefined)}
        select={(color, accent) => {
          const [first, second] = draft.colors ?? []
          changeColors(accent && first ? [first, color] : second ? [color, second] : [color])
          setSample(undefined)
        }}
      />
    )
  const showPhoto = preview || draft.photo
  return (
    <Dialog
      title={piece ? 'Edit piece' : 'Add to Closet'}
      close={dismiss}
      className="piece-form"
      action={
        photo && !piece && !writing && !busy ? <QueueButton open={() => showQueue(true)} /> : null
      }
    >
      <form onSubmit={submit}>
        {position && (
          <div className="between queue-position full">
            <span className="eyebrow">{position}</span>
            <button className="button plain" type="button" disabled={writing} onClick={next}>
              Skip piece
            </button>
          </div>
        )}
        <div className="piece-capture full">
          {showPhoto && (
            <div className="chosen-photo">
              <button
                type="button"
                aria-label="Adjust photo"
                className="adjust"
                onClick={() => void openPhoto('frame')}
                disabled={busy || writing}
              >
                {preview ? (
                  <img src={preview} alt="Garment preview" />
                ) : (
                  piece && <Photo piece={piece} />
                )}
                <span className="eyebrow">
                  <Crop size={14} />
                  Adjust
                </span>
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Remove photo"
                disabled={busy || writing}
                onClick={() => {
                  setSource(undefined)
                  setMask(undefined)
                  setPhoto(null)
                  setDraft({ ...draft, photo: null })
                  setProblem('')
                }}
              >
                <Trash2 size={18} />
              </button>
            </div>
          )}
          <PhotoPicker onFiles={upload} multiple={!piece && !position} />
        </div>
        {problem && (
          <div className="problem">
            <p role="alert">{problem}</p>
            <button type="button" className="photo-recovery" onClick={() => setProblem('')}>
              {showPhoto ? 'Keep current photo' : 'Continue without a photo'}
            </button>
          </div>
        )}
        <label className="field full">
          <span className="between">
            <span className="eyebrow">Piece name</span>
            {photo && suggestedName && (
              <span className="hint auto-name" aria-hidden="true">
                Suggested
              </span>
            )}
          </span>
          <input
            placeholder="e.g. Cream linen overshirt"
            name="name"
            required
            maxLength={80}
            value={name}
            onFocus={(e) => {
              if (photo && suggestedName) e.currentTarget.select()
            }}
            onChange={(e) => {
              rename(true)
              setDraft({ ...draft, name: e.target.value })
            }}
          />
        </label>
        <Dropdown
          title="Category"
          options={categories}
          name="category"
          value={draft.category}
          change={(category) => setDraft({ ...draft, category })}
        />
        <Dropdown
          title="Style"
          options={styles}
          name="style"
          value={draft.style}
          change={(style) => setDraft({ ...draft, style })}
        />
        {draft.category === 'dress' && (
          <p className="hint full">A dress takes the place of both a top and a bottom.</p>
        )}
        <ColorFields
          colors={draft.colors ?? []}
          change={changeColors}
          suggested={!!photo && !manualColors && suggestions.length > 0}
          reset={
            photo && manualColors && suggestions.length > 0
              ? () => {
                  setDraft({ ...draft, colors: suggestions, tone: colorInfo(suggestions[0]).tone })
                  setManualColors(false)
                }
              : undefined
          }
        />
        {!draft.colors && (
          <Dropdown
            title="Color tone"
            options={tones}
            name="tone"
            value={draft.tone}
            change={(tone) => setDraft({ ...draft, tone })}
          />
        )}
        <Dropdown
          title="Weather"
          options={climates}
          name="weather"
          value={draft.weather}
          change={(weather) => setDraft({ ...draft, weather })}
        />
        {showPhoto && (
          <button
            className={draft.colors ? 'photo-pick' : 'photo-pick full'}
            disabled={busy || writing}
            type="button"
            onClick={() => void openPhoto('color')}
          >
            <Pipette size={17} />
            Pick from photo
          </button>
        )}
        <PieceTags tags={draft} change={(tags) => setDraft({ ...draft, ...tags })} />
        {!!queue.pending.length && !!(draft.seasons?.length || draft.occasions?.length) && (
          <label className="repeat-tags full">
            <input
              type="checkbox"
              checked={repeat}
              onChange={(e) => repeatTags(e.currentTarget.checked)}
            />
            Use these tags for the rest of the queue
          </label>
        )}
        {piece && (
          <p className="hint full">
            Edits also update saved looks. Changing category keeps the original in those looks.
          </p>
        )}
        {(conflict || error) && (
          <p className="problem full" role="alert">
            {conflict || error}
          </p>
        )}
        <div className="form-end full">
          <button
            type="button"
            className="button plain"
            disabled={writing}
            onClick={position ? dismiss : close}
          >
            Cancel
          </button>
          <button
            className="button solid"
            type="submit"
            disabled={busy || !!problem || !!conflict || writing || !name.trim() || !validColors}
          >
            {piece ? 'Save changes' : 'Save piece'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
