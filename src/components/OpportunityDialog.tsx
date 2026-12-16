import { useState } from 'react'
import {
  activitiesOfOpportunity,
  dateFromToday,
  daysInStage,
  entryLabel,
  formatDate,
  formatEuro,
  isOpen,
  lastStep,
  nextActivity,
  ownerName,
  stageInfo,
  stages,
  weightedValue,
  withStage,
} from '../crm/model.ts'
import { formatDays } from '../crm/analytics.ts'
import type { Opportunity, Stage } from '../crm/model.ts'
import { companyName } from '../crm/companies.ts'
import { scoreOpportunity } from '../crm/scoring.ts'
import type { Crm } from '../crm/useCrm.ts'
import { ContactOptions } from './CompanyField.tsx'
import { FormDialog } from './FormDialog.tsx'
import { LossReasonField } from './LossDialog.tsx'
import { OwnerOptions } from './OwnerOptions.tsx'
import { ScoreDetails } from './ScoreDetails.tsx'
import { Timeline } from './Timeline.tsx'
import { WorkdayNote } from './WorkdayNote.tsx'

/** Valore del menu: il responsabile segue il commerciale del contatto. */
const INHERITED = 'contatto'

export function OpportunityDialog({
  opportunity,
  contactId: initialContactId = '',
  companyId: initialCompanyId,
  crm,
  onClose,
}: {
  opportunity?: Opportunity
  /** Contatto già scelto per una nuova trattativa */
  contactId?: string
  /** Azienda già scelta: limita i contatti tra cui scegliere */
  companyId?: string
  crm: Crm
  onClose: () => void
}) {
  const companyOf = (id: string) =>
    crm.contacts.find((contact) => contact.id === id)?.companyId ?? null

  const activities = opportunity
    ? activitiesOfOpportunity(crm, opportunity.id)
    : []
  const planned = nextActivity(activities)

  const [contactId, setContactId] = useState(
    opportunity?.contactId ?? initialContactId,
  )
  const [companyId, setCompanyId] = useState(
    opportunity
      ? opportunity.companyId
      : (initialCompanyId ?? companyOf(initialContactId)),
  )
  const [progress, setProgress] = useState<{
    stage: Stage
    /** NaN = ancora da indicare */
    probability: number
  }>(
    opportunity
      ? { stage: opportunity.stage, probability: opportunity.probability }
      : { stage: stages[0].id, probability: NaN },
  )
  /** Riaprendo, la probabilità torna quella salvata oppure va indicata. */
  function moveTo(stage: Stage) {
    const reopening = !isOpen(progress) && isOpen({ stage })
    const saved = opportunity && isOpen(opportunity) ? opportunity.probability : NaN
    setProgress(reopening ? { stage, probability: saved } : withStage(progress, stage))
  }
  const [next, setNext] = useState({
    id: planned?.id,
    title: planned?.title ?? '',
    date: planned?.date ?? '',
  })
  // Se la timeline qui sotto cambia la prossima attività, i campi la seguono.
  if (next.id !== planned?.id) {
    setNext({
      id: planned?.id,
      title: planned?.title ?? '',
      date: planned?.date ?? '',
    })
  }

  const contactOwnerId =
    crm.contacts.find((contact) => contact.id === contactId)?.ownerId ?? null
  const [createdOn, setCreatedOn] = useState(
    opportunity ? (opportunity.createdOn ?? '') : dateFromToday(0),
  )
  const [owner, setOwner] = useState(
    !opportunity || opportunity.ownerInherited
      ? INHERITED
      : (opportunity.ownerId ?? ''),
  )
  // Ogni trattativa deve avere un responsabile: se il contatto non ne ha uno da
  // ereditare, si parte da quello attuale oppure va scelto.
  const ownerValue =
    owner === INHERITED && contactOwnerId === null
      ? (opportunity?.ownerId ?? '')
      : owner
  const score = opportunity && scoreOpportunity(opportunity, crm)

  return (
    <FormDialog
      sheet
      title={opportunity ? opportunity.title : 'Nuova trattativa'}
      subtitle={
        opportunity &&
        [
          companyName(crm.companies, opportunity.companyId),
          crm.contacts.find((item) => item.id === opportunity.contactId)?.name,
        ]
          .filter(Boolean)
          .join(', ')
      }
      facts={
        opportunity && [
          { label: 'Valore', value: formatEuro(opportunity.value) },
          { label: 'Fase', value: stageInfo(opportunity.stage).label },
          { label: 'Probabilità', value: `${opportunity.probability}%` },
          {
            label: isOpen(opportunity) ? 'Chiusura prevista' : 'Chiusa il',
            value: formatDate(opportunity.closedOn ?? opportunity.expectedClose),
          },
          {
            label: 'Commerciale',
            value: ownerName(crm.salespeople, opportunity.ownerId),
          },
        ]
      }
      onClose={onClose}
      onDelete={opportunity && (() => crm.deleteOpportunity(opportunity.id))}
      deleteWarning={`La trattativa verrà eliminata${
        opportunity && !isOpen(opportunity)
          ? ' e il suo valore uscirà dai risultati del Report'
          : ''
      }. Il contatto, le attività, gli appuntamenti e le bozze collegate restano.`}
      onSave={(values) =>
        crm.saveOpportunity(
          {
            id: opportunity?.id ?? crypto.randomUUID(),
            title: values.title,
            contactId,
            companyId: values.companyId || null,
            product: values.product,
            value: Number(values.value),
            stage: progress.stage,
            probability: Number(values.probability),
            createdOn: values.createdOn,
            expectedClose: values.expectedClose,
            closedOn: values.closedOn ?? null,
            lossReason: values.lossReason ?? '',
            stageHistory: opportunity?.stageHistory ?? [],
            ownerId: values.owner === INHERITED ? null : values.owner,
            ownerInherited: values.owner === INHERITED,
            notes: values.notes,
          },
          values.nextTitle
            ? { title: values.nextTitle, date: values.nextDate }
            : null,
        )
      }
      details={
        opportunity && (
          <>
            <Summary opportunity={opportunity} crm={crm} />
            <Timeline
              activities={activities}
              appointments={crm.appointments.filter(
                (item) => item.opportunityId === opportunity.id,
              )}
              newFor={{
                contactId: opportunity.contactId,
                opportunityId: opportunity.id,
              }}
              crm={crm}
            />
            {score ? (
              <ScoreDetails score={score} />
            ) : (
              <p className="detail">
                Trattativa chiusa: il punteggio si calcola solo su quelle aperte.
              </p>
            )}
          </>
        )
      }
    >
      <section className="detail">
        <h3>Trattativa</h3>
        <div className="fields">
          <label>
            Nome della trattativa
            <input name="title" required pattern=".*\S.*" defaultValue={opportunity?.title} />
          </label>
          <label>
            Contatto
            <select
              name="contactId"
              required
              value={contactId}
              onChange={(event) => {
                const id = event.target.value
                // L'azienda segue il contatto, a meno che sia stata cambiata a mano.
                if (companyId === companyOf(contactId)) setCompanyId(companyOf(id))
                setContactId(id)
              }}
            >
              <option value="" disabled>
                Scegli un contatto
              </option>
              <ContactOptions
                crm={crm}
                currentId={opportunity?.contactId}
                companyId={opportunity ? undefined : initialCompanyId}
              />
            </select>
          </label>
          <label>
            Azienda
            <select
              name="companyId"
              value={companyId ?? ''}
              onChange={(event) => setCompanyId(event.target.value || null)}
            >
              <option value="">Nessuna azienda</option>
              {crm.companies
                .filter((item) => item.archivedOn === null || item.id === companyId)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Prodotto o servizio di interesse
            <input name="product" defaultValue={opportunity?.product} />
          </label>
        </div>
      </section>
      <section className="detail">
        <h3>Valore e fase</h3>
        {opportunity && isOpen(progress) && (
          <div className="item-actions outcome">
            <button
              type="button"
              onClick={() => moveTo('vinto')}
            >
              Segna come vinta
            </button>
            <button
              type="button"
              onClick={() => moveTo('perso')}
            >
              Segna come persa
            </button>
          </div>
        )}
        <div className="fields">
          <label>
            Valore in euro
            <input name="value" type="number" min="0" step="1" required defaultValue={opportunity?.value} />
          </label>
          <label>
            Fase commerciale
            <select
              name="stage"
              value={progress.stage}
              onChange={(event) => moveTo(event.target.value as Stage)}
            >
              {stages.map((stage) => (
                <option key={stage.id} value={stage.id}>
                  {stage.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Probabilità di chiusura (%)
            <input
              name="probability"
              type="number"
              min="0"
              max="100"
              step="1"
              required
              readOnly={!isOpen(progress)}
              value={Number.isNaN(progress.probability) ? '' : progress.probability}
              onChange={(event) =>
                setProgress({
                  ...progress,
                  probability: event.target.valueAsNumber,
                })
              }
            />
          </label>
          <label>
            Data di creazione
            <input
              name="createdOn"
              type="date"
              required
              min="2000-01-01"
              max={dateFromToday(0)}
              value={createdOn}
              onChange={(event) => setCreatedOn(event.target.value)}
            />
          </label>
          <label>
            Chiusura prevista
            <input
              name="expectedClose"
              type="date"
              required
              defaultValue={opportunity?.expectedClose ?? dateFromToday(30)}
            />
          </label>
          {!isOpen(progress) && (
            <label>
              Data di chiusura effettiva
              <input
                name="closedOn"
                type="date"
                required
                min={createdOn || '2000-01-01'}
                max={dateFromToday(0)}
                defaultValue={opportunity?.closedOn ?? dateFromToday(0)}
              />
            </label>
          )}
          {progress.stage === 'perso' && (
            <LossReasonField defaultValue={opportunity?.lossReason} />
          )}
        </div>
      </section>
      <section className="detail">
        <h3>Gestione e prossima attività</h3>
        <div className="fields">
          <label>
            Commerciale responsabile della trattativa
            <select
              name="owner"
              required
              value={ownerValue}
              onChange={(event) => setOwner(event.target.value)}
            >
              <option value="" disabled>
                Scegli un commerciale
              </option>
              {contactOwnerId !== null && (
                <option value={INHERITED}>
                  Come il contatto: {ownerName(crm.salespeople, contactOwnerId)}
                </option>
              )}
              <OwnerOptions
                required
                salespeople={crm.salespeople}
                currentId={opportunity?.ownerId}
              />
            </select>
          </label>
          <label>
            Prossima attività
            <input
              name="nextTitle"
              required={next.date !== ''}
              pattern=".*\S.*"
              value={next.title}
              onChange={(event) => setNext({ ...next, title: event.target.value })}
            />
          </label>
          <label>
            Data della prossima attività
            <input
              name="nextDate"
              type="date"
              required={next.title !== ''}
              value={next.date}
              onChange={(event) => setNext({ ...next, date: event.target.value })}
            />
            <WorkdayNote date={next.date} />
          </label>
          {planned && (
            <p className="full">
              Svuotando attività e data, la prossima attività viene eliminata. Per
              conservarla nello storico, segnala come completata nella timeline.
            </p>
          )}
          <label className="full">
            Note
            <textarea name="notes" rows={3} defaultValue={opportunity?.notes} />
          </label>
        </div>
      </section>
    </FormDialog>
  )
}

/** Dati ricavati, non modificabili: nascono da attività, appuntamenti e fasi. */
function Summary({
  opportunity,
  crm,
}: {
  opportunity: Opportunity
  crm: Crm
}) {
  const last = lastStep(crm, opportunity.id)
  const days = daysInStage(opportunity)
  return (
    <section className="detail">
      <h3>Riepilogo</h3>
      <dl>
        <dt>Ultima attività</dt>
        <dd>
          {last
            ? `${last.title}, ${formatDate(last.date)}`
            : 'Nessuna attività svolta'}
        </dd>
        {isOpen(opportunity) && (
          <>
            <dt>Valore ponderato</dt>
            <dd>
              {formatEuro(weightedValue([opportunity]))} (
              {formatEuro(opportunity.value)} × {opportunity.probability}%)
            </dd>
            <dt>Tempo nella fase attuale</dt>
            <dd>
              {days === null ? 'Data di ingresso non nota' : formatDays(days)}
            </dd>
          </>
        )}
        {opportunity.lossReason && (
          <>
            <dt>Motivo della perdita</dt>
            <dd>{opportunity.lossReason}</dd>
          </>
        )}
        {opportunity.stageHistory.length > 0 && (
          <>
            <dt>Storico delle fasi</dt>
            <dd>
              {opportunity.stageHistory
                .map(
                  (entry) =>
                    `${entryLabel(entry)}, dal ${formatDate(entry.from)}`,
                )
                .join('\n')}
            </dd>
          </>
        )}
      </dl>
    </section>
  )
}
