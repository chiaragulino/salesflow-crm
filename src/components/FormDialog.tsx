import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'

type Props = {
  title: string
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
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    // Nessun close() in cleanup: in StrictMode smonterebbe subito la finestra.
    if (ref.current && !ref.current.open) ref.current.showModal()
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
    <dialog ref={ref} aria-labelledby={titleId} onClose={onClose}>
      <h2 id={titleId}>{title}</h2>
      <form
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
    </dialog>
  )
}
