import {
  contactStatuses,
  dateFromToday,
  isOpen,
  sources,
  stageInfo,
  stages,
} from './model.ts'
import type {
  Contact,
  CrmData,
  Opportunity,
  Salesperson,
  Stage,
} from './model.ts'
import { createDemoData, demoSalespeople, upgradeDemoData } from './seed.ts'

/** Versione precedente: viene letta una volta e mai modificata. */
export const V1_KEY = 'salesflow-crm-v1'
export const V2_KEY = 'salesflow-crm-v2'
/** Copia dei dati v2 illeggibili, per non sovrascriverli. */
export const DAMAGED_KEY = 'salesflow-crm-v2-danneggiato'
/** Copia dei dati v2 com'erano prima di data di creazione e storico fasi. */
export const BEFORE_HISTORY_KEY = 'salesflow-crm-v2-prima-dello-storico'

type Store = Pick<Storage, 'getItem' | 'setItem'>
type Raw = Record<string, unknown>

const v1Stages: Record<string, Stage> = {
  nuovo: 'nuovo-lead',
  qualificato: 'qualificazione',
  proposta: 'proposta-inviata',
  negoziazione: 'negoziazione',
  vinto: 'vinto',
  perso: 'perso',
}

function parse(text: string | null): Raw | null {
  try {
    const value = JSON.parse(text ?? 'null')
    return value && typeof value === 'object' ? value : null
  } catch {
    return null
  }
}

/** true se i dati sono precedenti a data di creazione e storico delle fasi. */
function isBeforeHistory(raw: Raw) {
  return (
    Array.isArray(raw.opportunities) &&
    raw.opportunities.some((item) => item.createdOn === undefined)
  )
}

function contactFrom(raw: Contact): Contact {
  return {
    ...raw,
    status: contactStatuses.some((item) => item.id === raw.status)
      ? raw.status
      : 'lead',
    source: sources.includes(raw.source) ? raw.source : 'Contatto a freddo',
  }
}

/**
 * Dalla v1: ogni trattativa conserva id, titolo, contatto, valore e data.
 * I dati che prima non esistevano restano vuoti, tranne la probabilità, che
 * parte da quella tipica della fase. Il risultato passa poi da readV2.
 */
function migrateV1(raw: Raw): Raw | null {
  if (!Array.isArray(raw.contacts) || !Array.isArray(raw.deals)) return null
  const contacts = raw.contacts.map(contactFrom)
  return {
    contacts,
    opportunities: raw.deals.map((deal) => {
      const stage = v1Stages[deal.stage] ?? 'nuovo-lead'
      return {
        id: deal.id,
        title: deal.title,
        contactId: deal.contactId,
        company:
          contacts.find((contact) => contact.id === deal.contactId)?.company ??
          '',
        product: '',
        value: Number(deal.value) || 0,
        stage,
        probability: stageInfo(stage).probability,
        expectedClose: deal.expectedClose,
        notes: '',
      }
    }),
    activities: [],
    drafts: [],
  }
}

type Added =
  | 'ownerId'
  | 'ownerInherited'
  | 'closedOn'
  | 'createdOn'
  | 'lossReason'
  | 'stageHistory'
/** Prima dell'anagrafica il responsabile era un testo libero in `owner`. */
type StoredOpportunity = Omit<Opportunity, Added> &
  Partial<Pick<Opportunity, Added>> & { owner?: string }

/**
 * Le trattative chiuse prima che si registrasse la data di chiusura prendono
 * quella prevista, o oggi se è futura o manca: è una stima, correggibile.
 */
function closedOnFrom(item: StoredOpportunity, stage: Stage) {
  if (isOpen({ stage })) return null
  if (item.closedOn) return item.closedOn
  const today = dateFromToday(0)
  return item.expectedClose && item.expectedClose < today
    ? item.expectedClose
    : today
}

/**
 * Legge la v2 e completa quella salvata prima dell'anagrafica commerciali:
 * aggiunge i commerciali demo, lascia i contatti non assegnati e trasforma i
 * responsabili scritti a mano in commerciali.
 */
