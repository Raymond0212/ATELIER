import { Crop, Pipette, Trash2 } from 'lucide-react'
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { nameForPhoto } from '../domain/capture'
import { colorInfo, validColor } from '../domain/color'
import { samePiece, uniqueId } from '../domain/identity'
import { weatherLabel } from '../domain/labels'
import type { TagSet } from '../domain/organize'
import { nearFace } from '../domain/personal'
import { parsePrice } from '../domain/price'
import {
  type Category,
  type ColorProfile,
  categories,
  climates,
  type Piece,
  styles,
  tones,
} from '../domain/types'
import { t } from '../i18n'
import { useUnloadWarning } from '../pwa/activation'
import { useStorage } from '../storage/session'
import { PhotoPicker } from './Capture'
import { CaptureQueue, type Queue, QueueButton, shots } from './CaptureQueue'
import { ColorFields } from './ColorFields'
import { ColorSampler } from './ColorSampler'
import { Dialog, DiscardChanges } from './Dialog'
import { Dropdown } from './Dropdown'
import { SkinPreview } from './FabricNotes'
import { Photo, studioPhoto } from './Photo'
import { type PhotoAdjustments, PhotoReview, type ReviewedPhoto } from './PhotoReview'
import { PriceEditor, priceDraft } from './Price'
import { PieceTags } from './Tags'

