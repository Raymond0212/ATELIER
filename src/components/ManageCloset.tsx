import { ChevronRight, Download, FolderOpen } from 'lucide-react'
import { useState } from 'react'
import type { Wardrobe } from '../domain/types'
import { LocalizedError, type PlainKey, t } from '../i18n'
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
import { LanguagePicker } from './LanguagePicker'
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
    throw new LocalizedError('backup.badPhoto')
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
  const [problem, setProblem] = useState<PlainKey | ''>('')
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
      setProblem(e instanceof LocalizedError ? e.key : 'backup.failed')
    } finally {
      setWaiting('')
    }
  }
  function download() {
    void run(t('backup.preparing'), async () => {
      await downloadBackup(wardrobe, storage.photo, includeProfile ? 'with-profile' : 'wardrobe')
    })
  }
  function review(file?: File) {
    if (!file) return
    void run(t('backup.checking'), async () => {
      const backup = await readBackup(file)
      for (const photo of backup.photos.values()) await checkPhoto(photo)
      setPreview({ ...backup, base: wardrobe })
    })
  }
  function change(next: Wardrobe, message: () => string, photos?: Map<string, Blob>) {
    void run(t('common.saving'), async () => {
      if (await write(next, { message, photos })) close()
    })
  }

  function replace(backup: Preview) {
    const restored =
      backup.wardrobe.profile || !wardrobe.profile
        ? backup.wardrobe
        : { ...backup.wardrobe, profile: wardrobe.profile }
    if (!damaged) return change(restored, () => t('backup.restored'), backup.photos)
    void run(t('backup.restoring'), async () => {
      await recoverWardrobe(restored, backup.photos)
      window.location.reload()
    })
  }

  return (
    <Dialog
      key={confirming ? 'confirm' : 'manage'}
      title={
        confirming
          ? t('backup.confirmTitle')
          : preview?.selection
            ? t('backup.importTitle')
            : preview
              ? t('backup.restoreTitle')
              : t('manage.title')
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
            merge={(additions) => void run(t('backup.adding'), () => merge(additions))}
          />
        ) : (
          <>
            <LanguagePicker disabled={!!waiting || filesBusy || version.applying} />
            <div className="storage-info">
              <span className="eyebrow">{counts(wardrobe)}</span>
              <p>
                {damaged
                  ? t('manage.damaged')
                  : temporary
                    ? t('manage.temporary')
                    : t('manage.local')}
              </p>
              <OfflineBadge ready={version.enabled} />
              {!!wardrobe.calendar?.length && <p>{t('manage.history')}</p>}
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
                {t('manage.include')}
              </label>
            )}
            <div className="settings-list">
              <button type="button" onClick={download} disabled={!!waiting || version.applying}>
                <Download size={19} />
                {t('manage.download')}
                <ChevronRight size={16} />
              </button>
              <label>
                <FolderOpen size={19} />
                {t('manage.restore')}
                <input
                  type="file"
                  className="sr-only"
                  aria-label={t('manage.restore')}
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
            <p className="hint">{t('manage.privacy')}</p>
            {!temporary && (
              <OfflineTools wardrobe={wardrobe} onBusy={setFilesBusy} inactive={version.applying} />
            )}
            {!version.available && (
              <AppUpdates version={version} inactive={!!waiting || filesBusy} />
            )}
          </>
        )}
        <p className="hint credits">
          {t('manage.copyright')}{' '}
          <a href="https://github.com/Raymond0212/ATELIER/blob/master/LICENSE">
            {t('manage.license')}
          </a>{' '}
          ·{' '}
          <a
            href={`https://github.com/Raymond0212/ATELIER/tree/${import.meta.env.VITE_SOURCE_REVISION || 'master'}`}
          >
            {t('manage.source')}
          </a>
        </p>
        {waiting && (
          <p className="hint" role="status">
            {waiting}
          </p>
        )}
        {(problem || error) && (
          <p className="problem" role="alert">
            {problem ? t(problem) : error}
          </p>
        )}
      </div>
    </Dialog>
  )
}
