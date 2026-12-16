import { useState } from 'react'
import { metricsOf, noFilters } from '../crm/analytics.ts'
import { activityDay, formatDate } from '../crm/model.ts'
import type { Salesperson } from '../crm/model.ts'
import type { Crm } from '../crm/useCrm.ts'
import { ConfirmButton } from './ConfirmButton.tsx'
import { FilterChips } from './FilterChips.tsx'
import { FormDialog } from './FormDialog.tsx'
import { OpportunityDialog } from './OpportunityDialog.tsx'
import { OwnerDeals } from './OwnerDeals.tsx'

export function Salespeople({ crm }: { crm: Crm }) {
  // Id del commerciale aperto, oppure 'new'
  const [editing, setEditing] = useState<string | null>(null)
  const [status, setStatus] = useState<'attivi' | 'disattivati' | 'tutti'>('attivi')
  // Commerciale di cui si consultano trattative e attività
  const [shownId, setShownId] = useState<string | null>(null)
  const [dealId, setDealId] = useState<string | null>(null)

  const active = crm.salespeople.filter((item) => item.active)
  const rows =
    status === 'tutti'
      ? crm.salespeople
      : crm.salespeople.filter((item) => item.active === (status === 'attivi'))
  const shown = crm.salespeople.find((item) => item.id === shownId)

  return (
    <>
      <div className="card-head settings-head">
        <div>
          <h2>Commerciali e team</h2>
          <p>
            Chi viene disattivato resta dove è già assegnato e conserva il suo storico, ma non
            si può più scegliere.
          </p>
        </div>
        <button className="primary" onClick={() => setEditing('new')}>
          + Nuovo commerciale
        </button>
      </div>
      <div className="card list">
        <FilterChips
          label="Filtra per stato"
          options={[
            { id: 'attivi', label: 'Attivi', count: active.length },
            {
              id: 'disattivati',
              label: 'Disattivati',
              count: crm.salespeople.length - active.length,
            },
            { id: 'tutti', label: 'Tutti', count: crm.salespeople.length },
          ]}
          value={status}
          onChange={setStatus}
        />

        {rows.length === 0 ? (
          <p className="empty-list">
            {crm.salespeople.length === 0
              ? 'Non ci sono commerciali. Aggiungi il primo.'
              : 'Nessun commerciale in questo elenco.'}
          </p>
        ) : (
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
                {rows.map((item) => {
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
                        <div className="row-actions">
                        <button
                          aria-label={`Trattative e attività di ${item.name}`}
                          onClick={() => setShownId(item.id)}
                        >
                          Consulta
                        </button>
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
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
        )}
      </div>

      {shown && (
        <div className="card shown-person">
          <OwnerDeals
            key={shown.id}
            id={shown.id}
            name={shown.name}
            crm={crm}
            filters={noFilters}
            onOpenDeal={setDealId}
            onClose={() => setShownId(null)}
          />
          <History id={shown.id} crm={crm} />
        </div>
      )}
      {dealId && (
        <OpportunityDialog
          key={dealId}
          opportunity={crm.opportunities.find((item) => item.id === dealId)}
          crm={crm}
          onClose={() => setDealId(null)}
        />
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

const HISTORY_SHOWN = 10

/** Attività e appuntamenti svolti da una persona, anche se ora è disattivata. */
function History({ id, crm }: { id: string; crm: Crm }) {
  const items = [
    ...crm.activities
      .filter((item) => item.ownerId === id && item.status === 'completata')
      .map((item) => ({ ...item, day: activityDay(item) })),
    ...crm.appointments
      .filter((item) => item.ownerId === id && item.status === 'svolto')
      .map((item) => ({ ...item, day: item.date })),
  ].sort((a, b) => b.day.localeCompare(a.day))
  return (
    <section className="tasks" aria-labelledby="history-title">
      <h3 id="history-title">Attività svolte ({items.length})</h3>
      {items.length === 0 ? (
        <p>Nessuna attività registrata a suo nome.</p>
      ) : (
        <ul>
          {items.slice(0, HISTORY_SHOWN).map((item) => (
            <li key={item.id}>
              {item.title}
              <p>
                {[
                  crm.contacts.find((contact) => contact.id === item.contactId)?.name,
                  formatDate(item.day),
                ]
                  .filter(Boolean)
                  .join(', ')}
              </p>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">
        {items.length > HISTORY_SHOWN && `Le ultime ${HISTORY_SHOWN}. `}
        Nelle attività completate prima che l'app registrasse l'autore, questo non è
        indicato.
      </p>
    </section>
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
