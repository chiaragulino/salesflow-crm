import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emailTypes, mailtoLink, suggestNextActions, writeEmail } from '../src/crm/assistant.ts'
import { analyzeCall } from '../src/crm/callAnalysis.ts'
import {
  activityDay,
  addDays,
  dateFromToday,
  daysInStage,
  entryLabel,
  formatDate,
  isLate,
  isOpen,
  lastStep,
  nextActivity,
  nextStep,
  totalValue,
  withStage,
} from '../src/crm/model.ts'
import type { Activity, Appointment, CrmData, Opportunity, Post } from '../src/crm/model.ts'
import {
  bottlenecks,
  defaultThresholds,
  idleDays,
  metricsOf,
  noFilters,
  salesTrend,
  selectDeals,
  stageReport,
} from '../src/crm/analytics.ts'
import { ALL_OWNERS, NO_OWNER } from '../src/crm/owners.ts'
import { currentPeriod, inPeriod, periodLabel, periodRange, periodsSince, previousPeriod } from '../src/crm/periods.ts'
import { advancedDeals, lossesByReason, reportMetrics, weeksUntil } from '../src/crm/report.ts'
import { reminders, todayView } from '../src/crm/today.ts'
import { dialerView, shiftWeek, suggestTargets } from '../src/crm/calls.ts'
import { defaultPreferences, isWorkday, readPreferences } from '../src/crm/preferences.ts'
import { calendarDays, postKinds, postTemplates, shiftMonth, sortedPosts } from '../src/crm/posts.ts'
import { scoreContact, scoreOpportunity } from '../src/crm/scoring.ts'
import { createDemoData } from '../src/crm/seed.ts'
import {
  companyData,
  companyName,
  linkedinUrl,
  mergePreview,
  sameEmail,
  similarCompanies,
  webUrl,
} from '../src/crm/companies.ts'
import { readBackup, writeBackup } from '../src/crm/backup.ts'
import { openSession } from '../src/crm/session.ts'
import {
  BEFORE_MERGE_KEY,
  BEFORE_POSTS_KEY,
  BEFORE_REPAIR_KEY,
  DAMAGED_KEY,
  DATA_KEY,
  V1_KEY,
  V2_KEY,
  V3_KEY,
  loadData,
  openData,
  saveData,
} from '../src/crm/storage.ts'
import * as store from '../src/crm/store.ts'

function fakeStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  }
}

const v1 = {
  contacts: [
    { id: 'c1', name: 'Elena Marchetti', company: 'Officine Valdarno', role: '', email: 'e@valdarno.example', phone: '', status: 'lead', source: 'Passaparola', lastContact: dateFromToday(-2) },
    { id: 'x', name: 'Aggiunto a mano', company: 'Ditta', role: '', email: '', phone: '', status: 'cliente', source: 'Evento', lastContact: dateFromToday(-30) },
  ],
  deals: [
    { id: 'd1', title: 'Gestionale', contactId: 'c1', value: 28000, stage: 'negoziazione', expectedClose: '2026-12-28' },
    { id: 'd2', title: 'Sito', contactId: 'x', value: 700, stage: 'qualificato', expectedClose: '2027-01-28' },
    { id: 'd3', title: 'App', contactId: 'x', value: 900, stage: 'perso', expectedClose: '2026-01-28' },
  ],
}

const get = (data: CrmData, id: string) =>
  data.opportunities.find((item) => item.id === id) as Opportunity
const contactOf = (data: CrmData, id: string) => {
  const contact = data.contacts.find((item) => item.id === id)
  assert.ok(contact)
  return contact
}

test('la migrazione dalla v1 conserva contatti e trattative e non tocca la v1', () => {
  const raw = JSON.stringify(v1)
  const storage = fakeStorage({ [V1_KEY]: raw })
  const data = loadData(storage)

  assert.deepEqual(
    data.contacts,
    v1.contacts.map(({ company, ...contact }) => ({
      ...contact,
      companyId: data.companies.find((item) => item.name === company)?.id,
      ownerId: null,
      linkedin: '',
      archivedOn: null,
    })),
  )
  assert.ok(data.salespeople.length > 0)
  assert.deepEqual(
    data.opportunities.map((item) => [item.id, item.title, item.value, item.stage, item.probability, companyName(data.companies, item.companyId)]),
    [
      ['d1', 'Gestionale', 28000, 'preventivo-inviato', 75, 'Officine Valdarno'],
      ['d2', 'Sito', 700, 'qualificato', 10, 'Ditta'],
      ['d3', 'App', 900, 'perso', 0, 'Ditta'],
    ],
  )
  assert.equal(storage.getItem(V1_KEY), raw)
  // Il secondo avvio legge i dati nuovi, senza ripartire dalla v1.
  const edited = store.deleteOpportunity(data, 'd3')
  saveData(storage, edited)
  assert.deepEqual(loadData(storage), edited)
})

test('i dati illeggibili vengono messi da parte prima di ripartire', () => {
  const old = fakeStorage({ [V2_KEY]: '{rotto' })
  assert.equal(openData(old).repairs.length, 1)
  assert.equal(old.getItem(V2_KEY), '{rotto')

  // Se sono rovinati quelli attuali si riparte dalla versione precedente.
  const storage = fakeStorage({ [DATA_KEY]: '{rotto', [V1_KEY]: JSON.stringify(v1) })
  const opened = openData(storage)
  assert.deepEqual(opened.data.contacts.map((item) => item.id), ['c1', 'x'])
  assert.equal(opened.repairs.length, 2)
  assert.equal(storage.getItem(DAMAGED_KEY), '{rotto')
})

test('un contatto con due trattative: totali senza doppi conteggi', () => {
  let data = createDemoData()
  const before = totalValue(data.opportunities.filter(isOpen))
  data = store.saveOpportunity(data, { ...get(data, 'd1'), id: 'nuova', title: 'Seconda', value: 5000, stage: 'qualificato' }, null)
  const mine = data.opportunities.filter((item) => item.contactId === 'c1')
  assert.equal(mine.length, 2)
  assert.equal(totalValue(mine), 33000)
  assert.equal(totalValue(data.opportunities.filter(isOpen)), before + 5000)

  // Modificare non duplica; chiudere toglie dal valore aperto.
  data = store.saveOpportunity(data, { ...get(data, 'nuova'), value: 6000 }, null)
  assert.equal(totalValue(data.opportunities.filter(isOpen)), before + 6000)
  data = store.changeStage(data, 'nuova', 'vinto')
  assert.equal(get(data, 'nuova').probability, 100)
  assert.equal(totalValue(data.opportunities.filter(isOpen)), before)
})

test('la probabilità non cambia con la fase; vinto vale 100, perso 0 e riaprendo si riparte da 0', () => {
  type Progress = Pick<Opportunity, 'stage' | 'probability'>
  const item: Progress = { stage: 'qualificato', probability: 42 }
  assert.equal(withStage(item, 'contratto-da-preparare').probability, 42)
  assert.equal(withStage(item, 'vinto').probability, 100)
  assert.equal(withStage(item, 'perso').probability, 0)
  assert.equal(withStage(withStage(item, 'vinto'), 'nuovo').probability, 0)
})

test('la prossima attività si crea, si aggiorna e si elimina dalla trattativa', () => {
  let data = createDemoData()
  const next = () => nextActivity(data.activities.filter((item) => item.opportunityId === 'd2'))
  data = store.saveOpportunity(data, get(data, 'd2'), { title: 'Chiamare', date: dateFromToday(2) })
  const id = next()?.id
  data = store.saveOpportunity(data, get(data, 'd2'), { title: 'Scrivere', date: dateFromToday(3) })
  assert.equal(next()?.id, id)
  assert.equal(next()?.title, 'Scrivere')
  data = store.saveOpportunity(data, get(data, 'd2'), null)
  assert.equal(next(), undefined)
})

test('il punteggio somma i criteri, resta nei limiti e segue i dati', () => {
  let data = createDemoData()
  for (const contact of data.contacts) {
    const score = scoreContact(contact, data)
    assert.equal(score.max, 100)
    assert.equal(score.total, score.criteria.reduce((sum, item) => sum + item.points, 0))
    for (const item of score.criteria) {
      assert.ok(item.points >= 0 && item.points <= item.max)
      assert.equal(item.improve === null, item.points === item.max)
    }
  }
  const total = () => scoreContact(contactOf(data, 'c3'), data).total
  // 12 recenza + 15 valore + 5 fase + 5 provenienza
  assert.equal(total(), 37)
  data = store.saveOpportunity(data, { ...get(data, 'd3'), value: 25000 }, null)
  assert.equal(total(), 47)
  data = store.changeStage(data, 'd3', 'contratto-da-preparare')
  assert.equal(total(), 64)
  data = store.saveOpportunity(data, get(data, 'd3'), { title: 'Chiamare', date: dateFromToday(1) })
  assert.equal(total(), 79)
  assert.equal(scoreOpportunity(get(data, 'd3'), data)?.total, 79)
  data = store.changeStage(data, 'd3', 'perso')
  assert.equal(scoreOpportunity(get(data, 'd3'), data), null)
  assert.ok(total() < 79)
})

test("l'analisi ricava bisogni, obiezioni, fase e data dal testo", () => {
  const data = createDemoData()
  const { report, email } = analyzeCall(
    'Il cliente vuole integrare il magazzino con la contabilità. Il prezzo gli sembra troppo alto e chiede uno sconto. È molto interessato e vuole risentirci tra 10 giorni.',
    contactOf(data, 'c2'),
    get(data, 'd2'),
    dateFromToday(0),
    'Officine Valdarno',
  )
  assert.match(report.needs, /integrare il magazzino/)
  assert.doesNotMatch(report.needs, /risentirci/)
  assert.match(report.objections, /sconto/)
  assert.doesNotMatch(report.needs, /sconto/)
  assert.equal(report.interest, 'Alto')
  assert.equal(report.sentiment, 'Positivo')
  // Chi discute le condizioni ha già ricevuto il preventivo.
  assert.equal(report.suggestedStage, 'preventivo-inviato')
  assert.equal(report.followUpDate, dateFromToday(10))
  // Le obiezioni sono appunti interni.
  assert.doesNotMatch(email.body, /sconto|alto/)
})

test("l'analisi riconosce le negazioni e non fa retrocedere la fase", () => {
  const data = createDemoData()
  const run = (text: string, id = 'd1') =>
    analyzeCall(text, contactOf(data, 'c1'), get(data, id), dateFromToday(0), '').report

  const lost = run('Non sono più interessati, hanno scelto un altro fornitore.')
  assert.equal(lost.suggestedStage, 'perso')
  assert.equal(lost.interest, 'Basso')
  assert.equal(lost.sentiment, 'Negativo')

  assert.equal(run('Fissiamo un appuntamento in sede.').suggestedStage, 'preventivo-inviato')
  // Tra più indizi vale la fase più avanzata.
  assert.equal(run('Vuole una demo e chiede un preventivo.', 'd3').suggestedStage, 'preventivo-da-preparare')
  assert.equal(run('Accetta il preventivo e vuole procedere.').suggestedStage, 'contratto-da-preparare')
  assert.notEqual(run('Non ha firmato il contratto.').suggestedStage, 'vinto')
  assert.equal(run('Nessun dubbio sul progetto.').objections, '')

  const empty = run('Ok.')
  assert.equal(empty.needs, '')
  assert.equal(empty.sentiment, 'Neutro')
})

