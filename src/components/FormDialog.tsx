import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { DATA_KEY } from '../crm/storage.ts'

type Props = {
  title: string
  subtitle?: string
  /** Scheda a tutta altezza, divisa in sezioni; senza, una finestra centrata */
  sheet?: boolean
  /** Informazioni principali, in evidenza sopra i campi */
  facts?: { label: string; value: string }[]
  children: ReactNode
  /** Contenuto fuori dal modulo: può avere pulsanti propri */
  details?: ReactNode
  onSave: (values: Record<string, string>) => void
  onClose: () => void
  onDelete?: () => void
  deleteWarning?: string
}

/** Finestra con modulo. Chiudendola in qualsiasi modo viene chiamato onClose. */
export function FormDialog({
  title,
  subtitle,
  sheet = false,
  facts,
  children,
  details,
  onSave,
  onClose,
  onDelete,
  deleteWarning,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const formId = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const [confirming, setConfirming] = useState(false)
  const [outdated, setOutdated] = useState(false)

  useEffect(() => {
    // Nessun close() in cleanup: in StrictMode smonterebbe subito la finestra.
    if (!ref.current || ref.current.open) return
    ref.current.showModal()
    // Si parte dal primo campo, non dal pulsante di chiusura della testata.
    formRef.current
      ?.querySelector<HTMLElement>('input, select, textarea')
      ?.focus({ preventScroll: true })
  }, [])

  // Salvando da un'altra scheda, i campi già aperti qui restano quelli vecchi.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === DATA_KEY) setOutdated(true)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  /**
   * Non aspetta l'evento close, che può arrivare in ritardo e chiudere una
   * finestra aperta nel frattempo. L'evento serve solo per il tasto Esc.
   */
  function close() {
    ref.current?.close()
    onClose()
  }

  return (
    <dialog
      ref={ref}
      className={sheet ? 'sheet' : undefined}
      aria-labelledby={titleId}
      onClose={onClose}
    >
      <div className="dialog-head">
        <div>
          <h2 id={titleId}>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <button type="button" aria-label="Chiudi senza salvare" onClick={close}>
          ×
        </button>
      </div>
      <div className="dialog-body">
        {facts && (
          <dl className="facts">
            {facts.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <form
          ref={formRef}
          id={formId}
          onSubmit={(event) => {
            event.preventDefault()
            const values: Record<string, string> = {}
            for (const [key, value] of new FormData(event.currentTarget)) {
              values[key] = String(value).trim()
            }
            onSave(values)
            close()
          }}
        >
          {children}
        </form>
        {details}
        {outdated && (
          <p className="notice danger" role="alert">
            I dati sono cambiati in un'altra scheda del browser. Se salvi, i campi
            di questa finestra sostituiscono quelli nuovi: per vederli, annulla e
            riapri.
          </p>
        )}
      </div>
      <div className="dialog-foot">
        {confirming ? (
          <div className="confirm" role="alert">
            <p>{deleteWarning}</p>
            <div className="actions">
              <button type="button" onClick={() => setConfirming(false)}>
                Mantieni
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  onDelete?.()
                  close()
                }}
              >
                Elimina definitivamente
              </button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {onDelete && (
              <button
                type="button"
                className="danger push"
                onClick={() => setConfirming(true)}
              >
                Elimina
              </button>
            )}
            <button type="button" onClick={close}>
              Annulla
            </button>
            <button type="submit" form={formId} className="primary">
              Salva
            </button>
          </div>
        )}
      </div>
    </dialog>
  )
}
