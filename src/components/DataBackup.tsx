import { useState } from 'react'
import { readBackup, writeBackup } from '../crm/backup.ts'
import { dateFromToday } from '../crm/model.ts'
import type { CrmData } from '../crm/model.ts'
import { BEFORE_IMPORT_KEY } from '../crm/storage.ts'
import type { Loaded } from '../crm/storage.ts'
import type { Crm } from '../crm/useCrm.ts'
import { downloadText } from '../download.ts'
import { ConfirmButton } from './ConfirmButton.tsx'
import { RepairList } from './RepairList.tsx'

const describe = ({ contacts, opportunities, activities, drafts }: CrmData) =>
  `contatti ${contacts.length}, trattative ${opportunities.length}, attività ${activities.length}, bozze ${drafts.length}`

export function DataBackup({ crm }: { crm: Crm }) {
  const [file, setFile] = useState<(Loaded & { name: string }) | null>(null)
  const [message, setMessage] = useState('')
  const { salespeople, contacts, opportunities, activities, drafts } = crm
  const data = { salespeople, contacts, opportunities, activities, drafts }

  function replace(next: CrmData, done: string) {
    setFile(null)
    setMessage(
      crm.replaceData(next)
        ? done
        : 'Importazione annullata: non c\'è spazio per la copia dei dati attuali.',
    )
  }

  function undo() {
    const previous = readBackup(localStorage.getItem(BEFORE_IMPORT_KEY) ?? '')
    if ('error' in previous) setMessage(previous.error)
    else replace(previous.data, 'Dati precedenti ripristinati.')
  }

  return (
    <section className="detail" aria-labelledby="backup-title">
      <h2 id="backup-title">Copia dei dati</h2>
      <p>
        I dati stanno solo in questo browser. Esportali ogni tanto: il file
        contiene dati personali, conservalo in un posto sicuro.
      </p>
      <p>Nel CRM ora: {describe(data)}.</p>
      <div className="item-actions">
        <button
          type="button"
          onClick={() => {
            downloadText(`salesflow-${dateFromToday(0)}.json`, writeBackup(data))
            setMessage('Esportazione avviata: controlla i download del browser.')
          }}
        >
          Esporta i dati
        </button>
        {localStorage.getItem(BEFORE_IMPORT_KEY) !== null && (
          <ConfirmButton
            label="Annulla l'ultima importazione"
            question="Tornano i dati di prima dell'importazione; le modifiche successive si perdono."
            confirmLabel="Sì, ripristina"
            onConfirm={undo}
          />
        )}
      </div>
      <p>
        <label>
          Importa da un file esportato{' '}
          <input
            type="file"
            accept=".json,application/json"
            onChange={async (event) => {
              const input = event.target
              const chosen = input.files?.[0]
              if (!chosen) return
              setFile(null)
              setMessage('')
              const result = readBackup(await chosen.text())
              // Così si può scegliere di nuovo lo stesso file.
              input.value = ''
              if ('error' in result) setMessage(result.error)
              else setFile({ ...result, name: chosen.name })
            }}
          />
        </label>
      </p>
      {file && (
        <div>
          <p>
            "{file.name}" contiene: {describe(file.data)}.
          </p>
          <RepairList repairs={file.repairs} />
          <div className="item-actions">
            <button type="button" onClick={() => setFile(null)}>
              Non importare
            </button>
            <ConfirmButton
              label="Sostituisci i dati attuali"
              question="Il file prende il posto di tutti i dati attuali, di cui resta una copia nel browser."
              confirmLabel="Sì, sostituisci"
              onConfirm={() => replace(file.data, 'Dati importati.')}
            />
          </div>
        </div>
      )}
      <p role="status">{message}</p>
    </section>
  )
}