test('le date nel testo partono dal giorno della chiamata', () => {
  const data = createDemoData()
  // Un mercoledì nel futuro, così la data non viene riportata a oggi.
  let wednesday = dateFromToday(1)
  while (new Date(wednesday).getUTCDay() !== 3) wednesday = addDays(wednesday, 1)
  const date = (text: string) =>
    analyzeCall(text, contactOf(data, 'c1'), undefined, wednesday, '').report.followUpDate
  assert.equal(date('Ci sentiamo domani.'), addDays(wednesday, 1))
  assert.equal(date('Ci sentiamo dopodomani.'), addDays(wednesday, 2))
  assert.equal(date('Ci sentiamo venerdì.'), addDays(wednesday, 2))
  assert.equal(date('Ci sentiamo martedì della settimana prossima.'), addDays(wednesday, 6))
  assert.equal(date('Richiamare fra due settimane.'), addDays(wednesday, 14))
})

test("la chiamata salvata aggiorna l'ultimo contatto, mai all'indietro", () => {
  let data = createDemoData()
  const call = (date: string): Activity => ({ id: 'k', contactId: 'c4', opportunityId: 'd4', type: 'chiamata', title: 'Chiamata', date, status: 'completata' })
  data = store.saveActivity(data, call(dateFromToday(0)))
  assert.equal(contactOf(data, 'c4').lastContact, dateFromToday(0))
  data = store.saveActivity(data, call(dateFromToday(-50)))
  assert.equal(contactOf(data, 'c4').lastContact, dateFromToday(0))
  assert.equal(data.activities.filter((item) => item.id === 'k').length, 1)
})

test('le eliminazioni non lasciano riferimenti a trattative o contatti mancanti', () => {
  let data = createDemoData()
  data = store.saveDraft(data, { id: 'b', contactId: 'c1', opportunityId: 'd1', template: 'tempi', subject: 'S', body: 'B', updatedAt: '' })
  const without = store.deleteOpportunity(data, 'd1')
  assert.equal(without.drafts[0].opportunityId, null)
  assert.equal(without.activities.find((item) => item.id === 'a1')?.opportunityId, null)

  // Senza trattative né attività il contatto si elimina, con le sue bozze.
  data = store.saveContact(data, { ...contactOf(data, 'c1'), id: 'n' })
  data = store.saveDraft(data, { ...data.drafts[0], id: 'b2', contactId: 'n', opportunityId: null })
  const gone = store.deleteContact(data, 'n')
  assert.deepEqual(gone.drafts.map((item) => item.id), ['b'])
  assert.equal(gone.contacts.length, 12)
})

test("rinominare un'azienda vale ovunque, perché il nome sta in un posto solo", () => {
  let data = createDemoData()
  data = store.saveCompany(data, { ...data.companies[0], name: 'Nuovo nome' })
  assert.equal(companyName(data.companies, get(data, 'd1').companyId), 'Nuovo nome')
  assert.equal(companyName(data.companies, get(data, 'd2').companyId), 'Nordest Logistica')
})

test('suggerimenti solo per le trattative aperte', () => {
  const data = createDemoData()
  assert.equal(suggestNextActions(data).length, data.opportunities.filter(isOpen).length)
  assert.equal(suggestNextActions(data)[0].opportunity.id, 'd4')
})

test('il link mailto codifica accenti, simboli e a capo', () => {
  const link = mailtoLink('a+b@x.example', 'Perché & come?', 'Riga 1\nRiga 2 = 50%')
  assert.ok(link.startsWith('mailto:a%2Bb@x.example?subject='))
  const params = new URLSearchParams(link.slice(link.indexOf('?')))
  assert.equal(params.get('subject'), 'Perché & come?')
  assert.equal(params.get('body'), 'Riga 1\r\nRiga 2 = 50%')
  assert.ok(!link.includes('+'))
})

test("i dati v2 senza anagrafica si completano e i responsabili scritti a mano diventano commerciali", () => {
  const demo = asV2(createDemoData())
  const without = (item: object, ...keys: string[]) =>
    Object.fromEntries(Object.entries(item).filter(([key]) => !keys.includes(key)))
  const old = {
    ...without(demo, 'salespeople'),
    contacts: demo.contacts.map((contact) => without(contact, 'ownerId')),
    opportunities: demo.opportunities.map(
      (item) => ({
        ...without(item, 'ownerId', 'ownerInherited', 'closedOn'),
        owner: item.id === 'd1' ? ' luca bassi ' : item.id === 'd2' || item.id === 'd3' ? 'Nome Nuovo' : '',
      }),
    ),
  }
  const storage = fakeStorage({ [V2_KEY]: JSON.stringify(old) })
  const data = loadData(storage)
  assert.ok(data.contacts.every((contact) => contact.ownerId === null))
  assert.equal(get(data, 'd1').ownerId, 's2')
  const created = data.salespeople.filter((item) => item.name === 'Nome Nuovo')
  assert.equal(created.length, 1)
  assert.equal(get(data, 'd2').ownerId, created[0].id)
  assert.equal(get(data, 'd3').ownerId, created[0].id)
  assert.deepEqual([get(data, 'd4').ownerId, get(data, 'd4').ownerInherited], [null, true])
  assert.ok(!('owner' in get(data, 'd1')))
  // Salvati subito: il secondo avvio trova gli stessi commerciali.
  assert.deepEqual(loadData(storage), data)
})

test('cambiare commerciale aggiorna le trattative aperte ereditate e la timeline', () => {
  let data = createDemoData()
  const base = get(data, 'd1')
  data = store.saveOpportunity(data, { ...base, id: 'manuale', ownerInherited: false, ownerId: 's2' }, null)
  data = store.saveOpportunity(data, { ...base, id: 'chiusa', stage: 'vinto' }, null)
  data = store.saveContact(data, { ...contactOf(data, 'c1'), ownerId: 's3' })

  assert.equal(get(data, 'd1').ownerId, 's3')
  assert.equal(get(data, 'manuale').ownerId, 's2')
  assert.equal(get(data, 'chiusa').ownerId, 's1')
  const log = () => data.activities.filter((item) => item.type === 'assegnazione')
  assert.equal(log().length, 1)
  assert.deepEqual(log()[0].assignment, { from: 'Anna Conti', to: 'Marta Villa' })
  assert.equal(log()[0].contactId, 'c1')

  // Salvare senza cambiare commerciale non aggiunge voci.
  data = store.saveContact(data, { ...contactOf(data, 'c1'), phone: '1' })
  assert.equal(log().length, 1)
  data = store.saveContact(data, { ...contactOf(data, 'c1'), ownerId: null })
  assert.deepEqual(log()[1].assignment, { from: 'Marta Villa', to: 'Non assegnato' })
})

test('il responsabile della trattativa eredita dal contatto e si può cambiare', () => {
  let data = createDemoData()
  data = store.saveOpportunity(data, { ...get(data, 'd1'), id: 'n', contactId: 'c5', ownerId: null, ownerInherited: true }, null)
  assert.equal(get(data, 'n').ownerId, 's3')
  assert.ok(!data.activities.some((item) => item.type === 'assegnazione'))

  data = store.saveOpportunity(data, { ...get(data, 'n'), ownerId: 's1', ownerInherited: false }, null)
  const entry = data.activities.at(-1)
  assert.deepEqual([entry?.opportunityId, entry?.assignment], ['n', { from: 'Marta Villa', to: 'Anna Conti' }])
  assert.equal(contactOf(data, 'c5').ownerId, 's3')
})

test('gli indicatori dei commerciali sommano al totale', () => {
  let data = createDemoData()
  data = store.saveSalesperson(data, { ...data.salespeople[0], active: false })
  const all = metricsOf(data, noFilters)
  const parts = [...data.salespeople.map((item) => item.id), NO_OWNER].map((owner) => metricsOf(data, { ...noFilters, owner }))
  for (const key of ['created', 'open', 'openValue', 'weightedValue', 'won', 'wonValue', 'lost', 'lostValue'] as const) {
    assert.equal(parts.reduce((sum, part) => sum + part[key], 0), all[key], key)
  }
  assert.equal(parts.reduce((sum, part) => sum + part.contacts, 0), data.contacts.length)
  assert.equal(all.contacts, data.contacts.length - metricsOf(data, { ...noFilters, owner: NO_OWNER }).contacts)
  assert.equal(noFilters.owner, ALL_OWNERS)
})

test('una vendita senza responsabile prende il primo commerciale del contatto e poi lo conserva', () => {
  let data = createDemoData()
  data = store.saveContact(data, { ...contactOf(data, 'c8'), ownerId: null })
  // Togliere il commerciale al contatto non lascia la trattativa senza responsabile.
  assert.equal(get(data, 'd7').ownerId, 's1')
  data = {
    ...data,
    opportunities: data.opportunities.map((item) =>
      item.id === 'd7' ? { ...item, ownerId: null } : item,
    ),
  }
  data = store.saveContact(data, { ...contactOf(data, 'c8'), ownerId: 's2' })
  assert.equal(get(data, 'd7').ownerId, 's2')
  data = store.saveContact(data, { ...contactOf(data, 'c8'), ownerId: 's3' })
  assert.equal(get(data, 'd7').ownerId, 's2')
})

test('la data di chiusura si registra, si corregge e si azzera riaprendo', () => {
  const today = dateFromToday(0)
  let data = store.changeStage(createDemoData(), 'd1', 'vinto')
  assert.equal(get(data, 'd1').closedOn, today)
  data = store.saveOpportunity(data, { ...get(data, 'd1'), closedOn: '2026-03-10' }, null)
  assert.equal(get(data, 'd1').closedOn, '2026-03-10')
  data = store.changeStage(data, 'd1', 'contratto-da-preparare')
  assert.equal(get(data, 'd1').closedOn, null)
  data = store.changeStage(data, 'd1', 'perso')
  assert.equal(get(data, 'd1').closedOn, today)
})

test('le trattative già chiuse senza data prendono quella prevista, mai futura', () => {
  const demo = asV2(createDemoData())
  const old = {
    ...demo,
    opportunities: demo.opportunities.map((item) => ({
      ...item,
      closedOn: undefined,
      expectedClose: item.id === 'd8' ? dateFromToday(30) : item.expectedClose,
    })),
  }
  const storage = fakeStorage({ [V2_KEY]: JSON.stringify(old) })
  const data = loadData(storage)
  assert.equal(get(data, 'd7').closedOn, dateFromToday(-9))
  assert.equal(get(data, 'd8').closedOn, dateFromToday(0))
  assert.equal(get(data, 'd1').closedOn, null)
  assert.equal(JSON.parse(storage.getItem(DATA_KEY) ?? '').opportunities[7].closedOn, dateFromToday(0))
})

