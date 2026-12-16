import {
  UNASSIGNED,
  activitiesOfOpportunity,
  dateFromToday,
  isOpen,
  nextActivity,
  withStage,
  withStageData,
} from './model.ts'
import type {
  Activity,
  Contact,
  CrmData,
  EmailDraft,
  Opportunity,
  Salesperson,
  Stage,
} from './model.ts'

/** Operazioni sui dati: ricevono lo stato attuale e restituiscono il nuovo. */

function upsert<T extends { id: string }>(items: T[], item: T) {
  return items.some((existing) => existing.id === item.id)
    ? items.map((existing) => (existing.id === item.id ? item : existing))
    : [...items, item]
}

/** Voce di timeline per un cambio di assegnazione, con i nomi del momento. */
function assignmentEntry(
  data: CrmData,
  from: string | null,
  to: string | null,
  contactId: string,
  opportunityId: string | null,
): Activity {
  const name = (id: string | null) =>
    data.salespeople.find((item) => item.id === id)?.name ?? UNASSIGNED
  return {
    id: crypto.randomUUID(),
    contactId,
    opportunityId,
    type: 'assegnazione',
    title: opportunityId
      ? 'Cambio del responsabile della trattativa'
      : 'Cambio del commerciale assegnato',
    date: dateFromToday(0),
    status: 'completata',
    assignment: { from: name(from), to: name(to) },
  }
}

/**
 * Allinea le trattative al contatto: l'azienda, se era la stessa, e il
 * responsabile, se è ereditato. Le trattative chiuse tengono il responsabile
 * che avevano, per non spostare vendite già concluse a un altro commerciale;
 * se non ne avevano uno, prendono il primo assegnato al contatto. Se il contatto
 * torna "Non assegnato", le trattative tengono comunque un responsabile.
 */
export function saveContact(data: CrmData, contact: Contact): CrmData {
  const before = data.contacts.find((item) => item.id === contact.id)
  const contacts = upsert(data.contacts, contact)
  if (!before) return { ...data, contacts }

  const reassigned = before.ownerId !== contact.ownerId
  return {
    ...data,
    contacts,
    opportunities: data.opportunities.map((item) => {
      if (item.contactId !== contact.id) return item
      const company =
        item.company === before.company ? contact.company : item.company
      if (!reassigned || !item.ownerInherited || contact.ownerId === null) {
        return { ...item, company }
      }
      return isOpen(item) || item.ownerId === null
        ? { ...item, company, ownerId: contact.ownerId }
        : { ...item, company, ownerInherited: false }
    }),
    activities: reassigned
      ? [
          ...data.activities,
          assignmentEntry(data, before.ownerId, contact.ownerId, contact.id, null),
        ]
      : data.activities,
  }
}

export function saveSalesperson(
  data: CrmData,
  salesperson: Salesperson,
): CrmData {
  return { ...data, salespeople: upsert(data.salespeople, salesperson) }
}

/** Elimina anche trattative, attività e bozze del contatto. */
export function deleteContact(data: CrmData, id: string): CrmData {
  const removed = new Set(
    data.opportunities
      .filter((item) => item.contactId === id)
      .map((item) => item.id),
  )
  const keep = (item: { contactId: string; opportunityId: string | null }) =>
    item.contactId !== id
  const detach = <T extends { opportunityId: string | null }>(item: T): T =>
    item.opportunityId && removed.has(item.opportunityId)
      ? { ...item, opportunityId: null }
      : item
  return {
    ...data,
    contacts: data.contacts.filter((contact) => contact.id !== id),
    opportunities: data.opportunities.filter((item) => item.contactId !== id),
    activities: data.activities.filter(keep).map(detach),
    drafts: data.drafts.filter(keep).map(detach),
  }
}

/**
 * Salva la trattativa e la sua prossima attività: la aggiorna se esiste, la
 * crea se manca, la elimina se `next` è null. Un responsabile ereditato viene
 * preso dal contatto; se cambia, il cambio va in timeline. Senza un contatto
 * esistente non salva nulla.
 */
