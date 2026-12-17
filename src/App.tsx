import { useEffect, useState } from 'react'
import { Assistant } from './components/Assistant.tsx'
import { Companies } from './components/Companies.tsx'
import { Contacts } from './components/Contacts.tsx'
import { Dialer } from './components/Dialer.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { Icon } from './components/Icon.tsx'
import { LinkedIn } from './components/LinkedIn.tsx'
import { Pipeline } from './components/Pipeline.tsx'
import { Report } from './components/Report.tsx'
import { RepairList } from './components/RepairList.tsx'
import { Settings } from './components/Settings.tsx'
import { Today } from './components/Today.tsx'
import { reminders } from './crm/today.ts'
import { useCrm } from './crm/useCrm.ts'
import { usePreferences } from './usePreferences.ts'

const sections = [
  { id: 'oggi', label: 'Oggi', icon: 'today', group: 'Attività' },
  { id: 'dialer', label: 'Weekly Dialer', icon: 'phone', group: 'Attività' },
  { id: 'report', label: 'Report settimanale', icon: 'report', group: 'Attività' },
  { id: 'trattative', label: 'Trattative', icon: 'deals', group: 'Vendite' },
  { id: 'contatti', label: 'Contatti', icon: 'contact', group: 'Vendite' },
  { id: 'aziende', label: 'Aziende', icon: 'company', group: 'Vendite' },
  { id: 'linkedin', label: 'LinkedIn', icon: 'linkedin', group: 'Marketing' },
  // Sta in fondo, senza titolo di gruppo.
  { id: 'settings', label: 'Settings', icon: 'settings', group: '' },
] as const

const groups = ['Attività', 'Vendite', 'Marketing', ''] as const

/** Non è nel menu: si apre dalle schede di contatto e trattativa e dal Dialer. */
const assistant = { id: 'assistente' } as const

/** Indirizzi di prima che restano validi. */
const moved: Record<string, string> = {
  pipeline: 'trattative',
  commerciali: 'settings/commerciali',
}

function sectionFromHash() {
  const hash = window.location.hash.slice(1)
  const [id, area = ''] = (moved[hash] ?? hash).split('/')
  // Un indirizzo che non esiste più, come #dashboard, porta alla prima: Oggi.
  const section =
    [...sections, assistant].find((item) => item.id === id) ?? sections[0]
  return { id: section.id, area }
}

function App() {
  const [current, setCurrent] = useState(sectionFromHash)
  const crm = useCrm()
  const preferences = usePreferences()
  const { due, stalled, recalls } = reminders(crm, preferences)
  const remindersText = [
    due > 0 && `attività ${due}`,
    stalled > 0 && `trattative senza aggiornamenti ${stalled}`,
    recalls > 0 && `contatti da richiamare ${recalls}`,
  ]
    .filter(Boolean)
    .join(', ')

  useEffect(() => {
    const onHashChange = () => {
      setCurrent(sectionFromHash())
      // La barra laterale resta visibile: la nuova pagina parte dall'inizio.
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  return (
    <div className="layout">
      <header className="sidebar">
        <div className="brand">
          SalesFlow CRM <span className="demo-tag">MODALITÀ DEMO</span>
        </div>
        <nav aria-label="Sezioni principali">
          {groups.map((group) => (
            <div key={group} className={group ? 'nav-group' : 'nav-group nav-end'}>
              {group && <span className="nav-title">{group}</span>}
              {sections
                .filter((section) => section.group === group)
                .map((section) => (
                  <a
                    key={section.id}
                    href={`#${section.id}`}
                    aria-current={section.id === current.id ? 'page' : undefined}
                  >
                    <Icon name={section.icon} />
                    {section.label}
                    {section.id === 'oggi' && remindersText && (
                      <span className="nav-count" title={`Promemoria: ${remindersText}`}>
                        {due + stalled + recalls}
                        <span className="hidden-text"> promemoria: {remindersText}</span>
                      </span>
                    )}
                  </a>
                ))}
            </div>
          ))}
        </nav>
      </header>
      <main>
        {crm.saveFailed && (
          <p className="notice danger" role="alert">
            Il browser non ha salvato l'ultima modifica: andrà persa ricaricando
            la pagina.
          </p>
        )}
        {crm.repairs.length > 0 && (
          <div className="notice danger" role="alert">
            <p>
              Alcuni dati salvati erano incompleti o illeggibili e sono stati resi
              utilizzabili. Completa le voci dell'elenco.
            </p>
            <RepairList repairs={crm.repairs} />
          </div>
        )}
        {crm.changedElsewhere && (
          <p className="notice" role="status">
            I dati sono stati aggiornati da un'altra scheda del browser.{' '}
            <button type="button" onClick={crm.dismissChangedElsewhere}>
              Ho capito
            </button>
          </p>
        )}
        {/* La chiave fa ripartire la pagina quando si cambia sezione. */}
        <ErrorBoundary key={current.id}>
          {current.id === 'oggi' ? (
            <Today crm={crm} />
          ) : current.id === 'report' ? (
            <Report crm={crm} />
          ) : current.id === 'aziende' ? (
            <Companies crm={crm} />
          ) : current.id === 'contatti' ? (
            <Contacts crm={crm} />
          ) : current.id === 'trattative' ? (
            <Pipeline crm={crm} />
          ) : current.id === 'dialer' ? (
            <Dialer crm={crm} />
          ) : current.id === 'linkedin' ? (
            <LinkedIn crm={crm} area={current.area} />
          ) : current.id === 'settings' ? (
            <Settings crm={crm} area={current.area} />
          ) : (
            <Assistant crm={crm} />
          )}
        </ErrorBoundary>
      </main>
    </div>
  )
}

export default App