test('mese, trimestre e anno includono le date giuste', () => {
  const q4 = { kind: 'trimestre', key: '2025-T4' } as const
  assert.deepEqual(['2025-09-30', '2025-10-01', '2025-12-31', '2026-01-01'].map((date) => inPeriod(q4, date)), [false, true, true, false])
  assert.equal(inPeriod({ kind: 'mese', key: '2025-12' }, '2025-12-31'), true)
  assert.equal(inPeriod({ kind: 'anno', key: '2025' }, '2026-01-01'), false)
  assert.equal(inPeriod({ kind: 'sempre', key: '' }, null), false)
  assert.equal(periodLabel(q4), '4° trimestre 2025')
  assert.equal(periodLabel({ kind: 'mese', key: '2025-12' }), 'dicembre 2025')
  // Elenco continuo fino a oggi, anche senza chiusure in mezzo.
  const months = periodsSince('mese', ['2024-11-20'])
  assert.deepEqual(months[0], currentPeriod('mese'))
  assert.equal(months.at(-1)?.key, '2024-11')
  assert.ok(months.some((item) => item.key === '2025-02'))
  assert.deepEqual(periodsSince('anno', []), [currentPeriod('anno')])
})

test('la settimana va da lunedì a domenica, anche a cavallo di mesi e anni', () => {
  const week = (key: string) => ({ kind: 'settimana', key }) as const
  assert.deepEqual(periodRange(week('2026-12-28')), { from: '2026-12-28', to: '2027-01-03' })
  assert.deepEqual(['2026-12-27', '2026-12-28', '2027-01-03', '2027-01-04'].map((date) => inPeriod(week('2026-12-28'), date)), [false, true, true, false])
  assert.deepEqual(['2026-12-14', '2026-11-30', '2026-12-28'].map((key) => periodLabel(week(key))), ['14 - 20 dic 2026', '30 nov - 6 dic 2026', '28 dic 2026 - 3 gen 2027'])

  // Quella attuale parte di lunedì e contiene oggi; l'elenco è continuo.
  const current = currentPeriod('settimana')
  assert.equal(new Date(current.key).getUTCDay(), 1)
  assert.ok(inPeriod(current, dateFromToday(0)))
  const list = periodsSince('settimana', [dateFromToday(-20)])
  assert.deepEqual(list[0], current)
  assert.ok(list.every((item, index) => item.key === addDays(current.key, -7 * index)))
  assert.ok(inPeriod(list[list.length - 1], dateFromToday(-20)))
  assert.deepEqual(weeksUntil(current, 8).map((item) => item.key), [7, 6, 5, 4, 3, 2, 1, 0].map((n) => addDays(current.key, -7 * n)))
  assert.equal(weeksUntil(week('2025-03-03'), 8).length, 8)
})

test('il confronto usa il periodo precedente, o gli stessi giorni se è in corso', () => {
  const before = (kind: 'settimana' | 'mese' | 'trimestre' | 'anno' | 'intervallo' | 'sempre', key: string) => previousPeriod({ kind, key })?.key ?? null
  assert.equal(before('settimana', '2025-01-06'), '2024-12-30/2025-01-05')
  assert.equal(before('mese', '2025-03'), '2025-02-01/2025-02-28')
  assert.equal(before('trimestre', '2025-T1'), '2024-10-01/2024-12-31')
  assert.equal(before('anno', '2025'), '2024-01-01/2024-12-31')
  assert.equal(before('intervallo', '2025-01-11/2025-01-20'), '2025-01-01/2025-01-10')
  for (const key of ['/2025-01-20', '2025-01-20/']) assert.equal(before('intervallo', key), null)
  assert.equal(before('sempre', ''), null)

  const monday = currentPeriod('settimana').key
  assert.equal(before('settimana', monday), `${addDays(monday, -7)}/${dateFromToday(-7)}`)
})

// Dati minimi e con date fisse, per calcolare i risultati attesi a mano.
function smallData(): CrmData {
  const demo = createDemoData()
  const deal = (
    id: string,
    ownerId: string,
    value: number,
    stage: Opportunity['stage'],
    createdOn: string,
    closedOn: string | null,
    probability = 50,
  ): Opportunity => ({
    ...demo.opportunities[0], id, title: id, ownerId, ownerInherited: false, value, stage, probability, createdOn, closedOn,
    expectedClose: '2025-12-31', lossReason: stage === 'perso' ? 'Prezzo' : '', stageHistory: [],
  })
  return {
    ...demo,
    activities: [],
    opportunities: [
      deal('aperta1', 's1', 1000, 'contratto-da-preparare', '2025-01-10', null, 50),
      deal('aperta2', 's2', 4000, 'qualificato', '2025-05-10', null, 25),
      deal('vinta1', 's1', 2000, 'vinto', '2025-01-01', '2025-01-31'),
      deal('vinta2', 's1', 3000, 'vinto', '2025-03-01', '2025-04-10'),
      deal('persa1', 's2', 5000, 'perso', '2025-01-01', '2025-02-20'),
    ],
  }
}
const during = (kind: 'settimana' | 'mese' | 'trimestre' | 'anno' | 'intervallo', key: string) => ({ ...noFilters, period: { kind, key } })

test('le otto fasi di prima diventano sei senza perdere nulla', () => {
  const demo = createDemoData()
  const old = (id: string, title: string, probability: number, ...path: [string, number][]) => ({
    ...get(demo, 'd1'), id, title, probability, stage: path.at(-1)![0],
    closedOn: path.at(-1)![0] === 'vinto' ? dateFromToday(path.at(-1)![1]) : null,
    stageHistory: path.map(([stage, day]) => ({ stage, from: dateFromToday(day) })),
  })
  const opportunities = [
    old('m1', 'Nuovo', 5, ['nuovo-lead', -40]),
    old('m2', 'Qualificazione', 10, ['nuovo-lead', -40], ['qualificazione', -30]),
    old('m3', 'Contatto', 20, ['nuovo-lead', -40], ['primo-contatto', -30]),
    old('m4', 'Appuntamento', 30, ['qualificazione', -40], ['primo-contatto', -30], ['appuntamento', -3]),
    old('m5', 'Proposta', 50, ['nuovo-lead', -40], ['proposta-inviata', -30]),
    old('m6', 'Demo', 61, ['proposta-inviata', -40], ['demo-offerta', -30]),
    old('m7', 'Negoziazione', 75, ['proposta-inviata', -40], ['negoziazione', -30]),
    old('m8', 'Contratto', 90, ['negoziazione', -40], ['contratto', -30]),
    old('m9', 'Vinta', 100, ['negoziazione', -40], ['vinto', -30]),
    old('d10', 'Configuratore 3D', 45, ['proposta-inviata', -21], ['demo-offerta', -6]),
    old('d11', 'Portale ordini', 75, ['proposta-inviata', -19], ['negoziazione', -5]),
    // Stesso codice ma un'altra trattativa: vale la regola generale.
    old('d12', 'Configuratore 3D', 45, ['demo-offerta', -6]),
  ]
  const call = { summary: '', needs: '', objections: '', interest: 'Alto', sentiment: 'Positivo', outcome: '', suggestedStage: 'negoziazione', nextAction: '', followUpDate: '' }
  const activities = [{ ...demo.activities[0], id: 'ch', opportunityId: 'm7', call }]
  const text = JSON.stringify({ version: 3, ...demo, opportunities, activities })
  const storage = fakeStorage({ [V3_KEY]: text })
  const { data, repairs } = openData(storage)

  assert.deepEqual(repairs, [])
  assert.equal(storage.getItem(V3_KEY), text)
  assert.deepEqual(data.opportunities.map((item) => item.stage), [
    'nuovo', 'qualificato', 'qualificato', 'qualificato', 'preventivo-inviato', 'preventivo-inviato', 'preventivo-inviato',
    'contratto-inviato', 'vinto', 'preventivo-da-preparare', 'contratto-da-preparare', 'preventivo-inviato',
  ])
  // Cambia solo il nome della fase; lo storico ricorda quello di allora.
  data.opportunities.forEach((item, index) => {
    const before = opportunities[index]
    assert.deepEqual({ ...item, stage: 0, stageHistory: 0 }, { ...before, stage: 0, stageHistory: 0 })
    assert.deepEqual(item.stageHistory.map(({ stage, from, was }) => ({ stage: was ?? stage, from })), before.stageHistory)
    assert.equal(item.stageHistory.at(-1)?.stage, item.stage)
  })
  assert.equal(entryLabel(get(data, 'd10').stageHistory[1]), 'Demo/Offerta (ora Preventivo da preparare)')
  assert.equal(data.activities.at(-1)?.call?.suggestedStage, 'preventivo-inviato')
  assert.equal(daysInStage(get(data, 'm7')), 30)

  // Gli avanzamenti già registrati restano, anche dentro la stessa fase nuova.
  const advanced = advancedDeals(data, { ...noFilters, period: { kind: 'intervallo', key: `${dateFromToday(-7)}/${dateFromToday(0)}` } })
  assert.deepEqual(advanced.map((item) => item.id), ['m4', 'd10', 'd11'])

  // La seconda apertura non cambia nulla, e il percorso nuovo prosegue quello vecchio.
  const saved = storage.getItem(DATA_KEY)
  assert.deepEqual(openData(storage), { data, repairs: [] })
  assert.equal(storage.getItem(DATA_KEY), saved)
  const moved = get(store.changeStage(data, 'm7', 'contratto-da-preparare'), 'm7')
  assert.equal(moved.probability, 75)
  assert.deepEqual(moved.stageHistory.at(-1), { stage: 'contratto-da-preparare', from: dateFromToday(0) })

  // Anche i file salvati allora si leggono, con lo stesso risultato.
  const file = readBackup(JSON.stringify({ app: 'salesflow-ai', version: 3, data: JSON.parse(text) }))
  assert.ok(!('error' in file))
  assert.deepEqual(file.data, data)
})

test('avanzate: contano una volta, solo se aperte e più avanti di prima', () => {
  const [a, b, c, d, e] = smallData().opportunities
  const history = (...entries: [Opportunity['stage'], string][]) => entries.map(([stage, from]) => ({ stage, from }))
  const data: CrmData = {
    ...smallData(),
    opportunities: [
      // Due passi nella stessa settimana: una sola trattativa avanzata.
      { ...a, stageHistory: history(['nuovo', '2025-01-10'], ['qualificato', '2025-03-04'], ['contratto-da-preparare', '2025-03-06']) },
      // Avanti e poi indietro: alla fine non è avanzata.
      { ...b, stageHistory: history(['qualificato', '2025-01-10'], ['preventivo-inviato', '2025-03-04'], ['qualificato', '2025-03-07']) },
      // Vinta nella settimana: conta tra le vinte, non tra le avanzate.
      { ...c, closedOn: '2025-03-05', stageHistory: history(['nuovo', '2025-01-01'], ['vinto', '2025-03-05']) },
      // Vinta dopo: in quella settimana era ancora aperta ed è avanzata.
      { ...d, createdOn: '2025-03-03', stageHistory: history(['nuovo', '2025-03-03'], ['qualificato', '2025-03-09'], ['vinto', '2025-04-10']) },
      // Senza storico non si può dire.
      { ...e, stageHistory: [] },
    ],
  }
  const ids = (key: string, owner = ALL_OWNERS) => advancedDeals(data, { ...during('settimana', key), owner }).map((item) => item.id)
  assert.deepEqual(ids('2025-03-03').sort(), ['aperta1', 'vinta2'])
  assert.deepEqual(ids('2025-03-10'), [])
  assert.deepEqual(ids('2025-03-03', 's2'), [])
  assert.equal(reportMetrics(data, during('settimana', '2025-03-03')).won, 1)
})

