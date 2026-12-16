import { bottlenecks, formatDays } from './analytics.ts'
import type { Thresholds } from './analytics.ts'
import {
  STALE_CONTACT_DAYS,
  dateFromToday,
  daysSince,
  formatDate,
  isClosingSoon,
  isOpen,
  nextStep,
  stageInfo,
} from './model.ts'
import { agenda } from './appointments.ts'
import type { CrmData, Opportunity } from './model.ts'
import { matchesOwner } from './owners.ts'

/** Giorni successivi a oggi mostrati tra le prossime attività. */
export const UPCOMING_DAYS = 7

/** Dal più urgente: una trattativa sta solo nel primo gruppo che la riguarda. */
export const attentionGroups = [
  { id: 'sbloccare', label: 'Da sbloccare' },
  { id: 'chiusura', label: 'In chiusura' },
  { id: 'pianificare', label: 'Da pianificare' },
] as const

export type AttentionGroup = (typeof attentionGroups)[number]['id']

export type AttentionDeal = {
  deal: Opportunity
  group: AttentionGroup
  /** Tutti i motivi per cui va guardata, dal più urgente */
  reasons: string[]
}

/**
 * Tutto ciò che serve nella giornata di un commerciale. Usa le regole già
 * presenti nel CRM; l'unica nuova è "nessuna attività pianificata".
 */
export function todayView(data: CrmData, owner: string, thresholds: Thresholds) {
  const today = dateFromToday(0)
  const lastDay = dateFromToday(UPCOMING_DAYS)
  const contacts = data.contacts.filter(
    (item) => item.archivedOn === null && matchesOwner(owner, item.ownerId),
  )
  const open = data.opportunities.filter(
    (item) => isOpen(item) && matchesOwner(owner, item.ownerId),
  )

  // Un'attività è di chi segue la trattativa; senza trattativa, il contatto.
  const planned = data.activities
    .filter((item) => {
      if (item.status !== 'pianificata') return false
      const source = item.opportunityId
        ? data.opportunities.find((deal) => deal.id === item.opportunityId)
        : data.contacts.find((contact) => contact.id === item.contactId)
      return source !== undefined && matchesOwner(owner, source.ownerId)
    })
    .sort((a, b) => a.date.localeCompare(b.date))

  const { inactive, longInStage, late, unknown } = bottlenecks(data, open, thresholds)
  const row = <T extends { deal: Opportunity }>(rows: T[], deal: Opportunity) =>
    rows.find((item) => item.deal.id === deal.id)

  const attention: AttentionDeal[] = []
  const others: Opportunity[] = []
  for (const deal of open) {
    const idle = row(inactive, deal)
    const stuck = row(longInStage, deal)
    const overdue = row(late, deal)
    const closing = isClosingSoon(deal)
    const unplanned = !nextStep(data, deal.id)
    const noDates = row(unknown, deal)
    const days = -daysSince(deal.expectedClose)
    const reasons = [
      overdue && `Chiusura prevista superata: era il ${formatDate(deal.expectedClose)}`,
      idle && `Senza attività da ${formatDays(idle.idle)}`,
      stuck && `In ${stageInfo(deal.stage).label} da ${formatDays(stuck.inStage)}`,
      closing &&
        `Chiusura prevista ${days === 0 ? 'oggi' : days === 1 ? 'domani' : `tra ${days} giorni`}, il ${formatDate(deal.expectedClose)}`,
      unplanned && 'Nessuna attività pianificata',
      noDates && 'Mancano le date: indica quella di creazione',
    ].flatMap((reason) => reason || [])

    if (reasons.length === 0) others.push(deal)
    else {
      attention.push({
        deal,
        reasons,
        group: overdue || idle || stuck ? 'sbloccare' : closing ? 'chiusura' : 'pianificare',
      })
    }
  }
  const byClose = (a: Opportunity, b: Opportunity) =>
    a.expectedClose.localeCompare(b.expectedClose)

  return {
    dueToday: planned.filter((item) => item.date === today),
    /** Comprende le attività con una data da completare */
    overdue: planned.filter((item) => item.date < today),
    upcoming: planned.filter((item) => item.date > today && item.date <= lastDay),
    later: planned.filter((item) => item.date > lastDay),
    appointments: agenda(data, owner, UPCOMING_DAYS),
    /** Non sentiti da troppo tempo, dal più lontano */
    toCall: contacts
      .filter((item) => daysSince(item.lastContact) > STALE_CONTACT_DAYS)
      .sort((a, b) => a.lastContact.localeCompare(b.lastContact)),
    attention: attention.sort((a, b) => byClose(a.deal, b.deal)),
    others: others.sort(byClose),
  }
}
