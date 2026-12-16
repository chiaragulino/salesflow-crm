import { useState } from 'react'
import {
  callOutcomes,
  dateFromToday,
  formatDate,
  isOpen,
  stageInfo,
} from '../crm/model.ts'
import type { CallOutcome } from '../crm/model.ts'
import type { Crm } from '../crm/useCrm.ts'
import { ContactOptions } from './CompanyField.tsx'
import { FormDialog } from './FormDialog.tsx'
import { OwnerOptions } from './OwnerOptions.tsx'
import { WorkdayNote } from './WorkdayNote.tsx'

/** Registra una chiamata già fatta: l'app non telefona. */
export function CallDialog({
  contactId: initialContactId = '',
  ownerId: initialOwnerId = null,
  date,
  crm,
  onClose,
}: {
  contactId?: string
  /** Chi deve chiamare, se è già stato deciso nella lista */
  ownerId?: string | null
  /** Giorno proposto */
  date: string
  crm: Crm
  onClose: () => void
}) {
  const [contactId, setContactId] = useState(initialContactId)
  const [opportunityId, setOpportunityId] = useState('')
  // null = segue la proposta
  const [chosenOwner, setChosenOwner] = useState<string | null>(initialOwnerId)
  const [day, setDay] = useState(date)
  const [outcome, setOutcome] = useState<CallOutcome | ''>('')
  const [nextDate, setNextDate] = useState('')

  const contact = crm.contacts.find((item) => item.id === contactId)
  const deal = crm.opportunities.find((item) => item.id === opportunityId)
  const ownerId = chosenOwner ?? deal?.ownerId ?? contact?.ownerId ?? ''
  const info = callOutcomes.find((item) => item.id === outcome)
  // Parlando con il contatto si può chiudere ciò che era previsto.
  const due = info?.reached
    ? crm.activities.filter(
        (item) =>
          item.contactId === contactId &&
          item.status === 'pianificata' &&
          item.date <= day,
      )
    : []

  return (
    <FormDialog
      title={contact ? `Chiamata a ${contact.name}` : 'Registra una chiamata'}
      onClose={onClose}
      onSave={(values) => {
        if (!info) return
        crm.saveCall(
          {
            id: crypto.randomUUID(),
            contactId,
            opportunityId: opportunityId || null,
            type: 'chiamata',
            title: `Chiamata: ${info.label.toLowerCase()}`,
            date: day,
            status: 'completata',
            ownerId: ownerId || null,
            outcome: info.id,
            notes: values.notes,
          },
          {
            completed: due
              .map((item) => item.id)
              .filter((id) => values[`done-${id}`] !== undefined),
            recallOn: outcome === 'da-richiamare' ? nextDate : undefined,
            appointment:
              outcome === 'appuntamento'
                ? {
                    id: crypto.randomUUID(),
                    title: values.meetingTitle,
                    date: nextDate,
                    time: values.meetingTime,
                    minutes: null,
                    contactId,
                    companyId: (deal ?? contact)?.companyId ?? null,
                    opportunityId: opportunityId || null,
                    ownerId: ownerId || null,
                    place: '',
                    notes: '',
                    status: 'programmato',
                    createdOn: day,
                  }
                : undefined,
          },
        )
      }}
    >
      <div className="fields">
        {contact && (
          <p className="full">Telefono: {contact.phone || 'non indicato'}</p>
        )}
        {!initialContactId && (
          <label className="full">
            Contatto
            <select
              required
              value={contactId}
              onChange={(event) => {
                setContactId(event.target.value)
                setOpportunityId('')
                setChosenOwner(null)
              }}
            >
              <option value="" disabled>
                Scegli un contatto
              </option>
              <ContactOptions crm={crm} currentId={contactId} />
            </select>
          </label>
        )}
        <label>
          Esito
          <select
            required
            value={outcome}
            onChange={(event) => setOutcome(event.target.value as CallOutcome)}
          >
            <option value="" disabled>
              Scegli un esito
            </option>
            {[true, false].map((reached) => (
              <optgroup
                key={String(reached)}
                label={reached ? 'Contatto raggiunto' : 'Contatto non raggiunto'}
              >
                {callOutcomes
                  .filter((item) => item.reached === reached)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label>
          Data della chiamata
          <input
            type="date"
            required
            max={dateFromToday(0)}
            value={day}
            onChange={(event) => setDay(event.target.value)}
          />
        </label>
        {outcome === 'da-richiamare' && (
          <label className="full">
            Data del richiamo
            <input
              type="date"
              required
              min={day}
              value={nextDate}
              onChange={(event) => setNextDate(event.target.value)}
            />
            <WorkdayNote date={nextDate} />
          </label>
        )}
        {outcome === 'appuntamento' && (
          <>
            <label className="full">
              Titolo dell'appuntamento
              <input name="meetingTitle" required pattern=".*\S.*" />
            </label>
            <label>
              Data dell'appuntamento
              <input
                type="date"
                required
                min={day}
                value={nextDate}
                onChange={(event) => setNextDate(event.target.value)}
              />
              <WorkdayNote date={nextDate} />
            </label>
            <label>
              Ora di inizio
              <input name="meetingTime" type="time" required />
            </label>
          </>
        )}
        <label>
          Trattativa collegata (facoltativa)
          <select
            value={opportunityId}
            disabled={!contact}
            onChange={(event) => setOpportunityId(event.target.value)}
          >
            <option value="">Nessuna trattativa</option>
            {crm.opportunities
              .filter((item) => item.contactId === contactId)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                  {!isOpen(item) && ` (${stageInfo(item.stage).label})`}
                </option>
              ))}
          </select>
        </label>
        <label>
          Chiamata fatta da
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
        <label className="full">
          Note
          <textarea name="notes" rows={3} />
        </label>
        {due.map((item) => (
          <label key={item.id} className="check full">
            <input type="checkbox" name={`done-${item.id}`} />
            Segna completata: {item.title}, {formatDate(item.date)}
          </label>
        ))}
        {info && (
          <p className="full">
            {info.reached
              ? 'Salvando, la data di ultimo contatto si aggiorna.'
              : "Conta come tentativo: l'ultimo contatto non cambia."}{' '}
            {outcome === 'da-richiamare' && "Il richiamo compare tra le attività di Oggi. "}
            {outcome === 'appuntamento' && "L'appuntamento compare in Oggi. "}
            La fase della trattativa non cambia.
          </p>
        )}
      </div>
    </FormDialog>
  )
}