function readV2(raw: Raw): CrmData | null {
  if (!Array.isArray(raw.contacts) || !Array.isArray(raw.opportunities)) {
    return null
  }
  const salespeople: Salesperson[] = Array.isArray(raw.salespeople)
    ? [...raw.salespeople]
    : [...demoSalespeople]
  const known = (id: string | null | undefined) =>
    salespeople.some((item) => item.id === id) ? (id as string) : null

  function ownerFromName(name: string) {
    const existing = salespeople.find(
      (item) => item.name.toLowerCase() === name.toLowerCase(),
    )
    if (existing) return existing.id
    const created = { id: crypto.randomUUID(), name, email: '', active: true }
    salespeople.push(created)
    return created.id
  }

  const contacts = raw.contacts.map((item: Contact) => {
    const contact = contactFrom(item)
    return { ...contact, ownerId: known(contact.ownerId) }
  })
  // Una trattativa senza contatto non si perde: riceve un contatto da completare.
  for (const item of raw.opportunities as StoredOpportunity[]) {
    if (contacts.some((contact) => contact.id === item.contactId)) continue
    contacts.push({
      ...contactFrom({} as Contact),
      id: item.contactId,
      name: 'Contatto da completare',
      company: item.company || 'Azienda da completare',
      role: '',
      email: '',
      phone: '',
      lastContact: item.createdOn ?? dateFromToday(0),
      ownerId: known(item.ownerId),
    })
  }
  const opportunities = raw.opportunities.map(
    ({ owner, ...item }: StoredOpportunity): Opportunity => {
      const contact = contacts.find((entry) => entry.id === item.contactId)
      const typed = owner?.trim()
      const ownership =
        item.ownerInherited !== undefined
          ? { ownerId: known(item.ownerId), ownerInherited: item.ownerInherited }
          : typed
            ? { ownerId: ownerFromName(typed), ownerInherited: false }
            : { ownerId: contact?.ownerId ?? null, ownerInherited: true }
      const stage = stages.some(({ id }) => id === item.stage)
        ? item.stage
        : 'nuovo-lead'
      return {
        ...item,
        ...ownership,
        stage,
        closedOn: closedOnFrom(item, stage),
        createdOn: item.createdOn ?? null,
        lossReason: item.lossReason ?? '',
        stageHistory: Array.isArray(item.stageHistory) ? item.stageHistory : [],
      }
    },
  )
  const data = {
    salespeople,
    contacts,
    opportunities,
    activities: Array.isArray(raw.activities) ? raw.activities : [],
    drafts: Array.isArray(raw.drafts) ? raw.drafts : [],
  }
  return isBeforeHistory(raw) ? upgradeDemoData(data) : data
}

export function saveData(store: Store, data: CrmData) {
  try {
    store.setItem(V2_KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

/** Legge la v2; se manca migra la v1; se mancano entrambe crea i dati demo. */
export function loadData(store: Store): CrmData {
  let v2: string | null = null
  let v1: string | null = null
  try {
    v2 = store.getItem(V2_KEY)
    v1 = store.getItem(V1_KEY)
  } catch {
    return createDemoData()
  }
  const rawV2 = parse(v2)
  const current = rawV2 && readV2(rawV2)
  if (current) {
    if (v2 !== null && isBeforeHistory(rawV2)) {
      try {
        store.setItem(BEFORE_HISTORY_KEY, v2)
      } catch {
        // Senza spazio per la copia la conversione prosegue: non cancella dati.
      }
    }
    // Se la lettura ha completato qualcosa, il risultato va fissato subito.
    if (JSON.stringify(current) !== JSON.stringify(rawV2)) {
      saveData(store, current)
    }
    return current
  }

  if (v2 !== null) {
    try {
      store.setItem(DAMAGED_KEY, v2)
    } catch {
      // Copia non riuscita: i dati illeggibili non sono comunque recuperabili qui.
    }
  }
  const rawV1 = parse(v1)
  const converted = rawV1 && migrateV1(rawV1)
  const data = (converted && readV2(converted)) ?? createDemoData()
  saveData(store, data)
  return data
}
