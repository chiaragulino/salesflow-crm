import { useState } from 'react'
import { formatWhen } from '../crm/appointments.ts'
import { outcomeLabel } from '../crm/calls.ts'
import { activityDay, dateFromToday, formatDate, ownerName, stageInfo } from '../crm/model.ts'
import type { Activity, Appointment } from '../crm/model.ts'
import type { Crm } from '../crm/useCrm.ts'
import { AppointmentDialog } from './AppointmentDialog.tsx'
import { ConfirmButton } from './ConfirmButton.tsx'

/** Attività da fare e appuntamenti in programma in alto, poi lo storico dalla più recente. */
export function Timeline({
  activities,
  appointments,
  newFor,
  crm,
  showContact = false,
}: {
  activities: Activity[]
  appointments: Appointment[]
  /** Contatto e trattativa di un nuovo appuntamento; senza, non se ne creano */
  newFor?: { contactId: string; opportunityId?: string }
  crm: Crm
  /** Per le schede che riuniscono più contatti */
  showContact?: boolean
}) {
  // Id dell'appuntamento aperto, oppure 'new'
  const [opened, setOpened] = useState<string | null>(null)

  const entries = [
    ...activities.map((item) => ({
      id: item.id,
      planned: item.status === 'pianificata',
      when: item.status === 'pianificata' ? item.date : activityDay(item),
      content: (
        <TimelineItem key={item.id} activity={item} crm={crm} showContact={showContact} />
      ),
    })),
    ...appointments.map((item) => ({
      id: item.id,
      planned: item.status === 'programmato',
      when: `${item.date} ${item.time}`,
      content: (
        <AppointmentItem
          key={item.id}
          appointment={item}
          crm={crm}
          showContact={showContact}
          onOpen={() => setOpened(item.id)}
        />
      ),
    })),
  ]
  const planned = entries
    .filter((item) => item.planned)
    .sort((a, b) => a.when.localeCompare(b.when))
  const done = entries
    .filter((item) => !item.planned)
    // A parità di data viene prima l'ultima registrata.
    .reverse()
    .sort((a, b) => b.when.localeCompare(a.when))

  return (
    <section className="detail">
      <h3>Timeline</h3>
      {newFor && (
        <div className="item-actions">
          <button type="button" onClick={() => setOpened('new')}>
            Nuovo appuntamento
          </button>
          <a href="#assistente">Analizza una chiamata o prepara un'email</a>
        </div>
      )}
      {entries.length === 0 ? (
        <p>Nessuna chiamata, attività o appuntamento registrati.</p>
      ) : (
        <>
          {planned.length > 0 && (
            <>
              <h4>Da fare</h4>
              <ul className="timeline planned">{planned.map((item) => item.content)}</ul>
            </>
          )}
          {done.length > 0 && (
            <>
              <h4>Storico</h4>
              <ul className="timeline">{done.map((item) => item.content)}</ul>
            </>
          )}
        </>
      )}
      {opened && (
        <AppointmentDialog
          key={opened}
          appointment={appointments.find((item) => item.id === opened)}
          contactId={newFor?.contactId}
          opportunityId={newFor?.opportunityId}
          crm={crm}
          onClose={() => setOpened(null)}
        />
      )}
    </section>
  )
}

const appointmentLabels = {
  programmato: 'Appuntamento',
  svolto: 'Appuntamento svolto',
  annullato: 'Appuntamento annullato',
}

function AppointmentItem({
  appointment,
  crm,
  showContact,
  onOpen,
}: {
  appointment: Appointment
  crm: Crm
  showContact: boolean
  onOpen: () => void
}) {
  const { status, date, place, notes } = appointment
  const late = status === 'programmato' && date < dateFromToday(0)
  const deal = crm.opportunities.find((item) => item.id === appointment.opportunityId)
  return (
    <li>
      <button type="button" className="link" onClick={onOpen}>
        {appointment.title}
      </button>
      <p className={late ? 'late' : undefined}>
        {[
          `${appointmentLabels[status]}: ${formatWhen(appointment)}`,
          place,
          showContact &&
            crm.contacts.find((item) => item.id === appointment.contactId)?.name,
          deal?.title,
        ]
          .filter(Boolean)
          .join(', ')}
        {late && '. Da aggiornare: indica se si è svolto'}
      </p>
      <p>Responsabile: {ownerName(crm.salespeople, appointment.ownerId)}</p>
      {notes && <p>{notes}</p>}
    </li>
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
        {activity.ownerId !== undefined &&
          `. Svolta da: ${ownerName(crm.salespeople, activity.ownerId)}`}
      </p>
      {activity.outcome && <p>Esito: {outcomeLabel(activity)}</p>}
      {activity.notes && <p>{activity.notes}</p>}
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
