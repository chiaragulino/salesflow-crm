import { useState } from 'react'
import { appointmentStatuses } from '../crm/appointments.ts'
import { dateFromToday, isOpen, stageInfo } from '../crm/model.ts'
import type { Appointment } from '../crm/model.ts'
import type { Crm } from '../crm/useCrm.ts'
import { ContactOptions } from './CompanyField.tsx'
import { FormDialog } from './FormDialog.tsx'
import { OwnerOptions } from './OwnerOptions.tsx'
import { WorkdayNote } from './WorkdayNote.tsx'

/**
 * Azienda e commerciale partono da quelli della trattativa o del contatto, e li
 * seguono finché non vengono scelti a mano.
 */
export function AppointmentDialog({
  appointment,
  contactId: initialContactId = '',
  opportunityId: initialOpportunityId = '',
  crm,
  onClose,
}: {
  appointment?: Appointment
  /** Contatto e trattativa già scelti per un nuovo appuntamento */
  contactId?: string
  opportunityId?: string
  crm: Crm
  onClose: () => void
}) {
  const [contactId, setContactId] = useState(appointment?.contactId ?? initialContactId)
  const [opportunityId, setOpportunityId] = useState(
    appointment ? (appointment.opportunityId ?? '') : initialOpportunityId,
  )
  // null = segue la proposta
  const [chosenCompany, setChosenCompany] = useState<string | null>(
    appointment ? (appointment.companyId ?? '') : null,
  )
  const [chosenOwner, setChosenOwner] = useState<string | null>(
    appointment ? (appointment.ownerId ?? '') : null,
  )
  const [date, setDate] = useState(appointment?.date ?? '')
  const [status, setStatus] = useState(appointment?.status ?? 'programmato')

  const contact = crm.contacts.find((item) => item.id === contactId)
  const deal = crm.opportunities.find((item) => item.id === opportunityId)
  const companyId = chosenCompany ?? (deal ?? contact)?.companyId ?? ''
  const ownerId = chosenOwner ?? deal?.ownerId ?? contact?.ownerId ?? ''

  return (
    <FormDialog
      title={appointment ? appointment.title : 'Nuovo appuntamento'}
      onClose={onClose}
      onDelete={appointment && (() => crm.deleteAppointment(appointment.id))}
      deleteWarning="L'appuntamento verrà eliminato anche dallo storico. Se non si è svolto, puoi invece segnarlo come annullato."
      onSave={(values) =>
        crm.saveAppointment({
          id: appointment?.id ?? crypto.randomUUID(),
          title: values.title,
          date,
          time: values.time,
          minutes: values.minutes ? Number(values.minutes) : null,
          contactId,
          companyId: companyId || null,
          opportunityId: opportunityId || null,
          ownerId: ownerId || null,
          place: values.place,
          notes: values.notes,
          status,
          createdOn: appointment ? appointment.createdOn : dateFromToday(0),
        })
      }
    >
      <div className="fields">
        <label className="full">
          Titolo
          <input
            name="title"
            required
            pattern=".*\S.*"
            placeholder="Per esempio: Presentazione del preventivo"
            defaultValue={appointment?.title}
          />
        </label>
        <label>
          Data
          <input
            type="date"
            required
            // Un appuntamento futuro non può essere già svolto.
            max={status === 'svolto' ? dateFromToday(0) : undefined}
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
          <WorkdayNote date={date} />
        </label>
        <label>
          Ora di inizio
          <input name="time" type="time" required defaultValue={appointment?.time} />
        </label>
        <label>
          Contatto
          <select
            required
            value={contactId}
            onChange={(event) => {
              setContactId(event.target.value)
              setOpportunityId('')
              setChosenCompany(null)
              setChosenOwner(null)
            }}
          >
            <option value="" disabled>
              Scegli un contatto
            </option>
            <ContactOptions crm={crm} currentId={contactId} />
          </select>
        </label>
        <label>
          Trattativa collegata (facoltativa)
          <select
            value={opportunityId}
            disabled={!contact}
            onChange={(event) => setOpportunityId(event.target.value)}
          >
            <option value="">Nessuna trattativa</option>
            {crm.opportunities
              .filter((item) => item.contactId === contactId || item.id === opportunityId)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                  {!isOpen(item) && ` (${stageInfo(item.stage).label})`}
                </option>
              ))}
          </select>
        </label>
        <label>
          Azienda
          <select
            value={companyId}
            onChange={(event) => setChosenCompany(event.target.value)}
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
          Commerciale responsabile
          <select
            required
            value={ownerId}
            onChange={(event) => setChosenOwner(event.target.value)}
          >
            <option value="" disabled>
              Scegli un commerciale
            </option>
            <OwnerOptions required salespeople={crm.salespeople} currentId={ownerId} />
          </select>
        </label>
        <label>
          Durata in minuti (facoltativa)
          <input
            name="minutes"
            type="number"
            min={5}
            max={1440}
            step={5}
            defaultValue={appointment?.minutes ?? ''}
          />
        </label>
        <label>
          Luogo o modalità (facoltativo)
          <input
            name="place"
            placeholder="In sede, videochiamata..."
            defaultValue={appointment?.place}
          />
        </label>
        {appointment && (
          <label>
            Stato
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as Appointment['status'])}
            >
              {appointmentStatuses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="full">
          Note
          <textarea name="notes" rows={3} defaultValue={appointment?.notes} />
        </label>
        <p className="full">
          {status === 'svolto'
            ? 'Salvando, la data di ultimo contatto si aggiorna. La fase della trattativa non cambia.'
            : "L'appuntamento resta nel CRM: non vengono inviati inviti e nessun calendario viene aggiornato."}
        </p>
      </div>
    </FormDialog>
  )
}
