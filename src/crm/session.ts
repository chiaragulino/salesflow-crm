import type { CrmData } from './model.ts'
import { V2_KEY, openData, readText, saveData } from './storage.ts'
import type { Store } from './storage.ts'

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
      return store.getItem(V2_KEY)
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

  return {
    repairs,
    current: () => data,
    sync,
    update(change: (data: CrmData) => CrmData) {
      sync()
      data = change(data)
      const saved = saveData(store, data)
      if (saved) known = stored()
      return saved
    },
  }
}
