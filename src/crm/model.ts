import { oldStages } from './oldStages.ts'
import type { OldStage } from './oldStages.ts'
import { getPreferences } from './preferences.ts'

/**
 * Fasi commerciali in ordine di avanzamento, poi i due stati conclusivi. Nessuna
 * propone una probabilità: la indica il commerciale.
 */
export const stages = [
  { id: 'nuovo', label: 'Nuovo' },
  { id: 'qualificato', label: 'Qualificato' },
  { id: 'preventivo-da-preparare', label: 'Preventivo da preparare' },
  { id: 'preventivo-inviato', label: 'Preventivo inviato' },
  { id: 'contratto-da-preparare', label: 'Contratto da preparare' },
  { id: 'contratto-inviato', label: 'Contratto inviato' },
  { id: 'vinto', label: 'Vinto' },
  { id: 'perso', label: 'Perso' },
] as const

export type Stage = (typeof stages)[number]['id']

export const sources = [
  'Passaparola',
  'Sito web',
  'Evento',
  'Contatto a freddo',
  'LinkedIn',
  'Upwork',
] as const

export type Source = (typeof sources)[number]

export const contactStatuses = [
  { id: 'lead', label: 'Lead' },
  { id: 'prospect', label: 'Prospect' },
  { id: 'cliente', label: 'Cliente' },
] as const

export type ContactStatus = (typeof contactStatuses)[number]['id']

/** Commerciale. Non si elimina: si disattiva, così lo storico resta leggibile. */
export type Salesperson = {
  id: string
  name: string
  email: string
  active: boolean
}

/**
 * Azienda. Il nome sta solo qui: contatti e trattative tengono il suo id. I
 * campi vuoti sono informazioni non ancora note.
 */
export type Company = {
  id: string
  name: string
  /** Settore */
  industry: string
  /** Una delle fasce di companySizes */
  size: string
  /** Sede */
  location: string
  website: string
  linkedin: string
  ownerId: string | null
  /** Giorno di archiviazione; null se attiva */
  archivedOn: string | null
}

/** Tutte le date senza orario sono locali, nel formato AAAA-MM-GG. */
export type Contact = {
  id: string
  name: string
  /** null = nessuna azienda */
  companyId: string | null
  role: string
  email: string
  phone: string
  status: ContactStatus
  source: Source
  lastContact: string
  /** Commerciale assegnato; null = non assegnato */
  ownerId: string | null
  linkedin: string
  /** Giorno di archiviazione; null se attivo */
  archivedOn: string | null
}

/** Ingresso in una fase: la permanenza finisce con l'ingresso successivo. */
export type StageEntry = {
  stage: Stage
  from: string
  /** Fase registrata allora, se era una di quelle usate prima delle attuali */
  was?: OldStage
}

/**
 * Opportunità (trattativa). Prossima e ultima attività non sono campi: si
 * ricavano da `activities` con nextActivity() e lastActivity().
 */
export type Opportunity = {
  id: string
  title: string
  contactId: string
  /** Può restare quella di allora, se il contatto cambia azienda */
  companyId: string | null
  /** Prodotto o servizio di interesse */
  product: string
  value: number
  stage: Stage
  /** Da 0 a 100 */
  probability: number
  /** null solo per dati precedenti, quando non veniva registrata */
  createdOn: string | null
  expectedClose: string
  /** Quando è stata vinta o persa; null finché è aperta */
  closedOn: string | null
  /** Motivo della perdita; vuoto se la trattativa non è persa */
  lossReason: string
  /** Fasi attraversate, l'ultima è quella attuale; vuoto se non si conosce */
  stageHistory: StageEntry[]
  /** Responsabile effettivo della trattativa; null = non assegnato */
  ownerId: string | null
  /** true = segue il commerciale assegnato al contatto finché è aperta */
  ownerInherited: boolean
  notes: string
}

export type Interest = 'Alto' | 'Medio' | 'Basso'
export type Sentiment = 'Positivo' | 'Neutro' | 'Negativo'

export type CallReport = {
  summary: string
  needs: string
  objections: string
  interest: Interest
  sentiment: Sentiment
  outcome: string
  suggestedStage: Stage
  nextAction: string
  followUpDate: string
}

