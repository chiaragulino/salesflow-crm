import { useState } from 'react'
import { formatWhen } from '../crm/appointments.ts'
import type { agenda } from '../crm/appointments.ts'
import { companyName } from '../crm/companies.ts'
import type { Appointment } from '../crm/model.ts'
import { UPCOMING_DAYS } from '../crm/today.ts'
import type { Crm } from '../crm/useCrm.ts'
import { AppointmentDialog } from './AppointmentDialog.tsx'

/** Appuntamenti ancora da svolgere. `onDone` riceve come tornare indietro. */
export function TodayAppointments({
  view,
  crm,
  onDone,
}: {
  view: ReturnType<typeof agenda>
  crm: Crm
  onDone: (message: string, undo: () => void) => void
}) {
  // Id dell'appuntamento aperto, oppure 'new'
  const [opened, setOpened] = useState<string | null>(null)

  function complete(appointment: Appointment) {
    const before = crm.contacts.find((item) => item.id === appointment.contactId)
    crm.saveAppointment({ ...appointment, status: 'svolto' })
    onDone(`"${appointment.title}" risulta svolto.`, () =>
      crm.undoHeld(appointment, before?.lastContact ?? appointment.date),
    )
  }

  const list = (items: Appointment[], kind: 'today' | 'late' | 'next') => (
    <ul className="agenda">
      {items.map((item) => {
        const people = [
          crm.contacts.find((contact) => contact.id === item.contactId)?.name,
          companyName(crm.companies, item.companyId),
        ]
        const deal = crm.opportunities.find((other) => other.id === item.opportunityId)
        return (
          <li key={item.id}>
            <div>
              <button className="link" onClick={() => setOpened(item.id)}>
                {item.title}
              </button>
              <p className={kind === 'late' ? 'late' : undefined}>
                {kind === 'today' && item.time ? `Ore ${item.time}` : formatWhen(item)}
                {item.minutes && `, ${item.minutes} minuti`}
                {item.place && `, ${item.place}`}
              </p>
              <p>{people.filter(Boolean).join(', ')}</p>
              {deal && <p>{deal.title}</p>}
            </div>
            {kind !== 'next' && item.date && (
              <button
                aria-label={`Segna come svolto: ${item.title}`}
                onClick={() => complete(item)}
              >
                Svolto
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )

  return (
    <section className="card" aria-labelledby="today-meetings">
      <div className="card-head">
        <h2 id="today-meetings">Appuntamenti</h2>
        {crm.contacts.length > 0 && (
          <button aria-label="Nuovo appuntamento" onClick={() => setOpened('new')}>
            Nuovo
          </button>
        )}
      </div>
      <div className="agenda-group">
        <h3>
          Oggi <span className="tally">{view.today.length}</span>
        </h3>
        {view.today.length > 0 ? (
          list(view.today, 'today')
        ) : (
          <p>Nessun appuntamento per oggi.</p>
        )}
      </div>
      {view.toUpdate.length > 0 && (
        <div className="agenda-group">
          <h3>
            Da aggiornare <span className="tally late">{view.toUpdate.length}</span>
          </h3>
          <p>Già passati: indica se si sono svolti, oppure aprili per spostarli o annullarli.</p>
          {list(view.toUpdate, 'late')}
        </div>
      )}
      {view.upcoming.length > 0 && (
        <div className="agenda-group">
          <h3>
            Prossimi {UPCOMING_DAYS} giorni{' '}
            <span className="tally">{view.upcoming.length}</span>
          </h3>
          {list(view.upcoming, 'next')}
        </div>
      )}
      {view.later.length > 0 && (
        <details className="hint">
          <summary>Più avanti ({view.later.length})</summary>
          {list(view.later, 'next')}
        </details>
      )}

      {opened && (
        <AppointmentDialog
          key={opened}
          appointment={crm.appointments.find((item) => item.id === opened)}
          crm={crm}
          onClose={() => setOpened(null)}
        />
      )}
    </section>
  )
}
