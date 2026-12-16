import {
  activitiesOfOpportunity,
  addDays,
  dateFromToday,
  isOpen,
  lastActivity,
  nextActivity,
  stageInfo,
} from './model.ts'
import { findCompany, newCompany } from './companies.ts'
import type {
  Activity,
  Company,
  Contact,
  CrmData,
  Opportunity,
  Salesperson,
  Stage,
} from './model.ts'

/*
 * Dati inventati. Le date sono in giorni rispetto a oggi: -5 è cinque giorni
 * fa. Le trattative hanno esiti diversi per commerciale, e alcune sono ferme o
 * scadute, per poter provare confronti, filtri e colli di bottiglia.
 */
export const demoSalespeople: Salesperson[] = [
  { id: 's1', name: 'Anna Conti', email: 'anna.conti@salesflow.example', active: true },
  { id: 's2', name: 'Luca Bassi', email: 'luca.bassi@salesflow.example', active: true },
  { id: 's3', name: 'Marta Villa', email: 'marta.villa@salesflow.example', active: true },
]

/** Nome, settore, dipendenti e sede, nell'ordine dei contatti c1, c2... */
const companyRows = [
  ['Officine Valdarno', 'Meccanica', '50-249', 'Arezzo'],
  ['Nordest Logistica', 'Logistica', '50-249', 'Padova'],
  ['Studio Colombo Architetti', 'Architettura', '1-9', 'Milano'],
  ['Cantine Ferri', 'Vitivinicolo', '10-49', 'Asti'],
  ['Farmacie Santoro', 'Farmacie', '50-249', 'Napoli'],
  ['Greco Impianti', 'Impiantistica', '10-49', 'Bari'],
  ['Hotel Belvedere', 'Ospitalità', '10-49', 'Rimini'],
  ['Moretti Arredi', 'Arredamento', '10-49', 'Udine'],
  ['Tipografia Neri', 'Stampa', '1-9', 'Firenze'],
  ['Riva Trasporti', 'Trasporti', '50-249', 'Brescia'],
  ['Gallo Ceramiche', 'Ceramica', '50-249', 'Modena'],
  ['Palestre Serra', 'Fitness', '10-49', 'Cagliari'],
]

function demoCompanies(contacts: Contact[]): Company[] {
  return companyRows.map(([name, industry, size, location], index) => ({
    ...newCompany(`az-c${index + 1}`, name),
    industry,
    size,
    location,
    ownerId: contacts[index].ownerId,
  }))
}