/** Esiti di una chiamata registrata a mano. */
export const callOutcomes = [
  { id: 'interessato', label: 'Interessato', reached: true },
  { id: 'da-richiamare', label: 'Da richiamare', reached: true },
  { id: 'appuntamento', label: 'Appuntamento fissato', reached: true },
  { id: 'non-interessato', label: 'Non interessato', reached: true },
  { id: 'non-risponde', label: 'Non risponde', reached: false },
  { id: 'segreteria', label: 'Segreteria', reached: false },
  { id: 'occupato', label: 'Occupato', reached: false },
  { id: 'numero-errato', label: 'Numero errato', reached: false },
] as const

export type CallOutcome = (typeof callOutcomes)[number]['id']

/** Chiamata in cui non si è parlato con il contatto. */
export function isUnanswered({ outcome }: Activity) {
  return callOutcomes.some((item) => item.id === outcome && !item.reached)
}

export type Activity = {
  id: string
  contactId: string
  opportunityId: string | null
  type: 'chiamata' | 'attivita' | 'assegnazione'
  title: string
  date: string
  status: 'pianificata' | 'completata'
  /** Quando un'attività è stata completata davvero: `date` è quella prevista */
  completedOn?: string
  /** Chi l'ha svolta, al momento; assente se non è stato registrato */
  ownerId?: string | null
  /** Solo per le chiamate registrate dal Weekly Dialer */
  outcome?: CallOutcome
  notes?: string
  /** Solo per le chiamate: appunti originali ed esito dell'analisi */
  call?: CallReport & { notes: string }
  /** Solo per i cambi di assegnazione: i nomi al momento del cambio */
  assignment?: { from: string; to: string }
}

/**
 * Incontro o riunione con un orario. Azienda e responsabile sono quelli scelti
 * per l'appuntamento: non seguono i cambi successivi del contatto.
 */
export type Appointment = {
  id: string
  title: string
  date: string
  /** Ora locale HH:MM */
  time: string
  /** Durata in minuti; null se non indicata */
  minutes: number | null
  contactId: string
  companyId: string | null
  opportunityId: string | null
  ownerId: string | null
  /** Luogo o modalità, per esempio "In sede" o "Videochiamata" */
  place: string
  notes: string
  status: 'programmato' | 'svolto' | 'annullato'
  /** Giorno in cui è stato registrato; null se non si sa */
  createdOn: string | null
}

/** Contatto da chiamare in una settimana, scelto a mano. */
export type CallTarget = {
  id: string
  /** Lunedì della settimana */
  week: string
  contactId: string
  ownerId: string | null
  reason: string
}

/**
 * Contenuto per LinkedIn. Si prepara e si segna a mano: l'app non pubblica e non
 * legge nulla da LinkedIn. Le etichette delle scelte sono in posts.ts.
 */
export type Post = {
  id: string
  title: string
  /** Tipologia, la stessa dei template */
  kind:
    | 'thought-leadership'
    | 'educativo'
    | 'caso-studio'
    | 'storytelling'
    | 'novita'
    | 'team'
  goal: 'brand' | 'visibilita' | 'autorevolezza' | 'racconto' | 'relazioni'
  pillar: 'competenze' | 'progetti' | 'persone' | 'azienda'
  audience: string
  text: string
  cta: string
  /** Vuota solo per una bozza ancora senza data */
  date: string
  ownerId: string | null
  status: 'bozza' | 'programmato' | 'pubblicato'
}

export type EmailDraft = {
  id: string
  contactId: string
  opportunityId: string | null
  /** Modello di partenza, vedi emailTypes; 'chiamata' per i follow-up */
  template: string
  subject: string
  body: string
  /** Data e ora ISO dell'ultimo salvataggio */
  updatedAt: string
}

export type CrmData = {
  salespeople: Salesperson[]
  companies: Company[]
  contacts: Contact[]
  opportunities: Opportunity[]
  activities: Activity[]
  appointments: Appointment[]
  callList: CallTarget[]
  posts: Post[]
  drafts: EmailDraft[]
}

/** Entro quanti giorni una chiusura prevista va segnalata. */
export const CLOSING_SOON_DAYS = 14
/** Giorni di silenzio usati dal punteggio. L'elenco da richiamare usa Settings. */
export const STALE_CONTACT_DAYS = 21

