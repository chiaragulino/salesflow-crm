import { useState } from 'react'
import { metricsOf, noFilters } from '../crm/analytics.ts'
import type { Salesperson } from '../crm/model.ts'
import type { Crm } from '../crm/useCrm.ts'
import { ConfirmButton } from './ConfirmButton.tsx'
import { FormDialog } from './FormDialog.tsx'
import { PageHead } from './PageHead.tsx'

export function Salespeople({ crm }: { crm: Crm }) {
  // Id del commerciale aperto, oppure 'new'
  const [editing, setEditing] = useState<string | null>(null)

  return (
    <>
      <PageHead
        title="Commerciali"
        subtitle="Un commerciale disattivato resta dove è già assegnato, ma non si può più scegliere."
      >
        <button className="primary" onClick={() => setEditing('new')}>
          Nuovo commerciale
        </button>
      </PageHead>

      {crm.salespeople.length === 0 ? (
        <p className="empty">Non ci sono commerciali. Aggiungi il primo.</p>
      ) : (
        <div className="card table-card">
          <table>
            <thead>
              <tr>
                <th>Commerciale</th>
                <th>Stato</th>
                <th className="wide-only number">Contatti assegnati</th>
                <th className="wide-only number">Trattative aperte</th>
                <th className="number">Azioni</th>
              </tr>
            </thead>
            <tbody>
              {crm.salespeople.map((item) => {
                const { contacts, open } = metricsOf(crm, {
                  ...noFilters,
                  owner: item.id,
                })
                return (
                  <tr key={item.id}>
                    <td>
                      <button className="link" onClick={() => setEditing(item.id)}>
                        {item.name}
                      </button>
                      <div className="email">{item.email}</div>
                    </td>
                    <td>{item.active ? 'Attivo' : 'Disattivato'}</td>
                    <td className="wide-only number">{contacts}</td>
                    <td className="wide-only number">{open}</td>
                    <td className="number">
                      {item.active ? (
                        <ConfirmButton
                          label="Disattiva"
                          ariaLabel={`Disattiva ${item.name}`}
                          question={
                            contacts + open === 0
                              ? 'Nessun contatto o trattativa aperta assegnati.'
                              : `Contatti: ${contacts}, trattative aperte: ${open}. Restano assegnati finché non li cambi.`
                          }
                          confirmLabel="Sì, disattiva"
                          onConfirm={() =>
                            crm.saveSalesperson({ ...item, active: false })
                          }
                        />
                      ) : (
                        <button
                          aria-label={`Riattiva ${item.name}`}
                          onClick={() =>
                            crm.saveSalesperson({ ...item, active: true })
                          }
                        >
                          Riattiva
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <SalespersonDialog
          key={editing}
          salesperson={crm.salespeople.find((item) => item.id === editing)}
          crm={crm}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

function SalespersonDialog({
  salesperson,
  crm,
  onClose,
}: {
  salesperson?: Salesperson
  crm: Crm
  onClose: () => void
}) {
  const isTaken = (name: string) =>
    crm.salespeople.some(
      (item) =>
        item.id !== salesperson?.id &&
        item.name.toLowerCase() === name.trim().toLowerCase(),
    )

  return (
    <FormDialog
      title={salesperson ? salesperson.name : 'Nuovo commerciale'}
      onClose={onClose}
      onSave={(values) =>
        crm.saveSalesperson({
          id: salesperson?.id ?? crypto.randomUUID(),
          name: values.name,
          email: values.email,
          active: salesperson?.active ?? true,
        })
      }
    >
      <div className="fields">
        <label>
          Nome e cognome
          <input
            name="name"
            required
            pattern=".*\S.*"
            defaultValue={salesperson?.name}
            onChange={(event) =>
              event.target.setCustomValidity(
                isTaken(event.target.value)
                  ? 'Esiste già un commerciale con questo nome.'
                  : '',
              )
            }
          />
        </label>
        <label>
          Email
          <input name="email" type="email" defaultValue={salesperson?.email} />
        </label>
      </div>
    </FormDialog>
  )
}
