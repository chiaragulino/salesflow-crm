import { useState } from 'react'
import { readBackup } from '../crm/backup.ts'
import type { CrmData } from '../crm/model.ts'
import { BEFORE_IMPORT_KEY } from '../crm/storage.ts'
import type { Loaded } from '../crm/storage.ts'
import type { Crm } from '../crm/useCrm.ts'
import { ConfirmButton } from './ConfirmButton.tsx'
import { ExportButton } from './ExportButton.tsx'
import { UndoMerge } from './MergeCompany.tsx'
import { PageHead } from './PageHead.tsx'
import { RepairList } from './RepairList.tsx'

/** Quante voci contengono i dati, per confrontare il CRM con un file. */
function Contents({ data }: { data: CrmData }) {
  const counts = [
    ['Aziende', data.companies.length],
    ['Contatti', data.contacts.length],
    ['Trattative', data.opportunities.length],
    ['Attività', data.activities.length],
    ['Appuntamenti', data.appointments.length],
    ['Bozze email', data.drafts.length],
    ['Commerciali', data.salespeople.length],
  ]
  return (
    <dl className="facts">
      {counts.map(([label, count]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{count}</dd>
        </div>
      ))}
    </dl>
  )
}

export function DataBackup({ crm }: { crm: Crm }) {
  const [file, setFile] = useState<(Loaded & { name: string }) | null>(null)
  const [message, setMessage] = useState('')
  const hasImport = localStorage.getItem(BEFORE_IMPORT_KEY) !== null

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
    <>
      <PageHead
        title="Dati e copie"
        subtitle="I dati stanno solo in questo browser: esportali ogni tanto."
      />

      <p className={message ? 'notice' : undefined} role="status">
        {message}
      </p>

      <div className="stack">
        <section className="card" aria-labelledby="now-title">
          <h2 id="now-title">Nel CRM ora</h2>
          <Contents data={crm} />
        </section>

        <section className="card" aria-labelledby="export-title">
          <h2 id="export-title">Esporta</h2>
          <p>
            Scarica un file con tutti i dati, da tenere come copia o da portare in
            un altro browser. Contiene dati personali: conservalo in un posto
            sicuro.
          </p>
          <div className="item-actions">
            <ExportButton data={crm} />
          </div>
        </section>

        <section className="card" aria-labelledby="import-title">
          <h2 id="import-title">Importa</h2>
          <p>
            Scegli un file esportato da SalesFlow AI. Prima di sostituire i dati
            vedi cosa contiene e confermi.
          </p>
          <div className="item-actions">
            <input
              type="file"
              aria-label="File da importare"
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
          </div>
          {file && (
            <div className="import-preview">
              <h3>Contenuto di "{file.name}"</h3>
              <Contents data={file.data} />
              <RepairList repairs={file.repairs} />
              <div className="item-actions">
                <ConfirmButton
                  label="Sostituisci i dati attuali"
                  question="Il file prende il posto di tutti i dati attuali, di cui resta una copia nel browser."
                  confirmLabel="Sì, sostituisci"
                  onConfirm={() => replace(file.data, 'Dati importati.')}
                />
                <button type="button" onClick={() => setFile(null)}>
                  Non importare
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="card" aria-labelledby="restore-title">
          <h2 id="restore-title">Ripristina</h2>
          <p>
            L'app salva una copia prima di ogni importazione e di ogni unione di
            aziende: si può tornare all'ultima.
          </p>
          {!hasImport && crm.lastMerge() === null && (
            <p>Al momento non c'è nulla da ripristinare.</p>
          )}
          {hasImport && (
            <div className="item-actions">
              <ConfirmButton
                label="Annulla l'ultima importazione"
                question="Tornano i dati di prima dell'importazione; le modifiche successive si perdono."
                confirmLabel="Sì, ripristina"
                onConfirm={undo}
              />
            </div>
          )}
          <UndoMerge crm={crm} />
        </section>
      </div>
    </>
  )
}
