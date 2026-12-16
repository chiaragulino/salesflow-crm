import { CLOSING_SOON_DAYS } from '../crm/model.ts'
import { usePreferences } from '../usePreferences.ts'

/** Spiega perché una voce compare; le soglie si cambiano da Settings. */
export function AttentionRules() {
  const { thresholds, recallDays } = usePreferences()
  return (
    <details className="hint">
      <summary>Regole e soglie</summary>
      <ul>
        <li>
          Da sbloccare: chiusura prevista superata, più di {thresholds.inactivityDays} giorni
          senza attività né cambi di fase, oppure più di {thresholds.stageDays} giorni nella
          stessa fase.
        </li>
        <li>In chiusura: data prevista entro {CLOSING_SOON_DAYS} giorni.</li>
        <li>Da pianificare: nessuna attività da fare e nessun appuntamento in programma.</li>
        <li>Da richiamare: contatti non sentiti da più di {recallDays} giorni.</li>
      </ul>
      <p>
        Le soglie si cambiano in{' '}
        <a href="#settings/preferenze">Settings, Preferenze commerciali</a>.
      </p>
    </details>
  )
}