test('il report per commerciale somma al totale e i motivi di perdita alle perse', () => {
  const data = createDemoData()
  for (const kind of ['settimana', 'mese', 'anno', 'sempre'] as const) {
    const filters = { ...noFilters, period: currentPeriod(kind) }
    const total = reportMetrics(data, filters)
    const people = [...data.salespeople.map((item) => item.id), NO_OWNER].map((owner) => reportMetrics(data, { ...filters, owner }))
    for (const key of ['created', 'advanced', 'won', 'wonValue', 'lost', 'lostValue', 'open', 'openValue'] as const) {
      assert.equal(people.reduce((sum, item) => sum + item[key], 0), total[key], key)
    }
    const reasons = lossesByReason(selectDeals(data, filters).lost)
    assert.equal(reasons.reduce((sum, item) => sum + item.count, 0), total.lost)
    assert.equal(reasons.reduce((sum, item) => sum + item.value, 0), total.lostValue)
  }
  const [lost] = data.opportunities.filter((item) => item.stage === 'perso')
  assert.deepEqual(
    lossesByReason([{ ...lost, value: 1, lossReason: 'Prezzo' }, { ...lost, value: 2, lossReason: ' prezzo ' }, { ...lost, value: 9, lossReason: '' }]),
    [{ reason: 'Prezzo', count: 2, value: 3 }, { reason: 'Motivo non indicato', count: 1, value: 9 }],
  )
})

test('gli indicatori corrispondono ai calcoli fatti a mano', () => {
  assert.deepEqual(metricsOf(smallData(), { ...noFilters, owner: 's1' }), {
    contacts: 4, created: 3, open: 1, openValue: 1000, weightedValue: 500, won: 2, wonValue: 5000,
    lost: 0, lostValue: 0, successRate: 100, averageValue: 2000, cycleDays: 35,
  })
  const q1 = metricsOf(smallData(), during('trimestre', '2025-T1'))
  assert.deepEqual(
    [q1.created, q1.open, q1.openValue, q1.won, q1.wonValue, q1.lost, q1.lostValue, q1.successRate, q1.cycleDays],
    // aperta2 è stata creata dopo il trimestre; cicli di 30 e 50 giorni
    [4, 1, 1000, 1, 2000, 1, 5000, 50, 40],
  )
})

test('i filtri per fase, stato e intervallo valgono per ogni indicatore', () => {
  const data = smallData()
  const open = metricsOf(data, { ...noFilters, status: 'aperte' })
  assert.deepEqual([open.created, open.open, open.won, open.lost, open.successRate], [2, 2, 0, 0, null])
  const won = metricsOf(data, { ...noFilters, status: 'vinte' })
  assert.deepEqual([won.open, won.won, won.lost, won.successRate], [0, 2, 0, null])
  const stage = metricsOf(data, { ...noFilters, stage: 'qualificato' })
  assert.deepEqual([stage.open, stage.openValue, stage.weightedValue], [1, 4000, 1000])
  const range = metricsOf(data, during('intervallo', '2025-01-31/2025-02-20'))
  assert.deepEqual([range.won, range.lost, range.created], [1, 1, 0])
  // Estremi invertiti o mancanti
  assert.equal(metricsOf(data, during('intervallo', '2025-02-20/2025-01-31')).won, 1)
  assert.equal(metricsOf(data, during('intervallo', '2025-02-01/')).won, 1)
  assert.equal(metricsOf(data, during('intervallo', '/')).won, 2)
})

test("due trattative dello stesso contatto con commerciali diversi", () => {
  let data = createDemoData()
  data = store.saveContact(data, { ...contactOf(data, 'c1'), id: 'nuovo', name: 'Nuovo', status: 'lead', ownerId: 's1' })
  const base = { ...get(data, 'd1'), contactId: 'nuovo', stageHistory: [], createdOn: dateFromToday(0), closedOn: null }
  data = store.saveOpportunity(data, { ...base, id: 'o1', value: 1000, ownerInherited: true }, null)
  data = store.saveOpportunity(data, { ...base, id: 'o2', value: 2000, ownerInherited: false, ownerId: 's3' }, null)
  assert.deepEqual([get(data, 'o1').ownerId, get(data, 'o2').ownerId], ['s1', 's3'])
  data = store.changeStage(data, 'o1', 'vinto')
  data = store.changeStage(data, 'o2', 'perso', { lossReason: 'Prezzo troppo alto' })
  assert.equal(contactOf(data, 'nuovo').status, 'lead')
  assert.equal(get(data, 'o2').lossReason, 'Prezzo troppo alto')
  // Riaprendola il motivo non vale più.
  data = store.changeStage(data, 'o2', 'contratto-da-preparare')
  assert.deepEqual([get(data, 'o2').lossReason, get(data, 'o2').closedOn], ['', null])
})

test('una trattativa senza un contatto esistente non si salva e quelle orfane si recuperano', () => {
  const data = createDemoData()
  assert.equal(store.saveOpportunity(data, { ...get(data, 'd1'), id: 'x', contactId: 'manca' }, null), data)

  const broken = { ...data, contacts: data.contacts.filter((item) => item.id !== 'c1') }
  const storage = fakeStorage({ [V2_KEY]: JSON.stringify(asV2(broken)) })
  const fixed = loadData(storage)
  assert.equal(fixed.opportunities.length, data.opportunities.length)
  for (const item of fixed.opportunities) {
    assert.ok(fixed.contacts.some((contact) => contact.id === item.contactId))
    assert.ok(fixed.salespeople.some((owner) => owner.id === item.ownerId))
  }
  assert.equal(companyName(fixed.companies, contactOf(fixed, 'c1').companyId), 'Officine Valdarno')
})

test('lo storico registra le fasi e corregge i ripensamenti dello stesso giorno', () => {
  const today = dateFromToday(0)
  let data = createDemoData()
  const path = () => get(data, 'd3').stageHistory.map((entry) => entry.stage)
  data = store.changeStage(data, 'd3', 'preventivo-da-preparare')
  assert.deepEqual(path(), ['nuovo', 'qualificato', 'preventivo-da-preparare'])
  assert.equal(get(data, 'd3').stageHistory.at(-1)?.from, today)
  data = store.changeStage(data, 'd3', 'contratto-da-preparare')
  assert.deepEqual(path(), ['nuovo', 'qualificato', 'contratto-da-preparare'])
  data = store.changeStage(data, 'd3', 'qualificato')
  assert.deepEqual(get(data, 'd3').stageHistory, get(createDemoData(), 'd3').stageHistory)

  // Correggere la creazione o la chiusura aggiorna il percorso.
  data = store.saveOpportunity(data, { ...get(data, 'd3'), createdOn: dateFromToday(-50) }, null)
  assert.equal(get(data, 'd3').stageHistory[0].from, dateFromToday(-50))
  data = store.changeStage(data, 'd3', 'vinto', { closedOn: dateFromToday(-2) })
  assert.equal(get(data, 'd3').stageHistory.at(-1)?.from, dateFromToday(-2))
})

test('giorni medi per fase: passaggi conclusi e fase attuale', () => {
  const history = (...entries: [Opportunity['stage'], number][]) =>
    entries.map(([stage, day]) => ({ stage, from: dateFromToday(day) }))
  const [a, b] = createDemoData().opportunities
  const report = stageReport([
    { ...a, stage: 'vinto', value: 1, stageHistory: history(['qualificato', -30], ['vinto', -20]) },
    { ...b, stage: 'qualificato', value: 500, stageHistory: history(['nuovo', -26], ['qualificato', -20]) },
  ])
  const row = (id: string) => report.find((item) => item.id === id)
  // 10 giorni conclusi e 20 in corso
  assert.deepEqual([row('qualificato')?.averageDays, row('qualificato')?.count, row('qualificato')?.value], [15, 1, 500])
  assert.equal(row('nuovo')?.averageDays, 6)
  assert.equal(row('contratto-inviato')?.averageDays, null)
  assert.ok(!report.some((item) => item.id === 'vinto' || item.id === 'perso'))
})

test('le trattative ferme rispettano la soglia e un nuovo movimento le toglie', () => {
  let data = createDemoData()
  const find = (inactivityDays: number, stageDays = 30) =>
    bottlenecks(data, data.opportunities.filter(isOpen), { inactivityDays, stageDays })
  const ids = (rows: { deal: Opportunity }[]) => rows.map((row) => row.deal.id)
  assert.deepEqual(ids(find(14).inactive), ['d4', 'd15', 'd2', 'd6'])
  assert.deepEqual(ids(find(18).inactive), ['d4', 'd15'])
  assert.deepEqual(ids(find(17).inactive), ['d4', 'd15', 'd2', 'd6'])
  assert.deepEqual(ids(find(14).longInStage), ['d4', 'd15', 'd6'])
  assert.deepEqual(ids(find(14).late), ['d15', 'd4'])
  assert.deepEqual(find(14).owners.map((item) => [item.ownerId, item.count, item.oldest.deal.id]), [['s2', 3, 'd4'], ['s1', 1, 'd2']])

  // Completare oggi un'attività prevista da tempo conta come movimento di oggi.
  data = store.saveActivity(data, { id: 'z', contactId: 'c4', opportunityId: 'd4', type: 'attivita', title: 'T', date: dateFromToday(-40), status: 'pianificata' })
  assert.equal(idleDays(data, get(data, 'd4')), 34)
  data = store.saveActivity(data, { ...data.activities.at(-1) as Activity, status: 'completata' })
  assert.equal(idleDays(data, get(data, 'd4')), 0)
  assert.deepEqual(ids(find(14).inactive), ['d15', 'd2', 'd6'])
  assert.ok(ids(find(14).longInStage).includes('d4'))
})

