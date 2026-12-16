import { useState } from 'react'
import {
  contactStatuses,
  formatDate,
  formatEuro,
  isOpen,
  ownerName,
  totalValue,
} from '../crm/model.ts'
import type { ContactStatus, Opportunity } from '../crm/model.ts'
import { companyName } from '../crm/companies.ts'
import { ALL_OWNERS, matchesOwner } from '../crm/owners.ts'
import { scoreContact } from '../crm/scoring.ts'
import type { Crm } from '../crm/useCrm.ts'
import { ArchiveFilter } from './Archive.tsx'
import { CompanyDialog } from './CompanyDialog.tsx'
import { ContactDialog } from './ContactDialog.tsx'
import { EmptyList } from './EmptyList.tsx'
import { FilterChips } from './FilterChips.tsx'
import { OwnerFilter } from './OwnerOptions.tsx'
import { PageHead } from './PageHead.tsx'

const statusLabel = (status: ContactStatus) =>
  contactStatuses.find((item) => item.id === status)?.label

const openText = (open: Opportunity[]) =>
  open.length > 0 ? `${formatEuro(totalValue(open))} (${open.length})` : 'Nessuna'

export function Contacts({ crm }: { crm: Crm }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'tutti' | ContactStatus>('tutti')
  const [owner, setOwner] = useState<string>(ALL_OWNERS)
  // Id del contatto aperto, oppure 'new'
  const [editing, setEditing] = useState<string | null>(null)
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [archived, setArchived] = useState(false)

  const active = crm.contacts.filter((item) => item.archivedOn === null)
  const unassigned = active.filter((item) => item.ownerId === null).length
  const search = query.trim().toLowerCase()
  // I conteggi degli stati tengono conto di tutti gli altri filtri.
  const found = crm.contacts.filter(
    (contact) =>
      (contact.archivedOn !== null) === archived &&
      matchesOwner(owner, contact.ownerId) &&
      [
        contact.name,
        companyName(crm.companies, contact.companyId),
        contact.email,
      ].some((text) => text.toLowerCase().includes(search)),
  )
  const statuses = [
    { id: 'tutti' as const, label: 'Tutti', count: found.length },
    ...contactStatuses.map((item) => ({
      ...item,
      count: found.filter((contact) => contact.status === item.id).length,
    })),
  ]
  const rows = found
    .filter((contact) => status === 'tutti' || contact.status === status)
    .map((contact) => ({
      contact,
      company: companyName(crm.companies, contact.companyId),
      score: scoreContact(contact, crm),
      open: crm.opportunities.filter(
        (item) => item.contactId === contact.id && isOpen(item),
      ),
    }))
    .sort((a, b) => b.score.total - a.score.total)

  return (
    <>
      <PageHead
        title="Contatti"
        subtitle={`Attivi ${active.length}${unassigned > 0 ? `, senza commerciale ${unassigned}` : ''}. In ordine di punteggio.`}
      >
        <button className="primary" onClick={() => setEditing('new')}>
          + Nuovo contatto
        </button>
      </PageHead>

      <div className="card list">
        <div className="filters">
          <input
            type="search"
            aria-label="Cerca contatti"
            placeholder="Cerca nome, azienda o email"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <OwnerFilter
            salespeople={crm.salespeople}
            value={owner}
            onChange={setOwner}
          />
          <ArchiveFilter
            label="Contatti attivi o archiviati"
            options={['Attivi', 'Archiviati']}
            value={archived}
            onChange={setArchived}
          />
        </div>
        <FilterChips
          label="Filtra per stato"
          options={statuses}
          value={status}
          onChange={setStatus}
        />

        {rows.length === 0 ? (
          <EmptyList
            isEmpty={crm.contacts.length === 0}
            emptyText="Non ci sono contatti. Aggiungi il primo."
            filteredText="Nessun contatto corrisponde a ricerca e filtri."
            onReset={() => {
              setQuery('')
              setStatus('tutti')
              setOwner(ALL_OWNERS)
              setArchived(false)
            }}
          />
        ) : (
          <table>
            <thead>
              <tr>
                <th>Contatto</th>
                <th className="wide-only">Stato</th>
                <th>Commerciale</th>
                <th className="wide-only">Ultimo contatto</th>
                <th className="wide-only number">Trattative aperte</th>
                <th className="number">Punteggio</th>
                <th className="wide-only row-end">
                  <span className="hidden-text">Azioni</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ contact, company, score, open }) => (
                <tr key={contact.id}>
                  <td>
                    <button className="link" onClick={() => setEditing(contact.id)}>
                      {contact.name}
                    </button>
                    <div>
                      {company ? (
                        <button
                          className="link"
                          aria-label={`Azienda ${company}`}
                          onClick={() => setCompanyId(contact.companyId)}
                        >
                          {company}
                        </button>
                      ) : (
                        'Nessuna azienda'
                      )}
                    </div>
                    <div className="compact-info">
                      <div>
                        {statusLabel(contact.status)}, sentito il{' '}
                        {formatDate(contact.lastContact)}
                      </div>
                      <div>Trattative aperte: {openText(open)}</div>
                    </div>
                  </td>
                  <td className="wide-only">{statusLabel(contact.status)}</td>
                  <td>
                    <span className={contact.ownerId === null ? 'badge' : undefined}>
                      {ownerName(crm.salespeople, contact.ownerId)}
                    </span>
                  </td>
                  <td className="wide-only">{formatDate(contact.lastContact)}</td>
                  <td className="wide-only number">{openText(open)}</td>
                  <td className="number">
                    <strong>
                      {score.total}/{score.max}
                    </strong>
                    <div className={`level ${score.level.toLowerCase()}`}>
                      {score.level}
                    </div>
                  </td>
                  <td className="wide-only row-end">
                    <button
                      aria-label={`Apri la scheda di ${contact.name}`}
                      onClick={() => setEditing(contact.id)}
                    >
                      Apri
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {companyId && (
        <CompanyDialog
          key={companyId}
          company={crm.companies.find((item) => item.id === companyId)}
          crm={crm}
          onClose={() => setCompanyId(null)}
        />
      )}
      {editing && (
        <ContactDialog
          key={editing}
          contact={crm.contacts.find((item) => item.id === editing)}
          crm={crm}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
