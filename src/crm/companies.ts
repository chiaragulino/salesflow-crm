import { isOpen } from './model.ts'
import type { Company, Contact, CrmData } from './model.ts'

/** Fasce di dipendenti. */
export const companySizes = ['1-9', '10-49', '50-249', '250 o più']

export function newCompany(id: string, name: string): Company {
  return {
    id,
    name,
    industry: '',
    size: '',
    location: '',
    website: '',
    linkedin: '',
    ownerId: null,
    archivedOn: null,
  }
}

/** Nome da mostrare; vuoto se non c'è un'azienda collegata. */
export function companyName(companies: Company[], id: string | null) {
  return companies.find((item) => item.id === id)?.name ?? ''
}

/** Due nomi uguali a meno di maiuscole e spazi sono la stessa azienda. */
const exactKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()

/** Toglie anche accenti, punteggiatura e forma giuridica: serve per gli avvisi. */
function looseKey(name: string) {
  const words = exactKey(name)
    .normalize('NFD')
    .replace(/\p{M}|\./gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
  const short = words
    .replace(/\b(?:srls?|spa|snc|sas|scarl|ltd|llc|inc|gmbh)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return short || words
}

export function findCompany(companies: Company[], name: string) {
  return companies.find((item) => exactKey(item.name) === exactKey(name))
}

/** Aziende diverse dal nome quasi uguale: possibili doppioni, da confermare. */
export function similarCompanies(companies: Company[], name: string, exceptId?: string) {
  const key = looseKey(name)
  return key === ''
    ? []
    : companies.filter((item) => item.id !== exceptId && looseKey(item.name) === key)
}

/** Altri contatti con la stessa email. */
export function sameEmail(contacts: Contact[], email: string, exceptId?: string) {
  const key = email.trim().toLowerCase()
  return key === ''
    ? []
    : contacts.filter(
        (item) => item.id !== exceptId && item.email.trim().toLowerCase() === key,
      )
}

/**
 * Tutto ciò che riguarda un'azienda, ricavato dai collegamenti: nessuna copia.
 * Un'attività conta per l'azienda della sua trattativa; senza trattativa, per
 * quella del contatto.
 */
export function companyData(data: CrmData, id: string) {
  const companyOf = (items: { id: string; companyId: string | null }[]) =>
    new Map(items.map((item) => [item.id, item.companyId]))
  const byDeal = companyOf(data.opportunities)
  const byContact = companyOf(data.contacts)
  return {
    contacts: data.contacts.filter((item) => item.companyId === id),
    opportunities: data.opportunities.filter((item) => item.companyId === id),
    activities: data.activities.filter(
      (item) =>
        (item.opportunityId
          ? byDeal.get(item.opportunityId)
          : byContact.get(item.contactId)) === id,
    ),
    appointments: data.appointments.filter((item) => item.companyId === id),
  }
}

/** Cosa impedisce di archiviare un contatto: prima va concluso o spostato. */
export function pendingOfContact(data: CrmData, id: string) {
  return {
    open: data.opportunities.filter((item) => item.contactId === id && isOpen(item)).length,
    planned: data.activities.filter(
      (item) => item.contactId === id && item.status === 'pianificata',
    ).length,
    meetings: data.appointments.filter(
      (item) => item.contactId === id && item.status === 'programmato',
    ).length,
  }
}

export function pendingOfCompany(data: CrmData, id: string) {
  const { contacts, opportunities, appointments } = companyData(data, id)
  return {
    contacts: contacts.filter((item) => item.archivedOn === null).length,
    open: opportunities.filter(isOpen).length,
    meetings: appointments.filter((item) => item.status === 'programmato').length,
  }
}

/** Un contatto con trattative, attività o appuntamenti ha uno storico: si archivia soltanto. */
export function hasHistory(data: CrmData, contactId: string) {
  return (
    data.opportunities.some((item) => item.contactId === contactId) ||
    data.appointments.some((item) => item.contactId === contactId) ||
    data.activities.some(
      (item) => item.contactId === contactId && item.type !== 'assegnazione',
    )
  )
}

/** Indirizzo web apribile; null se non è http o https. */
export function webUrl(text: string) {
  const value = text.trim()
  if (value === '') return null
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`)
    return ['http:', 'https:'].includes(url.protocol) && url.hostname.includes('.')
      ? url.href
      : null
  } catch {
    return null
  }
}

/** Come webUrl, ma solo per pagine di linkedin.com. */
export function linkedinUrl(text: string) {
  const url = webUrl(text)
  return url && /(?:^|\.)linkedin\.com$/.test(new URL(url).hostname) ? url : null
}

const mergeFields = ['industry', 'size', 'location', 'website', 'linkedin', 'ownerId'] as const

/** Azienda risultante: vale `into`, completata con `from` dove è vuota. */
export function mergedCompany(from: Company, into: Company): Company {
  return {
    ...into,
    industry: into.industry || from.industry,
    size: into.size || from.size,
    location: into.location || from.location,
    website: into.website || from.website,
    linkedin: into.linkedin || from.linkedin,
    ownerId: into.ownerId ?? from.ownerId,
  }
}

/** Cosa succederebbe unendo `from` in `into`, da mostrare prima di confermare. */
export function mergePreview(data: CrmData, from: Company, into: Company) {
  const merged = mergedCompany(from, into)
  const linked = (item: { companyId: string | null }) => item.companyId === from.id
  return {
    contacts: data.contacts.filter(linked).length,
    opportunities: data.opportunities.filter(linked).length,
    appointments: data.appointments.filter(linked).length,
    /** Campi di `from` che andranno persi */
    discarded: [
      'name' as const,
      ...mergeFields.filter((field) => from[field] && from[field] !== merged[field]),
    ],
  }
}