test('Oggi: ogni trattativa aperta compare una volta sola, con tutti i motivi', () => {
  const data = createDemoData()
  const view = todayView(data, ALL_OWNERS, defaultThresholds)
  const group = (name: string) => view.attention.filter((item) => item.group === name).map((item) => item.deal.id)
  assert.deepEqual(group('sbloccare'), ['d15', 'd4', 'd2', 'd6'])
  assert.deepEqual(group('chiusura'), ['d17', 'd11', 'd1'])
  assert.deepEqual(group('pianificare'), ['d3', 'd14'])
  assert.deepEqual(view.others.map((item) => item.id), ['d10', 'd5'])
  const all = [...view.attention.map((item) => item.deal.id), ...view.others.map((item) => item.id)]
  assert.deepEqual(all.sort(), data.opportunities.filter(isOpen).map((item) => item.id).sort())

  // Nessuna segnalazione già esistente va persa.
  const known = bottlenecks(data, data.opportunities.filter(isOpen), defaultThresholds)
  for (const { deal } of [...known.inactive, ...known.longInStage, ...known.late]) assert.ok(group('sbloccare').includes(deal.id))
  const d4 = view.attention.find((item) => item.deal.id === 'd4')
  assert.equal(d4?.reasons.length, 4)
  assert.match(d4?.reasons.join(' ') ?? '', /superata.*34 giorni.*52 giorni.*Nessuna attività/)
  assert.deepEqual(view.toCall.map((item) => item.id), ['c6', 'c4', 'c11'])
})

test('Oggi: attività divise per giorno, per commerciale e aggiornate quando si completano', () => {
  let data = createDemoData()
  const ids = (items: { id: string }[]) => items.map((item) => item.id)
  const at = (id: string, day: number): Activity => ({ id, contactId: 'c6', opportunityId: null, type: 'attivita', title: id, date: dateFromToday(day), status: 'pianificata' })
  for (const item of [at('oggi', 0), at('settimo', 7), at('ottavo', 8)]) data = store.saveActivity(data, item)
  let view = todayView(data, ALL_OWNERS, defaultThresholds)
  assert.deepEqual([ids(view.dueToday), ids(view.overdue), ids(view.upcoming), ids(view.later)], [['oggi'], ['a5'], ['a2', 'a3', 'a1', 'a4', 'settimo'], ['ottavo']])

  // L'attività è del responsabile della trattativa, anche se il contatto è di un altro.
  assert.deepEqual(ids(todayView(data, 's2', defaultThresholds).overdue), ['a5'])
  assert.deepEqual(ids(todayView(data, 's1', defaultThresholds).overdue), [])
  assert.deepEqual(ids(todayView(data, NO_OWNER, defaultThresholds).dueToday), ['oggi'])

  const late = view.overdue[0]
  data = store.saveActivity(data, { ...late, status: 'completata' })
  view = todayView(data, ALL_OWNERS, defaultThresholds)
  assert.deepEqual(ids(view.overdue), [])
  // Senza altre attività la trattativa passa tra quelle da pianificare.
  assert.equal(view.attention.find((item) => item.deal.id === 'd10')?.group, 'pianificare')
  data = store.saveActivity(data, { ...late, status: 'pianificata' })
  assert.deepEqual(ids(todayView(data, ALL_OWNERS, defaultThresholds).overdue), ['a5'])
  assert.equal(data.activities.find((item) => item.id === 'a5')?.completedOn, undefined)
})

test("l'andamento delle vendite somma al valore vinto", () => {
  const data = smallData()
  for (const filters of [noFilters, during('anno', '2025'), during('trimestre', '2025-T1'), during('mese', '2025-01')]) {
    const { won } = selectDeals(data, filters)
    const trend = salesTrend(won, filters.period)
    assert.equal(trend.reduce((sum, item) => sum + item.value, 0), totalValue(won))
  }
  const year = during('anno', '2025')
  assert.equal(salesTrend(selectDeals(data, year).won, year.period).length, 12)
  const month = during('mese', '2025-01')
  assert.equal(salesTrend(selectDeals(data, month).won, month.period).length, 31)
})

test('i dati dimostrativi vecchi si completano senza toccare le modifiche', () => {
  const { contacts, opportunities, salespeople } = asV2(createDemoData())
  const old = {
    salespeople,
    contacts: contacts.slice(0, 8).map((item) => ({ ...item, ownerId: null, phone: item.id === 'c2' ? '123' : '' })),
    // d3 eliminata, d1 con altro valore, d2 spostata di fase
    opportunities: opportunities.slice(0, 8).filter((item) => item.id !== 'd3').map(({ id, title, contactId, company, value, stage, probability, expectedClose, closedOn }) => ({
      id, title, contactId, company, product: '', notes: '', probability, expectedClose, closedOn,
      value: id === 'd1' ? 99 : value, stage: id === 'd2' ? 'contratto-inviato' : stage, ownerId: null, ownerInherited: true,
    })),
    activities: [],
    drafts: [],
  }
  const raw = JSON.stringify(old)
  const storage = fakeStorage({ [V2_KEY]: raw })
  const data = loadData(storage)
  assert.equal(storage.getItem(V2_KEY), raw)
  assert.equal(contactOf(data, 'c2').phone, '123')
  assert.equal(contactOf(data, 'c6').ownerId, null)
  assert.equal(get(data, 'd1').value, 99)
  assert.equal(get(data, 'd2').stage, 'contratto-inviato')
  assert.deepEqual(get(data, 'd2').stageHistory, [])
  assert.equal(get(data, 'd3'), undefined)
  assert.equal(data.opportunities.length, 22)
  assert.equal(data.companies.length, 12)
  assert.ok([...data.contacts, ...data.opportunities].every((item) => companyName(data.companies, item.companyId)))
  assert.ok(data.opportunities.every((item) => item.ownerId !== null))
  assert.deepEqual(loadData(storage), data)

  // Dati non dimostrativi: nessuna aggiunta.
  const own = { ...old, contacts: old.contacts.map((item) => ({ ...item, name: `Altro ${item.name}` })) }
  const other = loadData(fakeStorage({ [V2_KEY]: JSON.stringify(own) }))
  assert.deepEqual([other.contacts.length, other.opportunities.length], [8, 7])
  assert.equal(get(other, 'd1').createdOn, null)
})

/** Passa i dati in ogni calcolo e testo che le pagine mostrano. */
function useEverywhere(data: CrmData) {
  for (const contact of data.contacts) {
    scoreContact(contact, data)
    for (const text of [contact.name, contact.email]) text.toLowerCase()
    formatDate(contact.lastContact)
  }
  for (const item of data.opportunities) {
    scoreOpportunity(item, data)
    for (const date of [item.expectedClose, item.closedOn, item.createdOn]) formatDate(date ?? '')
    const contact = contactOf(data, item.contactId)
    for (const { id } of emailTypes) writeEmail(id, item, contact, companyName(data.companies, item.companyId))
  }
  for (const item of data.activities) formatDate(activityDay(item))
  suggestNextActions(data)
  const deals = selectDeals(data, noFilters)
  bottlenecks(data, deals.open, defaultThresholds)
  stageReport(deals.all)
  const numbers = Object.values(metricsOf(data, noFilters))
  assert.ok(numbers.every((value) => value === null || Number.isFinite(value)))
}

test('dati rovinati: la lettura li rende utilizzabili, li segnala e conserva l\'originale', () => {
  const data = createDemoData()
  const raw = JSON.parse(JSON.stringify({ version: 4, ...data }))
  delete raw.contacts[0].email
  delete raw.contacts[0].lastContact
  raw.contacts[1].phone = 333
  delete raw.contacts[2].name
  raw.opportunities[0].value = 'abc'
  raw.opportunities[0].expectedClose = '31/12/2026'
  raw.opportunities[1].value = '16500'
  raw.opportunities[2].stage = 'inventata'
  raw.opportunities[3].probability = 400
  raw.opportunities[4].stageHistory = [null, { stage: 'nuovo', from: 'ieri' }]
  raw.opportunities[5].id = raw.opportunities[6].id
  raw.activities[0].date = null
  raw.activities[1].opportunityId = 'manca'
  raw.activities.push(null, { id: 'orfana', contactId: 'manca', type: 'attivita', title: 'Orfana', date: '2026-12-01', status: 'completata' })
  raw.drafts = [{ id: 'b', contactId: 'c1', subject: 'Prova', body: 'Testo', updatedAt: 'boh' }]
  const text = JSON.stringify(raw)
  const storage = fakeStorage({ [DATA_KEY]: text })

  const opened = openData(storage)
  useEverywhere(opened.data)
  assert.equal(opened.data.opportunities.length, 23)
  assert.equal(new Set(opened.data.opportunities.map((item) => item.id)).size, 23)
  assert.equal(opened.data.contacts.length, 13)
  assert.equal(opened.data.contacts[1].phone, '333')
  assert.equal(get(opened.data, 'd2').value, 16500)
  // Una data persa resta da completare: non diventa oggi e non risulta scaduta.
  assert.equal(opened.data.contacts[0].lastContact, '')
  assert.deepEqual([get(opened.data, 'd1').expectedClose, isLate(get(opened.data, 'd1'))], ['', false])
  for (const expected of ['valore', 'chiusura prevista', 'fase', 'probabilità', 'illeggibili', 'Orfana']) {
    assert.ok(opened.repairs.some((problem) => problem.includes(expected)), expected)
  }
  assert.equal(storage.getItem(BEFORE_REPAIR_KEY), text)
  // La riapertura non segnala di nuovo e non cambia altro.
  assert.deepEqual(openData(storage), { data: opened.data, repairs: [] })
})

test('i dati integri non vengono toccati né segnalati', () => {
  const text = JSON.stringify({ version: 4, ...createDemoData() })
  const storage = fakeStorage({ [DATA_KEY]: text })
  assert.deepEqual(openData(storage).repairs, [])
  assert.equal(storage.getItem(DATA_KEY), text)
  assert.equal(storage.getItem(BEFORE_REPAIR_KEY), null)
})

test('se la copia non riesce, la riparazione non sostituisce l\'originale', () => {
  const raw = JSON.parse(JSON.stringify(createDemoData()))
  raw.opportunities[0].value = null
  const text = JSON.stringify(raw)
  const storage = fakeStorage({ [DATA_KEY]: text })
  const full = { ...storage, setItem: () => { throw new Error('pieno') } }
  assert.ok(openData(full).repairs.some((problem) => problem.includes('spazio')))
  assert.equal(storage.getItem(DATA_KEY), text)
})

test('esportare e importare restituisce dati identici; i file sbagliati si rifiutano', () => {
  const data = store.saveDraft(createDemoData(), {
    id: 'b', contactId: 'c1', opportunityId: 'd1', template: 'tempi', subject: 'Perché "no"?', body: 'Riga\nàèì €', updatedAt: new Date().toISOString(),
  })
  assert.deepEqual(readBackup(writeBackup(data)), { data, repairs: [] })
  // Anche i dati copiati dalla schermata di errore si possono importare.
  assert.deepEqual(readBackup(JSON.stringify(data)), { data, repairs: [] })
  for (const wrong of ['', '{rotto', 'null', '[]', '42', '{"a":1}', '{"app":"salesflow-ai","version":99,"data":{}}']) {
    assert.ok('error' in readBackup(wrong), wrong)
  }
})

test('più salvataggi di seguito si sommano', () => {
  const session = openSession(fakeStorage())
  const contact = session.current().contacts[0]
  session.update((data) => store.saveContact(data, { ...contact, role: 'Nuovo ruolo' }))
  session.update((data) => store.changeStage(data, 'd1', 'contratto-inviato'))
  assert.equal(session.current().contacts[0].role, 'Nuovo ruolo')
  assert.equal(get(session.current(), 'd1').stage, 'contratto-inviato')
})

