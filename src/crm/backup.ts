import type { CrmData } from './model.ts'
import { VERSION, readText } from './storage.ts'
import type { Loaded } from './storage.ts'

/** Sigla nelle copie: resta quella del primo nome, o quelle già fatte non si leggono. */
const APP = 'salesflow-ai'

export function writeBackup(data: CrmData) {
  return JSON.stringify(
    { app: APP, version: VERSION, exportedAt: new Date().toISOString(), data },
    null,
    2,
  )
}

/**
 * Legge una copia dei dati, oppure i dati copiati dalla schermata di errore. Non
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
    return { error: 'Il file viene da una versione più recente di SalesFlow CRM.' }
  }
  const content = file?.app === APP ? file.data : file
  return (
    readText(JSON.stringify(content) ?? '') ?? {
      error: 'Il file non contiene contatti e trattative di SalesFlow CRM.',
    }
  )
}
