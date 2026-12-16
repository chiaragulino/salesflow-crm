import {
  findCompany,
  hasHistory,
  mergedCompany,
  newCompany,
  pendingOfCompany,
  pendingOfContact,
} from './companies.ts'
import {
  UNASSIGNED,
  activitiesOfOpportunity,
  dateFromToday,
  isOpen,
  isUnanswered,
  nextActivity,
  withStage,
  withStageData,
} from './model.ts'
import { lastTouch } from './prospects.ts'
import type {
  Activity,
  Appointment,
  CallTarget,
  Company,
  Contact,
  CrmData,
  EmailDraft,
  Opportunity,
  Prospect,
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
 * Chi ha di nuovo trattative aperte, attività o appuntamenti da svolgere non resta archiviato, e
 * nemmeno l'azienda che ha un contatto attivo.
 */
function reactivate(data: CrmData): CrmData {
  const contacts = data.contacts.map((item) => {
    if (item.archivedOn === null) return item
    const { open, planned, meetings } = pendingOfContact(data, item.id)
    return open + planned + meetings > 0 ? { ...item, archivedOn: null } : item
  })
  const next = { ...data, contacts }
  return {
    ...next,
    companies: data.companies.map((item) => {
      if (item.archivedOn === null) return item
      const pending = pendingOfCompany(next, item.id)
      return pending.contacts + pending.open + pending.meetings > 0
        ? { ...item, archivedOn: null }
        : item
    }),
  }
}

export function saveCompany(data: CrmData, company: Company): CrmData {
  return { ...data, companies: upsert(data.companies, company) }
}

/** Solo se nessun contatto, trattativa o appuntamento la usa. */
export function deleteCompany(data: CrmData, id: string): CrmData {
  const used = [...data.contacts, ...data.opportunities, ...data.appointments].some(
    (item) => item.companyId === id,
  )
  return used
    ? data
    : { ...data, companies: data.companies.filter((item) => item.id !== id) }
}

/**
 * Unisce un doppione: contatti, trattative e appuntamenti passano a "into", che completa i
 * campi vuoti con quelli dell'altra. Nessuno di loro si perde.
 */
export function mergeCompanies(data: CrmData, fromId: string, intoId: string): CrmData {
  const from = data.companies.find((item) => item.id === fromId)
  const into = data.companies.find((item) => item.id === intoId)
  if (!from || !into || from === into) return data
  const move = <T extends { companyId: string | null }>(item: T): T =>
    item.companyId === fromId ? { ...item, companyId: intoId } : item
  const merged = mergedCompany(from, into)
  return reactivate({
    ...data,
    companies: data.companies
      .filter((item) => item.id !== fromId)
      .map((item) => (item.id === intoId ? merged : item)),
    contacts: data.contacts.map(move),
    opportunities: data.opportunities.map(move),
    appointments: data.appointments.map(move),
  })
}

function setArchived<T extends { id: string; archivedOn: string | null }>(
  items: T[],
  id: string,
  archive: boolean,
) {
  return items.map((item) =>
    item.id === id
      ? { ...item, archivedOn: archive ? dateFromToday(0) : null }
      : item,
  )
}

/** Archivia o riattiva; non archivia se ci sono ancora cose da concludere. */
export function archiveContact(data: CrmData, id: string, archive: boolean): CrmData {
  const { open, planned, meetings } = pendingOfContact(data, id)
  if (archive && open + planned + meetings > 0) return data
  return reactivate({ ...data, contacts: setArchived(data.contacts, id, archive) })
}

export function archiveCompany(data: CrmData, id: string, archive: boolean): CrmData {
  const { contacts, open, meetings } = pendingOfCompany(data, id)
  if (archive && contacts + open + meetings > 0) return data
  return { ...data, companies: setArchived(data.companies, id, archive) }
}

/**
 * Salva il contatto. "company" è il nome scritto nel modulo: collega l'azienda
 * che lo ha già, altrimenti ne crea una; vuoto vuol dire nessuna azienda.
 */
export function saveContact(
  stored: CrmData,
  saved: Contact,
  company?: string,
): CrmData {
  if (company === undefined) return linkContact(stored, saved)
  const name = company.trim()
  if (name === '') return linkContact(stored, { ...saved, companyId: null })
  const known = findCompany(stored.companies, name)
  const target = known ?? {
    ...newCompany(crypto.randomUUID(), name),
    ownerId: saved.ownerId,
  }
  return linkContact(known ? stored : saveCompany(stored, target), {
    ...saved,
    companyId: target.id,
  })
}

/**
 * Allinea le trattative al contatto. Se cambia azienda, restano a quella di
 * allora. Il responsabile cambia solo se è ereditato: le trattative chiuse
 * tengono quello che avevano, per non spostare vendite già concluse a un altro
 * commerciale; se non ne avevano uno, prendono il primo assegnato al contatto.
 * Se il contatto torna "Non assegnato", tengono comunque un responsabile.
 */
function linkContact(data: CrmData, contact: Contact): CrmData {
  const before = data.contacts.find((item) => item.id === contact.id)
  const contacts = upsert(data.contacts, contact)
  if (!before) return reactivate({ ...data, contacts })

  const reassigned = before.ownerId !== contact.ownerId
  return reactivate({
    ...data,
    contacts,
    opportunities: data.opportunities.map((item) => {
      if (item.contactId !== contact.id) return item
      // Prima non si sapeva l'azienda: ora che c'è, vale anche per le trattative.
      const companyId =
        before.companyId === null
          ? (item.companyId ?? contact.companyId)
          : item.companyId
      if (!reassigned || !item.ownerInherited || contact.ownerId === null) {
        return { ...item, companyId }
      }
      return isOpen(item) || item.ownerId === null
        ? { ...item, companyId, ownerId: contact.ownerId }
        : { ...item, companyId, ownerInherited: false }
    }),
    activities: reassigned
      ? [
          ...data.activities,
          assignmentEntry(data, before.ownerId, contact.ownerId, contact.id, null),
        ]
      : data.activities,
  })
}

export function saveSalesperson(
  data: CrmData,
  salesperson: Salesperson,
): CrmData {
  return { ...data, salespeople: upsert(data.salespeople, salesperson) }
}

/**
 * Elimina il contatto e le sue bozze. Se ha uno storico non fa nulla:
 * cancellarle toglierebbe vendite già registrate, quindi si può solo archiviare.
 */
export function deleteContact(data: CrmData, id: string): CrmData {
  if (hasHistory(data, id)) return data
  const keep = (item: { contactId: string }) => item.contactId !== id
  return {
    ...data,
    contacts: data.contacts.filter((contact) => contact.id !== id),
    activities: data.activities.filter(keep),
    callList: data.callList.filter(keep),
    prospects: data.prospects.map((item) =>
      item.contactId === id
        ? { ...item, contactId: null, status: 'in-conversazione' as const }
        : item,
    ),
    drafts: data.drafts.filter(keep),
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
  return reactivate({
    ...data,
    opportunities: upsert(data.opportunities, item),
    activities,
    // Anche gli appuntamenti da svolgere seguono il nuovo contatto.
    appointments: data.appointments.map((other) =>
      other.opportunityId === item.id &&
      other.status === 'programmato' &&
      other.contactId !== item.contactId
        ? { ...other, contactId: item.contactId, companyId: item.companyId }
        : other,
    ),
  })
}

/** `closing` completa una chiusura: motivo di perdita e data effettiva. */
export function changeStage(
  data: CrmData,
  id: string,
  stage: Stage,
  closing: Partial<Pick<Opportunity, 'lossReason' | 'closedOn'>> = {},
): CrmData {
  return reactivate({
    ...data,
    opportunities: data.opportunities.map((item) =>
      item.id === id && item.stage !== stage
        ? withStageData({ ...withStage(item, stage), ...closing }, item)
        : item,
    ),
  })
}

/** Attività, appuntamenti e bozze restano nel contatto, senza più la trattativa. */
export function deleteOpportunity(data: CrmData, id: string): CrmData {
  const detach = <T extends { opportunityId: string | null }>(item: T): T =>
    item.opportunityId === id ? { ...item, opportunityId: null } : item
  return {
    ...data,
    opportunities: data.opportunities.filter((item) => item.id !== id),
    activities: data.activities.map(detach),
    appointments: data.appointments.map(detach),
    drafts: data.drafts.map(detach),
  }
}

/**
 * Una chiamata aggiorna anche la data di ultimo contatto, se il contatto è stato
 * raggiunto. Completare un'attività registra il giorno e chi ne era responsabile,
 * così resta suo anche dopo una riassegnazione; riaprirla li toglie. A quelle già
 * completate senza autore non se ne attribuisce uno.
 */
export function saveActivity(data: CrmData, saved: Activity): CrmData {
  const before = data.activities.find((item) => item.id === saved.id)
  const activity = { ...saved }
  if (activity.type !== 'assegnazione') {
    if (activity.status === 'pianificata') {
      delete activity.ownerId
    } else if (activity.ownerId === undefined) {
      const source =
        data.opportunities.find((item) => item.id === activity.opportunityId) ??
        data.contacts.find((item) => item.id === activity.contactId)
      const author =
        before?.status === 'completata' ? before.ownerId : (source?.ownerId ?? null)
      if (author !== undefined) activity.ownerId = author
    }
  }
  if (activity.type === 'attivita') {
    if (activity.status === 'completata') {
      activity.completedOn ??= before?.completedOn ?? dateFromToday(0)
    } else {
      delete activity.completedOn
    }
  }
  return reactivate({
    ...data,
    activities: upsert(data.activities, activity),
    contacts: data.contacts.map((contact) =>
      activity.type === 'chiamata' &&
      !isUnanswered(activity) &&
      contact.id === activity.contactId &&
      contact.lastContact < activity.date
        ? { ...contact, lastContact: activity.date }
        : contact,
    ),
  })
}

/** Salva la chiamata e ciò che ne nasce, tutto insieme: niente resta a metà. */
export function saveCall(
  data: CrmData,
  call: Activity,
  next: { recallOn?: string; appointment?: Appointment; completed?: string[] } = {},
): CrmData {
  const contact = data.contacts.find((item) => item.id === call.contactId)
  if (!contact) return data
  let result = saveActivity(data, call)
  for (const activity of data.activities) {
    if (!next.completed?.includes(activity.id)) continue
    result = saveActivity(result, {
      ...activity,
      status: 'completata',
      completedOn: call.date,
      ownerId: call.ownerId,
    })
  }
  if (next.recallOn) {
    result = saveActivity(result, {
      id: crypto.randomUUID(),
      contactId: call.contactId,
      opportunityId: call.opportunityId,
      type: 'attivita',
      title: `Richiamare ${contact.name}`,
      date: next.recallOn,
      status: 'pianificata',
    })
  }
  return next.appointment ? saveAppointment(result, next.appointment) : result
}

/** Un contatto sta una volta sola nella lista di una settimana. */
export function addCallTarget(data: CrmData, target: CallTarget): CrmData {
  const listed = data.callList.some(
    (item) => item.week === target.week && item.contactId === target.contactId,
  )
  return listed || !data.contacts.some((item) => item.id === target.contactId)
    ? data
    : { ...data, callList: [...data.callList, target] }
}

/** Toglie dalla lista; le chiamate già registrate restano. */
export function removeCallTarget(data: CrmData, id: string): CrmData {
  return { ...data, callList: data.callList.filter((item) => item.id !== id) }
}

export function saveProspect(data: CrmData, prospect: Prospect): CrmData {
  return { ...data, prospects: upsert(data.prospects, prospect) }
}

/** Il contatto del CRM, se c'è, resta. */
export function deleteProspect(data: CrmData, id: string): CrmData {
  return { ...data, prospects: data.prospects.filter((item) => item.id !== id) }
}

/**
 * Porta un prospect nel CRM: lo collega a un contatto esistente, che non viene
 * modificato, oppure ne crea uno con provenienza LinkedIn.
 */
export function convertProspect(
  data: CrmData,
  id: string,
  existingId: string | null,
): CrmData {
  const prospect = data.prospects.find((item) => item.id === id)
  if (!prospect || prospect.contactId) return data
  if (existingId && !data.contacts.some((item) => item.id === existingId)) return data
  const contactId = existingId ?? crypto.randomUUID()
  const next = existingId
    ? data
    : saveContact(
        data,
        {
          id: contactId,
          name: prospect.name,
          companyId: null,
          role: prospect.role,
          email: '',
          phone: '',
          status: 'lead',
          source: 'LinkedIn',
          lastContact: lastTouch(prospect),
          ownerId: prospect.ownerId,
          linkedin: prospect.linkedin,
          archivedOn: null,
        },
        prospect.company,
      )
  return saveProspect(next, { ...prospect, contactId, status: 'convertito' })
}

export function deleteActivity(data: CrmData, id: string): CrmData {
  return {
    ...data,
    activities: data.activities.filter((activity) => activity.id !== id),
  }
}

/**
 * Un appuntamento svolto aggiorna l'ultimo contatto, mai all'indietro. Non
 * cambia la fase della trattativa. Senza un contatto esistente non salva nulla.
 */
export function saveAppointment(data: CrmData, appointment: Appointment): CrmData {
  if (!data.contacts.some((item) => item.id === appointment.contactId)) return data
  const today = dateFromToday(0)
  const day = appointment.date < today ? appointment.date : today
  return reactivate({
    ...data,
    appointments: upsert(data.appointments, appointment),
    contacts: data.contacts.map((contact) =>
      appointment.status === 'svolto' &&
      contact.id === appointment.contactId &&
      contact.lastContact < day
        ? { ...contact, lastContact: day }
        : contact,
    ),
  })
}

/**
 * Annulla "svolto" appena segnato: l'ultimo contatto torna a `lastContact`, a
 * meno che nel frattempo sia stato aggiornato da altro.
 */
export function undoHeld(
  data: CrmData,
  appointment: Appointment,
  lastContact: string,
): CrmData {
  return {
    ...saveAppointment(data, appointment),
    contacts: data.contacts.map((contact) =>
      contact.id === appointment.contactId && contact.lastContact === appointment.date
        ? { ...contact, lastContact }
        : contact,
    ),
  }
}

export function deleteAppointment(data: CrmData, id: string): CrmData {
  return {
    ...data,
    appointments: data.appointments.filter((item) => item.id !== id),
  }
}

export function saveDraft(data: CrmData, draft: EmailDraft): CrmData {
  return { ...data, drafts: upsert(data.drafts, draft) }
}

export function deleteDraft(data: CrmData, id: string): CrmData {
  return { ...data, drafts: data.drafts.filter((draft) => draft.id !== id) }
}
