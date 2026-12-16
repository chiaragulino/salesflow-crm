import { addDays, dateFromToday, formatDate, isOpen, stageInfo, stages } from './model.ts'
import type {
  CallReport,
  Contact,
  Interest,
  Opportunity,
  Sentiment,
  Stage,
} from './model.ts'

/*
 * Analisi simulata: cerca parole ed espressioni nel testo con regole fisse.
 * Non usa modelli AI e non capisce il contesto, quindi il risultato va sempre
 * controllato dal commerciale.
 */

export type CallAnalysis = {
  report: CallReport
  stageReason: string
  dateReason: string
  email: { subject: string; body: string }
}

type Rule = {
  outcome: string
  nextAction: string
  /** null = la chiamata non dice nulla sulla fase */
  stage: Stage | null
  pattern: RegExp
  email: string
}

const lostRule: Rule = {
  outcome: 'Non interessato',
  nextAction: 'Ringraziare e risentire il contatto più avanti',
  stage: 'perso',
  pattern:
    /non (?:\w+ ){0,2}interessat|non (?:ci |gli |le )?interessa\b|non (?:vuole|vogliono|intende|intendono) (?:procedere|proseguire)|ha(?:nno)? (?:gia )?scelto (?:un altro|un'altra|la concorrenza)|ha(?:nno)? rifiutato/g,
  email:
    'La ringrazio per la chiarezza. Resto a disposizione se in futuro il tema dovesse tornare di interesse.',
}

/** Dalla fase più avanzata: vale la prima regola che trova riscontro. */
const rules: Rule[] = [
  {
    outcome: 'Accordo firmato',
    nextAction: "Avviare le attività previste dall'accordo",
    stage: 'vinto',
    pattern: /(?:ha|hanno|abbiamo) firmato|contratto firmato/g,
    email: 'La ringrazio per la fiducia. A breve la contatterò per organizzare i prossimi passi.',
  },
  {
    outcome: 'Pronto a procedere',
    nextAction: 'Preparare e inviare il contratto',
    stage: 'contratto-da-preparare',
    pattern:
      /pront[oaie] a firmare|accetta(?:to|no)? (?:la proposta|l'offerta|il preventivo)|(?:invi|mand|prepar)\w* il contratto|(?:vuole|vogliono|vorrebbe) procedere|confermat?o? l'ordine/g,
    email: 'Come prossimo passo le farò avere la documentazione per procedere.',
  },
  {
    outcome: 'Condizioni in discussione',
    nextAction: 'Preparare una risposta sulle condizioni richieste',
    stage: 'preventivo-inviato',
    pattern: /\bsconto|negozia|trattare|condizioni (?:economiche|di pagamento)|clausol/g,
    email: 'Sto verificando i punti emersi sulle condizioni e le darò un riscontro a breve.',
  },
  {
    outcome: 'Proposta in valutazione',
    nextAction: 'Chiedere un riscontro sulla proposta',
    stage: 'preventivo-inviato',
    pattern:
      /(?:proposta|offerta|preventivo) (?:gia )?inviat|(?:inviato|mandato|ricevuto|letto|visto|valutato|valutando) (?:\w+ ){0,2}(?:proposta|offerta|preventivo)/g,
    email: 'Se ci sono aspetti della proposta da chiarire o modificare, sono a disposizione.',
  },
  {
    outcome: 'Proposta richiesta',
    nextAction: 'Preparare e inviare la proposta',
    stage: 'preventivo-da-preparare',
    pattern:
      /(?:chied\w*|chiest\w*|vuole|vogliono|vorre\w*|attende|attendono|aspetta\w*|prepar\w*|invi(?:are|ero|eremo|o)|mand(?:are|ero|eremo|o)) (?:\w+ ){0,3}(?:proposta|offerta|preventivo)/g,
    email: 'Sto preparando la proposta e gliela farò avere appena pronta.',
  },
  {
    outcome: 'Demo richiesta o concordata',
    nextAction: 'Organizzare la demo',
    stage: 'qualificato',
    pattern: /\bdemo\b|dimostrazione|prova gratuita/g,
    email: 'Vorrei organizzare con lei una demo: quali giorni e orari le sono più comodi?',
  },
  {
    outcome: 'Appuntamento da confermare',
    nextAction: "Confermare l'appuntamento",
    stage: 'qualificato',
    pattern: /appuntamento|\bincontro\b|incontrarci|riunione|ci vediamo/g,
    email: 'Vorrei confermare con lei il nostro prossimo incontro: mi indica giorno e orario che preferisce?',
  },
  {
    outcome: 'Da richiamare',
    nextAction: 'Richiamare il contatto',
    stage: null,
    pattern: /segreteria|richiamare|non (?:ha |hanno )?rispo\w*|risentir/g,
    email: 'Vorrei riprendere il discorso con calma: quando le è più comodo sentirci?',
  },
]

const defaultRule: Omit<Rule, 'pattern'> = {
  outcome: 'Informazioni raccolte',
  nextAction: 'Ricontattare per approfondire le esigenze',
  stage: 'qualificato',
  email: 'Se nel frattempo ha domande o informazioni da aggiungere, mi scriva pure.',
}

const needsPattern =
  /\b(?:vorre\w*|vuole|vogliono|vogliamo|cerca|cercano|cercando|cerchiamo|bisogno|serve|servono|servirebbe\w*|necessit\w*|esigenz\w*|obiettiv\w*|deve|devono|dobbiamo|problem\w*|difficolt\w*|richied\w*|chiede|chiesto)\b/g

/** Frasi che fissano solo il prossimo contatto: non sono bisogni. */
const schedulingPattern = /risentir|richiamar|ricontattar|ci sentiamo/

const objectionsPattern =
  /\bcostos\w*|\b(?:e|sembra|molto|piu|troppo) car[oaie]\b|troppo (?:alt|lung|compless|costos)\w*|budget (?:limitat|ridott|insufficient|bloccat)\w*|fuori budget|non ha(?:nno)? (?:il |abbastanza )?budget|\bsconto|concorren\w*|gia un (?:altro )?fornitore|\bdubb\w*|preoccup\w*|perpless\w*|non (?:e|sono) convint\w*|tempi (?:troppo )?lunghi|\brischi\w*/g

const positivePattern =
  /\b(?:interessat\w*|soddisfatt\w*|content\w*|entusiast\w*|ottim\w*|perfett\w*|piace|piaciut\w*|d'accordo|convint\w*|favorevol\w*|apprezza\w*)\b/g

const negativePattern =
  /\b(?:delus\w*|insoddisfatt\w*|scontent\w*|arrabbiat\w*|lament\w*|perpless\w*|preoccup\w*|infastidit\w*|negativ\w*)\b|non (?:\w+ ){0,2}(?:interessat|convint|soddisfatt|content|piaciut)\w*/g

function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
}

/** Quante volte compare l'espressione, escludendo quelle negate. */
function count(text: string, pattern: RegExp) {
  return [...text.matchAll(pattern)].filter(
    (match) =>
      match[0].startsWith('non ') ||
      !/\b(?:non|nessun[oa]?|senza)\s+(?:\w+\s+){0,2}$/.test(
        text.slice(0, match.index),
      ),
  ).length
}

const weekdays = ['domenica', 'lunedi', 'martedi', 'mercoledi', 'giovedi', 'venerdi', 'sabato']
const months = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']
const numbers: Record<string, number> = { un: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, dieci: 10 }

/** Cerca nel testo una data futura, calcolata rispetto al giorno della chiamata. */
function findDate(text: string, callDate: string): string | null {
  const valid = (year: number, month: number, day: number) => {
    const date = new Date(Date.UTC(year, month - 1, day))
    return date.getUTCMonth() === month - 1 && date.getUTCDate() === day
      ? date.toISOString().slice(0, 10)
      : null
  }
  // Senza anno: la prossima ricorrenza, solo se entro sei mesi.
  const upcoming = (month: number, day: number) => {
    const year = Number(callDate.slice(0, 4))
    return [valid(year, month, day), valid(year + 1, month, day)].find(
      (date) => date && date > callDate && date <= addDays(callDate, 183),
    )
  }

  for (const match of text.matchAll(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/g)) {
    const [day, month] = [Number(match[1]), Number(match[2])]
    const date = match[3]
      ? valid(Number(match[3]), month, day)
      : upcoming(month, day)
    if (date && date > callDate) return date
  }
  for (const match of text.matchAll(new RegExp(`\\b(\\d{1,2}) (${months.join('|')})\\b`, 'g'))) {
    const date = upcoming(months.indexOf(match[2]) + 1, Number(match[1]))
    if (date) return date
  }
  const span = text.match(/\b(?:tra|fra) (\d{1,2}|un|una|due|tre|quattro|cinque|dieci) (giorn|settiman|mes)/)
  if (span) {
    const amount = numbers[span[1]] ?? Number(span[1])
    const unit = span[2] === 'giorn' ? 1 : span[2] === 'settiman' ? 7 : 30
    return addDays(callDate, amount * unit)
  }
  if (/\bdopodomani\b/.test(text)) return addDays(callDate, 2)
  if (/\bdomani\b/.test(text)) return addDays(callDate, 1)

  const today = new Date(callDate).getUTCDay()
  const nextWeek = /settimana prossima|prossima settimana/.test(text)
  const day = text.match(new RegExp(`\\b(${weekdays.join('|')})\\b`))
  if (day) {
    const target = weekdays.indexOf(day[1])
    if (nextWeek) {
      const nextMonday = ((8 - today) % 7) || 7
      return addDays(callDate, nextMonday + ((target + 6) % 7))
    }
    return addDays(callDate, (target - today + 7) % 7 || 7)
  }
  if (nextWeek) return addDays(callDate, 7)
  if (/mese prossimo|prossimo mese/.test(text)) return addDays(callDate, 30)
  return null
}

function skipWeekend(date: string) {
  const day = new Date(date).getUTCDay()
  return addDays(date, day === 6 ? 2 : day === 0 ? 1 : 0)
}

export function analyzeCall(
  notes: string,
  contact: Contact,
  opportunity: Opportunity | undefined,
  callDate: string,
  company: string,
): CallAnalysis {
  const sentences = notes
    .split(/(?<=[.!?;])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
  // Nelle trascrizioni le frasi del commerciale non descrivono il cliente.
  const customer = sentences.filter(
    (sentence) => !/^(?:commerciale|venditore|operatore|io)\s*:/i.test(sentence),
  )
  const text = normalize(sentences.join('\n'))
  const customerText = normalize(customer.join('\n'))

  const lost = lostRule.pattern
  const isLost = count(customerText, lost) > 0
  const rule = isLost
    ? lostRule
    : (rules.find((item) => count(text, item.pattern) > 0) ?? defaultRule)

  const objections = customer.filter(
    (sentence) => count(normalize(sentence), objectionsPattern) > 0,
  )
  const needs = customer.filter(
    (sentence) =>
      !objections.includes(sentence) &&
      !schedulingPattern.test(normalize(sentence)) &&
      count(normalize(sentence), needsPattern) > 0 &&
      count(normalize(sentence), lost) === 0,
  )

  const positive = count(customerText, positivePattern)
  const negative = count(customerText, negativePattern)
  const sentiment: Sentiment =
    positive > negative ? 'Positivo' : negative > positive ? 'Negativo' : 'Neutro'
  const concreteStep =
    !isLost && 'pattern' in rule && rule.stage !== null
  const interest: Interest = isLost
    ? 'Basso'
    : concreteStep
      ? negative > positive
        ? 'Medio'
        : 'Alto'
      : negative > positive
        ? 'Basso'
        : positive >= 2
          ? 'Alto'
          : 'Medio'

  const { stage: suggestedStage, reason: stageReason } = suggestStage(
    rule,
    opportunity,
  )

  const found = isLost ? null : findDate(text, callDate)
  const waitDays = isLost ? 30 : interest === 'Alto' ? 2 : interest === 'Medio' ? 5 : 14
  const proposed = found ?? skipWeekend(addDays(callDate, waitDays))
  const today = dateFromToday(0)
  const followUpDate = proposed < today ? today : proposed
  const dateReason =
    proposed < today
      ? 'La data calcolata è già passata: proposto oggi.'
      : found
        ? 'Data ricavata dal testo della chiamata.'
        : isLost
          ? 'Nessun interesse: proposto un nuovo contatto dopo circa 30 giorni.'
          : `Nessuna data nel testo: proposti circa ${waitDays} giorni per interesse ${interest.toLowerCase()}.`

  const keySentences = [...needs, ...objections]
  const highlights = customer
    .filter((sentence) => keySentences.includes(sentence))
    .slice(0, 3)
  const about = opportunity ? ` su "${opportunity.title}"` : ''
  const summary = [
    `Chiamata del ${formatDate(callDate)} con ${contact.name}${company && ` (${company})`}${about}.`,
    ...(highlights.length > 0 ? highlights : customer.slice(0, 2)),
    `Esito: ${rule.outcome.toLowerCase()}.`,
  ].join(' ')

  return {
    report: {
      summary,
      needs: needs.join('\n'),
      objections: objections.join('\n'),
      interest,
      sentiment,
      outcome: rule.outcome,
      suggestedStage,
      nextAction: rule.nextAction,
      followUpDate,
    },
    stageReason,
    dateReason,
    email: {
      subject: opportunity
        ? `${opportunity.title}: dopo la nostra telefonata`
        : 'Dopo la nostra telefonata',
      // Gli appunti interni, come le obiezioni, non finiscono nell'email.
      body: `Buongiorno ${contact.name},\n\ngrazie per il tempo che mi ha dedicato al telefono${about}.\n\n${rule.email}\n\nCordiali saluti,\n[Il tuo nome]`,
    },
  }
}

/** Non propone mai di tornare indietro: al massimo conferma la fase attuale. */
function suggestStage(
  rule: Omit<Rule, 'pattern'>,
  opportunity: Opportunity | undefined,
): { stage: Stage; reason: string } {
  const current = opportunity?.stage
  const order = (id: Stage) => stages.findIndex((stage) => stage.id === id)

  if (opportunity && !isOpen(opportunity)) {
    return {
      stage: opportunity.stage,
      reason: 'La trattativa è già chiusa: la fase resta invariata.',
    }
  }
  if (rule.stage === null) {
    return {
      stage: current ?? stages[0].id,
      reason: 'La chiamata non contiene elementi per cambiare fase.',
    }
  }
  if (rule.stage !== 'perso' && current && order(rule.stage) <= order(current)) {
    return {
      stage: current,
      reason: 'La chiamata non indica un avanzamento oltre la fase attuale.',
    }
  }
  return {
    stage: rule.stage,
    reason: `Esito rilevato "${rule.outcome}", associato alla fase ${stageInfo(rule.stage).label}.`,
  }
}
