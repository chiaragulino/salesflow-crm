import { useEffect, useState } from 'react'
import { Assistant } from './components/Assistant.tsx'
import { Companies } from './components/Companies.tsx'
import { Contacts } from './components/Contacts.tsx'
import { Dashboard } from './components/Dashboard.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { Pipeline } from './components/Pipeline.tsx'
import { RepairList } from './components/RepairList.tsx'
import { Salespeople } from './components/Salespeople.tsx'
import { useCrm } from './crm/useCrm.ts'

const sections = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'aziende', label: 'Aziende' },
  { id: 'contatti', label: 'Contatti' },
  { id: 'pipeline', label: 'Pipeline' },
  { id: 'assistente', label: 'Assistente' },
  { id: 'commerciali', label: 'Commerciali' },
] as const

function sectionFromHash() {
  const id = window.location.hash.slice(1)
  return sections.find((section) => section.id === id) ?? sections[0]
}

function App() {
  const [current, setCurrent] = useState(sectionFromHash)
  const crm = useCrm()

  useEffect(() => {
    const onHashChange = () => setCurrent(sectionFromHash())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  return (
    <div className="layout">
      <header className="sidebar">
        <span className="brand">SalesFlow AI</span>
        <nav aria-label="Sezioni principali">
          {sections.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              aria-current={section.id === current.id ? 'page' : undefined}
            >
              {section.label}
            </a>
          ))}
        </nav>
      </header>
      <main>
        {crm.saveFailed && (
          <p className="save-error" role="alert">
            Il browser non ha salvato l'ultima modifica: andrà persa ricaricando
            la pagina.
          </p>
        )}
        {crm.repairs.length > 0 && (
          <div className="save-error" role="alert">
            <p>
              Alcuni dati salvati erano incompleti o illeggibili e sono stati resi
              utilizzabili. Completa le voci dell'elenco.
            </p>
            <RepairList repairs={crm.repairs} />
          </div>
        )}
        {crm.changedElsewhere && (
          <p role="status">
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
          ) : current.id === 'aziende' ? (
            <Companies crm={crm} />
          ) : current.id === 'contatti' ? (
            <Contacts crm={crm} />
          ) : current.id === 'pipeline' ? (
            <Pipeline crm={crm} />
          ) : current.id === 'commerciali' ? (
            <Salespeople crm={crm} />
          ) : (
            <Assistant crm={crm} />
          )}
        </ErrorBoundary>
      </main>
    </div>
  )
}

export default App