export function saveOpportunity(
  data: CrmData,
  opportunity: Opportunity,
  next: { title: string; date: string } | null,
): CrmData {
  const contact = data.contacts.find((item) => item.id === opportunity.contactId)
  if (!contact) return data
  const before = data.opportunities.find((item) => item.id === opportunity.id)
  const item = withStageData(withStage(opportunity, opportunity.stage), before)
  if (item.ownerInherited) {
    item.ownerId = contact.ownerId ?? before?.ownerId ?? null
  }
  const planned = nextActivity(activitiesOfOpportunity(data, item.id))
  // Le attività da fare seguono la trattativa se cambia contatto.
  let activities = data.activities.map((activity) =>
    activity.opportunityId === item.id && activity.status === 'pianificata'
      ? { ...activity, contactId: item.contactId }
      : activity,
  )
  if (next) {
    activities = upsert(activities, {
      id: planned?.id ?? crypto.randomUUID(),
      contactId: item.contactId,
      opportunityId: item.id,
      type: 'attivita',
      status: 'pianificata',
      ...next,
    })
  } else if (planned) {
    activities = activities.filter((activity) => activity.id !== planned.id)
  }
  if (before && before.ownerId !== item.ownerId) {
    activities = [
      ...activities,
      assignmentEntry(data, before.ownerId, item.ownerId, item.contactId, item.id),
    ]
  }
  return {
    ...data,
    opportunities: upsert(data.opportunities, item),
    activities,
  }
}

/** `closing` completa una chiusura: motivo di perdita e data effettiva. */
export function changeStage(
  data: CrmData,
  id: string,
  stage: Stage,
  closing: Partial<Pick<Opportunity, 'lossReason' | 'closedOn'>> = {},
): CrmData {
  return {
    ...data,
    opportunities: data.opportunities.map((item) =>
      item.id === id && item.stage !== stage
        ? withStageData({ ...withStage(item, stage), ...closing }, item)
        : item,
    ),
  }
}

/** Attività e bozze restano nel contatto, senza più la trattativa. */
export function deleteOpportunity(data: CrmData, id: string): CrmData {
  const detach = <T extends { opportunityId: string | null }>(item: T): T =>
    item.opportunityId === id ? { ...item, opportunityId: null } : item
  return {
    ...data,
    opportunities: data.opportunities.filter((item) => item.id !== id),
    activities: data.activities.map(detach),
    drafts: data.drafts.map(detach),
  }
}

/**
 * Una chiamata registrata aggiorna anche la data di ultimo contatto.
 * Completare un'attività registra il giorno, riaprirla lo toglie.
 */
export function saveActivity(data: CrmData, saved: Activity): CrmData {
  const before = data.activities.find((item) => item.id === saved.id)
  const activity = { ...saved }
  if (activity.type === 'attivita') {
    if (activity.status === 'completata') {
      activity.completedOn ??= before?.completedOn ?? dateFromToday(0)
    } else {
      delete activity.completedOn
    }
  }
  return {
    ...data,
    activities: upsert(data.activities, activity),
    contacts: data.contacts.map((contact) =>
      activity.type === 'chiamata' &&
      contact.id === activity.contactId &&
      contact.lastContact < activity.date
        ? { ...contact, lastContact: activity.date }
        : contact,
    ),
  }
}

export function deleteActivity(data: CrmData, id: string): CrmData {
  return {
    ...data,
    activities: data.activities.filter((activity) => activity.id !== id),
  }
}

export function saveDraft(data: CrmData, draft: EmailDraft): CrmData {
  return { ...data, drafts: upsert(data.drafts, draft) }
}

export function deleteDraft(data: CrmData, id: string): CrmData {
  return { ...data, drafts: data.drafts.filter((draft) => draft.id !== id) }
}
