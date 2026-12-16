import { useState } from 'react'
import type { ReactNode } from 'react'

/** Pulsante che agisce solo dopo una seconda conferma. */
export function ConfirmButton({
  label,
  question,
  confirmLabel,
  onConfirm,
  ariaLabel,
}: {
  label: string
  question: ReactNode
  confirmLabel: string
  onConfirm: () => void
  ariaLabel?: string
}) {
  const [asking, setAsking] = useState(false)

  if (!asking) {
    return (
      <button
        type="button"
        className="danger"
        aria-label={ariaLabel}
        onClick={() => setAsking(true)}
      >
        {label}
      </button>
    )
  }
  return (
    <div className="inline-confirm" role="alert">
      {question}
      <button type="button" onClick={() => setAsking(false)}>
        Annulla
      </button>
      <button
        type="button"
        className="danger"
        onClick={() => {
          setAsking(false)
          onConfirm()
        }}
      >
        {confirmLabel}
      </button>
    </div>
  )
}
