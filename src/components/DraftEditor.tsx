import { useEffect, useRef, useState } from 'react'
import { emailTypes, mailtoLink } from '../crm/assistant.ts'
import type { EmailType } from '../crm/assistant.ts'
import type { Contact, EmailDraft, Opportunity } from '../crm/model.ts'
import { ConfirmButton } from './ConfirmButton.tsx'

/** Oltre questa lunghezza Windows può troncare o ignorare un link mailto. */
const MAILTO_LIMIT = 2000

export function DraftEditor({
  draft,
  contact,
  opportunity,
  status,
  autoFocus,
  onChange,
  onSave,
  onDelete,
  onTemplateChange,
}: {
  draft: EmailDraft
  contact: Contact
  opportunity?: Opportunity
  status: string
  autoFocus: boolean
  onChange: (draft: EmailDraft) => void
  onSave: () => void
  onDelete?: () => void
  onTemplateChange?: (type: EmailType) => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [message, setMessage] = useState('')
  const mailto = mailtoLink(contact.email, draft.subject, draft.body)

  // Su telefono la bozza è sotto l'elenco: il focus la porta in vista.
  useEffect(() => {
    if (autoFocus) heading.current?.focus()
  }, [autoFocus])

  async function copy() {
    try {
      await navigator.clipboard.writeText(
        `Oggetto: ${draft.subject}\n\n${draft.body}`,
      )
      setMessage('Email copiata.')
    } catch {
      setMessage('Copia non riuscita. Seleziona il testo e copialo a mano.')
    }
  }

  return (
    <div className="draft">
      <h2 ref={heading} tabIndex={-1}>
        Bozza per {opportunity?.title ?? contact.name}
      </h2>
      <p>
        A: {contact.name},{' '}
        {contact.email || 'indirizzo email mancante nel contatto'}
      </p>
      {onTemplateChange && (
        <label>
          Tipo di email
          <select
            value={draft.template}
            onChange={(event) =>
              onTemplateChange(event.target.value as EmailType)
            }
          >
            {emailTypes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Oggetto
        <input
          value={draft.subject}
          onChange={(event) => {
            setMessage('')
            onChange({ ...draft, subject: event.target.value })
          }}
        />
      </label>
      <label>
        Testo
        <textarea
          rows={14}
          value={draft.body}
          onChange={(event) => {
            setMessage('')
            onChange({ ...draft, body: event.target.value })
          }}
        />
      </label>
      <p>{status}</p>
      <div className="actions">
        <button
          className="primary"
          onClick={() => {
            onSave()
            setMessage('Bozza salvata.')
          }}
        >
          Salva bozza
        </button>
        <button onClick={copy}>Copia email</button>
        <a className="button" href={mailto}>
          Apri nel programma di posta
        </a>
      </div>
      <p role="status">{message}</p>
      {mailto.length > MAILTO_LIMIT && (
        <p className="late">
          Testo lungo: il programma di posta potrebbe tagliarlo. Usa "Copia
          email" per non perderne una parte.
        </p>
      )}
      <p>L'app non invia email: l'invio resta nel tuo programma di posta.</p>
      {onDelete && (
        <div className="item-actions">
          <ConfirmButton
            label="Elimina bozza"
            question="Eliminare la bozza?"
            confirmLabel="Sì, elimina"
            onConfirm={onDelete}
          />
        </div>
      )}
    </div>
  )
}
