import { dateFormats, euroFormats, setPreferences } from '../crm/preferences.ts'
import type { Crm } from '../crm/useCrm.ts'
import { usePreferences } from '../usePreferences.ts'
import { DaysField } from './DaysField.tsx'
import { PageHead } from './PageHead.tsx'
import { Salespeople } from './Salespeople.tsx'

const areas = [
  { id: 'commerciali', label: 'Commerciali e team' },
  { id: 'formati', label: 'Lingua e formati' },
  { id: 'promemoria', label: 'Notifiche e promemoria' },
  { id: 'preferenze', label: 'Preferenze commerciali' },
] as const

const weekdays = [
  'Lunedì',
  'Martedì',
  'Mercoledì',
  'Giovedì',
  'Venerdì',
  'Sabato',
  'Domenica',
]

/** `area` arriva dall'indirizzo, per esempio #settings/formati. */
export function Settings({ crm, area }: { crm: Crm; area: string }) {
  const current = areas.find((item) => item.id === area) ?? areas[0]
  return (
    <>
      <PageHead title="Settings" subtitle="Le modifiche alle preferenze si applicano subito." />
      <div className="tabs" role="navigation" aria-label="Aree di Settings">
        {areas.map((item) => (
          <a
            key={item.id}
            href={`#settings/${item.id}`}
            aria-current={item.id === current.id ? 'page' : undefined}
          >
            {item.label}
          </a>
        ))}
      </div>
      {current.id === 'commerciali' ? (
        <Salespeople crm={crm} />
      ) : current.id === 'formati' ? (
        <Formats />
      ) : current.id === 'promemoria' ? (
        <Reminders />
      ) : (
        <SalesPreferences />
      )}
      <DemoInfo />
    </>
  )
}

function DemoInfo() {
  return (
    <section className="card demo-info" aria-labelledby="demo-title">
      <h2 id="demo-title">Versione dimostrativa</h2>
      <ul>
        <li>Dati aziendali e contatti fittizi.</li>
        <li>Accesso singolo, senza autenticazione.</li>
        <li>I dati vengono salvati localmente nel browser utilizzato.</li>
      </ul>
    </section>
  )
}

function Formats() {
  const { dateFormat, euroFormat } = usePreferences()
  return (
    <section className="card settings" aria-labelledby="formats-title">
      <h2 id="formats-title">Lingua e formati</h2>
      <p>Lingua dell'interfaccia: italiano, l'unica disponibile in questo prototipo.</p>
      <div className="fields">
        <label>
          Formato delle date
          <select
            value={dateFormat}
            onChange={(event) =>
              setPreferences({ dateFormat: event.target.value as typeof dateFormat })
            }
          >
            {dateFormats.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Formato di numeri e valuta
          <select
            value={euroFormat}
            onChange={(event) =>
              setPreferences({ euroFormat: event.target.value as typeof euroFormat })
            }
          >
            {euroFormats.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p>
        Gli importi sono sempre in euro: cambia solo come vengono scritti. I campi in cui si
        inserisce una data seguono il formato del browser; settimane e mesi restano scritti
        per esteso.
      </p>
    </section>
  )
}

function Reminders() {
  const { remindDue, dueDays, remindStalled, remindRecalls, recallDays, thresholds } =
    usePreferences()
  const check = (
    label: string,
    checked: boolean,
    key: 'remindDue' | 'remindStalled' | 'remindRecalls',
  ) => (
    <label className="check">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => setPreferences({ [key]: event.target.checked })}
      />
      {label}
    </label>
  )
  return (
    <section className="card settings" aria-labelledby="reminders-title">
      <h2 id="reminders-title">Notifiche e promemoria</h2>
      <p>
        Scegli cosa contare nel numero accanto a "Oggi". Il dettaglio è sempre nella pagina
        Oggi. Non vengono inviate email né notifiche fuori dall'app.
      </p>
      {check('Attività in scadenza o in ritardo', remindDue, 'remindDue')}
      {remindDue && (
        <div className="fields">
          <DaysField
            label="Giorni di anticipo (0 = solo oggi)"
            min={0}
            value={dueDays}
            onChange={(days) => setPreferences({ dueDays: days })}
          />
        </div>
      )}
      {check(
        `Trattative senza aggiornamenti da più di ${thresholds.inactivityDays} giorni`,
        remindStalled,
        'remindStalled',
      )}
      {check(
        `Contatti da richiamare, non sentiti da più di ${recallDays} giorni`,
        remindRecalls,
        'remindRecalls',
      )}
      <p>
        Le soglie si cambiano in <a href="#settings/preferenze">Preferenze commerciali</a>.
      </p>
    </section>
  )
}

function SalesPreferences() {
  const { workdays, thresholds, recallDays } = usePreferences()
  return (
    <section className="card settings" aria-labelledby="sales-title">
      <h2 id="sales-title">Preferenze commerciali</h2>
      <fieldset>
        <legend>Giorni lavorativi</legend>
        {weekdays.map((name, index) => {
          const day = index + 1
          const active = workdays.includes(day)
          return (
            <label key={name} className="check">
              <input
                type="checkbox"
                checked={active}
                // Almeno un giorno deve restare lavorativo.
                disabled={active && workdays.length === 1}
                onChange={() =>
                  setPreferences({
                    workdays: active
                      ? workdays.filter((item) => item !== day)
                      : [...workdays, day].sort(),
                  })
                }
              />
              {name}
            </label>
          )
        })}
      </fieldset>
      <p>
        Fissando un'attività, un richiamo o un appuntamento in un altro giorno compare un
        avviso. Le soglie qui sotto contano tutti i giorni di calendario.
      </p>
      <div className="fields">
        <DaysField
          label="Trattativa ferma dopo (giorni senza attività)"
          value={thresholds.inactivityDays}
          onChange={(days) =>
            setPreferences({ thresholds: { ...thresholds, inactivityDays: days } })
          }
        />
        <DaysField
          label="Troppo tempo nella stessa fase dopo (giorni)"
          value={thresholds.stageDays}
          onChange={(days) =>
            setPreferences({ thresholds: { ...thresholds, stageDays: days } })
          }
        />
        <DaysField
          label="Richiamare un contatto dopo (giorni di silenzio)"
          value={recallDays}
          onChange={(days) => setPreferences({ recallDays: days })}
        />
      </div>
      <p>
        Valgono per Oggi, Report settimanale, Weekly Dialer e suggerimenti. Il punteggio dei
        contatti mantiene le proprie regole fisse.
      </p>
    </section>
  )
}
