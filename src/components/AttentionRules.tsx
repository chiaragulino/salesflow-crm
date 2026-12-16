import type { Thresholds } from '../crm/analytics.ts'
import { CLOSING_SOON_DAYS, STALE_CONTACT_DAYS } from '../crm/model.ts'

/** Spiega perché una voce compare e permette di cambiare le due soglie. */
export function AttentionRules({
  thresholds,
  onChange,
}: {
  thresholds: Thresholds
  onChange: (thresholds: Thresholds) => void
}) {
  const field = (key: keyof Thresholds, label: string) => (
    <label>
      {label}
      <input
        type="number"
        min="1"
        max="365"
        step="1"
        required
        defaultValue={thresholds[key]}
        onChange={(event) => {
          const days = Math.round(event.target.valueAsNumber)
          if (days >= 1 && days <= 365) onChange({ ...thresholds, [key]: days })
        }}
        // Un valore non valido non viene usato: si torna all'ultimo buono.
        onBlur={(event) => {
          event.target.value = String(thresholds[key])
        }}
      />
    </label>
  )

  return (
    <details className="hint rules">
      <summary>Regole e soglie</summary>
      <ul>
        <li>
          Da sbloccare: chiusura prevista superata, troppi giorni senza attività né cambi
          di fase, oppure troppi giorni nella stessa fase.
        </li>
        <li>In chiusura: data prevista entro {CLOSING_SOON_DAYS} giorni.</li>
        <li>Da pianificare: nessuna attività da fare e nessun appuntamento in programma.</li>
        <li>
          Da richiamare: contatti non sentiti da più di {STALE_CONTACT_DAYS} giorni.
        </li>
      </ul>
      <div className="fields thresholds">
        {field('inactivityDays', 'Giorni senza attività')}
        {field('stageDays', 'Giorni nella stessa fase')}
      </div>
      <p>Le soglie restano salvate e valgono anche per il Report settimanale.</p>
    </details>
  )
}
