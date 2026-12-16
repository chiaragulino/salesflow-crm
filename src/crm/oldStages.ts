import type { Stage } from './model.ts'
import type { Raw } from './repair.ts'

/**
 * Fasi usate fino alla versione 3 dei dati, in ordine di avanzamento, con la
 * fase attuale che le sostituisce e la probabilità che proponevano. Servono a
 * leggere i dati di prima e a mostrare il percorso com'era stato registrato.
 */
export const oldStages = [
  { id: 'nuovo-lead', label: 'Nuovo lead', now: 'nuovo', probability: 5 },
  { id: 'qualificazione', label: 'Qualificazione', now: 'qualificato', probability: 10 },
  { id: 'primo-contatto', label: 'Primo contatto', now: 'qualificato', probability: 20 },
  { id: 'appuntamento', label: 'Appuntamento fissato', now: 'qualificato', probability: 30 },
  { id: 'proposta-inviata', label: 'Proposta inviata', now: 'preventivo-inviato', probability: 50 },
  { id: 'demo-offerta', label: 'Demo/Offerta', now: 'preventivo-inviato', probability: 60 },
  { id: 'negoziazione', label: 'Negoziazione', now: 'preventivo-inviato', probability: 75 },
  { id: 'contratto', label: 'Contratto da firmare', now: 'contratto-inviato', probability: 90 },
] as const satisfies { id: string; label: string; now: Stage; probability: number }[]

export type OldStage = (typeof oldStages)[number]['id']

/**
 * Trattative dimostrative per cui la prossima attività indica una fase diversa
 * da quella della tabella. Confermate una per una il 16 dicembre 2026.
 */
const exceptions: { id: string; title: string; from: OldStage; now: Stage }[] = [
  { id: 'd10', title: 'Configuratore 3D', from: 'demo-offerta', now: 'preventivo-da-preparare' },
  { id: 'd11', title: 'Portale ordini', from: 'negoziazione', now: 'contratto-da-preparare' },
]

export const oldStage = (id: unknown) => oldStages.find((stage) => stage.id === id)

const isRecord = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Porta alle sei fasi attuali i dati salvati con quelle di prima. Cambia solo il
 * nome della fase: probabilità, valori e date restano, e ogni passaggio dello
 * storico ricorda in `was` la fase registrata allora. I nomi vecchi e nuovi non
 * si sovrappongono, quindi sui dati già convertiti non fa nulla.
 */
export function convertStages(raw: Raw): Raw {
  const list = (value: unknown, change: (item: Raw, isLast: boolean) => Raw) =>
    Array.isArray(value)
      ? value.map((item, index) =>
          isRecord(item) ? change(item, index === value.length - 1) : item,
        )
      : value

  const deal = (item: Raw): Raw => {
    const old = oldStage(item.stage)
    const special = exceptions.find(
      ({ id, title, from }) =>
        id === item.id && title === item.title && from === item.stage,
    )
    const stage = special?.now ?? old?.now ?? item.stage
    const stageHistory = list(item.stageHistory, (entry, isLast) => {
      const was = oldStage(entry.stage)
      if (!was) return entry
      // L'ultimo passaggio è la fase in cui la trattativa si trova adesso.
      const now = isLast && entry.stage === item.stage ? stage : was.now
      return { ...entry, stage: now, was: was.id }
    })
    return { ...item, stage, ...(item.stageHistory === undefined ? {} : { stageHistory }) }
  }

  const activity = (item: Raw): Raw => {
    const old = isRecord(item.call) && oldStage(item.call.suggestedStage)
    return old ? { ...item, call: { ...(item.call as Raw), suggestedStage: old.now } } : item
  }

  return {
    ...raw,
    opportunities: list(raw.opportunities, deal),
    ...(raw.activities === undefined ? {} : { activities: list(raw.activities, activity) }),
  }
}
