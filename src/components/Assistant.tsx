import { useState } from 'react'
import { emailTypes, suggestNextActions, writeEmail } from '../crm/assistant.ts'
import type { EmailType } from '../crm/assistant.ts'
import { companyName } from '../crm/companies.ts'
import {
  activitiesOfOpportunity,
  formatDate,
  formatEuro,
  nextActivity,
} from '../crm/model.ts'
import type { Contact, EmailDraft, Opportunity } from '../crm/model.ts'
import type { Crm } from '../crm/useCrm.ts'
import { usePersistentState } from '../usePersistentState.ts'
import { CallAnalyzer } from './CallAnalyzer.tsx'
import { DraftEditor } from './DraftEditor.tsx'

/** Bozza aperta e modifiche non ancora salvate: resistono anche al refresh. */
type DraftsInProgress = {
  current: EmailDraft | null
  unsaved: EmailDraft[]
}

const emptyDraft = { subject: '', body: '', updatedAt: '' }
const isDraft = (draft: typeof emptyDraft) =>
  [draft?.subject, draft?.body, draft?.updatedAt].every(
    (text) => typeof text === 'string',
  ) &&
  // Vuota finché la bozza non viene salvata.
  (draft.updatedAt === '' || !Number.isNaN(Date.parse(draft.updatedAt)))