test('due schede aperte non si cancellano le modifiche', () => {
  const storage = fakeStorage()
  const [a, b] = [openSession(storage), openSession(storage)]
  a.update((data) => store.changeStage(data, 'd1', 'contratto-inviato'))
  b.update((data) => store.deleteOpportunity(data, 'd2'))
  assert.equal(a.sync(), true)
  for (const data of [a.current(), b.current(), loadData(storage)]) {
    assert.equal(get(data, 'd1').stage, 'contratto-inviato')
    assert.equal(get(data, 'd2'), undefined)
  }
  assert.equal(a.sync(), false)
  // Un salvataggio illeggibile di un'altra scheda non sostituisce i dati buoni.
  storage.setItem(DATA_KEY, '{rotto')
  assert.equal(a.sync(), false)
  a.update((data) => store.deleteOpportunity(data, 'd3'))
  assert.equal(loadData(storage).opportunities.length, 21)
})

test('se il salvataggio fallisce le modifiche restano aperte e si ritentano', () => {
  const storage = fakeStorage()
  let full = false
  const session = openSession({
    getItem: storage.getItem,
    setItem: (key, value) => {
      if (full) throw new Error('pieno')
      storage.setItem(key, value)
    },
  })
  full = true
  assert.equal(session.update((data) => store.deleteOpportunity(data, 'd1')), false)
  full = false
  assert.equal(session.update((data) => store.deleteOpportunity(data, 'd2')), true)
  assert.equal(loadData(storage).opportunities.length, 21)
})

/** Gli stessi dati come li salvava la versione 2, con l'azienda scritta a mano. */
function asV2({ companies, ...data }: CrmData) {
  const toText = <T extends { companyId: string | null }>({ companyId, ...item }: T) => ({
    ...item,
    company: companyName(companies, companyId),
  })
  return {
    ...data,
    contacts: data.contacts.map(toText).map(({ linkedin, archivedOn, ...item }) => {
      assert.ok(linkedin === '' && archivedOn === null)
      return item
    }),
    opportunities: data.opportunities.map(toText),
  }
}

test('la migrazione alla v3 crea le aziende senza cambiare altro e conserva la v2', () => {
  const demo = createDemoData()
  const text = JSON.stringify(asV2(demo))
  const storage = fakeStorage({ [V2_KEY]: text })
  const { data, repairs } = openData(storage)

  assert.deepEqual(repairs, [])
  assert.equal(storage.getItem(V2_KEY), text)
  assert.equal(data.companies.length, 12)
  assert.deepEqual(metricsOf(data, noFilters), metricsOf(demo, noFilters))
  assert.deepEqual(asV2(data), asV2(demo))
  // I dati dimostrativi ricevono anche settore, sede e responsabile.
  assert.deepEqual(data.companies, demo.companies)
  // La seconda apertura legge la v3 e non la riscrive.
  const saved = storage.getItem(DATA_KEY)
  assert.deepEqual(openData(storage), { data, repairs: [] })
  assert.equal(storage.getItem(DATA_KEY), saved)
})

test('nella migrazione i nomi uguali si uniscono, quelli simili si segnalano', () => {
  const raw = asV2(createDemoData())
  raw.contacts[1].company = '  officine   VALDARNO '
  raw.contacts[2].company = 'Officine Valdarno S.r.l.'
  raw.contacts[3].company = ''
  raw.opportunities[0].company = 'Altra ditta'
  const data = loadData(fakeStorage({ [V2_KEY]: JSON.stringify(raw) }))
  const [a, b, c, d] = data.contacts
  assert.equal(a.companyId, b.companyId)
  assert.notEqual(a.companyId, c.companyId)
  assert.equal(d.companyId, null)
  assert.equal(companyName(data.companies, get(data, 'd1').companyId), 'Altra ditta')
  assert.deepEqual(
    similarCompanies(data.companies, 'Officine Valdarno', a.companyId ?? '').map((item) => item.id),
    [c.companyId],
  )
  assert.equal(similarCompanies(data.companies, 'Officine', undefined).length, 0)
})

test('i file esportati prima della v3 si importano con le aziende', () => {
  const file = JSON.stringify({ app: 'salesflow-ai', version: 2, data: asV2(createDemoData()) })
  assert.deepEqual(readBackup(file), { data: createDemoData(), repairs: [] })
})

test("un'azienda persa viene ricreata e tiene insieme contatti e trattative", () => {
  const data = createDemoData()
  const raw = { version: 4, ...data, companies: data.companies.slice(1) }
  const opened = openData(fakeStorage({ [DATA_KEY]: JSON.stringify(raw) }))
  const found = companyData(opened.data, 'az-c1')
  assert.deepEqual([found.contacts.length, found.opportunities.length], [1, 1])
  assert.ok(opened.repairs.some((problem) => problem.includes('azienda mancante')))
  useEverywhere(opened.data)
})

test("il nome scritto nel contatto collega l'azienda esistente o ne crea una", () => {
  let data = createDemoData()
  const base = { ...contactOf(data, 'c6'), ownerId: 's2' }
  data = store.saveContact(data, { ...base, id: 'n1' }, ' officine valdarno ')
  assert.equal(contactOf(data, 'n1').companyId, 'az-c1')
  assert.equal(data.companies.length, 12)
  data = store.saveContact(data, { ...base, id: 'n2' }, 'Nuova Srl')
  const created = data.companies.at(-1)
  assert.deepEqual([data.companies.length, created?.name, created?.ownerId], [13, 'Nuova Srl', 's2'])
  data = store.saveContact(data, { ...base, id: 'n3' }, '')
  assert.equal(contactOf(data, 'n3').companyId, null)
  assert.deepEqual(sameEmail(data.contacts, 'PAOLO@grecoimpianti.example', 'n3').map((item) => item.id), ['c6', 'n1', 'n2'])
})

test("se un contatto cambia azienda le trattative restano a quella di allora", () => {
  let data = createDemoData()
  data = store.saveContact(data, contactOf(data, 'c1'), 'Hotel Belvedere')
  assert.equal(contactOf(data, 'c1').companyId, 'az-c7')
  assert.equal(get(data, 'd1').companyId, 'az-c1')
  // Lo storico è uno solo: le attività della trattativa restano alla prima.
  const before = companyData(data, 'az-c1')
  assert.deepEqual([before.contacts.length, before.opportunities.length], [0, 1])
  assert.ok(before.activities.every((item) => item.opportunityId === 'd1') && before.activities.length === 2)
  assert.ok(companyData(data, 'az-c7').activities.every((item) => item.opportunityId !== 'd1'))
})

test('unire due aziende sposta tutto e completa solo i campi vuoti', () => {
  let data = createDemoData()
  data = store.saveCompany(data, { ...data.companies[0], id: 'doppia', name: 'Officine Valdarno srl', industry: 'Altro', website: 'www.valdarno.example' })
  data = store.saveContact(data, { ...contactOf(data, 'c1'), id: 'n' }, 'Officine Valdarno srl')
  const total = metricsOf(data, noFilters)
  data = store.mergeCompanies(data, 'doppia', 'az-c1')
  const merged = data.companies.find((item) => item.id === 'az-c1')
  assert.deepEqual([merged?.industry, merged?.website], ['Meccanica', 'www.valdarno.example'])
  assert.equal(data.companies.length, 12)
  assert.equal(companyData(data, 'az-c1').contacts.length, 2)
  assert.deepEqual(metricsOf(data, noFilters), total)
  assert.equal(store.mergeCompanies(data, 'az-c1', 'az-c1'), data)
})

test('archiviare conserva le vendite; chi ha uno storico non si elimina', () => {
  let data = createDemoData()
  const { wonValue } = metricsOf(data, noFilters)
  // Riva ha vendite vinte, una trattativa aperta: prima va conclusa.
  assert.equal(store.deleteContact(data, 'c10'), data)
  assert.equal(store.archiveContact(data, 'c10', true), data)
  data = store.changeStage(data, 'd14', 'perso', { lossReason: 'Prova' })
  data = store.archiveContact(data, 'c10', true)
  assert.equal(contactOf(data, 'c10').archivedOn, dateFromToday(0))
  assert.equal(metricsOf(data, noFilters).wonValue, wonValue)
  assert.equal(metricsOf(data, noFilters).contacts, 10)

  // L'azienda si archivia solo senza contatti attivi, e non si elimina se usata.
  assert.equal(store.archiveCompany(data, 'az-c9', true), data)
  data = store.archiveCompany(data, 'az-c10', true)
  const isArchived = () => data.companies.find((item) => item.id === 'az-c10')?.archivedOn !== null
  assert.ok(isArchived())
  assert.equal(store.deleteCompany(data, 'az-c10'), data)

  // Riaprire una trattativa riporta entrambi tra gli attivi.
  data = store.changeStage(data, 'd14', 'contratto-da-preparare')
  assert.equal(contactOf(data, 'c10').archivedOn, null)
  assert.ok(!isArchived())
})

test('i link si aprono solo su indirizzi web, e LinkedIn solo sul suo dominio', () => {
  assert.equal(webUrl('www.azienda.it'), 'https://www.azienda.it/')
  assert.equal(linkedinUrl('linkedin.com/in/prova'), 'https://linkedin.com/in/prova')
  assert.equal(linkedinUrl('https://it.linkedin.com/company/prova'), 'https://it.linkedin.com/company/prova')
  for (const wrong of ['', 'javascript:alert(1)', 'data:text/html,x', 'prova', 'file:///c:/x']) {
    assert.equal(webUrl(wrong), null, wrong)
  }
  for (const wrong of ['https://linkedin.com.falso.it', 'https://falsolinkedin.com', 'www.azienda.it']) {
    assert.equal(linkedinUrl(wrong), null, wrong)
  }
})

test("prima di unire si vede cosa si sposta e cosa si perde", () => {
  const data = createDemoData()
  const [officine, nordest] = data.companies
  assert.deepEqual(mergePreview(data, nordest, officine), {
    contacts: 1,
    opportunities: 3,
    appointments: 0,
    discarded: ['name', 'industry', 'location'],
  })
  // I campi vuoti dell'azienda che resta si completano: lì non si perde nulla.
  const empty = { ...officine, industry: '', location: '', ownerId: null }
  assert.deepEqual(mergePreview(data, nordest, empty).discarded, ['name'])
})

