import { useState } from 'react'
import { companyName, linkedinUrl } from '../crm/companies.ts'
import { dateFromToday, formatDate, ownerName } from '../crm/model.ts'
import type { Prospect } from '../crm/model.ts'
import { ALL_OWNERS, matchesOwner } from '../crm/owners.ts'
import {
  prospectStatusLabel,
  prospectStatuses,
  sortedInteractions,
} from '../crm/prospects.ts'
import type { Crm } from '../crm/useCrm.ts'
import { ContactDialog } from './ContactDialog.tsx'
import { EmptyList } from './EmptyList.tsx'
import { FilterChips } from './FilterChips.tsx'
import { OwnerFilter } from './OwnerOptions.tsx'
import { PageHead } from './PageHead.tsx'
import { ProspectDialog } from './ProspectDialog.tsx'

type Status = Prospect['status'] | 'tutti'

/** Prospect e contatti presi a mano da LinkedIn: nessun collegamento automatico. */
export function LinkedIn({ crm }: { crm: Crm }) {
  const [query, setQuery] = useState('')
  const [owner, setOwner] = useState<string>(ALL_OWNERS)
  const [status, setStatus] = useState<Status>('tutti')
  // Id del prospect aperto, oppure 'new'
  const [editing, setEditing] = useState<string | null>(null)
  const [contactId, setContactId] = useState<string | null>(null)

  const today = dateFromToday(0)
  const search = query.trim().toLowerCase()
  const found = crm.prospects.filter(
    (item) =>
      matchesOwner(owner, item.ownerId) &&
      [item.name, item.company, item.role].some((text) =>
        text.toLowerCase().includes(search),
      ),
  )
  const rows = found
    .filter((item) => status === 'tutti' || item.status === status)
    .sort((a, b) => a.name.localeCompare(b.name, 'it'))
  const contacts = crm.contacts
    .filter(
      (item) =>
        item.archivedOn === null &&
        matchesOwner(owner, item.ownerId) &&
        (item.source === 'LinkedIn' || linkedinUrl(item.linkedin) !== null),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'it'))

  return (
    <>
      <PageHead
        title="LinkedIn"
        subtitle="Prospect e interazioni registrati a mano: l'app non è collegata a LinkedIn."
      >
        <button className="primary" onClick={() => setEditing('new')}>
          Nuovo prospect
        </button>
      </PageHead>

      <div className="stack">
        <section className="card list" aria-labelledby="prospects-title">
          <h2 id="prospects-title">Prospect</h2>
          <FilterChips<Status>
            label="Filtra per stato"
            options={[
              { id: 'tutti' as const, label: 'Tutti', count: found.length },
              ...prospectStatuses.map((item) => ({
                ...item,
                count: found.filter((other) => other.status === item.id).length,
              })),
            ]}
            value={status}
            onChange={setStatus}
          />
          <div className="filters">
            <input
              type="search"
              aria-label="Cerca prospect"
              placeholder="Cerca nome, azienda o ruolo"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <OwnerFilter salespeople={crm.salespeople} value={owner} onChange={setOwner} />
            <span className="count" role="status">
              {rows.length} di {crm.prospects.length}
            </span>
          </div>
          {rows.length === 0 ? (
            <EmptyList
              isEmpty={crm.prospects.length === 0}
              emptyText="Non ci sono prospect. Aggiungi la prima persona individuata su LinkedIn."
              filteredText="Nessun prospect corrisponde a ricerca e filtri."
              onReset={() => {
                setQuery('')
                setOwner(ALL_OWNERS)
                setStatus('tutti')
              }}
            />
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Prospect</th>
                  <th>Stato</th>
                  <th className="wide-only">Ultima interazione</th>
                  <th>Prossimo passo</th>
                  <th className="wide-only">Commerciale</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((item) => {
                  const last = sortedInteractions(item)[0]
                  const late = item.nextDate !== '' && item.nextDate < today
                  return (
                    <tr key={item.id}>
                      <td>
                        <button className="link" onClick={() => setEditing(item.id)}>
                          {item.name}
                        </button>
                        <div>{[item.role, item.company].filter(Boolean).join(', ')}</div>
                      </td>
                      <td>{prospectStatusLabel(item.status)}</td>
                      <td className="wide-only">
                        {last ? last.kind : 'Nessuna'}
                        {last && <div>{formatDate(last.date)}</div>}
                      </td>
                      <td>
                        {item.nextStep || 'Da definire'}
                        {item.nextDate && (
                          <div className={late ? 'late' : undefined}>
                            {late && 'Scaduto il '}
                            {formatDate(item.nextDate)}
                          </div>
                        )}
                      </td>
                      <td className="wide-only">{ownerName(crm.salespeople, item.ownerId)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </section>

        <section className="card" aria-labelledby="linkedin-contacts">
          <h2 id="linkedin-contacts">
            Contatti del CRM su LinkedIn <span className="tally">{contacts.length}</span>
          </h2>
          <p>
            {contacts.length === 0
              ? 'Nessuno, per ora. Qui compaiono i contatti arrivati da LinkedIn o con il profilo indicato nella scheda.'
              : 'Arrivati da LinkedIn, oppure con il profilo indicato nella scheda.'}
          </p>
          <ul className="agenda">
            {contacts.map((item) => {
              const url = linkedinUrl(item.linkedin)
              return (
                <li key={item.id}>
                  <div>
                    <button className="link" onClick={() => setContactId(item.id)}>
                      {item.name}
                    </button>
                    <p>
                      {[item.role, companyName(crm.companies, item.companyId)]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </div>
                  <span>
                    {url ? (
                      <a href={url} target="_blank" rel="noreferrer">
                        Apri il profilo
                      </a>
                    ) : (
                      'Profilo non indicato'
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      </div>

      {editing && (
        <ProspectDialog
          key={editing}
          prospect={crm.prospects.find((item) => item.id === editing)}
          crm={crm}
          onOpenContact={(id) => {
            setEditing(null)
            setContactId(id)
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {contactId && (
        <ContactDialog
          key={contactId}
          contact={crm.contacts.find((item) => item.id === contactId)}
          crm={crm}
          onClose={() => setContactId(null)}
        />
      )}
    </>
  )
}
