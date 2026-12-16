import { useState } from 'react'
import { readBackup } from '../crm/backup.ts'
import type { CrmData } from '../crm/model.ts'
import { BEFORE_IMPORT_KEY } from '../crm/storage.ts'
import type { Loaded } from '../crm/storage.ts'
import type { Crm } from '../crm/useCrm.ts'
import { ConfirmButton } from './ConfirmButton.tsx'
import { ExportButton } from './ExportButton.tsx'
import { RepairList } from './RepairList.tsx'

const describe = ({ companies, contacts, opportunities, activities, drafts }: CrmData) =>
  `aziende ${companies.length}, contatti ${contacts.length}, trattative ${opportunities.length}, attività ${activities.length}, bozze ${drafts.length}`

export function DataBackup({ crm }: { crm: Crm }) {
  const [file, setFile] = useState<(Loaded & { name: string }) | null>(null)
  const [message, setMessage] = useState('')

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
      <p>Nel CRM ora: {describe(crm)}.</p>
      <div className="item-actions">
        <ExportButton data={crm} />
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