const dateTimeFormat = new Intl.DateTimeFormat('it-IT', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

export function Assistant({ crm }: { crm: Crm }) {
  const [work, setWork] = usePersistentState<DraftsInProgress>(
    'salesflow-bozze-in-corso',
    { current: null, unsaved: [] },
    (stored) =>
      Array.isArray(stored.unsaved) &&
      [...stored.unsaved, stored.current ?? emptyDraft].every(isDraft),
  )
  // Solo le bozze aperte con un clic prendono il focus, non quelle ripristinate.
  const [focusId, setFocusId] = useState<string | null>(null)

  const hasContact = (draft: EmailDraft) =>
    crm.contacts.some((contact) => contact.id === draft.contactId)
  const suggestions = suggestNextActions(crm)
  const unsaved = work.unsaved.filter(hasContact)
  const drafts = [
    ...unsaved,
    ...crm.drafts.filter((saved) => !unsaved.some((item) => item.id === saved.id)),
  ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const current = work.current && hasContact(work.current) ? work.current : null

  function open(draft: EmailDraft) {
    const edited = unsaved.find((item) => item.id === draft.id)
    setWork({ current: edited ?? draft, unsaved })
    setFocusId(draft.id)
  }

  /** Riprende la bozza non salvata dello stesso tipo, altrimenti ne crea una. */
  function openTemplate(
    type: EmailType,
    opportunity: Opportunity,
    contact: Contact,
  ) {
    const edited = unsaved.find(
      (item) =>
        item.opportunityId === opportunity.id &&
        item.template === type &&
        !crm.drafts.some((saved) => saved.id === item.id),
    )
    open(
      edited ?? {
        id: crypto.randomUUID(),
        contactId: contact.id,
        opportunityId: opportunity.id,
        template: type,
        ...writeEmail(
          type,
          opportunity,
          contact,
          companyName(crm.companies, opportunity.companyId),
        ),
        updatedAt: '',
      },
    )
  }

  function edit(draft: EmailDraft) {
    setWork({
      current: draft,
      unsaved: [...unsaved.filter((item) => item.id !== draft.id), draft],
    })
  }

  function save(draft: EmailDraft) {
    const saved = { ...draft, updatedAt: new Date().toISOString() }
    crm.saveDraft(saved)
    setWork({
      current: saved,
      unsaved: unsaved.filter((item) => item.id !== draft.id),
    })
  }

  function remove(draft: EmailDraft) {
    crm.deleteDraft(draft.id)
    setWork({
      current: null,
      unsaved: unsaved.filter((item) => item.id !== draft.id),
    })
  }

  const currentContact = crm.contacts.find(
    (item) => item.id === current?.contactId,
  )
  const currentOpportunity = crm.opportunities.find(
    (item) => item.id === current?.opportunityId,
  )
  const isEdited = unsaved.some((item) => item.id === current?.id)
  const isSaved = crm.drafts.some((item) => item.id === current?.id)

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Assistente</h1>
          <p>
            Assistente simulato: usa regole fisse e modelli di testo, non un
            modello AI.
          </p>
        </div>
      </div>

      {crm.contacts.length === 0 ? (
        <p className="empty">
          Per analizzare una chiamata,{' '}
          <a href="#contatti">aggiungi un contatto</a>.
        </p>
      ) : (
        <CallAnalyzer crm={crm} onOpenDraft={open} />
      )}

      <div className="panels">
        <section aria-labelledby="actions-title">
          <h2 id="actions-title">Prossime azioni</h2>
          {suggestions.length === 0 ? (
            <p className="empty">
              Nessuna trattativa aperta su cui dare suggerimenti.{' '}
              <a href="#pipeline">Vai alla pipeline</a>.
            </p>
          ) : (
            <ul className="suggestions">
              {suggestions.map((item) => {
                const planned = nextActivity(
                  activitiesOfOpportunity(crm, item.opportunity.id),
                )
                return (
                  <li
                    key={item.opportunity.id}
                    className={
                      item.opportunity.id === current?.opportunityId
                        ? 'selected'
                        : undefined
                    }
                  >
                    <h3>{item.action}</h3>
                    <p>
                      {[
                        item.opportunity.title,
                        companyName(crm.companies, item.opportunity.companyId),
                        formatEuro(item.opportunity.value),
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                    <p className={item.priority === 1 ? 'late' : undefined}>
                      {item.reason}
                    </p>
                    {planned && (
                      <p>
                        Già pianificato: {planned.title},{' '}
                        {formatDate(planned.date)}
                      </p>
                    )}
                    <button
                      aria-label={`Prepara email per ${item.opportunity.title}`}
                      onClick={() =>
                        openTemplate(item.emailType, item.opportunity, item.contact)
                      }
                    >
                      Prepara email
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <div>
          <section aria-label="Bozza email">
            {current && currentContact ? (
              <DraftEditor
                key={current.id}
                draft={current}
                contact={currentContact}
                opportunity={currentOpportunity}
                status={
                  isEdited
                    ? 'Modifiche non salvate'
                    : isSaved
                      ? `Salvata il ${dateTimeFormat.format(new Date(current.updatedAt))}`
                      : 'Bozza non ancora salvata'
                }
                autoFocus={focusId === current.id}
                onChange={edit}
                onSave={() => save(current)}
                onDelete={
                  isSaved || isEdited ? () => remove(current) : undefined
                }
                onTemplateChange={
                  currentOpportunity &&
                  emailTypes.some((type) => type.id === current.template)
                    ? (type) =>
                        openTemplate(type, currentOpportunity, currentContact)
                    : undefined
                }
              />
            ) : (
              <>
                <h2>Bozza email</h2>
                <p className="empty">
                  Scegli "Prepara email" accanto a un'azione per creare una
                  bozza, oppure aprine una dall'elenco.
                </p>
              </>
            )}
          </section>

          <section className="detail" aria-labelledby="drafts-title">
            <h2 id="drafts-title">Bozze</h2>
            {drafts.length === 0 ? (
              <p>Nessuna bozza salvata.</p>
            ) : (
              <ul>
                {drafts.map((draft) => (
                  <li key={draft.id}>
                    <button className="link" onClick={() => open(draft)}>
                      {draft.subject || 'Senza oggetto'}
                    </button>
                    <p>
                      {[
                        crm.contacts.find((item) => item.id === draft.contactId)
                          ?.name,
                        crm.opportunities.find(
                          (item) => item.id === draft.opportunityId,
                        )?.title,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                    <p>
                      {unsaved.includes(draft)
                        ? 'Modifiche non salvate'
                        : `Salvata il ${dateTimeFormat.format(new Date(draft.updatedAt))}`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  )
}
