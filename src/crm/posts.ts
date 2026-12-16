import { addDays } from './model.ts'
import type { Post } from './model.ts'
import { periodRange } from './periods.ts'

export const postStatuses = [
  { id: 'bozza', label: 'Bozza' },
  { id: 'programmato', label: 'Programmato' },
  { id: 'pubblicato', label: 'Pubblicato' },
] as const

/** A cosa serve un contenuto: branding, non gestione di contatti. */
export const postGoals = [
  { id: 'brand', label: 'Rafforzare il brand' },
  { id: 'visibilita', label: 'Aumentare la visibilità' },
  { id: 'autorevolezza', label: 'Comunicare competenze' },
  { id: 'racconto', label: 'Raccontare progetti e risultati' },
  { id: 'relazioni', label: 'Creare relazioni' },
] as const

export const postPillars = [
  { id: 'competenze', label: 'Competenze' },
  { id: 'progetti', label: 'Progetti e risultati' },
  { id: 'persone', label: 'Persone e cultura' },
  { id: 'azienda', label: 'Vita aziendale' },
] as const

export const postKinds = [
  { id: 'thought-leadership', label: 'Thought leadership' },
  { id: 'educativo', label: 'Contenuto educativo' },
  { id: 'caso-studio', label: 'Caso studio' },
  { id: 'storytelling', label: 'Storytelling aziendale' },
  { id: 'novita', label: 'Novità aziendale' },
  { id: 'team', label: 'Valorizzazione del team' },
] as const

export type PostTemplate = Pick<
  Post,
  'kind' | 'goal' | 'pillar' | 'audience' | 'text' | 'cta'
> & { use: string }

/** Tracce da completare: le parti tra parentesi quadre vanno sostituite. */
export const postTemplates: PostTemplate[] = [
  {
    kind: 'thought-leadership',
    use: 'Per prendere posizione su un tema del settore.',
    goal: 'autorevolezza',
    pillar: 'competenze',
    audience: 'Chi decide in azienda',
    text: `[Opinione in una frase, anche controcorrente]

Lo vediamo spesso: [situazione concreta].

Secondo noi il punto è un altro: [la tua tesi].

Tre motivi:
1. [motivo]
2. [motivo]
3. [motivo]`,
    cta: 'Tu come la vedi? Scrivilo nei commenti.',
  },
  {
    kind: 'educativo',
    use: 'Per spiegare qualcosa di utile, un passo alla volta.',
    goal: 'relazioni',
    pillar: 'competenze',
    audience: 'Chi affronta il problema ogni giorno',
    text: `Come [ottenere un risultato] senza [difficoltà comune].

1. [primo passo]
2. [secondo passo]
3. [terzo passo]

L'errore da evitare: [errore].`,
    cta: 'Salva il post per quando ti servirà.',
  },
  {
    kind: 'caso-studio',
    use: 'Per mostrare un progetto concluso e che cosa è cambiato.',
    goal: 'racconto',
    pillar: 'progetti',
    audience: 'Aziende con un problema simile',
    text: `[Cliente, con il suo consenso] aveva un problema: [problema].

Che cosa abbiamo fatto: [soluzione].

Che cosa è cambiato: [risultato verificato].

Che cosa abbiamo imparato: [lezione].`,
    cta: 'Vuoi saperne di più sul progetto? Scrivici.',
  },
  {
    kind: 'storytelling',
    use: "Per raccontare un momento vero della storia dell'azienda.",
    goal: 'brand',
    pillar: 'azienda',
    audience: "Chi segue o scopre l'azienda",
    text: `[Anno o momento]: [scena di partenza].

Poi è successo [svolta o difficoltà].

Abbiamo scelto di [decisione].

Oggi [che cosa è rimasto di quella scelta].`,
    cta: 'Qual è stata la scelta che ha cambiato la tua azienda?',
  },
  {
    kind: 'novita',
    use: 'Per annunciare un servizio, un evento o un traguardo.',
    goal: 'visibilita',
    pillar: 'azienda',
    audience: 'Clienti, partner e chi ci segue',
    text: `Da [data] c'è una novità: [novità].

Perché l'abbiamo fatto: [motivo].

Che cosa cambia per chi lavora con noi: [vantaggio].`,
    cta: 'Scopri i dettagli sul nostro sito.',
  },
  {
    kind: 'team',
    use: 'Per far conoscere le persone e il loro lavoro.',
    goal: 'brand',
    pillar: 'persone',
    audience: 'Clienti e persone interessate a lavorare con noi',
    text: `Ti presentiamo [nome, con il suo consenso], [ruolo].

Di che cosa si occupa: [attività].

Il progetto a cui tiene di più: [progetto].

Un consiglio a chi inizia: "[frase]".`,
    cta: 'Lascia un saluto nei commenti.',
  },
]

const labelIn = (list: readonly { id: string; label: string }[], id: string) =>
  list.find((item) => item.id === id)?.label ?? ''

export const postStatusLabel = (id: Post['status']) => labelIn(postStatuses, id)
export const postGoalLabel = (id: Post['goal']) => labelIn(postGoals, id)
export const postPillarLabel = (id: Post['pillar']) => labelIn(postPillars, id)
export const postKindLabel = (id: Post['kind']) => labelIn(postKinds, id)

/** Giorni da mostrare per un mese ("2026-12"): settimane intere dal lunedì. */
export function calendarDays(month: string) {
  const { from, to } = periodRange({ kind: 'mese', key: month })
  // Giorni passati dal lunedì: getUTCDay() vale 0 la domenica.
  const sinceMonday = (date: string) => (new Date(date).getUTCDay() + 6) % 7
  const days: string[] = []
  const last = addDays(to, 6 - sinceMonday(to))
  for (let day = addDays(from, -sinceMonday(from)); day <= last; day = addDays(day, 1)) {
    days.push(day)
  }
  return days
}

/** Il mese a distanza di `count`, per esempio "2027-01". */
export function shiftMonth(month: string, count: number) {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, 7)
}

/** Dal più recente; in fondo le bozze senza data. */
export function sortedPosts(posts: Post[]) {
  return [...posts].sort(
    (a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'it'),
  )
}
