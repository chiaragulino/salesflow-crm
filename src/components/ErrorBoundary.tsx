import { Component } from 'react'
import type { ReactNode } from 'react'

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
    return (
      <div role="alert">
        <h1>Questa pagina si è bloccata</h1>
        <p>
          I dati salvati non sono stati cancellati. Prova a ricaricare; se il
          problema resta, non cancellare i dati del browser.
        </p>
        <div className="item-actions">
          <button
            type="button"
            className="primary"
            onClick={() => window.location.reload()}
          >
            Ricarica la pagina
          </button>
        </div>
      </div>
    )
  }
}
