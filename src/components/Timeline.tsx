import { activityDay, dateFromToday, formatDate, stageInfo } from '../crm/model.ts'
import type { Activity } from '../crm/model.ts'
import type { Crm } from '../crm/useCrm.ts'
import { ConfirmButton } from './ConfirmButton.tsx'

/** Attività da fare in alto, poi lo storico dalla più recente. */
export function Timeline({
  activities,
  crm,
  showContact = false,
}: {
  activities: Activity[]
  crm: Crm
  /** Per le schede che riuniscono più contatti */
  showContact?: boolean
}) {
  const planned = activities
    .filter((item) => item.status === 'pianificata')
    .sort((a, b) => a.date.localeCompare(b.date))
  const done = activities
    .filter((item) => item.status === 'completata')
    // A parità di data viene prima l'ultima registrata.
    .reverse()
    .sort((a, b) => activityDay(b).localeCompare(activityDay(a)))

  return (
    <section className="detail">
      <h3>Timeline</h3>
      {activities.length === 0 ? (
        <p>Nessuna chiamata o attività registrata.</p>
      ) : (
        <ul>
          {[...planned, ...done].map((item) => (
            <TimelineItem
              key={item.id}
              activity={item}
              crm={crm}
              showContact={showContact}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

function TimelineItem({
  activity,
  crm,
  showContact,
}: {
  activity: Activity
  crm: Crm
  showContact: boolean
}) {
  const { call, assignment } = activity
  const opportunity = crm.opportunities.find(
    (item) => item.id === activity.opportunityId,
  )
  const isPlanned = activity.status === 'pianificata'
  const late = isPlanned && activity.date < dateFromToday(0)

  return (
    <li>
      <strong>{activity.title}</strong>
      <p className={late ? 'late' : undefined}>
        {activity.type === 'chiamata'
          ? 'Chiamata del '
          : assignment
            ? 'Registrato il '
            : late
              ? 'Scaduta il '
              : isPlanned
                ? 'Da fare il '
                : activity.completedOn
                  ? 'Completata il '
                  : 'Completata, prevista il '}
        {formatDate(activity.completedOn ?? activity.date)}
        {showContact &&
          `, ${crm.contacts.find((item) => item.id === activity.contactId)?.name}`}
        {opportunity && `, ${opportunity.title}`}
      </p>
      {assignment && (
        <p>
          Da {assignment.from} a {assignment.to}
        </p>
      )}
      {call && (
        <details>
          <summary>Dettagli della chiamata (analisi simulata)</summary>
          <dl>
            <dt>Sintesi</dt>
            <dd>{call.summary || 'Non indicata'}</dd>
            <dt>Bisogni</dt>
            <dd>{call.needs || 'Nessuno indicato'}</dd>
            <dt>Obiezioni</dt>
            <dd>{call.objections || 'Nessuna indicata'}</dd>
            <dt>Interesse e sentiment</dt>
            <dd>
              {call.interest}, {call.sentiment.toLowerCase()}
            </dd>
            <dt>Esito</dt>
            <dd>{call.outcome || 'Non indicato'}</dd>
            <dt>Fase consigliata</dt>
            <dd>{stageInfo(call.suggestedStage).label}</dd>
            <dt>Prossima azione consigliata</dt>
            <dd>
              {call.nextAction || 'Non indicata'}
              {call.followUpDate && `, ${formatDate(call.followUpDate)}`}
            </dd>
            <dt>Appunti originali</dt>
            <dd>{call.notes}</dd>
          </dl>
        </details>
      )}
      {/* I cambi di assegnazione sono uno storico: non si eliminano da qui. */}
      {!assignment && (
        <div className="item-actions">
          {activity.type === 'attivita' && (
            <button
              type="button"
              aria-label={`${isPlanned ? 'Segna come completata' : 'Riapri'}: ${activity.title}`}
              onClick={() =>
                crm.saveActivity({
                  ...activity,
                  status: isPlanned ? 'completata' : 'pianificata',
                })
              }
            >
              {isPlanned ? 'Segna come completata' : 'Riapri'}
            </button>
          )}
          <ConfirmButton
            label="Elimina"
            ariaLabel={`Elimina: ${activity.title}`}
            question="Eliminare dalla timeline?"
            confirmLabel="Sì, elimina"
            onConfirm={() => crm.deleteActivity(activity.id)}
          />
        </div>
      )}
    </li>
  )
}
