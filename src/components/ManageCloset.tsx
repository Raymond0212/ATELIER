import { ChevronRight, Download, FolderOpen } from 'lucide-react'
import { useState } from 'react'
import type { Wardrobe } from '../domain/types'
import { useUpdateGuard } from '../pwa/activation'
import type { AppVersion } from '../pwa/useAppUpdates'
// A second tab may still show the previous release after an update. Keep
// ZIP I/O available even after its old service worker cache is retired.
import { downloadBackup, readBackup } from '../storage/backup'
import { recoverWardrobe } from '../storage/database'
import type { Merge } from '../storage/merge'
import { useStorage, type Write } from '../storage/session'
import { AppUpdates, OfflineBadge } from './AppUpdates'
import { BackupReview, ConfirmReplacement, counts, type Preview } from './BackupReview'
import { Dialog } from './Dialog'
import { MyColorsLink } from './MyColors'
import { OfflineTools } from './OfflineTools'

interface Props {
  version: AppVersion
  personalize: () => void
  wardrobe: Wardrobe
  write: Write
  merge: (addition: Merge) => Promise<void>
  close: () => void
  error: string
  temporary: boolean
  damaged: boolean
}
async function checkPhoto(blob: Blob) {
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    if (image.naturalWidth > 1280 || image.naturalHeight > 1280) throw new Error()
  } catch {
    throw new Error('A photo in this backup could not be read. Please try a different backup.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function ManageCloset({
  version,
  wardrobe,
  personalize,
  write,
  merge,
  close,
  error,
  temporary,
  damaged,
}: Props) {
  const storage = useStorage()
  const [includeProfile, include] = useState(false)
  const [filesBusy, setFilesBusy] = useState(false)
  const [waiting, setWaiting] = useState('')
  const [problem, setProblem] = useState('')
  const [preview, setPreview] = useState<Preview | null>(null)
  const [confirm, setConfirm] = useState(false)
  useUpdateGuard(!!preview || !!waiting)
  const confirming = confirm && preview && (waiting || preview.base === wardrobe)
  async function run(label: string, action: () => Promise<void>) {
    if (waiting) return
    setWaiting(label)
    setProblem('')
    try {
      await action()
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'The file could not be read.')
    } finally {
      setWaiting('')
    }
  }
  function download() {
    void run('Preparing backup…', async () => {
      await downloadBackup(wardrobe, storage.photo, includeProfile ? 'with-profile' : 'wardrobe')
    })
  }
  function review(file?: File) {
    if (!file) return
    void run('Checking backup…', async () => {
      const backup = await readBackup(file)
      for (const photo of backup.photos.values()) await checkPhoto(photo)
      setPreview({ ...backup, base: wardrobe })
    })
  }
  function change(next: Wardrobe, message: string, photos?: Map<string, Blob>) {
    void run('Saving…', async () => {
      if (await write(next, { message, photos })) close()
    })
  }

  function replace(backup: Preview) {
    const restored =
      backup.wardrobe.profile || !wardrobe.profile
        ? backup.wardrobe
        : { ...backup.wardrobe, profile: wardrobe.profile }
    if (!damaged) return change(restored, 'Wardrobe restored', backup.photos)
    void run('Restoring backup…', async () => {
      await recoverWardrobe(restored, backup.photos)
      window.location.reload()
    })
  }

  return (
    <Dialog
      key={confirming ? 'confirm' : 'manage'}
      title={
        confirming
          ? 'Replace your wardrobe?'
          : preview?.selection
            ? 'Import pieces?'
            : preview
              ? 'Restore backup?'
              : 'Manage closet'
      }
      close={confirming ? () => setConfirm(false) : close}
      className="manage"
      action={
        preview || waiting ? null : <MyColorsLink profile={wardrobe.profile} open={personalize} />
      }
    >
      <div className="manage-body">
        {confirming ? (
          <ConfirmReplacement
            preview={preview}
            busy={!!waiting}
            damaged={damaged}
            back={() => setConfirm(false)}
            replace={replace}
          />
        ) : preview ? (
          <BackupReview
            preview={preview}
            current={wardrobe}
            temporary={temporary}
            damaged={damaged}
            busy={!!waiting}
            review={(next) => {
              setConfirm(false)
              setPreview(next)
            }}
            replace={(backup) => {
              const { base } = backup
              if (
                damaged ||
                base.closet.length ||
                base.archived?.length ||
                base.saved.length ||
                base.calendar?.length ||
                base.profile
              )
                setConfirm(true)
              else replace(backup)
            }}
            merge={(additions) => void run('Adding pieces and looks…', () => merge(additions))}
          />
        ) : (
          <>
            <div className="storage-info">
              <span className="eyebrow">{counts(wardrobe)}</span>
              <p>
                {damaged
                  ? 'Your saved wardrobe could not be read. Changes here last only in this tab. Restore a backup to replace the unreadable copy.'
                  : temporary
                    ? 'Storage is unavailable. Download a backup before closing this tab.'
                    : 'Your wardrobe lives in this browser. Download a backup before switching devices or clearing site data.'}
              </p>
              <OfflineBadge ready={version.enabled} />
              {!!wardrobe.calendar?.length && (
                <p>Full backups include your calendar and wear history.</p>
              )}
            </div>
            {version.available && (
              <AppUpdates version={version} inactive={!!waiting || filesBusy} />
            )}
            {wardrobe.profile && (
              <label className="profile-export">
                <input
                  type="checkbox"
                  checked={includeProfile}
                  onChange={(e) => include(e.currentTarget.checked)}
                  disabled={!!waiting || version.applying}
                />
                Include my skin swatch and color preferences in this ZIP
              </label>
            )}
            <div className="settings-list">
              <button type="button" onClick={download} disabled={!!waiting || version.applying}>
                <Download size={19} />
                Download backup
                <ChevronRight size={16} />
              </button>
              <label>
                <FolderOpen size={19} />
                Restore backup
                <input
                  type="file"
                  className="sr-only"
                  aria-label="Restore backup"
                  accept=".zip,application/zip"
                  disabled={!!waiting || version.applying}
                  onChange={(event) => {
                    review(event.target.files?.[0])
                    event.target.value = ''
                  }}
                />
                <ChevronRight size={16} />
              </label>
            </div>
            <p className="hint">
              The ZIP includes your uploaded photos. Keep it somewhere private.
            </p>
            {!temporary && (
              <OfflineTools wardrobe={wardrobe} onBusy={setFilesBusy} inactive={version.applying} />
            )}
            {!version.available && (
              <AppUpdates version={version} inactive={!!waiting || filesBusy} />
            )}
          </>
        )}
        <p className="hint">
          © 2026 ATELIER contributors · No warranty ·{' '}
          <a href="https://github.com/Raymond0212/ATELIER/blob/master/LICENSE">GPLv3 only</a> ·{' '}
          <a
            href={`https://github.com/Raymond0212/ATELIER/tree/${import.meta.env.VITE_SOURCE_REVISION || 'master'}`}
          >
            Source code
          </a>
        </p>
        {waiting && (
          <p className="hint" role="status">
            {waiting}
          </p>
        )}
        {(problem || error) && (
          <p className="problem" role="alert">
            {problem || error}
          </p>
        )}
      </div>
    </Dialog>
  )
}
