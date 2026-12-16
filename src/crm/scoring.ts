import {
  STALE_CONTACT_DAYS,
  activitiesOfOpportunity,
  dateFromToday,
  daysSince,
  formatDate,
  formatEuro,
  isOpen,
  stageInfo,
  stages,
  totalValue,
} from './model.ts'
import type {
  Activity,
  Appointment,
  Contact,
  CrmData,
  Opportunity,
  Source,
  Stage,
} from './model.ts'

/*
 * Punteggio da 0 a 100 con regole fisse, senza servizi AI. I pesi sono una
 * scelta di progetto, descritta nel README, e non derivano da dati storici.
 *
 * La prima versione aveva quattro criteri (30 + 30 + 30 + 10). Per dare 15
 * punti alla prossima attività, i tre da 30 sono scesi a 25.
 */
const MAX_RECENCY = 25
const MAX_VALUE = 25
const MAX_STAGE = 25
const MAX_SOURCE = 10
const MAX_NEXT_ACTIVITY = 15

const RECENT_DAYS = 7
const HIGH_VALUE = 20_000
const MEDIUM_VALUE = 5_000

const stagePoints: Record<Stage, number> = {
  'nuovo-lead': 0,
  qualificazione: 5,
  'primo-contatto': 8,
  appuntamento: 12,
  'proposta-inviata': 16,
  'demo-offerta': 18,
  negoziazione: 22,
  contratto: MAX_STAGE,
  vinto: 0,
  perso: 0,
}

const sourcePoints: Record<Source, number> = {
  Passaparola: MAX_SOURCE,
  'Sito web': 5,
  Evento: 5,
  'Contatto a freddo': 0,
  LinkedIn: 5,
  Upwork: 5,
}

export type Criterion = {
  label: string
  points: number
  max: number
  reason: string
  /** Cosa fare per ottenere più punti; null se il criterio è già al massimo */
  improve: string | null
  /** true se il punteggio non dipende da azioni del commerciale */
  fixed?: boolean
}

export type Score = {
  total: number
  max: number
  level: 'Alta' | 'Media' | 'Bassa'
  criteria: Criterion[]
}

function recency(contact: Contact): Criterion {
  const days = daysSince(contact.lastContact)
  const points =
    days <= RECENT_DAYS ? MAX_RECENCY : days <= STALE_CONTACT_DAYS ? 12 : 0
  return {
    label: 'Ultimo contatto',
    points,
    max: MAX_RECENCY,
    reason:
      Number.isNaN(days)
        ? 'Data di ultimo contatto da completare.'
        : days <= 0
        ? 'Sentito oggi.'
        : `Sentito ${days === 1 ? 'ieri' : `${days} giorni fa`}.`,
    improve:
      points === MAX_RECENCY
        ? null
        : `Senti il contatto: entro ${RECENT_DAYS} giorni vale ${MAX_RECENCY} punti, entro ${STALE_CONTACT_DAYS} ne vale 12.`,
  }
}

function value(open: Opportunity[]): Criterion {
  const total = totalValue(open)
  const points =
    total >= HIGH_VALUE ? MAX_VALUE : total >= MEDIUM_VALUE ? 15 : total > 0 ? 8 : 0
  return {
    label: 'Valore delle trattative aperte',
    points,
    max: MAX_VALUE,
    reason:
      open.length === 0
        ? 'Nessuna trattativa aperta.'
        : `Valore aperto: ${formatEuro(total)}.`,
    improve:
      points === MAX_VALUE
        ? null
        : total >= MEDIUM_VALUE
          ? `Da ${formatEuro(HIGH_VALUE)} vale ${MAX_VALUE} punti.`
          : `Da ${formatEuro(MEDIUM_VALUE)} vale 15 punti, da ${formatEuro(HIGH_VALUE)} ne vale ${MAX_VALUE}.`,
  }
}

function progress(open: Opportunity[]): Criterion {
  const best = open.toSorted(
    (a, b) => stagePoints[b.stage] - stagePoints[a.stage],
  )[0]
  const points = best ? stagePoints[best.stage] : 0
  const next = stages.find((stage) => stagePoints[stage.id] > points)
  return {
    label: 'Avanzamento della fase',
    points,
    max: MAX_STAGE,
    reason: best
      ? `Fase raggiunta: ${stageInfo(best.stage).label}.`
      : 'Nessuna trattativa aperta.',
    improve: !best
      ? 'Apri una trattativa e falla avanzare.'
      : next
        ? `Con la fase ${next.label} vale ${stagePoints[next.id]} punti.`
        : null,
  }
}

function source(contact: Contact): Criterion {
  const points = sourcePoints[contact.source]
  return {
    label: 'Provenienza',
    points,
    max: MAX_SOURCE,
    reason: `${contact.source}.`,
    improve:
      points === MAX_SOURCE
        ? null
        : 'Non migliorabile: dipende da come è arrivato il contatto.',
    fixed: true,
  }
}

/** Attività da fare e appuntamenti in programma tra quelli indicati. */
function planned(activities: Activity[], appointments: Appointment[]): Criterion {
  const dates = [
    ...activities.filter((item) => item.status === 'pianificata'),
    ...appointments.filter((item) => item.status === 'programmato'),
  ]
    .map((item) => item.date)
    .sort()
  const upcoming = dates.find((date) => date >= dateFromToday(0))
  const points = upcoming ? MAX_NEXT_ACTIVITY : dates.length > 0 ? 5 : 0
  return {
    label: 'Prossima attività',
    points,
    max: MAX_NEXT_ACTIVITY,
    reason: upcoming
      ? `Pianificata per il ${formatDate(upcoming)}.`
      : dates.length > 0
        ? `Scaduta il ${formatDate(dates[dates.length - 1])}.`
        : 'Nessuna attività pianificata.',
    improve: upcoming
      ? null
      : `Con un'attività pianificata da oggi in poi vale ${MAX_NEXT_ACTIVITY} punti.`,
  }
}

function sum(criteria: Criterion[]): Score {
  const total = criteria.reduce((acc, item) => acc + item.points, 0)
  return {
    total,
    max: criteria.reduce((acc, item) => acc + item.max, 0),
    level: total >= 70 ? 'Alta' : total >= 40 ? 'Media' : 'Bassa',
    criteria,
  }
}

/** Considera insieme tutte le trattative aperte del contatto. */
export function scoreContact(contact: Contact, data: CrmData): Score {
  const open = data.opportunities.filter(
    (item) => item.contactId === contact.id && isOpen(item),
  )
  return sum([
    recency(contact),
    value(open),
    progress(open),
    source(contact),
    planned(
      data.activities.filter((item) => item.contactId === contact.id),
      data.appointments.filter((item) => item.contactId === contact.id),
    ),
  ])
}

/** Stessi criteri sulla singola trattativa; null se è vinta o persa. */
export function scoreOpportunity(
  opportunity: Opportunity,
  data: CrmData,
): Score | null {
  const contact = data.contacts.find(
    (item) => item.id === opportunity.contactId,
  )
  if (!contact || !isOpen(opportunity)) return null
  return sum([
    recency(contact),
    value([opportunity]),
    progress([opportunity]),
    source(contact),
    planned(
      activitiesOfOpportunity(data, opportunity.id),
      data.appointments.filter((item) => item.opportunityId === opportunity.id),
    ),
  ])
}
