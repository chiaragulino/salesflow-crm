import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { analyzeCall } from '../crm/callAnalysis.ts'
import type { CallAnalysis } from '../crm/callAnalysis.ts'
import { companyName } from '../crm/companies.ts'
import { dateFromToday, stageInfo, stages } from '../crm/model.ts'
import type {
  CallReport,
  EmailDraft,
  Interest,
  Sentiment,
  Stage,
} from '../crm/model.ts'
import type { Crm } from '../crm/useCrm.ts'
import { usePersistentState } from '../usePersistentState.ts'
import { ContactOptions } from './CompanyField.tsx'
import { ConfirmButton } from './ConfirmButton.tsx'
import { LossDialog } from './LossDialog.tsx'

/** Chiamata in lavorazione. Gli id restano fissi, così risalvare aggiorna. */
type CallInProgress = {
  contactId: string
  opportunityId: string
  date: string
  notes: string
  analysis: CallAnalysis | null
  activityId: string
  followUpId: string
  draftId: string
}

function newCall(): CallInProgress {
  return {
    contactId: '',
    opportunityId: '',
    date: dateFromToday(0),
    notes: '',
    analysis: null,
    activityId: crypto.randomUUID(),
    followUpId: crypto.randomUUID(),
    draftId: crypto.randomUUID(),
  }
}

