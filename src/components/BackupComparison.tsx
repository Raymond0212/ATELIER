import { ArrowLeft, CheckCircle2, CircleAlert, Info } from 'lucide-react'
import { t } from '../i18n'
import type { Comparison } from '../storage/compare'
import { Dialog } from './Dialog'

interface Props {
  report: Comparison
  revision: number
  temporary: boolean
  back: () => void
}

export function BackupComparison({ report, revision, temporary, back }: Props) {
  const { rows, status } = report
  const Icon = status === 'same' ? CheckCircle2 : status === 'different' ? CircleAlert : Info
  const stale = report.revision !== revision
  return (
    <Dialog title={t('compare.title')} close={back} className="manage">
      <div className="manage-body comparison-report">
        {stale ? (
          <p className="problem" role="alert">
            {t('compare.stale')}
          </p>
        ) : (
          <>
            <h3 data-state={status}>
              <Icon size={21} />
              {t(`compare.${status}`)}
            </h3>
            {temporary && <p>{t('compare.temporary')}</p>}
            {status === 'same' && <p>{t('compare.full')}</p>}
            {status === 'different' && <p>{t('compare.differences')}</p>}
            {rows.some((row) => row.status === 'omitted') && <p>{t('compare.excluded')}</p>}
            <table aria-label={t('compare.title')}>
              <thead>
                <tr>
                  <th scope="col">{t('compare.section')}</th>
                  <th scope="col">{t('compare.local')}</th>
                  <th scope="col">{t('compare.file')}</th>
                  <th scope="col">{t('compare.result')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key} data-state={row.status}>
                    <th scope="row">{t(`compare.${row.key}`)}</th>
                    <td>{row.local ?? '–'}</td>
                    <td>{row.file ?? '–'}</td>
                    <td>
                      {row.status === 'same'
                        ? t('compare.matched')
                        : row.status === 'omitted'
                          ? t('compare.skipped')
                          : t('compare.changed')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        <p className="hint">{t('compare.note')}</p>
        <button className="button outline wide" type="button" onClick={back}>
          <ArrowLeft size={16} /> {t('parts.back')}
        </button>
      </div>
    </Dialog>
  )
}