test("l'unione si annulla e torna tutto identico, anche dopo un riavvio", () => {
  const storage = fakeStorage()
  const session = openSession(storage)
  assert.equal(session.lastMerge(), null)
  assert.equal(session.undoMerge(), false)
  const before = session.current()

  assert.equal(session.mergeCompanies('az-c2', 'az-c1'), true)
  assert.equal(session.current().companies.length, 11)

  // Un'unione impossibile non tocca la copia di quella riuscita.
  const copy = storage.getItem(BEFORE_MERGE_KEY)
  assert.equal(session.mergeCompanies('az-c2', 'az-c1'), false)
  assert.equal(storage.getItem(BEFORE_MERGE_KEY), copy)

  const reopened = openSession(storage)
  const merge = reopened.lastMerge()
  assert.deepEqual([merge?.from, merge?.into], ['Nordest Logistica', 'Officine Valdarno'])
  assert.equal(reopened.undoMerge(), true)
  assert.deepEqual(reopened.current(), before)
  assert.deepEqual(loadData(storage), before)
  assert.equal(reopened.lastMerge(), null)
})

test("dopo due unioni si annulla solo l'ultima", () => {
  const session = openSession(fakeStorage())
  session.mergeCompanies('az-c2', 'az-c1')
  const afterFirst = session.current()
  session.mergeCompanies('az-c3', 'az-c1')
  assert.equal(session.undoMerge(), true)
  assert.deepEqual(session.current(), afterFirst)
  assert.equal(session.lastMerge(), null)
})

test("senza spazio per la copia l'unione non parte", () => {
  const storage = fakeStorage()
  const session = openSession({
    ...storage,
    setItem(key: string, value: string) {
      if (key === BEFORE_MERGE_KEY) throw new Error('spazio esaurito')
      storage.setItem(key, value)
    },
  })
  const before = session.current()
  const saved = storage.getItem(DATA_KEY)
  assert.equal(session.mergeCompanies('az-c2', 'az-c1'), false)
  assert.equal(session.current(), before)
  assert.equal(storage.getItem(DATA_KEY), saved)
})

test("se il ripristino non si salva, la copia dell'unione resta", () => {
  const storage = fakeStorage()
  let full = false
  const session = openSession({
    ...storage,
    setItem(key: string, value: string) {
      if (full) throw new Error('spazio esaurito')
      storage.setItem(key, value)
    },
  })
  session.mergeCompanies('az-c2', 'az-c1')
  full = true
  assert.equal(session.undoMerge(), false)
  assert.equal(session.current().companies.length, 11)
  full = false
  const reopened = openSession(storage)
  assert.equal(reopened.lastMerge()?.from, 'Nordest Logistica')
  assert.equal(reopened.undoMerge(), true)

  // Una copia rovinata non si propone e non cambia i dati.
  storage.setItem(BEFORE_MERGE_KEY, '{rotto')
  assert.equal(reopened.lastMerge(), null)
  assert.equal(reopened.undoMerge(), false)
  assert.equal(reopened.current().companies.length, 12)
})

const meeting = (changes: Partial<Appointment> = {}): Appointment => ({
  id: 'ap1', title: 'Presentazione', date: dateFromToday(2), time: '10:30', minutes: 60, contactId: 'c3', companyId: 'az-c3', opportunityId: 'd3', ownerId: 's2', place: 'In sede', notes: 'Portare il listino', status: 'programmato', createdOn: dateFromToday(0), ...changes,
})

test('gli appuntamenti si salvano, si rileggono e si esportano identici; i dati di prima partono vuoti', () => {
  const storage = fakeStorage()
  const session = openSession(storage)
  session.update((data) => store.saveAppointment(data, meeting()))
  assert.deepEqual(openData(storage), { data: session.current(), repairs: [] })
  assert.deepEqual(readBackup(writeBackup(session.current())), { data: session.current(), repairs: [] })

  // Dati e file salvati prima degli appuntamenti: nessuna segnalazione, resto identico.
  const { appointments, ...before } = createDemoData()
  assert.deepEqual(appointments, [])
  const old = readBackup(JSON.stringify({ app: 'salesflow-ai', version: 3, data: before }))
  assert.deepEqual(old, { data: { ...before, appointments: [] }, repairs: [] })
})

test('un appuntamento non cambia la fase; svolto aggiorna l\'ultimo contatto, mai all\'indietro', () => {
  const start = createDemoData()
  const stage = get(start, 'd3').stage
  const last = contactOf(start, 'c3').lastContact
  let data = store.saveAppointment(start, meeting())
  assert.equal(contactOf(data, 'c3').lastContact, last)
  assert.equal(nextStep(data, 'd3')?.title, 'Presentazione')
  assert.deepEqual(data.opportunities, start.opportunities)
  assert.deepEqual(data.activities, start.activities)

  const held = meeting({ date: dateFromToday(0), status: 'svolto' })
  data = store.saveAppointment(data, held)
  assert.equal(contactOf(data, 'c3').lastContact, dateFromToday(0))
  assert.equal(lastStep(data, 'd3')?.title, 'Presentazione')
  assert.equal(idleDays(data, get(data, 'd3')), 0)
  assert.equal(get(data, 'd3').stage, stage)
  data = store.undoHeld(data, { ...held, status: 'programmato' }, last)
  assert.equal(contactOf(data, 'c3').lastContact, last)
  assert.equal(data.appointments[0].status, 'programmato')

  data = store.saveAppointment(start, meeting({ date: dateFromToday(-300), status: 'svolto' }))
  assert.equal(contactOf(data, 'c3').lastContact, last)
  data = store.saveAppointment(start, meeting({ status: 'annullato' }))
  assert.equal(nextStep(data, 'd3'), undefined)
  assert.equal(store.saveAppointment(start, meeting({ contactId: 'inesistente' })), start)
})

test('Oggi: appuntamenti in ordine di giorno e ora, per il loro responsabile', () => {
  let data = createDemoData()
  const at = (id: string, day: number, time: string, changes: Partial<Appointment> = {}) =>
    meeting({ id, date: dateFromToday(day), time, ...changes })
  for (const item of [
    at('sera', 0, '18:00'), at('mattina', 0, '09:00'), at('ieri', -1, '09:00'), at('settimo', 7, '09:00'), at('ottavo', 8, '09:00'),
    at('svolto', 0, '08:00', { status: 'svolto' }), at('annullato', 0, '08:00', { status: 'annullato' }), at('altrui', 0, '07:00', { ownerId: 's1' }),
  ]) data = store.saveAppointment(data, item)
  const ids = (owner: string) => {
    const view = todayView(data, owner, defaultThresholds).appointments
    return [view.today, view.toUpdate, view.upcoming, view.later].map((list) => list.map((item) => item.id))
  }
  assert.deepEqual(ids('s2'), [['mattina', 'sera'], ['ieri'], ['settimo'], ['ottavo']])
  assert.deepEqual(ids(ALL_OWNERS)[0], ['altrui', 'mattina', 'sera'])
  // Con un appuntamento in programma la trattativa non è più da pianificare.
  const view = todayView(data, ALL_OWNERS, defaultThresholds)
  assert.ok(!view.attention.some((item) => item.deal.id === 'd3'))
})

test('Report: appuntamenti fissati e svolti del periodo, n.d. filtrando per fase', () => {
  const start = createDemoData()
  const week = { ...noFilters, period: currentPeriod('settimana') }
  let data = start
  for (const item of [
    meeting({ id: 'a' }), meeting({ id: 'b', status: 'annullato' }),
    meeting({ id: 'c', status: 'svolto', date: dateFromToday(0), createdOn: dateFromToday(-30), ownerId: 's1' }),
  ]) data = store.saveAppointment(data, item)
  const { booked, held, ...rest } = reportMetrics(data, week)
  assert.deepEqual([booked, held], [2, 1])
  assert.deepEqual([reportMetrics(data, { ...week, owner: 's1' }).booked, reportMetrics(data, { ...week, owner: 's1' }).held], [0, 1])
  assert.equal(reportMetrics(data, { ...week, stage: 'contratto-da-preparare' }).booked, null)
  // Gli altri indicatori non cambiano.
  const { booked: _booked, held: _held, ...before } = reportMetrics(start, week)
  assert.deepEqual(rest, before)
})

test('gli appuntamenti restano collegati quando si unisce, si sposta, si archivia o si elimina', () => {
  let data = store.saveAppointment(createDemoData(), meeting())
  data = store.mergeCompanies(data, 'az-c3', 'az-c1')
  assert.equal(data.appointments[0].companyId, 'az-c1')

  data = store.saveOpportunity(data, { ...get(data, 'd3'), contactId: 'c7', companyId: 'az-c7' }, null)
  assert.deepEqual([data.appointments[0].contactId, data.appointments[0].companyId], ['c7', 'az-c7'])

  data = store.deleteOpportunity(data, 'd3')
  assert.equal(data.appointments[0].opportunityId, null)

  // Un contatto nuovo con un appuntamento da svolgere non si elimina né si archivia.
  data = store.saveContact(data, { ...contactOf(data, 'c1'), id: 'nuovo', companyId: null })
  data = store.saveAppointment(data, meeting({ id: 'ap2', contactId: 'nuovo', opportunityId: null, companyId: null }))
  assert.equal(store.deleteContact(data, 'nuovo'), data)
  assert.equal(store.archiveContact(data, 'nuovo', true), data)
  data = store.saveAppointment(data, meeting({ id: 'ap2', contactId: 'nuovo', opportunityId: null, companyId: null, status: 'annullato' }))
  assert.ok(contactOf(store.archiveContact(data, 'nuovo', true), 'nuovo').archivedOn)
})

test('un appuntamento rovinato si legge lo stesso e viene segnalato', () => {
  const broken = { ...createDemoData(), appointments: [{ ...meeting(), date: '2026-13-40', time: '25:00', minutes: 'x', status: 'boh', ownerId: 'sparito', opportunityId: 'sparita' }, 'rotto'] }
  const read = readBackup(JSON.stringify({ app: 'salesflow-ai', version: 3, data: broken }))
  assert.ok('data' in read)
  const [item] = read.data.appointments
  assert.equal(read.data.appointments.length, 1)
  assert.deepEqual([item.date, item.time, item.minutes, item.status, item.ownerId, item.opportunityId], ['', '', null, 'programmato', null, null])
  assert.ok(read.repairs.length >= 5)
  assert.deepEqual(todayView(read.data, ALL_OWNERS, defaultThresholds).appointments.toUpdate, [item])
})

const call = (changes: Partial<Activity> = {}): Activity => ({
  id: 'ch1', contactId: 'c3', opportunityId: 'd3', type: 'chiamata', title: 'Chiamata', date: dateFromToday(0),
  status: 'completata', ownerId: 's1', outcome: 'interessato', notes: '', ...changes,
})

const post = (changes: Partial<Post> = {}): Post => ({
  id: 'p1', title: 'Titolo', kind: 'educativo', goal: 'brand', pillar: 'azienda', audience: '', text: '', cta: '',
  date: '2026-12-21', ownerId: 's2', status: 'programmato', ...changes,
})

