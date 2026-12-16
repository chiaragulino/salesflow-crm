import {
  activitiesOfOpportunity,
  activityDay,
  addDays,
  dateFromToday,
  daysBetween,
  daysInStage,
  isLate,
  isOpen,
  lastActivity,
  stages,
  totalValue,
  weightedValue,
} from './model.ts'
import type { CrmData, Opportunity, Stage } from './model.ts'
import { ALL_OWNERS, matchesOwner } from './owners.ts'
import { ALL_TIME, formatMonth, inPeriod, periodRange } from './periods.ts'
import type { Period } from './periods.ts'

/*
 * Tutti gli indicatori della Dashboard nascono da qui, dagli stessi dati della
 * Pipeline. Le regole sono descritte nel README, sezione Performance.
 */

export const dealStatuses = [
  { id: 'tutte', label: 'Tutti gli stati' },
  { id: 'aperte', label: 'Aperte' },
  { id: 'vinte', label: 'Vinte' },
  { id: 'perse', label: 'Perse' },
] as const

export type DealStatus = (typeof dealStatuses)[number]['id']

export type Filters = {
  owner: string
  period: Period
  stage: Stage | 'tutte'
  status: DealStatus
}

export const noFilters: Filters = {
  owner: ALL_OWNERS,
  period: ALL_TIME,
  stage: 'tutte',
  status: 'tutte',
}

function statusOf({ stage }: Opportunity): DealStatus {
  return stage === 'vinto' ? 'vinte' : stage === 'perso' ? 'perse' : 'aperte'
}

/**
 * Trattative che rispettano i filtri. Il periodo vale per la data che conta in
 * ogni gruppo: creazione per le create, chiusura effettiva per vinte e perse.
 * Tra le aperte restano quelle aperte oggi e già create entro la fine del
 * periodo; senza data di creazione sono sempre incluse.
 */
export function selectDeals(data: CrmData, filters: Filters) {
  const { period } = filters
  const { to } = periodRange(period)
  const scope = data.opportunities.filter(
    (item) =>
      matchesOwner(filters.owner, item.ownerId) &&
      (filters.stage === 'tutte' || item.stage === filters.stage) &&
      (filters.status === 'tutte' || statusOf(item) === filters.status),
  )
  const closed = scope.filter((item) => inPeriod(period, item.closedOn))
  const open = scope.filter(
    (item) => isOpen(item) && (item.createdOn === null || item.createdOn <= to),
  )
  const won = closed.filter((item) => item.stage === 'vinto')
  const lost = closed.filter((item) => item.stage === 'perso')
  return {
    created: scope.filter((item) => inPeriod(period, item.createdOn)),
    open,
    won,
    lost,
    /** Le trattative a cui si riferiscono gli indicatori, senza doppioni */
    all: [...open, ...won, ...lost],
  }
}

function mean(numbers: number[]) {
  return numbers.length === 0
    ? null
    : numbers.reduce((sum, item) => sum + item, 0) / numbers.length
}

/** Gli indicatori null non si possono calcolare con i dati disponibili. */
export function metricsOf(data: CrmData, filters: Filters) {
  const { created, open, won, lost, all } = selectDeals(data, filters)
  const closed = won.length + lost.length
  const contacts = data.contacts.filter(
    (item) =>
      item.archivedOn === null && matchesOwner(filters.owner, item.ownerId),
  )
  // Se il filtro lascia solo le vinte o solo le perse, il rapporto non ha senso.
  const comparable = filters.stage === 'tutte' && filters.status === 'tutte'
  return {
    /** Senza gli archiviati. Con "tutti" conta solo i contatti che hanno un commerciale */
    contacts:
      filters.owner === ALL_OWNERS
        ? contacts.filter((item) => item.ownerId !== null).length
        : contacts.length,
    created: created.length,
    open: open.length,
    openValue: totalValue(open),
    weightedValue: weightedValue(open),
    won: won.length,
    wonValue: totalValue(won),
    lost: lost.length,
    lostValue: totalValue(lost),
    /** Da 0 a 100 */
    successRate: comparable && closed > 0 ? (won.length / closed) * 100 : null,
    averageValue: mean(all.map((item) => item.value)),
    /** Giorni dalla creazione alla chiusura, per le trattative concluse */
    cycleDays: mean(
      [...won, ...lost].flatMap(({ createdOn, closedOn }) =>
        createdOn && closedOn ? daysBetween(createdOn, closedOn) : [],
      ),
    ),
  }
}

export type Metrics = ReturnType<typeof metricsOf>

/**
 * Per ogni fase aperta: trattative che ci sono ora e permanenza media. La
 * media usa ogni passaggio registrato, anche delle trattative chiuse; per la
 * fase attuale conta i giorni fino a oggi.
 */
