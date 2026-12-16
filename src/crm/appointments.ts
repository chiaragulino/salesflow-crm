import type { Filters } from './analytics.ts'
import { dateFromToday, formatDate } from './model.ts'
import type { Appointment, CrmData } from './model.ts'
import { matchesOwner } from './owners.ts'
import { inPeriod } from './periods.ts'

export const appointmentStatuses = [
  { id: 'programmato', label: 'Programmato' },
  { id: 'svolto', label: 'Svolto' },
  { id: 'annullato', label: 'Annullato' },
] as const

export function byTime(a: Appointment, b: Appointment) {
  return `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
}

/** "17 dic 2026, ore 10:30"; ciò che manca va completato. */
export function formatWhen({ date, time }: Appointment) {
  return `${date ? formatDate(date) : 'Data da completare'}, ${time ? `ore ${time}` : 'ora da completare'}`
}

/**
 * Appuntamenti di un commerciale ancora da svolgere, divisi per giorno. Quelli
 * passati, o con una data da completare, aspettano che si dica com'è andata.
 */
export function agenda(data: CrmData, owner: string, upcomingDays: number) {
  const today = dateFromToday(0)
  const lastDay = dateFromToday(upcomingDays)
  const planned = data.appointments
    .filter((item) => item.status === 'programmato' && matchesOwner(owner, item.ownerId))
    .sort(byTime)
  return {
    today: planned.filter((item) => item.date === today),
    toUpdate: planned.filter((item) => item.date < today),
    upcoming: planned.filter((item) => item.date > today && item.date <= lastDay),
    later: planned.filter((item) => item.date > lastDay),
  }
}

/**
 * Fissati: registrati nel periodo, anche se poi annullati. Svolti: avvenuti nel
 * periodo. Fase e stato sono delle trattative: con quei filtri non si contano.
 */
export function countAppointments(data: CrmData, filters: Filters) {
  if (filters.stage !== 'tutte' || filters.status !== 'tutte') {
    return { booked: null, held: null }
  }
  const mine = data.appointments.filter((item) => matchesOwner(filters.owner, item.ownerId))
  return {
    booked: mine.filter((item) => inPeriod(filters.period, item.createdOn)).length,
    held: mine.filter(
      (item) => item.status === 'svolto' && inPeriod(filters.period, item.date),
    ).length,
  }
}