/** Suggerimenti per il motivo di perdita: si può scrivere anche altro. */
export const lossReasons = [
  'Prezzo troppo alto',
  'Scelto un concorrente',
  'Budget non disponibile',
  'Progetto rimandato',
  'Nessuna risposta',
]

export const UNASSIGNED = 'Non assegnato'

export function ownerName(salespeople: Salesperson[], id: string | null) {
  const owner = salespeople.find((item) => item.id === id)
  if (!owner) return UNASSIGNED
  return owner.active ? owner.name : `${owner.name} (disattivato)`
}

export function stageInfo(id: Stage) {
  return stages.find((stage) => stage.id === id) ?? stages[0]
}

/** Nome di un passaggio dello storico, con quello che aveva allora. */
export function entryLabel({ stage, was }: StageEntry) {
  const old = oldStages.find((item) => item.id === was)
  const { label } = stageInfo(stage)
  return old ? `${old.label} (ora ${label})` : label
}

export function isOpen({ stage }: { stage: Stage }) {
  return stage !== 'vinto' && stage !== 'perso'
}

/**
 * Cambia fase senza toccare la probabilità, che decide il commerciale. Vinto vale
 * sempre 100 e Perso sempre 0; riaprendo una trattativa conclusa riparte da 0,
 * perché il valore di prima della chiusura non viene conservato.
 */
export function withStage<T extends { stage: Stage; probability: number }>(
  item: T,
  stage: Stage,
): T {
  const stays = isOpen(item) && isOpen({ stage })
  return {
    ...item,
    stage,
    probability: stays ? item.probability : stage === 'vinto' ? 100 : 0,
  }
}

/**
 * Rende coerenti i dati che dipendono dalla fase, confrontando con la versione
 * precedente della trattativa:
 * - data di chiusura e motivo di perdita esistono solo dove hanno senso;
 * - lo storico registra ogni cambio di fase. Un cambio corretto lo stesso
 *   giorno sostituisce il precedente, per non creare permanenze di zero giorni.
 */
export function withStageData(
  item: Opportunity,
  before: Opportunity | undefined,
): Opportunity {
  const today = dateFromToday(0)
  const closedOn = isOpen(item) ? null : (item.closedOn ?? today)
  let history = before?.stageHistory ?? []

  if (!before || before.stage !== item.stage) {
    const from = closedOn ?? (before ? today : (item.createdOn ?? today))
    if (history.at(-1)?.from === from) history = history.slice(0, -1)
    if (history.at(-1)?.stage !== item.stage) {
      history = [...history, { stage: item.stage, from }]
    }
  }
  // Se si correggono le date di creazione o chiusura, lo storico le segue.
  history = history.map((entry, index) => {
    if (closedOn && index === history.length - 1) {
      return { ...entry, from: closedOn }
    }
    const { createdOn } = item
    const isStart = index === 0 && entry.from === before?.createdOn
    return createdOn && (isStart || entry.from < createdOn)
      ? { ...entry, from: createdOn }
      : entry
  })
  return {
    ...item,
    closedOn,
    lossReason: item.stage === 'perso' ? item.lossReason : '',
    stageHistory: history,
  }
}

export function addDays(isoDate: string, days: number) {
  return new Date(Date.parse(isoDate) + days * 86_400_000)
    .toISOString()
    .slice(0, 10)
}

