import { useState } from 'react'
import { validColor } from '../domain/color'
import { fabricStory } from '../domain/draping'
import { labelFor } from '../domain/labels'
import type { ColorProfile } from '../domain/types'
import { t } from '../i18n'
import { PhotoPicker } from './Capture'
import { ColorField } from './ColorFields'
import { ColorSampler } from './ColorSampler'
import { Dialog } from './Dialog'
import { Emphasis } from './Emphasis'

interface Props {
  sample?: string
  profile: ColorProfile
  close: () => void
  compare: (hex: string) => void
}

// A sample is transient. The photo exists only while the dropper is open,
// and neither it nor the sampled color becomes part of a wardrobe entry.
export function FabricCheck({ profile, sample, close, compare }: Props) {
  const [file, load] = useState<File>()
  const [hex, setHex] = useState(sample ?? '')
  const story = validColor(hex) ? fabricStory(hex, profile) : null
  if (file)
    return <ColorSampler file={file} compare select={compare} close={() => load(undefined)} />
  return (
    <Dialog title={t('fabric.check')} close={close}>
      <div className="check-fabric">
        <h3>
          <Emphasis text={t('fabric.try')} />
        </h3>
        <p>{t('fabric.daylight')}</p>
        <PhotoPicker purpose="fabric" onFiles={(files) => load(files[0])} />
        <p className="hint">{t('fabric.privacy')}</p>
        <div className="check-color">
          <ColorField title={t('fabric.label')} color={hex} change={setHex} />
          <div className="check-result" role="status">
            {story ? (
              <>
                <span className="cloth-chip" aria-hidden="true" style={{ backgroundColor: hex }}>
                  <i className="skin-chip" style={{ backgroundColor: profile.swatch }} />
                </span>
                {t('color.contrast', { level: labelFor(story.contrast) })}
              </>
            ) : hex ? (
              t('fabric.invalid')
            ) : (
              t('fabric.manual')
            )}
          </div>
        </div>
        <button
          type="button"
          className="button solid wide"
          disabled={!story}
          onClick={() => compare(hex.toLowerCase())}
        >
          {t('sampler.compare')}
        </button>
      </div>
    </Dialog>
  )
}
