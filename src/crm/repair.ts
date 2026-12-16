import { newCompany } from './companies.ts'
import { callOutcomes, contactStatuses, sources, stageInfo, stages } from './model.ts'
import type { Company } from './model.ts'
import { prospectStatuses } from './prospects.ts'

export type Raw = Record<string, unknown>

/** Riceve una frase per ogni dato che non è stato possibile leggere. */
export type Note = (problem: string) => void

const isRecord = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const time = Date.parse(value)
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value)
}

const isStage = (value: unknown) => stages.some((stage) => stage.id === value)

/**
 * Rende leggibili i dati salvati prima che il resto dell'app li usi, perché un
 * solo campo rovinato non blocchi una pagina. Non inventa valori: un testo
 * essenziale diventa "da completare", una data resta vuota e si vede "n.d.". I
 * campi assenti perché nati dopo restano assenti: li completa storage.ts.
 */
export function repair(raw: Raw, note: Note): Raw {
  /** Solo i record, ognuno con un id proprio. */
  function records(key: string, name: string): Raw[] {
    const value = raw[key]
    if (value === undefined) return []
    if (!Array.isArray(value)) {
      note(`${name}: elenco illeggibile`)
      return []
    }
    const items = value.filter(isRecord)
    if (items.length < value.length) {
      note(`${name}: voci illeggibili non caricate, ${value.length - items.length}`)
    }
    const seen = new Set<unknown>()
    return items.map((item) => {
      const valid = typeof item.id === 'string' && item.id !== '' && !seen.has(item.id)
      const id = valid ? item.id : crypto.randomUUID()
      if (!valid) note(`${name}: una voce aveva un codice mancante o ripetuto`)
      seen.add(id)
      return { ...item, id }
    })
  }

  /** Testo facoltativo: se manca è vuoto, e non è un errore. */
  const text = (value: unknown) =>
    typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''

  function required(value: unknown, fallback: string, where: string, what: string) {
    if (text(value).trim() !== '') return text(value)
    note(`${where}: ${what} da completare`)
    return fallback
  }

  function date(value: unknown, where: string, what: string) {
    const day = typeof value === 'string' ? value.slice(0, 10) : value
    if (isDate(day)) return day
    // Una data già vuota è stata segnalata quando è stata riparata.
    if (value !== '') note(`${where}: ${what} da completare`)
    return ''
  }

  const hasSalespeople = Array.isArray(raw.salespeople)
  const salespeople = records('salespeople', 'Commerciali').map((item) => ({
    ...item,
    name: required(item.name, 'Commerciale da completare', 'Commerciale', 'nome'),
    email: text(item.email),
    active: typeof item.active === 'boolean' ? item.active : true,
  }))

  function checkOwner(item: Raw, where: string) {
    if (
      hasSalespeople &&
      item.ownerId &&
      !salespeople.some((owner) => (owner as Raw).id === item.ownerId)
    ) {
      note(`${where}: il commerciale assegnato non esiste più`)
    }
  }

  /** Giorno facoltativo: null se manca o non si legge. */
  const optionalDay = (value: unknown) => (isDate(value) ? value : null)
  /** Prima della versione 3 l'azienda era un testo: la converte storage.ts. */
  const hasCompanies = raw.companies !== undefined || raw.version !== undefined
  const companies = records('companies', 'Aziende').map((item): Company => {
    const name = required(item.name, 'Azienda da completare', 'Azienda', 'nome')
    checkOwner(item, `Azienda "${name}"`)
    return {
      ...newCompany(item.id as string, name),
      ...item,
      id: item.id as string,
      name,
      industry: text(item.industry),
      size: text(item.size),
      location: text(item.location),
      website: text(item.website),
      linkedin: text(item.linkedin),
      ownerId: typeof item.ownerId === 'string' ? item.ownerId : null,
      archivedOn: optionalDay(item.archivedOn),
    }
  })

  /** Un'azienda persa viene ricreata: chi la condivideva resta insieme. */
  function company(item: Raw, where: string): Raw {
    if (!hasCompanies) return { company: text(item.company) }
    const id = text(item.companyId)
    if (id === '') return { companyId: null }
    if (!companies.some((other) => other.id === id)) {
      note(`${where}: azienda mancante, ricreata da completare`)
      companies.push(newCompany(id, 'Azienda da completare'))
    }
    return { companyId: id }
  }

  const contacts = records('contacts', 'Contatti').map((item) => {
    const name = required(item.name, 'Contatto da completare', 'Contatto', 'nome')
    const where = `Contatto "${name}"`
    checkOwner(item, where)
    if (!contactStatuses.some((status) => status.id === item.status)) {
      note(`${where}: stato non valido, impostato Lead`)
    }
    if (!sources.some((source) => source === item.source)) {
      note(`${where}: provenienza non valida, impostata Contatto a freddo`)
    }
    return {
      ...item,
      name,
      ...company(item, where),
      role: text(item.role),
      email: text(item.email),
      phone: text(item.phone),
      lastContact: date(item.lastContact, where, 'data di ultimo contatto'),
      linkedin: text(item.linkedin),
      archivedOn: optionalDay(item.archivedOn),
    }
  })

  const opportunities = records('opportunities', 'Trattative').map((item) => {
    const title = required(item.title, 'Trattativa da completare', 'Trattativa', 'nome')
    const where = `Trattativa "${title}"`
    checkOwner(item, where)
    const stage = isStage(item.stage) ? item.stage : 'nuovo-lead'
    if (stage !== item.stage) note(`${where}: fase non valida, impostata Nuovo lead`)
    const value = typeof item.value === 'string' ? parseFloat(item.value) : item.value
    if (!Number.isFinite(value)) note(`${where}: valore da completare`)
    const probability = Number.isFinite(item.probability)
      ? Math.min(100, Math.max(0, item.probability as number))
      : stageInfo(stage as Parameters<typeof stageInfo>[0]).probability
    if (probability !== item.probability) {
      note(`${where}: probabilità non valida, impostata al ${probability}%`)
    }
    const fixed: Raw = {
      ...item,
      title,
      contactId: text(item.contactId) || crypto.randomUUID(),
      ...company(item, where),
      product: text(item.product),
      value: Number.isFinite(value) ? value : 0,
      stage,
      probability,
      expectedClose: date(item.expectedClose, where, 'chiusura prevista'),
      notes: text(item.notes),
    }
    // Date che possono mancare: null vuol dire "non nota".
    for (const key of ['createdOn', 'closedOn']) {
      if (item[key] !== undefined && item[key] !== null && !isDate(item[key])) {
        note(`${where}: ${key === 'createdOn' ? 'data di creazione' : 'data di chiusura'} illeggibile`)
        fixed[key] = null
      }
    }
    if (item.lossReason !== undefined) fixed.lossReason = text(item.lossReason)
    if (item.owner !== undefined) fixed.owner = text(item.owner)
    if (Array.isArray(item.stageHistory)) {
      const history = item.stageHistory.filter(
        (entry) => isRecord(entry) && isStage(entry.stage) && isDate(entry.from),
      )
      if (history.length < item.stageHistory.length) {
        note(`${where}: storico delle fasi incompleto`)
      }
      fixed.stageHistory = history
    }
    return fixed
  })

  /** Collega attività e bozze solo a trattative che esistono. */
  function links(item: Raw, where: string) {
    const deal = opportunities.find((other) => other.id === item.opportunityId)
    if (item.opportunityId && !deal) note(`${where}: la trattativa collegata non esiste più`)
    return {
      contactId: text(item.contactId) || deal?.contactId || crypto.randomUUID(),
      opportunityId: deal ? deal.id : null,
    }
  }

  const activities = records('activities', 'Attività').map((item) => {
    const title = required(item.title, 'Attività da completare', 'Attività', 'titolo')
    const where = `Attività "${title}"`
    const type = ['chiamata', 'attivita', 'assegnazione'].includes(item.type as string)
      ? item.type
      : 'attivita'
    const status = ['pianificata', 'completata'].includes(item.status as string)
      ? item.status
      : 'pianificata'
    if (type !== item.type) note(`${where}: tipo non valido`)
    if (status !== item.status) note(`${where}: stato non valido, impostata da fare`)
    const { completedOn, call, assignment, outcome, notes, ownerId, ...rest } = item
    const fixed: Raw = {
      ...rest,
      ...links(item, where),
      type,
      title,
      date: date(isDate(item.date) ? item.date : (completedOn ?? item.date), where, 'data'),
      status,
    }
    if (isDate(completedOn)) fixed.completedOn = completedOn
    if (ownerId !== undefined) fixed.ownerId = text(ownerId) || null
    if (notes !== undefined) fixed.notes = text(notes)
    if (callOutcomes.some((other) => other.id === outcome)) fixed.outcome = outcome
    else if (outcome !== undefined) note(`${where}: esito della chiamata illeggibile`)
    if (isRecord(assignment)) {
      fixed.assignment = { from: text(assignment.from), to: text(assignment.to) }
    }
    if (isRecord(call)) {
      const interest = ['Alto', 'Medio', 'Basso'].includes(call.interest as string)
      const sentiment = ['Positivo', 'Neutro', 'Negativo'].includes(call.sentiment as string)
      if (!interest || !sentiment || !isStage(call.suggestedStage)) {
        note(`${where}: analisi della chiamata incompleta`)
      }
      fixed.call = {
        ...call,
        summary: text(call.summary),
        needs: text(call.needs),
        objections: text(call.objections),
        interest: interest ? call.interest : 'Medio',
        sentiment: sentiment ? call.sentiment : 'Neutro',
        outcome: text(call.outcome),
        suggestedStage: isStage(call.suggestedStage) ? call.suggestedStage : 'nuovo-lead',
        nextAction: text(call.nextAction),
        followUpDate: isDate(call.followUpDate) ? call.followUpDate : '',
        notes: text(call.notes),
      }
    }
    return fixed
  })

  // Assenti nei dati salvati prima che esistessero: l'elenco parte vuoto.
  const appointments = records('appointments', 'Appuntamenti').map((item) => {
    const title = required(item.title, 'Appuntamento da completare', 'Appuntamento', 'titolo')
    const where = `Appuntamento "${title}"`
    checkOwner(item, where)
    const status = ['programmato', 'svolto', 'annullato'].includes(item.status as string)
      ? item.status
      : 'programmato'
    if (status !== item.status) note(`${where}: stato non valido, impostato Programmato`)
    const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(text(item.time)) ? text(item.time) : ''
    if (time !== item.time) note(`${where}: ora da completare`)
    return {
      ...item,
      ...links(item, where),
      ...company(item, where),
      title,
      date: date(item.date, where, 'data'),
      time,
      minutes:
        Number.isFinite(item.minutes) && (item.minutes as number) > 0 ? item.minutes : null,
      ownerId: typeof item.ownerId === 'string' ? item.ownerId : null,
      place: text(item.place),
      notes: text(item.notes),
      status,
      createdOn: optionalDay(item.createdOn),
    }
  })

  const isContact = (id: unknown) =>
    contacts.some((contact) => (contact as Raw).id === id)

  const callList = records('callList', 'Lista chiamate').flatMap((item) => {
    if (!isDate(item.week) || !isContact(item.contactId)) {
      note('Lista chiamate: non caricata una voce senza settimana o contatto')
      return []
    }
    return [{ ...item, ownerId: text(item.ownerId) || null, reason: text(item.reason) }]
  })

  const prospects = records('prospects', 'Prospect').map((item) => {
    const name = required(item.name, 'Prospect da completare', 'Prospect', 'nome')
    const where = `Prospect "${name}"`
    checkOwner(item, where)
    const contactId = isContact(item.contactId) ? item.contactId : null
    if (item.contactId && !contactId) note(`${where}: il contatto collegato non esiste più`)
    const valid = prospectStatuses.some((status) => status.id === item.status)
    if (!valid) note(`${where}: stato non valido, impostato Da contattare`)
    const saved = Array.isArray(item.interactions) ? item.interactions : []
    const interactions = saved
      .filter((entry) => isRecord(entry) && isDate(entry.date))
      .map((entry) => ({
        ...entry,
        id: text(entry.id) || crypto.randomUUID(),
        kind: text(entry.kind) || 'Altro',
        text: text(entry.text),
      }))
    if (!Array.isArray(item.interactions) || interactions.length < saved.length) {
      note(`${where}: interazioni incomplete`)
    }
    return {
      ...item,
      name,
      role: text(item.role),
      company: text(item.company),
      linkedin: text(item.linkedin),
      ownerId: text(item.ownerId) || null,
      status: !valid
        ? 'da-contattare'
        : item.status === 'convertito' && !contactId
          ? 'in-conversazione'
          : item.status,
      nextStep: text(item.nextStep),
      nextDate: isDate(item.nextDate) ? item.nextDate : '',
      notes: text(item.notes),
      contactId,
      createdOn: optionalDay(item.createdOn),
      interactions,
    }
  })

  const drafts = records('drafts', 'Bozze email').map((item) => {
    const where = `Bozza "${text(item.subject) || 'Senza oggetto'}"`
    const saved = text(item.updatedAt)
    return {
      ...item,
      ...links(item, where),
      template: text(item.template),
      subject: text(item.subject),
      body: text(item.body),
      updatedAt: Number.isNaN(Date.parse(saved)) ? new Date().toISOString() : saved,
    }
  })

  return {
    ...raw,
    ...(hasSalespeople && { salespeople }),
    ...(hasCompanies && { companies }),
    contacts,
    opportunities,
    activities,
    appointments,
    callList,
    prospects,
    drafts,
  }
}
