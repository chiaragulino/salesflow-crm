import { addDays, dateFromToday, daysBetween, formatDate, formatTextDate } from './model.ts'

export const periodKinds = [
  { id: 'settimana', label: 'Settimana' },
  { id: 'mese', label: 'Mese' },
  { id: 'trimestre', label: 'Trimestre' },
  { id: 'anno', label: 'Anno' },
  { id: 'intervallo', label: 'Intervallo' },
  { id: 'sempre', label: 'Tutto il periodo' },
] as const

export type PeriodKind = (typeof periodKinds)[number]['id']

/**
 * `key` identifica il periodo: "2026-12-14" (il lunedì della settimana), "2026-12", "2026-T4", "2026", oppure
 * "2026-01-15/2026-03-10" per un intervallo, dove ogni estremo può mancare.
 */
export type Period = { kind: PeriodKind; key: string }

export const ALL_TIME: Period = { kind: 'sempre', key: '' }

const NO_END = '9999-12-31'

function periodKey(kind: PeriodKind, date: string) {
  const year = date.slice(0, 4)
  if (kind === 'settimana') {
    // Giorni passati dal lunedì: getUTCDay() vale 0 la domenica.
    return addDays(date, -((new Date(date).getUTCDay() + 6) % 7))
  }
  if (kind === 'mese') return date.slice(0, 7)
  if (kind === 'trimestre') {
    return `${year}-T${Math.ceil(Number(date.slice(5, 7)) / 3)}`
  }
  // Un intervallo parte dagli ultimi 90 giorni, poi si sceglie.
  if (kind === 'intervallo') return `${addDays(date, -90)}/${date}`
  return kind === 'anno' ? year : ''
}

export function currentPeriod(kind: PeriodKind): Period {
  return { kind, key: periodKey(kind, dateFromToday(0)) }
}

/** Primo e ultimo giorno compresi; `from` vuoto = senza inizio. */
export function periodRange({ kind, key }: Period): { from: string; to: string } {
  if (kind === 'sempre') return { from: '', to: NO_END }
  if (kind === 'settimana') return { from: key, to: addDays(key, 6) }
  if (kind === 'anno') return { from: `${key}-01-01`, to: `${key}-12-31` }
  if (kind === 'intervallo') {
    const [a, b] = key.split('/')
    // Estremi invertiti: si leggono nell'ordine giusto.
    return a && b && a > b ? { from: b, to: a } : { from: a, to: b || NO_END }
  }
  const year = key.slice(0, 4)
  const lastMonth = kind === 'mese' ? Number(key.slice(5)) : Number(key.slice(-1)) * 3
  const firstMonth = kind === 'mese' ? lastMonth : lastMonth - 2
  return {
    from: `${year}-${String(firstMonth).padStart(2, '0')}-01`,
    // Giorno zero del mese seguente = ultimo giorno di questo mese.
    to: new Date(Date.UTC(Number(year), lastMonth, 0)).toISOString().slice(0, 10),
  }
}

/**
 * Periodo con cui confrontare: quello appena prima, della stessa durata. Se il
 * periodo è in corso si ferma allo stesso giorno, per non mettere a confronto
 * pochi giorni con un periodo intero. null se manca un inizio o una fine.
 */
export function previousPeriod(period: Period): Period | null {
  const { from, to } = periodRange(period)
  const today = dateFromToday(0)
  if (!from || to === NO_END || from > today) return null
  const end = addDays(from, -1)
  const start =
    period.kind === 'intervallo'
      ? addDays(from, -daysBetween(from, to) - 1)
      : periodRange({ kind: period.kind, key: periodKey(period.kind, end) }).from
  const sameDay = addDays(start, daysBetween(from, today))
  const last = today < to && sameDay < end ? sameDay : end
  return { kind: 'intervallo', key: `${start}/${last}` }
}

export function inPeriod(period: Period, date: string | null) {
  const { from, to } = periodRange(period)
  return date !== null && date >= from && date <= to
}

/** `key` è un mese, per esempio "2026-12". */
export function formatMonth(key: string, month: 'long' | 'short') {
  return new Intl.DateTimeFormat('it-IT', {
    month,
    year: month === 'long' ? 'numeric' : undefined,
    timeZone: 'UTC',
  }).format(new Date(`${key}-01`))
}

export function periodLabel(period: Period) {
  const { kind, key } = period
  if (kind === 'anno') return key
  if (kind === 'mese') return formatMonth(key, 'long')
  if (kind === 'trimestre') return `${key.slice(-1)}° trimestre ${key.slice(0, 4)}`
  const { from, to } = periodRange(period)
  if (kind === 'settimana') {
    // Si scrive solo ciò che cambia: "14 - 20 dic 2026", "30 nov - 6 dic 2026".
    const parts = formatTextDate(from).split(' ')
    const kept = from.slice(0, 7) === to.slice(0, 7) ? 1 : from.slice(0, 4) === to.slice(0, 4) ? 2 : 3
    return `${parts.slice(0, kept).join(' ')} - ${formatTextDate(to)}`
  }
  if (from && to !== NO_END) return `dal ${formatDate(from)} al ${formatDate(to)}`
  if (from) return `dal ${formatDate(from)}`
  return to === NO_END ? 'tutto il periodo' : `fino al ${formatDate(to)}`
}

/** I periodi dalla prima data indicata a oggi, dal più recente. */
export function periodsSince(kind: PeriodKind, dates: string[]): Period[] {
  const today = dateFromToday(0)
  const first = dates.reduce((min, date) => (date < min ? date : min), today)
  const keys = new Set<string>()
  if (kind === 'settimana') {
    const oldest = periodKey(kind, first)
    for (let key = periodKey(kind, today); key >= oldest; key = addDays(key, -7)) {
      keys.add(key)
    }
    return [...keys].map((key) => ({ kind, key }))
  }
  let year = Number(today.slice(0, 4))
  let month = Number(today.slice(5, 7))
  for (;;) {
    const date = `${year}-${String(month).padStart(2, '0')}`
    if (date < first.slice(0, 7)) break
    keys.add(periodKey(kind, `${date}-01`))
    month -= 1
    if (month === 0) {
      month = 12
      year -= 1
    }
  }
  return [...keys].map((key) => ({ kind, key }))
}