/** Giorno di un istante, nel fuso orario di chi usa l'app. */
function localDay(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function dateFromToday(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return localDay(date)
}

const timeFormat = new Intl.DateTimeFormat('it-IT', { timeStyle: 'short' })

/** Data nel formato scelto e ora, da un istante registrato. */
export function formatMoment(moment: string) {
  const date = new Date(moment)
  return `${formatDate(localDay(date))}, ${timeFormat.format(date)}`
}

export function isLate(opportunity: Opportunity) {
  const { expectedClose } = opportunity
  return isOpen(opportunity) && !!expectedClose && expectedClose < dateFromToday(0)
}

/** In chiusura nei prossimi giorni, senza quelle già scadute. */
export function isClosingSoon(opportunity: Opportunity) {
  const { expectedClose } = opportunity
  return (
    isOpen(opportunity) &&
    expectedClose >= dateFromToday(0) &&
    expectedClose <= dateFromToday(CLOSING_SOON_DAYS)
  )
}

export function totalValue(opportunities: Opportunity[]) {
  return opportunities.reduce((sum, item) => sum + item.value, 0)
}

/** Valore delle trattative pesato per la probabilità di chiusura. */
export function weightedValue(opportunities: Opportunity[]) {
  return opportunities.reduce(
    (sum, item) => sum + (item.value * item.probability) / 100,
    0,
  )
}

/** La prima attività ancora da fare tra quelle indicate. */
export function nextActivity(activities: Activity[]): Activity | undefined {
  return activities
    .filter((activity) => activity.status === 'pianificata')
    .sort((a, b) => a.date.localeCompare(b.date))[0]
}

export function activitiesOfOpportunity(data: CrmData, id: string) {
  return data.activities.filter((activity) => activity.opportunityId === id)
}

/** Giorno in cui un'attività è avvenuta; mai futuro. */
export function activityDay({ completedOn, date }: Activity) {
  const today = dateFromToday(0)
  return completedOn ?? (date < today ? date : today)
}

/** Ultima chiamata o attività svolta, senza assegnazioni e chiamate a vuoto. */
export function lastActivity(activities: Activity[]): Activity | undefined {
  return activities
    .filter(
      (item) =>
        item.status === 'completata' &&
        item.type !== 'assegnazione' &&
        !isUnanswered(item),
    )
    .sort((a, b) => activityDay(b).localeCompare(activityDay(a)))[0]
}

type Step = { title: string; date: string }

/** Prossimo impegno di una trattativa: attività da fare o appuntamento. */
export function nextStep(data: CrmData, id: string): Step | undefined {
  const activity = nextActivity(activitiesOfOpportunity(data, id))
  const appointments = data.appointments.filter(
    (item) => item.opportunityId === id && item.status === 'programmato',
  )
  return [...(activity ? [activity] : []), ...appointments]
    .map(({ title, date }) => ({ title, date }))
    .sort((a, b) => a.date.localeCompare(b.date))[0]
}

/** Ultima attività o ultimo appuntamento svolto di una trattativa. */
export function lastStep(data: CrmData, id: string): Step | undefined {
  const activity = lastActivity(activitiesOfOpportunity(data, id))
  const appointments = data.appointments.filter(
    (item) => item.opportunityId === id && item.status === 'svolto',
  )
  return [
    ...(activity ? [{ title: activity.title, date: activityDay(activity) }] : []),
    ...appointments.map(({ title, date }) => ({ title, date })),
  ].sort((a, b) => b.date.localeCompare(a.date))[0]
}

export function daysBetween(from: string, to: string) {
  return Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000))
}

/** Giorni nella fase attuale; null se non si sa quando è iniziata. */
export function daysInStage({ stage, stageHistory }: Opportunity) {
  const current = stageHistory.at(-1)
  return current?.stage === stage
    ? daysBetween(current.from, dateFromToday(0))
    : null
}

export function daysSince(isoDate: string) {
  return Math.round(
    (Date.parse(dateFromToday(0)) - Date.parse(isoDate)) / 86_400_000,
  )
}

const dateFormat = new Intl.DateTimeFormat('it-IT', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

/** Sempre "17 dic 2026": serve dove il mese va letto per esteso. */
export function formatTextDate(isoDate: string) {
  return isoDate ? dateFormat.format(new Date(isoDate)) : 'n.d.'
}

/** Nel formato scelto. Una data vuota non è nota: capita dopo una riparazione. */
export function formatDate(isoDate: string) {
  const format = getPreferences().dateFormat
  if (!isoDate || format === 'testo') return formatTextDate(isoDate)
  return format === 'iso' ? isoDate : isoDate.split('-').reverse().join('/')
}

const euroFormat = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
  useGrouping: 'always',
})

const commaEuro = new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
})

/** Cambia solo la scrittura: gli importi sono sempre in euro. */
export function formatEuro(value: number | null) {
  if (value === null) return 'n.d.'
  const format = getPreferences().euroFormat
  if (format === 'virgola') return commaEuro.format(value)
  const text = euroFormat.format(value)
  return format === 'prima' ? `€ ${text.replace(/\s*€/, '')}` : text
}
