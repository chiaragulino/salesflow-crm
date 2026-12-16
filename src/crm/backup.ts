import type { CrmData } from './model.ts'
import { readText } from './storage.ts'
import type { Loaded } from './storage.ts'

const APP = 'salesflow-ai'
/** Versione dei dati contenuti nel file. */
const VERSION = 2

export function writeBackup(data: CrmData) {
  return JSON.stringify(
    { app: APP, version: VERSION, exportedAt: new Date().toISOString(), data },
    null,
    2,
  )
}

/**
 * Legge un file esportato, oppure i dati copiati dalla schermata di errore. Non
 * modifica nulla: chi importa deve prima confermare.
 */
export function readBackup(text: string): Loaded | { error: string } {
  let file
  try {
    file = JSON.parse(text)
  } catch {
    return { error: 'Il file non è leggibile: non contiene dati validi.' }
  }
  if (file?.app === APP && file.version > VERSION) {
    return { error: 'Il file viene da una versione più recente di SalesFlow AI.' }
  }
  const content = file?.app === APP ? file.data : file
  return (
    readText(JSON.stringify(content) ?? '') ?? {
      error: 'Il file non contiene contatti e trattative di SalesFlow AI.',
    }
  )
}