interface Props {
  profile?: ColorProfile
  existing: Piece[]
  piece?: Piece
  category: Category
  close: () => void
  save: (piece: Piece, photos?: Map<string, Blob>, quick?: boolean) => Promise<boolean>
  error: string
  conflict: string
}
export function PieceForm({ files, ...props }: Props & { files?: File[] }) {
  const [file, setFile] = useState(files?.[0])
  const [pending, change] = useState(() => shots(files?.slice(1) ?? []))
  const [index, setIndex] = useState(0)
  const [automatic, prepare] = useState(false)
  const [tags, carry] = useState<TagSet>()
  function next() {
    if (!pending.length) return props.close()
    setFile(pending[0].file)
    prepare(!!pending[0].automatic)
    change(pending.slice(1))
    setIndex(index + 1)
  }
  const total = index + 1 + pending.length
  return (
    <PieceEntry
      key={index}
      {...props}
      file={file}
      automatic={automatic}
      next={next}
      position={total > 1 ? t('piece.progress', { index: index + 1, total }) : undefined}
      queue={{ pending, change }}
      tags={tags}
      carry={carry}
    />
  )
}
interface EntryProps extends Props {
  file?: File
  automatic: boolean
  position?: string
  next: () => void
  queue: Queue
  tags?: TagSet
  carry: (tags?: TagSet) => void
}
function PieceEntry({
  piece,
  profile,
  category,
  close,
  save,
  error,
  conflict,
  file,
  automatic,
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
  const [adjustments, setAdjustments] = useState<PhotoAdjustments>()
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
  const [input, setInput] = useState(() => priceDraft(piece, existing))
  const price = parsePrice(input.amount, input.currency)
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
  const name = suggestedName || draft.name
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
      setProblem(t('piece.photoMissing'))
    } finally {
      setBusy(false)
    }
  }
  function accept({ blob, colors, suggestions, adjustments }: ReviewedPhoto) {
    setAdjustments(adjustments)
    setSource(review)
    setSuggestions(suggestions ?? colors)
    if (suggestions) setManualColors(true)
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
  const canSubmit =
    !writing && !busy && !problem && !conflict && !!name.trim() && validColors && price !== null
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSubmit) return
    await store({ ...draft, price, name: name.trim() }, photo)
  }
  async function quickSave({ blob, colors }: ReviewedPhoto, category: Category) {
    const name = nameForPhoto(category, colors[0], names)
    return store({ ...draft, category, colors, name }, blob, true)
  }
  async function store(item: Piece, image: Blob | null, quick = false) {
    setWriting(true)
    const newKey = uniqueId()
    const saved = await save(
      {
        ...item,
        photo: image ? newKey : item.photo,
        tone: item.colors?.[0] ? colorInfo(item.colors[0]).tone : item.tone,
      },
      image ? new Map([[newKey, image]]) : undefined,
      quick && !queue.pending.length,
    )
    if (saved) {
      const { seasons, occasions } = draft
      carry(repeat && (seasons?.length || occasions?.length) ? { seasons, occasions } : undefined)
      next()
    } else setWriting(false)
    return saved
  }
  const changed = !!photo || price === null || !samePiece({ ...draft, price }, original.current)
  useUnloadWarning(changed || !!review || queue.pending.length > 0)
  function dismiss() {
    if (writing) return
    if (busy || position || changed) setDiscard(true)
    else close()
  }
  if (discard) return <DiscardChanges resume={() => setDiscard(false)} discard={close} />
  if (adding && photo)
    return <CaptureQueue current={photo} {...queue} close={() => showQueue(false)} />
  if (review)
    return (
      <PhotoReview
        profile={profile}
        file={review}
        automatic={automatic && review === file && !source}
        queue={piece ? undefined : queue}
        initial={review === source ? adjustments : undefined}
        skip={next}
        position={position}
        cancel={() => setReview(undefined)}
        accept={accept}
        quickSave={!piece && !changed && !typed && !manualColors ? quickSave : undefined}
        saveError={error}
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
      title={piece ? t('piece.edit') : t('piece.addToCloset')}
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
              {t('piece.skip')}
            </button>
          </div>
        )}
        <div className="piece-capture full">
          {showPhoto && (
            <div className="chosen-photo">
              <button
                type="button"
                aria-label={t('piece.adjust')}
                className="adjust"
                onClick={() => void openPhoto('frame')}
                disabled={busy || writing}
              >
                {preview ? (
                  <img src={preview} alt={t('piece.preview')} />
                ) : (
                  piece && <Photo piece={piece} />
                )}
                <span className="eyebrow">
                  <Crop size={14} />
                  {t('common.adjust')}
                </span>
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={t('piece.removePhoto')}
                disabled={busy || writing}
                onClick={() => {
                  setSource(undefined)
                  setAdjustments(undefined)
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
              {showPhoto ? t('piece.keepPhoto') : t('piece.withoutPhoto')}
            </button>
          </div>
        )}
        <label className="field full">
          <span className="between">
            <span className="eyebrow">{t('piece.name')}</span>
            {suggestedName && (
              <span className="hint auto-name" aria-hidden="true">
                {t('piece.suggested')}
              </span>
            )}
          </span>
          <input
            placeholder={t('piece.example')}
            name="name"
            required
            maxLength={80}
            value={name}
            onFocus={(e) => {
              if (suggestedName) e.currentTarget.select()
            }}
            onChange={(e) => {
              rename(true)
              setDraft({ ...draft, name: e.target.value })
            }}
          />
        </label>
        <Dropdown
          title={t('piece.category')}
          options={categories}
          name="category"
          value={draft.category}
          change={(category) => setDraft({ ...draft, category })}
        />
        <Dropdown
          title={t('piece.style')}
          options={styles}
          name="style"
          value={draft.style}
          change={(style) => setDraft({ ...draft, style })}
        />
        {draft.category === 'outerwear' && <p className="hint full">{t('piece.layerHint')}</p>}
        {draft.category === 'dress' && <p className="hint full">{t('piece.dressHint')}</p>}
        <ColorFields
          showPalette={!showPhoto}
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
        {draft.colors && nearFace(draft) && <SkinPreview profile={profile} colors={draft.colors} />}
        {!draft.colors && (
          <Dropdown
            title={t('piece.tone')}
            options={tones}
            name="tone"
            value={draft.tone}
            change={(tone) => setDraft({ ...draft, tone })}
          />
        )}
        <Dropdown
          title={t('piece.weather')}
          options={climates}
          label={weatherLabel}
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
            {t('piece.sample')}
          </button>
        )}
        <div className="full">
          <PriceEditor input={input} price={price} change={setInput} />
          <PieceTags tags={draft} change={(tags) => setDraft({ ...draft, ...tags })} />
        </div>
        {!!queue.pending.length && !!(draft.seasons?.length || draft.occasions?.length) && (
          <label className="repeat-tags full">
            <input
              type="checkbox"
              checked={repeat}
              onChange={(e) => repeatTags(e.currentTarget.checked)}
            />
            {t('piece.carry')}
          </label>
        )}
        {piece && <p className="hint full">{t('piece.editHint')}</p>}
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
            {t('common.cancel')}
          </button>
          <button className="button solid" type="submit" disabled={!canSubmit}>
            {piece ? t('common.saveChanges') : t('piece.save')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