export function CallAnalyzer({
  crm,
  onOpenDraft,
}: {
  crm: Crm
  onOpenDraft: (draft: EmailDraft) => void
}) {
  const [initial] = useState(newCall)
  const [call, setCall] = usePersistentState(
    'salesflow-chiamata-in-corso',
    initial,
    (stored) =>
      typeof stored.notes === 'string' &&
      typeof stored.date === 'string' &&
      (stored.analysis === null ||
        (typeof stored.analysis?.report?.nextAction === 'string' &&
          typeof stored.analysis.email?.body === 'string')),
  )
  const [message, setMessage] = useState('')
  const [losing, setLosing] = useState(false)
  const results = useRef<HTMLHeadingElement>(null)

  // Contatto e trattativa possono essere stati eliminati nel frattempo.
  const contact = crm.contacts.find((item) => item.id === call.contactId)
  const opportunities = crm.opportunities.filter(
    (item) => item.contactId === contact?.id,
  )
  const opportunity = opportunities.find(
    (item) => item.id === call.opportunityId,
  )
  const analysis = contact ? call.analysis : null
  const savedCall = crm.activities.some((item) => item.id === call.activityId)
  const followUp = crm.activities.find((item) => item.id === call.followUpId)
  const draft = crm.drafts.find((item) => item.id === call.draftId)

  function analyze() {
    if (!contact) return
    flushSync(() => {
      setMessage('')
      setCall({
        ...call,
        analysis: analyzeCall(
          call.notes,
          contact,
          opportunity,
          call.date,
          companyName(crm.companies, opportunity?.companyId ?? contact.companyId),
        ),
      })
    })
    results.current?.focus()
  }

  return (
    <section className="call" aria-labelledby="call-title">
      <h2 id="call-title">Analizza una chiamata</h2>
      <p>
        <strong>Modalità demo – analisi simulata.</strong> Il testo viene letto
        con regole fisse su parole ed espressioni, non da un modello AI:
        controlla sempre il risultato.
      </p>

      <form
        onSubmit={(event) => {
          event.preventDefault()
          analyze()
        }}
      >
        <div className="fields">
          <label>
            Contatto
            <select
              required
              disabled={analysis !== null}
              value={contact?.id ?? ''}
              onChange={(event) =>
                setCall({
                  ...call,
                  contactId: event.target.value,
                  opportunityId: '',
                  analysis: null,
                })
              }
            >
              <option value="" disabled>
                Scegli un contatto
              </option>
              <ContactOptions crm={crm} currentId={contact?.id} />
            </select>
          </label>
          <label>
            Trattativa associata (facoltativa)
            <select
              disabled={analysis !== null || !contact}
              value={opportunity?.id ?? ''}
              onChange={(event) =>
                setCall({ ...call, opportunityId: event.target.value })
              }
            >
              <option value="">Nessuna trattativa</option>
              {opportunities.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}, {stageInfo(item.stage).label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Data della chiamata
            <input
              type="date"
              required
              max={dateFromToday(0)}
              disabled={analysis !== null}
              value={call.date}
              onChange={(event) => setCall({ ...call, date: event.target.value })}
            />
          </label>
          <label className="full">
            Appunti o trascrizione
            <textarea
              rows={10}
              required
              readOnly={analysis !== null}
              placeholder="Incolla qui gli appunti o la trascrizione della chiamata"
              value={call.notes}
              onChange={(event) => setCall({ ...call, notes: event.target.value })}
            />
          </label>
        </div>
        {!analysis && (
          <div className="actions">
            <button
              type="submit"
              className="primary"
              disabled={call.notes.trim() === ''}
            >
              Analizza chiamata
            </button>
          </div>
        )}
      </form>

      {analysis && contact && (
        <div className="call-results">
          <h3 ref={results} tabIndex={-1}>
            Risultato dell'analisi
          </h3>
          <p>
            Modalità demo – analisi simulata. Puoi modificare ogni campo. Il CRM
            cambia solo con i pulsanti qui sotto.
          </p>
          <ReportFields
            report={analysis.report}
            stageReason={analysis.stageReason}
            dateReason={analysis.dateReason}
            onChange={(report) => {
              setMessage('')
              setCall({ ...call, analysis: { ...analysis, report } })
            }}
          />

          <div>
            <h3>Timeline</h3>
            <p>
              {savedCall
                ? 'Chiamata già in timeline. Salvala di nuovo per riportare le modifiche.'
                : `La chiamata verrà registrata per ${contact.name}${opportunity ? ` e per "${opportunity.title}"` : ''}. Si aggiorna anche la data di ultimo contatto.`}
            </p>
            <div className="item-actions">
              <button
                type="button"
                onClick={() => {
                  crm.saveActivity({
                    id: call.activityId,
                    contactId: contact.id,
                    opportunityId: opportunity?.id ?? null,
                    type: 'chiamata',
                    title: analysis.report.outcome || 'Chiamata',
                    date: call.date,
                    status: 'completata',
                    call: { ...analysis.report, notes: call.notes },
                  })
                  setMessage('Attività salvata nella timeline.')
                }}
              >
                {savedCall
                  ? "Aggiorna l'attività nella timeline"
                  : "Salva l'attività nella timeline"}
              </button>
            </div>
          </div>

          <div>
            <h3>Fase commerciale</h3>
            <p>
              {!opportunity
                ? 'Per approvare una fase serve una trattativa associata alla chiamata.'
                : opportunity.stage === analysis.report.suggestedStage
                  ? `"${opportunity.title}" è già in fase ${stageInfo(opportunity.stage).label}.`
                  : `"${opportunity.title}" passerà da ${stageInfo(opportunity.stage).label} a ${stageInfo(analysis.report.suggestedStage).label}.`}
            </p>
            <div className="item-actions">
              <button
                type="button"
                disabled={
                  !opportunity ||
                  opportunity.stage === analysis.report.suggestedStage
                }
                onClick={() => {
                  if (!opportunity) return
                  if (analysis.report.suggestedStage === 'perso') {
                    setLosing(true)
                    return
                  }
                  crm.changeStage(opportunity.id, analysis.report.suggestedStage)
                  setMessage(
                    `Fase aggiornata: ${stageInfo(analysis.report.suggestedStage).label}.`,
                  )
                }}
              >
                Approva la fase suggerita
              </button>
            </div>
            {losing && opportunity && (
              <LossDialog
                opportunity={opportunity}
                crm={crm}
                onSaved={() =>
                  setMessage(`Fase aggiornata: ${stageInfo('perso').label}.`)
                }
                onClose={() => setLosing(false)}
              />
            )}
          </div>

          <div>
            <h3>Follow-up</h3>
            <p>
              {followUp
                ? 'Attività di follow-up già creata. Puoi aggiornarla con i dati qui sopra.'
                : "Crea un'attività da fare con la prossima azione e la data indicate sopra."}
            </p>
            <div className="item-actions">
              <button
                type="button"
                disabled={
                  analysis.report.nextAction.trim() === '' ||
                  analysis.report.followUpDate === ''
                }
                onClick={() => {
                  crm.saveActivity({
                    id: call.followUpId,
                    contactId: contact.id,
                    opportunityId: opportunity?.id ?? null,
                    type: 'attivita',
                    title: analysis.report.nextAction.trim(),
                    date: analysis.report.followUpDate,
                    status: followUp?.status ?? 'pianificata',
                  })
                  setMessage(
                    followUp ? 'Follow-up aggiornato.' : 'Follow-up creato.',
                  )
                }}
              >
                {followUp ? 'Aggiorna il follow-up' : 'Crea attività di follow-up'}
              </button>
            </div>
          </div>

          <div>
            <h3>Email di follow-up</h3>
            {draft ? (
              <>
                <p>Bozza salvata: "{draft.subject}".</p>
                <div className="item-actions">
                  <button type="button" onClick={() => onOpenDraft(draft)}>
                    Apri la bozza
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="fields">
                  <label className="full">
                    Oggetto
                    <input
                      value={analysis.email.subject}
                      onChange={(event) =>
                        setCall({
                          ...call,
                          analysis: {
                            ...analysis,
                            email: {
                              ...analysis.email,
                              subject: event.target.value,
                            },
                          },
                        })
                      }
                    />
                  </label>
                  <label className="full">
                    Testo
                    <textarea
                      rows={9}
                      value={analysis.email.body}
                      onChange={(event) =>
                        setCall({
                          ...call,
                          analysis: {
                            ...analysis,
                            email: {
                              ...analysis.email,
                              body: event.target.value,
                            },
                          },
                        })
                      }
                    />
                  </label>
                </div>
                <div className="item-actions">
                  <button
                    type="button"
                    onClick={() => {
                      crm.saveDraft({
                        id: call.draftId,
                        contactId: contact.id,
                        opportunityId: opportunity?.id ?? null,
                        template: 'chiamata',
                        ...analysis.email,
                        updatedAt: new Date().toISOString(),
                      })
                      setMessage('Bozza email salvata.')
                    }}
                  >
                    Salva la bozza email
                  </button>
                </div>
              </>
            )}
          </div>
          <p role="status">{message}</p>
          <div className="item-actions">
            <ConfirmButton
              label="Modifica i dati della chiamata"
              question="I risultati non salvati verranno ricalcolati."
              confirmLabel="Continua"
              onConfirm={() => {
                setMessage('')
                setCall({ ...call, analysis: null })
              }}
            />
            <ConfirmButton
              label="Nuova chiamata"
              question="Quello che non hai salvato andrà perso."
              confirmLabel="Continua"
              onConfirm={() => {
                setMessage('')
                setCall(newCall())
              }}
            />
          </div>
        </div>
      )}
    </section>
  )
}

function ReportFields({
  report,
  stageReason,
  dateReason,
  onChange,
}: {
  report: CallReport
  stageReason: string
  dateReason: string
  onChange: (report: CallReport) => void
}) {
  return (
    <div className="fields">
      <label className="full">
        Sintesi della conversazione
        <textarea
          rows={4}
          value={report.summary}
          onChange={(event) => onChange({ ...report, summary: event.target.value })}
        />
      </label>
      <label className="full">
        Bisogni del cliente
        <textarea
          rows={4}
          placeholder="Nessun bisogno rilevato. Puoi aggiungerlo a mano."
          value={report.needs}
          onChange={(event) => onChange({ ...report, needs: event.target.value })}
        />
      </label>
      <label className="full">
        Obiezioni
        <textarea
          rows={4}
          placeholder="Nessuna obiezione rilevata. Puoi aggiungerla a mano."
          value={report.objections}
          onChange={(event) =>
            onChange({ ...report, objections: event.target.value })
          }
        />
      </label>
      <label>
        Livello di interesse
        <select
          value={report.interest}
          onChange={(event) =>
            onChange({ ...report, interest: event.target.value as Interest })
          }
        >
          <option>Alto</option>
          <option>Medio</option>
          <option>Basso</option>
        </select>
      </label>
      <label>
        Sentiment
        <select
          value={report.sentiment}
          onChange={(event) =>
            onChange({ ...report, sentiment: event.target.value as Sentiment })
          }
        >
          <option>Positivo</option>
          <option>Neutro</option>
          <option>Negativo</option>
        </select>
      </label>
      <label>
        Esito della chiamata
        <input
          value={report.outcome}
          onChange={(event) => onChange({ ...report, outcome: event.target.value })}
        />
      </label>
      <label>
        Fase commerciale consigliata
        <select
          value={report.suggestedStage}
          onChange={(event) =>
            onChange({ ...report, suggestedStage: event.target.value as Stage })
          }
        >
          {stages.map((stage) => (
            <option key={stage.id} value={stage.id}>
              {stage.label}
            </option>
          ))}
        </select>
        <span>{stageReason}</span>
      </label>
      <label>
        Prossima azione consigliata
        <input
          value={report.nextAction}
          onChange={(event) =>
            onChange({ ...report, nextAction: event.target.value })
          }
        />
      </label>
      <label>
        Data suggerita per il follow-up
        <input
          type="date"
          value={report.followUpDate}
          onChange={(event) =>
            onChange({ ...report, followUpDate: event.target.value })
          }
        />
        <span>{dateReason}</span>
      </label>
    </div>
  )
}
