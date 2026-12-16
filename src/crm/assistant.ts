import {
  daysSince,
  formatDate,
  isClosingSoon,
  isLate,
  isOpen,
  stageInfo,
} from './model.ts'
import type { Contact, CrmData, Opportunity } from './model.ts'
import { getPreferences } from './preferences.ts'

export const emailTypes = [
  { id: 'presentazione', label: 'Prima chiamata' },
  { id: 'esigenze', label: 'Raccolta esigenze' },
  { id: 'appuntamento', label: 'Proposta di appuntamento' },
  { id: 'riscontro', label: 'Richiesta di riscontro' },
  { id: 'dettagli', label: 'Definizione dei dettagli' },
  { id: 'ricontatto', label: 'Ricontatto' },
  { id: 'tempi', label: 'Verifica dei tempi' },
] as const

export type EmailType = (typeof emailTypes)[number]['id']

type Advice = {
  action: string
  reason: string
  emailType: EmailType
  /** 1 = più urgente */
  priority: 1 | 2 | 3
}

export type Suggestion = Advice & {
  opportunity: Opportunity
  contact: Contact
}

/** Regole fisse, dalla più urgente: vale la prima che corrisponde. */
function advise(opportunity: Opportunity, contact: Contact): Advice {
  const silentDays = daysSince(contact.lastContact)

  if (isLate(opportunity)) {
    return {
      action: 'Verifica i tempi e aggiorna la data',
      reason: `La chiusura era prevista il ${formatDate(opportunity.expectedClose)}.`,
      emailType: 'tempi',
      priority: 1,
    }
  }
  if (silentDays > getPreferences().recallDays) {
    return {
      action: `Ricontatta ${contact.name}`,
      reason: `L'ultimo contatto risale a ${silentDays} giorni fa.`,
      emailType: 'ricontatto',
      priority: 2,
    }
  }
  if (isClosingSoon(opportunity)) {
    return {
      action: 'Definisci gli ultimi dettagli',
      reason: `La chiusura è prevista il ${formatDate(opportunity.expectedClose)}.`,
      emailType: 'dettagli',
      priority: 2,
    }
  }
  switch (opportunity.stage) {
    case 'nuovo-lead':
      return {
        action: 'Fissa una prima chiamata',
        reason: 'La trattativa è nuova e va ancora qualificata.',
        emailType: 'presentazione',
        priority: 3,
      }
    case 'qualificazione':
      return {
        action: 'Raccogli le esigenze',
        reason: 'La trattativa è in qualificazione.',
        emailType: 'esigenze',
        priority: 3,
      }
    case 'primo-contatto':
      return {
        action: 'Proponi un appuntamento',
        reason: 'Il primo contatto è avvenuto, manca un appuntamento.',
        emailType: 'appuntamento',
        priority: 3,
      }
    case 'appuntamento':
      return {
        action: "Prepara l'appuntamento",
        reason: "L'appuntamento è fissato: servono le esigenze del cliente.",
        emailType: 'esigenze',
        priority: 3,
      }
    case 'proposta-inviata':
    case 'demo-offerta':
      return {
        action: 'Chiedi un riscontro',
        reason: `La trattativa è in fase ${stageInfo(opportunity.stage).label}.`,
        emailType: 'riscontro',
        priority: 3,
      }
    case 'contratto':
      return {
        action: 'Segui la firma del contratto',
        reason: 'Il contratto è in attesa di firma.',
        emailType: 'dettagli',
        priority: 2,
      }
    default:
      return {
        action: 'Concorda i punti ancora aperti',
        reason: 'La trattativa è in negoziazione.',
        emailType: 'dettagli',
        priority: 3,
      }
  }
}

/** Una prossima azione per ogni trattativa aperta, senza servizi AI. */
export function suggestNextActions({ contacts, opportunities }: CrmData): Suggestion[] {
  return opportunities
    .filter(isOpen)
    .flatMap((opportunity) => {
      const contact = contacts.find((item) => item.id === opportunity.contactId)
      return contact ? [{ opportunity, contact, ...advise(opportunity, contact) }] : []
    })
    .sort((a, b) => a.priority - b.priority || b.opportunity.value - a.opportunity.value)
}

export function writeEmail(
  type: EmailType,
  opportunity: Opportunity,
  contact: Contact,
  company: string,
): { subject: string; body: string } {
  const recipient = company || 'voi'
  const { title } = opportunity
  const templates: Record<EmailType, { subject: string; text: string }> = {
    presentazione: {
      subject: `${title}: una prima chiamata`,
      text: `le scrivo a proposito di "${title}" per ${recipient}.\n\nMi farebbe piacere fissare una breve chiamata per capire meglio le vostre esigenze. Quali giorni e orari le sono più comodi?`,
    },
    esigenze: {
      subject: `${title}: qualche informazione per la proposta`,
      text: `per preparare una proposta adatta a ${recipient} su "${title}" mi servirebbero alcune informazioni:\n\n- gli obiettivi principali del progetto\n- i tempi che avete in mente\n- le persone coinvolte nella decisione\n\nSe preferisce, possiamo parlarne in una breve chiamata.`,
    },
    appuntamento: {
      subject: `${title}: fissiamo un appuntamento`,
      text: `vorrei fissare un appuntamento per approfondire "${title}" e capire come procedere.\n\nQuali giorni e orari le sono più comodi?`,
    },
    riscontro: {
      subject: `${title}: un suo riscontro`,
      text: `vorrei sapere se ha avuto modo di valutare la proposta per "${title}".\n\nSe ci sono dubbi o aspetti da modificare, sono a disposizione per parlarne.`,
    },
    dettagli: {
      subject: `${title}: ultimi dettagli`,
      text: `vorrei definire con lei i punti ancora aperti su "${title}", così da poter procedere.\n\nCi sono aspetti che desidera chiarire o modificare? Possiamo sentirci anche per telefono.`,
    },
    ricontatto: {
      subject: `${title}: riprendiamo il discorso`,
      text: `non ci sentiamo da un po' e vorrei riprendere il discorso su "${title}".\n\nIl progetto è ancora di interesse per ${recipient}? Se le priorità sono cambiate, mi faccia sapere come posso esserle utile.`,
    },
    tempi: {
      subject: `${title}: aggiorniamo i tempi`,
      text: `${opportunity.expectedClose ? `per "${title}" avevo indicato come data di riferimento il ${formatDate(opportunity.expectedClose)}.` : `le scrivo a proposito di "${title}".`}\n\nVorrei capire con lei se il progetto è ancora in programma e quali tempi sono realistici per ${recipient}.`,
    },
  }
  const { subject, text } = templates[type]
  return {
    subject,
    body: `Buongiorno ${contact.name},\n\n${text}\n\nCordiali saluti,\n[Il tuo nome]`,
  }
}

/** Link per aprire il programma di posta con i campi già compilati. */
export function mailtoLink(to: string, subject: string, body: string) {
  const address = encodeURIComponent(to).replaceAll('%40', '@')
  const text = encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${text}`
}