export function stageReport(deals: Opportunity[]) {
  return stages
    .filter((stage) => isOpen({ stage: stage.id }))
    .map((stage) => {
      const here = deals.filter((item) => item.stage === stage.id)
      const stays = deals.flatMap((item) =>
        item.stageHistory.flatMap((entry, index) =>
          entry.stage === stage.id
            ? daysBetween(
                entry.from,
                item.stageHistory[index + 1]?.from ?? dateFromToday(0),
              )
            : [],
        ),
      )
      return {
        id: stage.id,
        label: stage.label,
        count: here.length,
        value: totalValue(here),
        averageDays: mean(stays),
        stays: stays.length,
      }
    })
}

export type Thresholds = {
  /** Giorni senza attività svolte né cambi di fase */
  inactivityDays: number
  /** Giorni nella stessa fase */
  stageDays: number
}

/** Valori di partenza scelti per il prototipo: si cambiano dalla Dashboard. */
export const defaultThresholds: Thresholds = { inactivityDays: 14, stageDays: 30 }

/**
 * Giorni dall'ultimo movimento: attività svolta, cambio di fase o creazione,
 * il più recente. null se non c'è nessuna data.
 */
export function idleDays(data: CrmData, deal: Opportunity) {
  const activity = lastActivity(activitiesOfOpportunity(data, deal.id))
  const last = [
    activity && activityDay(activity),
    deal.stageHistory.at(-1)?.from,
    deal.createdOn,
  ]
    .flatMap((date) => date || [])
    .sort()
    .at(-1)
  return last === undefined ? null : daysBetween(last, dateFromToday(0))
}

/** Ogni elenco applica una sola regola, così è chiaro perché una voce c'è. */
export function bottlenecks(
  data: CrmData,
  open: Opportunity[],
  { inactivityDays, stageDays }: Thresholds,
) {
  const rows = open.map((deal) => ({
    deal,
    idle: idleDays(data, deal),
    inStage: daysInStage(deal),
  }))
  const inactive = rows
    .filter(({ idle }) => idle !== null && idle > inactivityDays)
    .sort((a, b) => (b.idle ?? 0) - (a.idle ?? 0))

  const owners = new Map<string | null, typeof inactive>()
  for (const row of inactive) {
    owners.set(row.deal.ownerId, [...(owners.get(row.deal.ownerId) ?? []), row])
  }
  return {
    inactive,
    longInStage: rows
      .filter(({ inStage }) => inStage !== null && inStage > stageDays)
      .sort((a, b) => (b.inStage ?? 0) - (a.inStage ?? 0)),
    late: rows
      .filter(({ deal }) => isLate(deal))
      .sort((a, b) => a.deal.expectedClose.localeCompare(b.deal.expectedClose)),
    /** Trattative senza alcuna data: la regola di inattività non è applicabile */
    unknown: rows.filter(({ idle }) => idle === null),
    /** Commerciali con trattative inattive, da quella ferma da più tempo */
    owners: [...owners].map(([ownerId, deals]) => ({
      ownerId,
      count: deals.length,
      value: totalValue(deals.map((row) => row.deal)),
      oldest: deals[0],
    })),
  }
}

/** Vendite vinte nel tempo: per giorno, mese o anno secondo l'ampiezza. */
export function salesTrend(won: Opportunity[], period: Period) {
  const today = dateFromToday(0)
  const dates = won.flatMap((item) => item.closedOn ?? []).sort()
  if (dates.length === 0) return []
  const range = periodRange(period)
  // Un anno scritto a metà in un intervallo non deve creare secoli di giorni.
  const from = range.from > '2000' ? range.from : dates[0]
  const to = range.to < today ? range.to : today
  const months =
    (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
    Number(to.slice(5, 7)) -
    Number(from.slice(5, 7))
  // Lunghezza della parte di data che individua il giorno, il mese o l'anno.
  const size = months === 0 ? 10 : months < 24 ? 7 : 4

  const keys = new Set<string>()
  for (let date = from; date <= to; date = addDays(date, 1)) {
    keys.add(date.slice(0, size))
  }
  return [...keys].map((key, index) => {
    const deals = won.filter((item) => item.closedOn?.startsWith(key))
    return {
      key,
      label:
        size === 10
          ? String(Number(key.slice(8)))
          : size === 7
            ? // L'anno va a capo, solo dove comincia.
              formatMonth(key, 'short') +
              (index === 0 || key.endsWith('-01') ? `\n${key.slice(0, 4)}` : '')
            : key,
      value: totalValue(deals),
      count: deals.length,
    }
  })
}

export function formatRate(rate: number | null) {
  return rate === null ? 'n.d.' : `${Math.round(rate)}%`
}

export function formatDays(days: number | null) {
  if (days === null) return 'n.d.'
  const rounded = Math.round(days)
  return rounded === 1 ? '1 giorno' : `${rounded} giorni`
}
