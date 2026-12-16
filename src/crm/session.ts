import { readBackup, writeBackup } from './backup.ts'
import type { CrmData } from './model.ts'
import {
  BEFORE_MERGE_KEY,
  DATA_KEY,
  keepCopy,
  openData,
  readText,
  saveData,
} from './storage.ts'
import type { Store } from './storage.ts'
import * as actions from './store.ts'

/** Ultima unione di aziende, salvata insieme ai dati di prima. */
export type Merge = { fromId: string; from: string; into: string; at: string }

/**
 * Dati aperti in questa scheda del browser. Ogni modifica parte dall'ultimo
 * stato, non da quello visto dalla pagina: così più salvataggi di seguito si
 * sommano. Se un'altra scheda ha salvato nel frattempo, si parte dai suoi dati.
 */
export function openSession(store: Store) {
  const { data: opened, repairs } = openData(store)
  let data = opened
  let known = stored()

  function stored() {
    try {
      return store.getItem(DATA_KEY)
    } catch {
      return null
    }
  }

  /** Riprende i dati salvati da un'altra scheda; true se sono cambiati. */
  function sync() {
    const text = stored()
    if (text === null || text === known) return false
    const read = readText(text)
    // Un salvataggio illeggibile non sostituisce i dati buoni già aperti.
    if (!read) return false
    known = text
    data = read.data
    return true
  }

  function update(change: (data: CrmData) => CrmData) {
    sync()
    data = change(data)
    const saved = saveData(store, data)
    if (saved) known = stored()
    return saved
  }

  function mergeCopy() {
    try {
      return store.getItem(BEFORE_MERGE_KEY) ?? ''
    } catch {
      return ''
    }
  }

  return {
    repairs,
    current: () => data,
    sync,
    update,

    /** Unisce solo se prima riesce a salvare una copia dei dati di adesso. */
    mergeCompanies(fromId: string, intoId: string) {
      sync()
      const next = actions.mergeCompanies(data, fromId, intoId)
      // Niente da unire: non si tocca la copia dell'unione precedente.
      if (next === data) return false
      const name = (id: string) => data.companies.find((item) => item.id === id)?.name ?? ''
      const merge: Merge = {
        fromId,
        from: name(fromId),
        into: name(intoId),
        at: new Date().toISOString(),
      }
      // Stesso formato delle copie dei dati, più i dati dell'unione.
      const copy = JSON.stringify({ ...JSON.parse(writeBackup(data)), merge })
      if (!keepCopy(store, BEFORE_MERGE_KEY, copy)) return false
      update(() => next)
      return true
    },

    /** Ultima unione ancora annullabile, oppure null. */
    lastMerge(): Merge | null {
      try {
        const { fromId, from, into, at } = JSON.parse(mergeCopy()).merge
        const readable =
          [fromId, from, into, at].every((item) => typeof item === 'string') &&
          !Number.isNaN(Date.parse(at))
        // Se l'azienda c'è già (per esempio da un'importazione) è già separata.
        return readable && !data.companies.some((item) => item.id === fromId)
          ? { fromId, from, into, at }
          : null
      } catch {
        return null
      }
    },

    /** Riporta tutti i dati a prima dell'ultima unione. */
    undoMerge() {
      const previous = readBackup(mergeCopy())
      if ('error' in previous) return false
      sync()
      const current = data
      const saved = update(() => previous.data)
      // La copia si svuota solo quando i dati ripristinati sono al sicuro;
      // altrimenti si resta ai dati di adesso.
      if (saved) keepCopy(store, BEFORE_MERGE_KEY, '')
      else data = current
      return saved
    },
  }
}
