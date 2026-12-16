/**
 * Preferenze di questo browser: non fanno parte dei dati del CRM e non li
 * modificano. Con i valori iniziali l'app si comporta come senza preferenze.
 */
export type Thresholds = {
  /** Giorni senza attività né cambi di fase */
  inactivityDays: number
  /** Giorni nella stessa fase */
  stageDays: number
}

/** Valori di partenza scelti per il prototipo: si cambiano da Settings. */
export const defaultThresholds: Thresholds = { inactivityDays: 14, stageDays: 30 }

export const dateFormats = [
  { id: 'testo', label: '17 dic 2026' },
  { id: 'numeri', label: '17/12/2026' },
  { id: 'iso', label: '2026-12-17' },
] as const

export const euroFormats = [
  { id: 'dopo', label: '12.500 €' },
  { id: 'prima', label: '€ 12.500' },
  { id: 'virgola', label: '€12,500' },
] as const

export type Preferences = {
  dateFormat: (typeof dateFormats)[number]['id']
  euroFormat: (typeof euroFormats)[number]['id']
  remindDue: boolean
  /** Giorni di anticipo per le attività: 0 = solo oggi e in ritardo */
  dueDays: number
  remindStalled: boolean
  remindRecalls: boolean
  /** Da 1 (lunedì) a 7 (domenica) */
  workdays: number[]
  /** Dopo quanti giorni di silenzio un contatto va richiamato */
  recallDays: number
  thresholds: Thresholds
}

export const defaultPreferences: Preferences = {
  dateFormat: 'testo',
  euroFormat: 'dopo',
  remindDue: true,
  dueDays: 0,
  remindStalled: true,
  remindRecalls: true,
  workdays: [1, 2, 3, 4, 5],
  recallDays: 21,
  thresholds: defaultThresholds,
}

const KEY = 'salesflow-impostazioni'
/** Le soglie c'erano già: restano nella loro chiave. */
const THRESHOLDS_KEY = 'salesflow-soglie-inattivita'

const isDays = (value: unknown, min = 1): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= 365

/** Ogni valore non valido torna a quello iniziale, senza perdere gli altri. */
export function readPreferences(stored: unknown, storedThresholds: unknown): Preferences {
  const raw = (stored ?? {}) as Partial<Preferences>
  const limits = (storedThresholds ?? {}) as Partial<Thresholds>
  const base = defaultPreferences
  const flag = (value: unknown, initial: boolean) =>
    typeof value === 'boolean' ? value : initial
  const chosenDays: unknown[] = Array.isArray(raw.workdays) ? raw.workdays : []
  const workdays = [1, 2, 3, 4, 5, 6, 7].filter((day) => chosenDays.includes(day))
  return {
    dateFormat:
      dateFormats.find((item) => item.id === raw.dateFormat)?.id ?? base.dateFormat,
    euroFormat:
      euroFormats.find((item) => item.id === raw.euroFormat)?.id ?? base.euroFormat,
    remindDue: flag(raw.remindDue, base.remindDue),
    dueDays: isDays(raw.dueDays, 0) ? raw.dueDays : base.dueDays,
    remindStalled: flag(raw.remindStalled, base.remindStalled),
    remindRecalls: flag(raw.remindRecalls, base.remindRecalls),
    workdays: workdays.length > 0 ? workdays : base.workdays,
    recallDays: isDays(raw.recallDays) ? raw.recallDays : base.recallDays,
    thresholds:
      isDays(limits.inactivityDays) && isDays(limits.stageDays)
        ? { inactivityDays: limits.inactivityDays, stageDays: limits.stageDays }
        : base.thresholds,
  }
}

function load() {
  const item = (key: string) => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null')
    } catch {
      return null
    }
  }
  return readPreferences(item(KEY), item(THRESHOLDS_KEY))
}

// Fuori dal browser (nei test) valgono i valori iniziali.
let current = typeof window === 'undefined' ? defaultPreferences : load()
const listeners = new Set<() => void>()

export const getPreferences = () => current

export function subscribePreferences(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function setPreferences(changes: Partial<Preferences>) {
  current = { ...current, ...changes }
  const { thresholds, ...others } = current
  try {
    localStorage.setItem(KEY, JSON.stringify(others))
    localStorage.setItem(THRESHOLDS_KEY, JSON.stringify(thresholds))
  } catch {
    // I valori restano validi finché la pagina è aperta.
  }
  for (const listener of listeners) listener()
}

/** Vero anche per una data vuota: non c'è nulla da segnalare. */
export function isWorkday(date: string) {
  const day = new Date(date).getUTCDay()
  return Number.isNaN(day) || current.workdays.includes(day === 0 ? 7 : day)
}
