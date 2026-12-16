import { useState } from 'react'
import { writeBackup } from '../crm/backup.ts'
import { dateFromToday } from '../crm/model.ts'
import type { CrmData } from '../crm/model.ts'
import { downloadText } from '../download.ts'

export function ExportButton({ data }: { data: CrmData }) {
  const [started, setStarted] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => {
          // Solo i dati: chi chiama può passare un oggetto che contiene altro.
          const { salespeople, companies, contacts, opportunities, activities, appointments, drafts } =
            data
          downloadText(
            `salesflow-${dateFromToday(0)}.json`,
            writeBackup({
              salespeople,
              companies,
              contacts,
              opportunities,
              activities,
              appointments,
              drafts,
            }),
          )
          setStarted(true)
        }}
      >
        Esporta i dati
      </button>
      <span role="status">
        {started && 'Esportazione avviata: controlla i download del browser.'}
      </span>
    </>
  )
}