function demoContacts(): Contact[] {
  const day = dateFromToday
  const rows: Omit<Contact, 'companyId' | 'linkedin' | 'archivedOn'>[] = [
    { id: 'c1', name: 'Elena Marchetti', role: 'Responsabile acquisti', email: 'elena.marchetti@valdarno.example', phone: '', status: 'lead', source: 'Passaparola', lastContact: day(-2), ownerId: 's1' },
    { id: 'c2', name: 'Davide Rinaldi', role: 'Direttore operativo', email: 'd.rinaldi@nordest.example', phone: '', status: 'cliente', source: 'Evento', lastContact: day(-5), ownerId: 's1' },
    { id: 'c3', name: 'Sara Colombo', role: 'Titolare', email: 'sara@studiocolombo.example', phone: '', status: 'lead', source: 'Sito web', lastContact: day(-12), ownerId: 's2' },
    { id: 'c4', name: 'Marco Ferri', role: 'Amministratore', email: 'marco@cantineferri.example', phone: '', status: 'cliente', source: 'Passaparola', lastContact: day(-34), ownerId: 's2' },
    { id: 'c5', name: 'Giulia Santoro', role: 'Responsabile marketing', email: 'g.santoro@farmaciesantoro.example', phone: '', status: 'lead', source: 'Sito web', lastContact: day(-1), ownerId: 's3' },
    { id: 'c6', name: 'Paolo Greco', role: 'Titolare', email: 'paolo@grecoimpianti.example', phone: '', status: 'lead', source: 'Contatto a freddo', lastContact: day(-41), ownerId: null },
    { id: 'c7', name: 'Irene Fontana', role: 'Direttrice', email: 'irene@hotelbelvedere.example', phone: '', status: 'lead', source: 'Evento', lastContact: day(-18), ownerId: 's2' },
    { id: 'c8', name: 'Luca Moretti', role: 'Direttore commerciale', email: 'l.moretti@morettiarredi.example', phone: '', status: 'cliente', source: 'Sito web', lastContact: day(-9), ownerId: 's1' },
    { id: 'c9', name: 'Chiara Neri', role: 'Titolare', email: 'chiara@tipografianeri.example', phone: '', status: 'cliente', source: 'Passaparola', lastContact: day(-6), ownerId: 's3' },
    { id: 'c10', name: 'Stefano Riva', role: 'Responsabile flotta', email: 's.riva@rivatrasporti.example', phone: '', status: 'cliente', source: 'Evento', lastContact: day(-8), ownerId: 's3' },
    { id: 'c11', name: 'Martina Gallo', role: 'Direttrice vendite', email: 'm.gallo@galloceramiche.example', phone: '', status: 'prospect', source: 'Contatto a freddo', lastContact: day(-27), ownerId: 's2' },
    { id: 'c12', name: 'Fabio Serra', role: 'Amministratore', email: 'fabio@palestreserra.example', phone: '', status: 'prospect', source: 'Sito web', lastContact: day(-4), ownerId: 's1' },
  ]
  return rows.map((row) => ({
    ...row,
    companyId: `az-${row.id}`,
    linkedin: '',
    archivedOn: null,
  }))
}

