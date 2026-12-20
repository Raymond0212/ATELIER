import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { t } from './i18n'
import { DatabaseContext, type Session, startSession, temporarySession } from './storage/session'
import './styles/base.css'
import './styles/lookbook.css'
import './styles/archive.css'
import './styles/organize.css'
import './styles/dialog.css'
import './styles/backup-comparison.css'
import './styles/insights.css'
import './styles/price.css'
import './styles/palette.css'
import './styles/plan.css'
import './styles/personal.css'
import './styles/guides.css'
import './styles/photo.css'
import './styles/queue.css'
import './styles/quick-add.css'
import './styles/edit-photos.css'
import './styles/my-colors.css'
import './styles/draping.css'
import './styles/color-card.css'
import './styles/updates.css'
import './styles/board.css'
import './styles/calendar.css'
import './styles/month.css'
import './styles/history.css'
import './styles/laundry.css'
import './styles/packing.css'
import './styles/week.css'
import './styles/landscape.css'
import './styles/chinese.css'

const element = document.getElementById('root')
if (!element) throw new Error('Missing root')
const root = createRoot(element)
let started = false
const waiting = window.setTimeout(() => {
  root.render(
    <main className="opening">
      <h1 className="brand">ATELIER</h1>
      <p className="hint" role="status">
        {t('boot.opening')}
      </p>
      <button
        className="button outline"
        type="button"
        onClick={() => void temporarySession().then(open)}
      >
        {t('boot.temporary')}
      </button>
    </main>,
  )
}, 1200)

function open(session: Session) {
  // A pending read may finish after the user chose a temporary session.
  if (started) return session.storage.close()
  started = true
  window.clearTimeout(waiting)
  root.render(
    <StrictMode>
      <DatabaseContext.Provider value={session.storage}>
        <App session={session} />
      </DatabaseContext.Provider>
    </StrictMode>,
  )
}

void startSession().then(open)
