import { Component } from 'react'
import type { ReactNode } from 'react'
import { dateFromToday } from '../crm/model.ts'
import { DATA_KEY } from '../crm/storage.ts'
import { downloadText } from '../download.ts'

function storedData() {
  try {
    return localStorage.getItem(DATA_KEY)
  } catch {
    return null
  }
}

/** Se una pagina si blocca, mostra cosa fare invece di una schermata vuota. */
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    const data = storedData()
    return (
      <div role="alert">
        <h1>Questa pagina si è bloccata</h1>
        <p>
          I dati salvati non sono stati cancellati. Prova a ricaricare; se il
          problema resta, scarica una copia dei dati prima di fare altro.
        </p>
        <div className="item-actions">
          <button
            type="button"
            className="primary"
            onClick={() => window.location.reload()}
          >
            Ricarica la pagina
          </button>
          {data !== null && (
            <button
              type="button"
              onClick={() =>
                downloadText(`salesflow-copia-${dateFromToday(0)}.json`, data)
              }
            >
              Scarica una copia dei dati
            </button>
          )}
        </div>
      </div>
    )
  }
}
