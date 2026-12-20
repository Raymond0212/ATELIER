import { Camera, Images } from 'lucide-react'
import { type ChangeEvent, useRef } from 'react'
import { t } from '../i18n'
import { Emphasis } from './Emphasis'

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
        aria-label={
          skin
            ? t('capture.skinCamera')
            : fabric
              ? t('capture.fabricCamera')
              : t('capture.cameraPhoto')
        }
        onChange={pick}
      />
      <input
        type="file"
        ref={library}
        hidden
        accept={formats}
        multiple={multiple}
        aria-label={
          skin
            ? t('capture.skinPhoto')
            : fabric
              ? t('capture.fabricPhoto')
              : t('capture.garmentPhoto')
        }
        onChange={pick}
      />
      <button
        type="button"
        className={first || skin ? 'button solid' : 'button outline'}
        onClick={() => camera.current?.click()}
      >
        <Camera size={18} />
        {first ? t('capture.first') : skin ? t('capture.selfie') : t('capture.camera')}
      </button>
      <button type="button" className="button outline" onClick={() => library.current?.click()}>
        <Images size={18} />
        {first ? t('capture.pick') : t('capture.library')}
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
  laundry,
}: Pick<CaptureProps, 'onFiles'> & {
  manual: () => void
  archived?: () => void
  laundry?: () => void
}) {
  return (
    <section className="welcome">
      <SwatchBook />
      <div className="welcome-copy">
        <span className="eyebrow">{t('welcome.eyebrow')}</span>
        {archived || laundry ? (
          <>
            <h1>
              <Emphasis text={t('welcome.bring')} />
            </h1>
            <p>{t(laundry ? 'laundry.empty' : 'welcome.archived')}</p>
            {laundry && (
              <button className="button solid wide" type="button" onClick={laundry}>
                {t('laundry.view')}
              </button>
            )}
            {archived && (
              <button
                className={laundry ? 'button plain wide' : 'button solid wide'}
                type="button"
                onClick={archived}
              >
                {t('welcome.viewArchive')}
              </button>
            )}
            <button className="button manual-entry" type="button" onClick={manual}>
              {t('welcome.add')}
            </button>
          </>
        ) : (
          <>
            <h1>
              <Emphasis text={t('welcome.start')} />
            </h1>
            <p>{t('welcome.intro')}</p>
            <PhotoPicker first multiple onFiles={onFiles} />
            <button className="button manual-entry" type="button" onClick={manual}>
              {t('welcome.manual')}
            </button>
          </>
        )}
        <p className="privacy">{t('welcome.privacy')}</p>
      </div>
    </section>
  )
}
