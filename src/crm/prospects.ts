import { linkedinUrl } from './companies.ts'
import { dateFromToday } from './model.ts'
import type { Contact, Prospect } from './model.ts'

export const prospectStatuses = [
  { id: 'da-contattare', label: 'Da contattare' },
  { id: 'contattato', label: 'Contattato' },
  { id: 'in-conversazione', label: 'In conversazione' },
  { id: 'convertito', label: 'Nel CRM' },
  { id: 'scartato', label: 'Scartato' },
] as const

export const interactionKinds = [
  'Richiesta di collegamento',
  'Messaggio inviato',
  'Risposta ricevuta',
  'Commento o reazione',
  'Altro',
]

export function prospectStatusLabel(status: Prospect['status']) {
  return prospectStatuses.find((item) => item.id === status)?.label ?? ''
}

/** Dalla più recente; a parità di giorno l'ultima registrata. */
export function sortedInteractions({ interactions }: Prospect) {
  return [...interactions].reverse().sort((a, b) => b.date.localeCompare(a.date))
}

/** Data proposta come ultimo contatto: ultima interazione, o inserimento. */
export function lastTouch({ interactions, createdOn }: Prospect) {
  const last = interactions.map((item) => item.date).sort().at(-1)
  return last ?? createdOn ?? dateFromToday(0)
}

/** Solo la parte che identifica il profilo, senza sottodominio e parametri. */
function profileKey(link: string) {
  const url = linkedinUrl(link)
  return url ? new URL(url).pathname.toLowerCase().replace(/\/+$/, '') : ''
}

/** Contatti che potrebbero essere la stessa persona: stesso profilo o nome. */
export function sameContacts(contacts: Contact[], prospect: Prospect) {
  const profile = profileKey(prospect.linkedin)
  const name = prospect.name.trim().toLowerCase()
  return contacts.filter(
    (item) =>
      item.name.trim().toLowerCase() === name ||
      (profile !== '' && profileKey(item.linkedin) === profile),
  )
}
