import { useSyncExternalStore } from 'react'
import { getPreferences, subscribePreferences } from './crm/preferences.ts'

/** Preferenze aggiornate: chi le usa si ridisegna quando cambiano. */
export function usePreferences() {
  return useSyncExternalStore(subscribePreferences, getPreferences)
}