function demoOpportunities(contacts: Contact[]): Opportunity[] {
  /** `path`: fasi attraversate e giorno di ingresso; la prima è la creazione. */
  function deal(
    id: string,
    title: string,
    contactId: string,
    product: string,
    value: number,
    ownerId: string,
    path: [Stage, number][],
    more: { close?: number; probability?: number; lossReason?: string } = {},
  ): Opportunity {
    const contact = contacts.find((item) => item.id === contactId) as Contact
    const [stage, since] = path[path.length - 1]
    return {
      id,
      title,
      contactId,
      companyId: contact.companyId,
      product,
      value,
      stage,
      probability: more.probability ?? stageInfo(stage).probability,
      createdOn: dateFromToday(path[0][1]),
      expectedClose: dateFromToday(more.close ?? since),
      closedOn: isOpen({ stage }) ? null : dateFromToday(since),
      lossReason: more.lossReason ?? '',
      stageHistory: path.map(([name, from]) => ({
        stage: name,
        from: dateFromToday(from),
      })),
      ownerId,
      ownerInherited: contact.ownerId === ownerId,
      notes: '',
    }
  }

  return [
    deal('d1', 'Gestionale magazzino', 'c1', 'Software gestionale', 28_000, 's1', [['nuovo-lead', -62], ['qualificazione', -55], ['primo-contatto', -48], ['appuntamento', -40], ['proposta-inviata', -27], ['negoziazione', -9]], { close: 12 }),
    deal('d2', 'Estensione a due sedi', 'c2', 'Software gestionale', 16_500, 's1', [['nuovo-lead', -44], ['qualificazione', -38], ['appuntamento', -25], ['proposta-inviata', -18]], { close: 25 }),
    deal('d3', 'Nuovo sito e CRM', 'c3', 'Sito web e CRM', 7_200, 's2', [['nuovo-lead', -30], ['qualificazione', -16]], { close: 40 }),
    deal('d4', 'Rinnovo assistenza', 'c4', 'Contratto di assistenza', 4_800, 's2', [['nuovo-lead', -75], ['qualificazione', -68], ['proposta-inviata', -52]], { close: -6 }),
    deal('d5', 'Programma fedeltà', 'c5', 'App fedeltà', 11_000, 's1', [['nuovo-lead', -3]], { close: 60 }),
    deal('d6', 'Prenotazioni online', 'c7', 'Modulo prenotazioni', 9_400, 's2', [['nuovo-lead', -40], ['qualificazione', -35]], { close: 33 }),
    deal('d7', 'Catalogo digitale', 'c8', 'Catalogo digitale', 13_000, 's1', [['nuovo-lead', -78], ['qualificazione', -70], ['appuntamento', -55], ['proposta-inviata', -38], ['negoziazione', -20], ['vinto', -9]]),
    deal('d8', 'Gestione interventi', 'c6', 'Software gestionale', 6_000, 's2', [['nuovo-lead', -66], ['qualificazione', -58], ['proposta-inviata', -41], ['perso', -20]], { lossReason: 'Prezzo troppo alto' }),
    deal('d9', 'Formazione magazzinieri', 'c2', 'Corso di formazione', 3_500, 's1', [['nuovo-lead', -150], ['primo-contatto', -144], ['proposta-inviata', -133], ['vinto', -118]]),
    deal('d10', 'Configuratore 3D', 'c8', 'Configuratore prodotti', 21_000, 's2', [['nuovo-lead', -58], ['qualificazione', -47], ['appuntamento', -33], ['proposta-inviata', -21], ['demo-offerta', -6]], { close: 20, probability: 45 }),
    deal('d11', 'Portale ordini', 'c9', 'Portale clienti', 17_500, 's3', [['nuovo-lead', -50], ['qualificazione', -42], ['appuntamento', -30], ['proposta-inviata', -19], ['negoziazione', -5]], { close: 9 }),
    deal('d12', 'Etichette personalizzate', 'c9', 'Modulo stampa', 2_400, 's3', [['nuovo-lead', -95], ['proposta-inviata', -90], ['vinto', -72]]),
    deal('d13', 'Gestione flotta', 'c10', 'Software gestionale', 24_000, 's3', [['nuovo-lead', -205], ['qualificazione', -196], ['appuntamento', -180], ['proposta-inviata', -164], ['negoziazione', -149], ['vinto', -131]]),
    deal('d14', 'Tracciamento consegne', 'c10', 'App mobile', 12_500, 's3', [['nuovo-lead', -24], ['qualificazione', -17], ['appuntamento', -8]], { close: 45 }),
    deal('d15', 'Campionario online', 'c11', 'Catalogo digitale', 3_800, 's2', [['nuovo-lead', -52], ['qualificazione', -46], ['primo-contatto', -39]], { close: -11 }),
    deal('d16', 'Totem per la fiera', 'c11', 'Catalogo digitale', 5_200, 's2', [['nuovo-lead', -160], ['proposta-inviata', -150], ['perso', -122]], { lossReason: 'Nessuna risposta' }),
    deal('d17', 'App prenotazione corsi', 'c12', 'Modulo prenotazioni', 14_500, 's1', [['nuovo-lead', -70], ['qualificazione', -61], ['demo-offerta', -45], ['negoziazione', -22], ['contratto', -4]], { close: 5 }),
    deal('d18', 'Controllo accessi', 'c12', 'Software gestionale', 6_300, 's2', [['nuovo-lead', -112], ['qualificazione', -101], ['proposta-inviata', -86], ['perso', -64]], { lossReason: 'Scelto un concorrente' }),
    deal('d19', 'Assistenza annuale', 'c4', 'Contratto di assistenza', 4_500, 's2', [['nuovo-lead', -380], ['proposta-inviata', -371], ['vinto', -350]]),
    deal('d20', 'Sito multilingua', 'c7', 'Sito web', 7_600, 's2', [['nuovo-lead', -262], ['qualificazione', -250], ['proposta-inviata', -231], ['vinto', -205]]),
    deal('d21', 'Archivio progetti', 'c3', 'Software gestionale', 5_900, 's1', [['nuovo-lead', -300], ['proposta-inviata', -281], ['perso', -255]], { lossReason: 'Budget non disponibile' }),
    deal('d22', 'Volantino digitale', 'c5', 'Catalogo digitale', 3_900, 's3', [['nuovo-lead', -45], ['primo-contatto', -39], ['perso', -28]], { lossReason: 'Progetto rimandato' }),
    deal('d23', 'Gestione resi', 'c2', 'Software gestionale', 8_200, 's1', [['nuovo-lead', -335], ['qualificazione', -326], ['negoziazione', -308], ['vinto', -290]]),
  ]
}

