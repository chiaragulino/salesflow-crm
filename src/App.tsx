import { useEffect, useState } from 'react'
import { Assistant } from './components/Assistant.tsx'
import { Companies } from './components/Companies.tsx'
import { Contacts } from './components/Contacts.tsx'
import { Dashboard } from './components/Dashboard.tsx'
import { DataBackup } from './components/DataBackup.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { Icon } from './components/Icon.tsx'
import { Pipeline } from './components/Pipeline.tsx'
import { Report } from './components/Report.tsx'
import { RepairList } from './components/RepairList.tsx'
import { Salespeople } from './components/Salespeople.tsx'
import { useCrm } from './crm/useCrm.ts'

const sections = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', group: 'Attività' },
  { id: 'report', label: 'Report settimanale', icon: 'report', group: 'Attività' },
  { id: 'trattative', label: 'Trattative', icon: 'deals', group: 'Vendite' },
  { id: 'contatti', label: 'Contatti', icon: 'contact', group: 'Vendite' },
  { id: 'aziende', label: 'Aziende', icon: 'company', group: 'Vendite' },
  { id: 'assistente', label: 'Assistente', icon: 'assistant', group: 'Strumenti' },
  { id: 'commerciali', label: 'Commerciali', icon: 'team', group: 'Gestione' },
  { id: 'dati', label: 'Dati e copie', icon: 'data', group: 'Gestione' },
] as const

const groups = ['Attività', 'Vendite', 'Strumenti', 'Gestione'] as const

function sectionFromHash() {
  const hash = window.location.hash.slice(1)
  // Il vecchio indirizzo resta valido per chi lo ha salvato.
  const id = hash === 'pipeline' ? 'trattative' : hash
  return sections.find((section) => section.id === id) ?? sections[0]
}

function App() {
  const [current, setCurrent] = useState(sectionFromHash)
  const crm = useCrm()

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
        <span className="brand">SalesFlow AI</span>
        <nav aria-label="Sezioni principali">
          {groups.map((group) => (
            <div key={group} className="nav-group">
              <span className="nav-title">{group}</span>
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
          {current.id === 'dashboard' ? (
            <Dashboard crm={crm} />
          ) : current.id === 'report' ? (
            <Report crm={crm} />
          ) : current.id === 'aziende' ? (
            <Companies crm={crm} />
          ) : current.id === 'contatti' ? (
            <Contacts crm={crm} />
          ) : current.id === 'trattative' ? (
            <Pipeline crm={crm} />
          ) : current.id === 'commerciali' ? (
            <Salespeople crm={crm} />
          ) : current.id === 'dati' ? (
            <DataBackup crm={crm} />
          ) : (
            <Assistant crm={crm} />
          )}
        </ErrorBoundary>
      </main>
    </div>
  )
}

export default App