test('una chiamata senza risposta conta come tentativo ma non come contatto', () => {
  const start = createDemoData()
  const week = currentPeriod('settimana')
  const before = dialerView(start, week, ALL_OWNERS).counts
  let data = store.saveCall(start, call({ outcome: 'non-risponde' }))
  assert.equal(contactOf(data, 'c3').lastContact, contactOf(start, 'c3').lastContact)
  assert.equal(idleDays(data, get(data, 'd3')), idleDays(start, get(start, 'd3')))
  assert.deepEqual(scoreContact(contactOf(data, 'c3'), data), scoreContact(contactOf(start, 'c3'), start))
  let counts = dialerView(data, week, ALL_OWNERS).counts
  assert.deepEqual([counts.calls, counts.reached], [before.calls + 1, before.reached])

  // Due chiamate riuscite allo stesso contatto: un solo contatto raggiunto.
  data = store.saveCall(data, call({ id: 'ch2' }))
  data = store.saveCall(data, call({ id: 'ch3' }))
  counts = dialerView(data, week, ALL_OWNERS).counts
  assert.deepEqual([counts.calls, counts.reached], [before.calls + 3, before.reached + 1])
  assert.equal(contactOf(data, 'c3').lastContact, dateFromToday(0))
  assert.deepEqual(data.opportunities, start.opportunities)
  assert.equal(store.saveCall(start, call({ contactId: 'inesistente' })), start)
})

test('richiamo e appuntamento nascono insieme alla chiamata e completano ciò che era previsto', () => {
  let data = createDemoData()
  data = store.saveActivity(data, { id: 'prev', contactId: 'c3', opportunityId: 'd3', type: 'attivita', title: 'Sentire', date: dateFromToday(0), status: 'pianificata' })
  data = store.saveCall(data, call({ outcome: 'da-richiamare' }), { recallOn: dateFromToday(4), completed: ['prev'] })
  const recall = data.activities.find((item) => item.title.startsWith('Richiamare '))
  assert.deepEqual([recall?.status, recall?.date, recall?.contactId, recall?.opportunityId], ['pianificata', dateFromToday(4), 'c3', 'd3'])
  const done = data.activities.find((item) => item.id === 'prev')
  assert.deepEqual([done?.status, done?.completedOn, done?.ownerId], ['completata', dateFromToday(0), 's1'])

  data = store.saveCall(data, call({ id: 'ch2', outcome: 'appuntamento' }), { appointment: meeting() })
  assert.equal(data.appointments.length, 1)
  const { counts } = dialerView(data, currentPeriod('settimana'), 's1')
  assert.deepEqual([counts.recalls, counts.appointments], [1, 1])
})

test('la lista delle chiamate: un contatto per settimana, tentativi e suggerimenti', () => {
  let data = createDemoData()
  const week = currentPeriod('settimana')
  const target = { id: 'l1', week: week.key, contactId: 'c3', ownerId: 's2', reason: '' }
  data = store.addCallTarget(data, target)
  assert.equal(store.addCallTarget(data, { ...target, id: 'l2' }), data)
  assert.equal(store.addCallTarget(data, { ...target, id: 'l3', contactId: 'inesistente' }), data)
  assert.ok(!suggestTargets(data, week, ALL_OWNERS, 21).some((item) => item.contact.id === 'c3'))
  // Non raggiunto: la settimana dopo viene proposto, non aggiunto.
  const next = shiftWeek(week, 1)
  data = store.saveCall(data, call({ outcome: 'segreteria' }))
  assert.equal(dialerView(data, week, 's2').toCall[0].calls.length > 0, true)
  assert.equal(dialerView(data, next, ALL_OWNERS).toCall.length, 0)
  assert.match(suggestTargets(data, next, ALL_OWNERS, 21).find((item) => item.contact.id === 'c3')?.reason ?? '', /Non raggiunto/)
  data = store.saveCall(data, call({ id: 'ch2' }))
  const view = dialerView(data, week, ALL_OWNERS)
  assert.deepEqual([view.toCall.length, view.done.length], [0, 1])
  const calls = data.activities.length
  data = store.removeCallTarget(data, 'l1')
  assert.deepEqual([data.callList.length, data.activities.length], [0, calls])
})

test("l'autore di un'attività resta dopo riassegnazione e disattivazione, e non si inventa", () => {
  let data = createDemoData()
  const old = data.activities.find((item) => item.type === 'attivita' && item.status === 'completata')!
  data = store.saveActivity(data, { ...old, title: 'Titolo corretto' })
  assert.equal(data.activities.find((item) => item.id === old.id)?.ownerId, undefined)

  const author = get(data, 'd3').ownerId
  const task: Activity = { id: 'n1', contactId: 'c3', opportunityId: 'd3', type: 'attivita', title: 'Nuova', date: dateFromToday(0), status: 'pianificata' }
  data = store.saveActivity(data, task)
  assert.ok(!('ownerId' in data.activities.find((item) => item.id === 'n1')!))
  data = store.saveActivity(data, { ...task, status: 'completata' })
  data = store.saveOpportunity(data, { ...get(data, 'd3'), ownerId: author === 's1' ? 's2' : 's1' }, null)
  data = store.saveSalesperson(data, { ...data.salespeople.find((item) => item.id === author)!, active: false })
  const saved = data.activities.find((item) => item.id === 'n1')!
  assert.equal(saved.ownerId, author)
  assert.ok(!('ownerId' in store.saveActivity(data, { ...saved, status: 'pianificata' }).activities.find((item) => item.id === 'n1')!))
})

test('i post si salvano, si spostano e si eliminano senza toccare il resto del CRM', () => {
  const start = { ...createDemoData(), posts: [] }
  let data = store.savePost(start, post())
  data = store.savePost(data, post({ id: 'p2', status: 'pubblicato', date: '2026-12-01' }))
  data = store.movePost(data, 'p1', '2026-12-23')
  assert.deepEqual(data.posts.map((item) => item.date), ['2026-12-23', '2026-12-01'])
  // Un post pubblicato non si sposta, e uno inesistente non crea nulla.
  assert.equal(store.movePost(data, 'p2', '2026-12-24'), data)
  assert.equal(store.movePost(data, 'sparito', '2026-12-24'), data)
  assert.deepEqual(metricsOf(data, noFilters), metricsOf(start, noFilters))
  assert.deepEqual(todayView(data, ALL_OWNERS, defaultThresholds), todayView(start, ALL_OWNERS, defaultThresholds))
  assert.deepEqual(store.deletePost(store.deletePost(data, 'p1'), 'p2'), start)
})

test('calendario: settimane intere dal lunedì e cambio di mese', () => {
  const december = calendarDays('2026-12')
  assert.deepEqual([december[0], december.at(-1), december.length], ['2026-11-30', '2027-01-03', 35])
  for (const month of ['2026-02', '2026-03', '2027-01', '2028-02']) {
    const days = calendarDays(month)
    assert.equal(days.length % 7, 0)
    assert.equal(new Date(days[0]).getUTCDay(), 1)
    assert.ok(days.includes(`${month}-01`) && new Set(days).size === days.length)
  }
  assert.deepEqual([shiftMonth('2026-12', 1), shiftMonth('2027-01', -1)], ['2027-01', '2026-12'])
  const list = [post({ id: 'a', date: '' }), post({ id: 'b', date: '2026-12-01' }), post({ id: 'c' })]
  assert.deepEqual(sortedPosts(list).map((item) => item.id), ['c', 'b', 'a'])
  assert.deepEqual(postTemplates.map((item) => item.kind), postKinds.map((item) => item.id))
})

test('i post di esempio arrivano una volta sola e i prospect restano in una copia', () => {
  const { posts, ...old } = createDemoData()
  assert.ok(posts.length > 0 && posts.every((item) => (item.date === '') === (item.id === 'post8')))
  const prospects = [{ id: 'x', name: 'Nome Inventato' }]
  const text = JSON.stringify({ version: 4, ...old, prospects })
  const storage = fakeStorage({ [DATA_KEY]: text })
  const opened = openData(storage)
  assert.deepEqual([opened.data, opened.repairs], [createDemoData(), []])
  assert.equal(storage.getItem(BEFORE_POSTS_KEY), text)
  assert.ok(!storage.getItem(DATA_KEY)!.includes('prospects'))

  // Eliminati, non tornano; con dati non dimostrativi non arrivano.
  saveData(storage, { ...opened.data, posts: [] })
  assert.deepEqual(loadData(storage).posts, [])
  const own = fakeStorage({ [DATA_KEY]: JSON.stringify({ version: 4, ...old, contacts: old.contacts.map((item) => ({ ...item, name: `Altro ${item.id}` })) }) })
  assert.deepEqual(loadData(own).posts, [])
  assert.equal(own.getItem(BEFORE_POSTS_KEY), null)
})

test('dati senza liste e post si leggono; quelli rovinati si riparano con un avviso', () => {
  const { callList: _list, posts: _posts, ...old } = createDemoData()
  const read = (data: unknown) => {
    const result = readBackup(JSON.stringify({ app: 'salesflow-ai', version: 3, data }))
    assert.ok('data' in result)
    return result
  }
  const before = read(old)
  assert.deepEqual([before.data.callList, before.repairs.length], [[], 0])
  assert.deepEqual(before.data, createDemoData())

  const fixed = read({
    ...old,
    activities: [...old.activities, { ...call(), outcome: 'boh', ownerId: 'sparito' }],
    callList: [{ id: 'l1', week: 'x', contactId: 'c3' }, { id: 'l2', week: '2026-12-14', contactId: 'sparito' }],
    posts: [post({ ownerId: 'sparito', date: 'x' }), { ...post(), id: 'p2', status: 'boh', kind: 'boh', title: '' }],
  })
  const last = fixed.data.activities.at(-1)!
  assert.deepEqual([last.outcome, last.ownerId, fixed.data.callList.length], [undefined, null, 0])
  const [first, second] = fixed.data.posts
  assert.deepEqual([first.date, first.status, first.ownerId], ['', 'bozza', null])
  assert.deepEqual([second.title, second.status, second.kind], ['Post da completare', 'bozza', 'thought-leadership'])
  assert.ok(fixed.repairs.length >= 5)
  // Dopo la riparazione non c'è più nulla da segnalare.
  assert.equal(read(fixed.data).repairs.length, 0)
})

test('preferenze: valori iniziali, valori rovinati e promemoria', () => {
  assert.deepEqual(readPreferences(null, null), defaultPreferences)
  const read = readPreferences({ dateFormat: 'iso', euroFormat: 'x', workdays: [], recallDays: 0, dueDays: 0, remindDue: 'no' }, { inactivityDays: 7, stageDays: 20 })
  assert.deepEqual(read, { ...defaultPreferences, dateFormat: 'iso', thresholds: { inactivityDays: 7, stageDays: 20 } })
  assert.deepEqual([isWorkday('2026-12-18'), isWorkday('2026-12-19'), isWorkday('')], [true, false, true])

  const data = createDemoData()
  const counts = reminders(data, defaultPreferences)
  const view = todayView(data, ALL_OWNERS, defaultThresholds)
  assert.equal(counts.recalls, view.toCall.length)
  assert.deepEqual(reminders(data, { ...defaultPreferences, remindDue: false, remindStalled: false, remindRecalls: false }), { due: 0, stalled: 0, recalls: 0 })
  assert.ok(reminders(data, { ...defaultPreferences, dueDays: 365 }).due >= counts.due)
})
