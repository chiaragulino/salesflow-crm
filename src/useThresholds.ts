import { defaultThresholds } from './crm/analytics.ts'
import { usePersistentState } from './usePersistentState.ts'

/** Soglie delle trattative ferme: le stesse in ogni pagina, salvate nel browser. */
export function useThresholds() {
  return usePersistentState('salesflow-soglie-inattivita', defaultThresholds, (stored) =>
    [stored.inactivityDays, stored.stageDays].every((days) => days >= 1 && days <= 365),
  )
}