function demoActivities(): Activity[] {
  const planned = (id: string, contactId: string, opportunityId: string, title: string, day: number): Activity =>
    ({ id, contactId, opportunityId, type: 'attivita', title, date: dateFromToday(day), status: 'pianificata' })
  const done = (id: string, contactId: string, opportunityId: string, title: string, day: number): Activity =>
    ({ ...planned(id, contactId, opportunityId, title, day), status: 'completata', completedOn: dateFromToday(day) })
  return [
    planned('a1', 'c1', 'd1', 'Rivedere le condizioni economiche', 3),
    planned('a2', 'c5', 'd5', 'Prima chiamata conoscitiva', 1),
    planned('a3', 'c9', 'd11', 'Inviare la revisione del contratto', 2),
    planned('a4', 'c12', 'd17', 'Raccogliere la firma', 4),
    planned('a5', 'c8', 'd10', 'Inviare il preventivo aggiornato', -1),
    done('a6', 'c1', 'd1', 'Incontro sulle condizioni', -2),
    done('a8', 'c3', 'd3', 'Raccolta delle esigenze', -12),
    done('a9', 'c4', 'd4', 'Telefonata sul rinnovo', -34),
    done('a10', 'c7', 'd6', 'Email con le schede prodotto', -18),
    done('a11', 'c8', 'd10', 'Demo del configuratore', -6),
    done('a12', 'c9', 'd11', 'Discussione della proposta', -6),
    done('a13', 'c10', 'd14', 'Sopralluogo in sede', -8),
    done('a14', 'c11', 'd15', 'Primo colloquio telefonico', -27),
    done('a15', 'c12', 'd17', 'Invio del contratto', -4),
  ]
}

export function createDemoData(): CrmData {
  const contacts = demoContacts()
  return {
    salespeople: demoSalespeople,
    companies: demoCompanies(contacts),
    contacts,
    opportunities: demoOpportunities(contacts),
    activities: demoActivities(),
    appointments: [],
    callList: [],
    prospects: [],
    drafts: [],
  }
}

/** Quanti contatti dimostrativi servono per riconoscere i dati di prova. */
const DEMO_CONTACTS_NEEDED = 5

/**
 * Completa una volta sola i dati dimostrativi della versione precedente. Se i
 * contatti non sono quelli dimostrativi non fa nulla. Riempie solo ciò che
 * manca e aggiunge le voci nuove: valori, fasi, date e testi già presenti
 * restano com'erano, e ciò che era stato eliminato non torna.
 */
