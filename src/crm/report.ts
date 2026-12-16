import { metricsOf, selectDeals } from './analytics.ts'
import type { Filters } from './analytics.ts'
import { countAppointments } from './appointments.ts'
import { addDays, dateFromToday, isOpen, stages, totalValue } from './model.ts'
import type { CrmData, Opportunity, StageEntry } from './model.ts'
import { oldStages } from './oldStages.ts'
import { ALL_TIME, periodRange, periodsSince } from './periods.ts'
import type { Period } from './periods.ts'

/*
 * Calcoli del Report settimanale. Gli indicatori già esistenti restano in
 * analytics.ts; qui ci sono solo quelli nuovi, descritti nel README.
 */

/** Passaggio in corso alla fine di un giorno; undefined se non si sa. */
function entryOn({ stageHistory }: Opportunity, date: string) {
  return stageHistory.findLast((entry) => entry.from <= date)
}

/**
 * true se `end` è una fase più avanti di `start`. Due passaggi registrati con le
 * fasi di prima si confrontano in quell'ordine: gli avanzamenti già contati
 * restano tali anche se oggi le due fasi sono diventate una sola.
 */
function isFurther(start: StageEntry, end: StageEntry) {
  const order = (list: readonly { id: string }[], id: string) =>
    list.findIndex((item) => item.id === id)
  return start.was && end.was
    ? order(oldStages, end.was) > order(oldStages, start.was)
    : order(stages, end.stage) > order(stages, start.stage)
}

/**
 * Trattative ancora aperte alla fine del periodo e in una fase più avanti
 * rispetto all'inizio, o alla creazione se sono nate nel periodo. Ognuna conta
 * una volta; chi avanza e poi torna indietro non conta. Senza storico delle
 * fasi non si può dire, quindi resta fuori.
 */
export function advancedDeals(data: CrmData, filters: Filters) {
  const { from, to } = periodRange(filters.period)
  return selectDeals(data, { ...filters, period: ALL_TIME }).all.filter((deal) => {
    const start =
      (from && entryOn(deal, addDays(from, -1))) || deal.stageHistory[0]
    const end = entryOn(deal, to)
    return (
      !!start &&
      !!end &&
      isOpen(start) &&
      isOpen(end) &&
      isFurther(start, end)
    )
  })
}

/** Indicatori della pagina Report: quelli esistenti più avanzamenti e appuntamenti. */
export function reportMetrics(data: CrmData, filters: Filters) {
  return {
    ...metricsOf(data, filters),
    advanced: advancedDeals(data, filters).length,
    ...countAppointments(data, filters),
  }
}

export type ReportMetrics = ReturnType<typeof reportMetrics>

/** Perse del periodo per motivo, dal più frequente. */
export function lossesByReason(lost: Opportunity[]) {
  const groups = new Map<string, { reason: string; deals: Opportunity[] }>()
  for (const deal of lost) {
    const reason = deal.lossReason.trim() || 'Motivo non indicato'
    const key = reason.toLowerCase()
    const group = groups.get(key) ?? { reason, deals: [] }
    group.deals.push(deal)
    groups.set(key, group)
  }
  return [...groups.values()]
    .map(({ reason, deals }) => ({
      reason,
      count: deals.length,
      value: totalValue(deals),
    }))
    .sort((a, b) => b.count - a.count || b.value - a.value)
}

/** Le ultime settimane fino a quella scelta, dalla più vecchia. */
export function weeksUntil(period: Period, count: number): Period[] {
  return periodsSince('settimana', [addDays(period.key, -7 * (count - 1))])
    .filter((week) => week.key <= period.key)
    .reverse()
}

/** true se il periodo ha un inizio, comprende oggi e non è ancora finito. */
export function isOngoing(period: Period) {
  const { from, to } = periodRange(period)
  const today = dateFromToday(0)
  return from !== '' && from <= today && today < to
}
