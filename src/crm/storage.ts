import {
  contactStatuses,
  dateFromToday,
  isOpen,
  sources,
  stages,
} from './model.ts'
import { findCompany, newCompany } from './companies.ts'
import type {
  Activity,
  Appointment,
  CallTarget,
  Company,
  Contact,
  CrmData,
  EmailDraft,
  Opportunity,
  Post,
  Salesperson,
  Stage,
} from './model.ts'
import { convertStages, oldStage } from './oldStages.ts'
import type { OldStage } from './oldStages.ts'
import { repair } from './repair.ts'
import type { Note, Raw } from './repair.ts'
import {
  completeDemoCompanies,
  createDemoData,
  demoPosts,
  demoSalespeople,
  hasDemoContacts,
  upgradeDemoData,
} from './seed.ts'

/** Versioni precedenti: si leggono una volta e non si modificano mai. */
export const V1_KEY = 'salesflow-crm-v1'
export const V2_KEY = 'salesflow-crm-v2'
/** Ultimi dati con le otto fasi di prima. */
export const V3_KEY = 'salesflow-crm-v3'
/** Versione dei dati attuali, scritta anche nei dati e nelle copie. */
export const VERSION = 4
export const DATA_KEY = 'salesflow-crm-v4'
/*
 * Le copie tengono il nome che avevano con la versione 3: cambiarlo farebbe
 * perdere quelle già salvate, per esempio l'ultima unione da annullare.
 */
/** Copia dei dati illeggibili, per non sovrascriverli. */
export const DAMAGED_KEY = 'salesflow-crm-v3-danneggiato'
/** Copia dei dati con i prospect, se c'erano, prima che i post li sostituissero. */
export const BEFORE_POSTS_KEY = 'salesflow-crm-v3-prima-dei-post'
/** Copia dei dati com'erano prima dell'ultima riparazione. */
export const BEFORE_REPAIR_KEY = 'salesflow-crm-v3-prima-della-riparazione'
/** Copia dei dati com'erano prima dell'ultima unione di aziende. */
export const BEFORE_MERGE_KEY = 'salesflow-crm-v3-prima-dell-unione'

export type Store = Pick<Storage, 'getItem' | 'setItem'>