export function upgradeDemoData(data: CrmData): CrmData {
  const demo = createDemoData()
  const isDemo = (contact: Contact) =>
    demo.contacts.some((item) => item.id === contact.id && item.name === contact.name)
  if (data.contacts.filter(isDemo).length < DEMO_CONTACTS_NEEDED) return data

  const missing = <T extends { id: string }>(wanted: T[], present: T[]) =>
    wanted.filter((item) => !present.some((other) => other.id === item.id))
  const validOwner = (id: string | null) =>
    data.salespeople.some((item) => item.id === id) ? id : null
  // Le voci già previste nella prima versione dei dati dimostrativi.
  const isOriginal = ({ id }: { id: string }) => /^[cd][1-8]$/.test(id)

  const contacts = data.contacts.map((contact) => {
    const source = demo.contacts.find((item) => item.id === contact.id)
    const decided = data.activities.some(
      (item) =>
        item.type === 'assegnazione' &&
        item.contactId === contact.id &&
        item.opportunityId === null,
    )
    return source && isDemo(contact) && contact.ownerId === null && !decided
      ? { ...contact, ownerId: validOwner(source.ownerId) }
      : contact
  })
  contacts.push(
    ...missing(demo.contacts, data.contacts)
      .filter((item) => !isOriginal(item))
      .map((item) => ({ ...item, ownerId: validOwner(item.ownerId) })),
  )
  // Le aziende dei contatti aggiunti, se non ci sono già con quel nome.
  const companies = [...data.companies]
  for (const contact of contacts) {
    const wanted = demo.companies.find((item) => item.id === contact.companyId)
    if (!wanted || companies.some((item) => item.id === wanted.id)) continue
    const existing = findCompany(companies, wanted.name)
    if (existing) contact.companyId = existing.id
    else companies.push({ ...wanted, ownerId: contact.ownerId })
  }
  const ownerOfContact = (id: string) =>
    contacts.find((item) => item.id === id)?.ownerId ?? null

  const opportunities = data.opportunities.map((item) => {
    const source = demo.opportunities.find(
      (other) => other.id === item.id && other.title === item.title,
    )
    if (!source) return item
    const ownerId = item.ownerId ?? validOwner(source.ownerId)
    const completed = {
      ...item,
      product: item.product || source.product,
      ownerId,
      ownerInherited:
        item.ownerInherited && ownerId === ownerOfContact(item.contactId),
    }
    if (item.stage !== source.stage) return completed
    // Le chiuse mantengono la loro data: il percorso si sposta di conseguenza.
    const shift =
      item.closedOn && source.closedOn
        ? Math.round((Date.parse(item.closedOn) - Date.parse(source.closedOn)) / 86_400_000)
        : 0
    const stageHistory = source.stageHistory.map((entry) => ({
      ...entry,
      from: addDays(entry.from, shift),
    }))
    return {
      ...completed,
      createdOn: stageHistory[0].from,
      lossReason: item.lossReason || source.lossReason,
      stageHistory,
    }
  })
  opportunities.push(
    ...missing(demo.opportunities, data.opportunities)
      .filter(
        (item) =>
          !isOriginal(item) &&
          contacts.some((contact) => contact.id === item.contactId),
      )
      .map((item) => ({
        ...item,
        companyId:
          contacts.find((contact) => contact.id === item.contactId)?.companyId ??
          null,
        ownerId: validOwner(item.ownerId) ?? ownerOfContact(item.contactId),
        ownerInherited: item.ownerId === ownerOfContact(item.contactId),
      })),
  )

  const added = missing(demo.activities, data.activities).filter((activity) => {
    const target = opportunities.find((item) => item.id === activity.opportunityId)
    const source = demo.opportunities.find((item) => item.id === activity.opportunityId)
    if (
      target?.stage !== source?.stage ||
      target?.title !== source?.title ||
      target?.contactId !== activity.contactId
    ) {
      return false
    }
    // Dove c'è già un'attività dello stesso tipo, vale quella dell'utente.
    const own = activitiesOfOpportunity(data, target.id)
    return activity.status === 'completata' ? !lastActivity(own) : !nextActivity(own)
  })
  return {
    ...data,
    companies,
    contacts,
    opportunities,
    activities: [...data.activities, ...added],
  }
}

/** Settore, dimensione e sede delle aziende dimostrative, se mancano. */
export function completeDemoCompanies(companies: Company[]): Company[] {
  const demo = demoCompanies(demoContacts())
  return companies.map((company) => {
    const source = findCompany(demo, company.name)
    return source && source.id === company.id
      ? {
          ...company,
          industry: company.industry || source.industry,
          size: company.size || source.size,
          location: company.location || source.location,
        }
      : company
  })
}
