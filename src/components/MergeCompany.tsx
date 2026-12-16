import { useState } from 'react'
import { mergePreview } from '../crm/companies.ts'
import { ownerName } from '../crm/model.ts'
import type { Company } from '../crm/model.ts'
import type { Crm } from '../crm/useCrm.ts'
import { ConfirmButton } from './ConfirmButton.tsx'
import { ExportButton } from './ExportButton.tsx'

const labels = {
  name: 'Nome',
  industry: 'Settore',
  size: 'Dimensione',
  location: 'Sede',
  website: 'Sito web',
  linkedin: 'LinkedIn',
  ownerId: 'Responsabile',
}

/** Unisce `from` in `into`, dopo aver mostrato cosa si sposta e cosa si perde. */
export function MergeCompany({
  from,
  into,
  crm,
  onMerged,
}: {
  from: Company
  into: Company
  crm: Crm
  onMerged: () => void
}) {
  const [failed, setFailed] = useState(false)
  const { contacts, opportunities, appointments, discarded } = mergePreview(crm, from, into)
  const show = (field: keyof typeof labels, company: Company) =>
    field === 'ownerId' ? ownerName(crm.salespeople, company.ownerId) : company[field]

  return (
    <>
      <div className="item-actions">
        <ConfirmButton
          label="Unisci in questa azienda"
          ariaLabel={`Unisci ${from.name} in ${into.name}`}
          confirmLabel="Sì, unisci"
          question={
            <div>
              <p>
                "{from.name}" verrà unita a "{into.name}". Passano a "{into.name}":
                contatti {contacts}, trattative {opportunities}, appuntamenti{' '}
                {appointments}.
              </p>
              <p>Dati di "{from.name}" che non verranno tenuti:</p>
              <ul>
                {discarded.map((field) => (
                  <li key={field}>
                    {labels[field]}: {show(field, from)} (resta {show(field, into)})
                  </li>
                ))}
              </ul>
              <p>
                Prima di unire l'app salva una copia dei dati: dalla pagina Aziende
                puoi annullare l'ultima unione. Per conservarli anche fuori dal
                browser, esportali ora. Le altre modifiche non salvate in questa
                scheda si perdono.
              </p>
              <div className="item-actions">
                <ExportButton data={crm} />
              </div>
            </div>
          }
          onConfirm={() => {
            // Dopo l'unione i campi aperti mostrerebbero dati superati.
            if (crm.mergeCompanies(from.id, into.id)) onMerged()
            else setFailed(true)
          }}
        />
      </div>
      {failed && (
        <p role="alert">
          Unione non eseguita: non è stato possibile salvare la copia dei dati.
        </p>
      )}
    </>
  )
}

/** Ricorda l'ultima unione finché si può annullare. */
export function UndoMerge({ crm }: { crm: Crm }) {
  const [message, setMessage] = useState('')
  const merge = crm.lastMerge()

  return (
    <>
      {merge && (
        <div className="undo-merge">
          <p>
            Ultima unione: "{merge.from}" in "{merge.into}",{' '}
            {new Date(merge.at).toLocaleString('it-IT', {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
            .
          </p>
          <div className="item-actions">
            <ConfirmButton
              label="Annulla l'ultima unione"
              confirmLabel="Sì, annulla l'unione"
              question={
                <div>
                  <p>
                    Tutto il CRM torna com'era prima dell'unione. Si perdono anche le
                    modifiche fatte dopo, importazioni comprese: per conservarle,
                    esporta prima i dati.
                  </p>
                  <div className="item-actions">
                    <ExportButton data={crm} />
                  </div>
                </div>
              }
              onConfirm={() =>
                setMessage(
                  crm.undoMerge()
                    ? `Unione annullata: "${merge.from}" è di nuovo un'azienda separata.`
                    : 'Unione non annullata: non è stato possibile leggere la copia o salvare i dati.',
                )
              }
            />
          </div>
        </div>
      )}
      <p role="status">{message}</p>
    </>
  )
}