/** Le fasi della v1 diventano quelle di prima, che poi convertStages aggiorna. */
const v1Stages: Record<string, OldStage | 'vinto' | 'perso'> = {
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
 * parte da quella tipica della fase. Il risultato passa poi da readRaw.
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
          records(raw.contacts as typeof raw.deals).find(
            (contact) => contact.id === deal.contactId,
          )?.company ?? '',
        product: '',
        value: Number(deal.value) || 0,
        stage,
        probability: oldStage(stage)?.probability ?? (stage === 'vinto' ? 100 : 0),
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
 * Prima della versione 3 l'azienda era un testo su contatti e trattative. I nomi
 * uguali, a meno di maiuscole e spazi, diventano una sola azienda; quelli solo
 * simili restano separati e l'app li segnala.
 */
function addCompanies(raw: Raw): Raw {
  const companies: Company[] = []
  const convert = ({ company, ...item }: Raw): Raw => {
    const name = String(company ?? '').trim()
    if (name === '') return { ...item, companyId: null }
    let found = findCompany(companies, name)
    if (!found) {
      found = newCompany(`az-${item.id}`, name)
      companies.push(found)
    }
    return { ...item, companyId: found.id }
  }
  return {
    ...raw,
    contacts: (raw.contacts as Raw[]).map(convert),
    opportunities: (raw.opportunities as Raw[]).map(convert),
    companies,
  }
}

/** Responsabile di un'azienda appena creata: quello dei suoi contatti, se è uno solo. */
function assignCompanies(data: CrmData): CrmData {
  return {
    ...data,
    companies: completeDemoCompanies(data.companies).map((company) => {
      const owners = new Set(
        data.contacts
          .filter((item) => item.companyId === company.id)
          .map((item) => item.ownerId),
      )
      return owners.size === 1 ? { ...company, ownerId: [...owners][0] } : company
    }),
  }
}

/**
 * Legge i dati salvati, anche di versioni precedenti. A quelli di prima
 * dell'anagrafica commerciali aggiunge i commerciali demo, lascia i contatti non assegnati e trasforma i
 * responsabili scritti a mano in commerciali.
 */
function readRaw(stored: Raw, note: Note): CrmData | null {
  if (!Array.isArray(stored.contacts) || !Array.isArray(stored.opportunities)) {
    return null
  }
  const repaired = repair(convertStages(stored), note)
  const isOld = repaired.companies === undefined
  const raw = (isOld ? addCompanies(repaired) : repaired) as Raw & {
    companies: Company[]
    contacts: Contact[]
    opportunities: StoredOpportunity[]
    activities: Activity[]
    appointments: Appointment[]
    callList: CallTarget[]
    posts?: Post[]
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
    ...raw.appointments,
    ...raw.drafts,
  ]
  for (const item of linked) {
    if (contacts.some((contact) => contact.id === item.contactId)) continue
    note(`Contatto mancante ricreato per "${item.title || 'bozza email'}"`)
    contacts.push({
      ...contactFrom({} as Contact),
      id: item.contactId,
      name: 'Contatto da completare',
      companyId: item.companyId ?? null,
      role: '',
      email: '',
      phone: '',
      lastContact: item.createdOn ?? '',
      ownerId: known(item.ownerId),
      linkedin: '',
      archivedOn: null,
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
        : stages[0].id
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
    companies: raw.companies.map((item) => ({
      ...item,
      ownerId: known(item.ownerId),
    })),
    contacts,
    opportunities,
    activities: raw.activities.map((item) =>
      // Assente vuol dire "non registrato": non si deduce dopo.
      item.ownerId === undefined ? item : { ...item, ownerId: known(item.ownerId) },
    ),
    appointments: raw.appointments.map((item) => ({
      ...item,
      ownerId: known(item.ownerId),
    })),
    callList: raw.callList.map((item) => ({ ...item, ownerId: known(item.ownerId) })),
    // I post di esempio si aggiungono una volta sola, e solo ai dati dimostrativi.
    posts: (raw.posts ?? (hasDemoContacts(contacts) ? demoPosts() : [])).map((item) => ({
      ...item,
      ownerId: known(item.ownerId),
    })),
    drafts: raw.drafts,
  }
  if (!isOld) return data
  return assignCompanies(isBeforeHistory(raw) ? upgradeDemoData(data) : data)
}

/** La pagina LinkedIn raccoglieva prospect, poi sostituiti dai post. */
function hasProspects(text: string) {
  const prospects = parse(text)?.prospects
  return Array.isArray(prospects) && prospects.length > 0
}

const serialize = (data: CrmData) => JSON.stringify({ version: VERSION, ...data })

export function saveData(store: Store, data: CrmData) {
  try {
    store.setItem(DATA_KEY, serialize(data))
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
 * Legge un testo con i dati del CRM, anche incompleto o di una versione
 * precedente. null se non contiene dati del CRM. Non salva nulla.
 */
export function readText(text: string): Loaded | null {
  const raw = parse(text)
  const repairs: string[] = []
  const data = raw && readRaw(raw, (problem) => repairs.push(problem))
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

/**
 * Legge i dati attuali. Se mancano converte la versione precedente più recente,
 * che resta salvata com'era; se non c'è nulla crea i dati demo.
 */
export function openData(store: Store): Loaded {
  let current: string | null = null
  let v3: string | null = null
  let v2: string | null = null
  let v1: string | null = null
  try {
    current = store.getItem(DATA_KEY)
    v3 = store.getItem(V3_KEY)
    v2 = store.getItem(V2_KEY)
    v1 = store.getItem(V1_KEY)
  } catch {
    return { data: createDemoData(), repairs: [] }
  }
  const lost: string[] = []
  if (current !== null) {
    const loaded = readText(current)
    if (loaded) {
      // Ciò che cambia si salva solo se l'originale è al sicuro.
      const safe =
        (loaded.repairs.length === 0 || keepCopy(store, BEFORE_REPAIR_KEY, current)) &&
        (!hasProspects(current) || keepCopy(store, BEFORE_POSTS_KEY, current))
      if (!safe) {
        loaded.repairs.push(
          "Manca lo spazio per una copia dell'originale: i dati riparati non sono ancora salvati",
        )
      } else if (serialize(loaded.data) !== current) {
        saveData(store, loaded.data)
      }
      return loaded
    }
    keepCopy(store, DAMAGED_KEY, current)
    lost.push('I dati salvati erano illeggibili: ne è stata conservata una copia')
    if (v3 !== null || v2 !== null || v1 !== null) {
      lost.push('Ripresi i dati della versione precedente: le ultime modifiche mancano')
    }
  }

  const rawV1 = parse(v1)
  const converted = rawV1 && migrateV1(rawV1)
  const loaded = (v3 === null ? null : readText(v3)) ??
    (v2 === null ? null : readText(v2)) ??
    (converted && readText(JSON.stringify(converted))) ?? {
      data: createDemoData(),
      repairs: [],
    }
  if ([v3, v2].some((text) => text !== null && readText(text) === null)) {
    lost.push('I dati della versione precedente erano illeggibili: restano salvati a parte')
  }
  saveData(store, loaded.data)
  return { ...loaded, repairs: [...lost, ...loaded.repairs] }
}

export function loadData(store: Store): CrmData {
  return openData(store).data
}
