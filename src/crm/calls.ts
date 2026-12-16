import { addDays, callOutcomes, daysSince, formatDate } from './model.ts'
import type { Activity, CallTarget, Contact, CrmData } from './model.ts'
import { ALL_OWNERS, matchesOwner } from './owners.ts'
import { inPeriod } from './periods.ts'
import type { Period } from './periods.ts'

export function outcomeLabel({ outcome }: Activity) {
  return (
    callOutcomes.find((item) => item.id === outcome)?.label ?? 'Esito non registrato'
  )
}

/** Vero solo con un esito che lo dice: senza esito non si presume. */
export function isReached({ outcome }: Activity) {
  return callOutcomes.some((item) => item.id === outcome && item.reached)
}

/** La settimana a distanza di `count` da quella indicata. */
export function shiftWeek(week: Period, count: number): Period {
  return { kind: 'settimana', key: addDays(week.key, 7 * count) }
}

const byDate = (a: { date: string }, b: { date: string }) => a.date.localeCompare(b.date)

export type CallRow = {
  target: CallTarget
  contact: Contact
  /** Chiamate al contatto nella settimana, dalla prima */
  calls: Activity[]
  reached: boolean
}

/**
 * Lista e chiamate di una settimana. La lista è di chi deve chiamare, le
 * chiamate contano per chi le ha fatte.
 */
export function dialerView(data: CrmData, week: Period, owner: string) {
  const all = data.activities.filter(
    (item) => item.type === 'chiamata' && inPeriod(week, item.date),
  )
  const calls = all.filter((item) => matchesOwner(owner, item.ownerId ?? null))
  const rows = data.callList
    .filter((item) => item.week === week.key && matchesOwner(owner, item.ownerId))
    .flatMap((target): CallRow[] => {
      const contact = data.contacts.find((item) => item.id === target.contactId)
      if (!contact) return []
      const made = all.filter((item) => item.contactId === contact.id).sort(byDate)
      return [{ target, contact, calls: made, reached: made.some(isReached) }]
    })
  const toCall = rows.filter((row) => !row.reached)
  const withOutcome = (id: Activity['outcome']) =>
    calls.filter((item) => item.outcome === id).length
  return {
    toCall,
    done: rows.filter((row) => row.reached),
    /** Dalla più recente; a parità di giorno l'ultima registrata */
    calls: [...calls].reverse().sort((a, b) => byDate(b, a)),
    counts: {
      toCall: toCall.length,
      calls: calls.length,
      reached: new Set(calls.filter(isReached).map((item) => item.contactId)).size,
      recalls: withOutcome('da-richiamare'),
      appointments: withOutcome('appuntamento'),
    },
  }
}

/** Chi conviene aggiungere alla lista, con il motivo. Decide sempre l'utente. */
export function suggestTargets(
  data: CrmData,
  week: Period,
  owner: string,
  recallDays: number,
) {
  const listed = data.callList
    .filter((item) => item.week === week.key)
    .map((item) => item.contactId)
  const missed = dialerView(data, shiftWeek(week, -1), ALL_OWNERS).toCall.map(
    (row) => row.contact.id,
  )
  const reasonFor = (contact: Contact) => {
    if (missed.includes(contact.id)) return 'Non raggiunto la settimana precedente'
    const planned = data.activities
      .filter((item) => item.contactId === contact.id && item.status === 'pianificata')
      .filter((item) => inPeriod(week, item.date))
      .sort(byDate)[0]
    if (planned) return `${planned.title}, ${formatDate(planned.date)}`
    const days = daysSince(contact.lastContact)
    return days > recallDays ? `Non sentito da ${days} giorni` : null
  }
  return data.contacts
    .filter(
      (item) =>
        item.archivedOn === null &&
        !listed.includes(item.id) &&
        matchesOwner(owner, item.ownerId),
    )
    .flatMap((contact) => {
      const reason = reasonFor(contact)
      return reason ? [{ contact, reason }] : []
    })
}
