import { useState } from 'react'
import { validColor } from '../domain/color'
import { fabricStory } from '../domain/draping'
import { titleCase } from '../domain/labels'
import type { ColorProfile } from '../domain/types'
import { PhotoPicker } from './Capture'
import { ColorField } from './ColorFields'
import { ColorSampler } from './ColorSampler'
import { Dialog } from './Dialog'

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
    <Dialog title="Check a fabric" close={close}>
      <div className="check-fabric">
        <h3>
          Try a color <em>near your face.</em>
        </h3>
        <p>Take a photo in daylight. Sample the fabric away from shadows and bright reflections.</p>
        <PhotoPicker purpose="fabric" onFiles={(files) => load(files[0])} />
        <p className="hint">
          The photo stays on this device and is discarded after sampling. This check adds nothing to
          your closet.
        </p>
        <div className="check-color">
          <ColorField title="Fabric" color={hex} change={setHex} />
          <div className="check-result" role="status">
            {story ? (
              <>
                <span className="cloth-chip" aria-hidden="true" style={{ backgroundColor: hex }}>
                  <i className="skin-chip" style={{ backgroundColor: profile.swatch }} />
                </span>
                {titleCase(story.contrast)} contrast
              </>
            ) : hex ? (
              'Use six hex digits.'
            ) : (
              'Or pick a color or enter its hex code.'
            )}
          </div>
        </div>
        <button
          type="button"
          className="button solid wide"
          disabled={!story}
          onClick={() => compare(hex.toLowerCase())}
        >
          Compare with skin
        </button>
      </div>
    </Dialog>
  )
}
