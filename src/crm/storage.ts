import {
  contactStatuses,
  dateFromToday,
  isOpen,
  sources,
  stageInfo,
  stages,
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
import { repair } from './repair.ts'
import type { Note, Raw } from './repair.ts'
import { createDemoData, demoSalespeople, upgradeDemoData } from './seed.ts'

/** Versione precedente: viene letta una volta e mai modificata. */
export const V1_KEY = 'salesflow-crm-v1'
export const V2_KEY = 'salesflow-crm-v2'
/** Copia dei dati v2 illeggibili, per non sovrascriverli. */
export const DAMAGED_KEY = 'salesflow-crm-v2-danneggiato'
/** Copia dei dati v2 com'erano prima di data di creazione e storico fasi. */
export const BEFORE_HISTORY_KEY = 'salesflow-crm-v2-prima-dello-storico'
/** Copia dei dati v2 com'erano prima dell'ultima riparazione. */
export const BEFORE_REPAIR_KEY = 'salesflow-crm-v2-prima-della-riparazione'
/** Copia dei dati v2 com'erano prima dell'ultima importazione. */
export const BEFORE_IMPORT_KEY = 'salesflow-crm-v2-prima-dell-importazione'

export type Store = Pick<Storage, 'getItem' | 'setItem'>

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
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null
  } catch {
    return null
  }
}

/** true se i dati sono precedenti a data di creazione e storico delle fasi. */
function isBeforeHistory(raw: Raw) {
  return (
    Array.isArray(raw.opportunities) &&
    raw.opportunities.some((item) => item && item.createdOn === undefined)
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
  const records = (list: typeof raw.contacts): typeof raw.contacts =>
    list.filter(Boolean)
  const contacts = records(raw.contacts).map(contactFrom)
  return {
    contacts,
    opportunities: records(raw.deals).map((deal) => {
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
function readV2(stored: Raw, note: Note): CrmData | null {
  if (!Array.isArray(stored.contacts) || !Array.isArray(stored.opportunities)) {
    return null
  }
  const raw = repair(stored, note) as Raw & {
    contacts: Contact[]
    opportunities: StoredOpportunity[]
    activities: Activity[]
    drafts: EmailDraft[]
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
  // Ciò che è rimasto senza contatto non si perde: ne riceve uno da completare.
  const linked: (Pick<StoredOpportunity, 'contactId'> &
    Partial<StoredOpportunity>)[] = [
    ...raw.opportunities,
    ...raw.activities,
    ...raw.drafts,
  ]
  for (const item of linked) {
    if (contacts.some((contact) => contact.id === item.contactId)) continue
    note(`Contatto mancante ricreato per "${item.title || 'bozza email'}"`)
    contacts.push({
      ...contactFrom({} as Contact),
      id: item.contactId,
      name: 'Contatto da completare',
      company: item.company || 'Azienda da completare',
      role: '',
      email: '',
      phone: '',
      lastContact: item.createdOn ?? '',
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
    activities: raw.activities,
    drafts: raw.drafts,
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

export type Loaded = {
  data: CrmData
  /** Dati illeggibili o mancanti trovati nella lettura; vuoto se è tutto a posto */
  repairs: string[]
}

/**
 * Legge un testo nel formato dei dati v2, anche incompleto o di una versione
 * precedente. null se non contiene dati del CRM. Non salva nulla.
 */
export function readText(text: string): Loaded | null {
  const raw = parse(text)
  const repairs: string[] = []
  const data = raw && readV2(raw, (problem) => repairs.push(problem))
  return data ? { data, repairs } : null
}

/** Conserva una copia; false se non c'è spazio. */
export function keepCopy(store: Store, key: string, text: string) {
  try {
    store.setItem(key, text)
    return true
  } catch {
    return false
  }
}

/** Legge la v2; se manca migra la v1; se mancano entrambe crea i dati demo. */
export function openData(store: Store): Loaded {
  let v2: string | null = null
  let v1: string | null = null
  try {
    v2 = store.getItem(V2_KEY)
    v1 = store.getItem(V1_KEY)
  } catch {
    return { data: createDemoData(), repairs: [] }
  }
  const current = v2 === null ? null : readText(v2)
  if (v2 !== null && current) {
    // Senza spazio per la copia la conversione prosegue: non cancella dati.
    if (isBeforeHistory(parse(v2) ?? {})) keepCopy(store, BEFORE_HISTORY_KEY, v2)
    // Una riparazione invece si salva solo se l'originale è al sicuro.
    const safe =
      current.repairs.length === 0 || keepCopy(store, BEFORE_REPAIR_KEY, v2)
    // Se la lettura ha completato qualcosa, il risultato va fissato subito.
    if (!safe) {
      current.repairs.push(
        "Manca lo spazio per una copia dell'originale: esporta i dati prima di modificarli",
      )
    }
    if (safe && JSON.stringify(current.data) !== v2) saveData(store, current.data)
    return current
  }

  if (v2 !== null) keepCopy(store, DAMAGED_KEY, v2)
  const repairs =
    v2 === null
      ? []
      : ['I dati salvati erano illeggibili: ne è stata conservata una copia']
  const rawV1 = parse(v1)
  const converted = rawV1 && migrateV1(rawV1)
  const data =
    (converted && readV2(converted, (problem) => repairs.push(problem))) ??
    createDemoData()
  saveData(store, data)
  return { data, repairs }
}

export function loadData(store: Store): CrmData {
  return openData(store).data
}
