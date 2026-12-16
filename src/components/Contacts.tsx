import { useState } from 'react'
import {
  contactStatuses,
  formatDate,
  formatEuro,
  isOpen,
  ownerName,
  totalValue,
} from '../crm/model.ts'
import type { ContactStatus } from '../crm/model.ts'
import { companyName } from '../crm/companies.ts'
import { ALL_OWNERS, matchesOwner } from '../crm/owners.ts'
import { scoreContact } from '../crm/scoring.ts'
import type { Crm } from '../crm/useCrm.ts'
import { ArchiveFilter } from './Archive.tsx'
import { CompanyDialog } from './CompanyDialog.tsx'
import { ContactDialog } from './ContactDialog.tsx'
import { OwnerFilter } from './OwnerOptions.tsx'
import { PageHead } from './PageHead.tsx'

export function Contacts({ crm }: { crm: Crm }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'tutti' | ContactStatus>('tutti')
  const [owner, setOwner] = useState<string>(ALL_OWNERS)
  // Id del contatto aperto, oppure 'new'
  const [editing, setEditing] = useState<string | null>(null)
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [archived, setArchived] = useState(false)

  const search = query.trim().toLowerCase()
  const rows = crm.contacts
    .filter(
      (contact) =>
        (contact.archivedOn !== null) === archived &&
        (status === 'tutti' || contact.status === status) &&
        matchesOwner(owner, contact.ownerId) &&
        [
          contact.name,
          companyName(crm.companies, contact.companyId),
          contact.email,
        ].some((text) => text.toLowerCase().includes(search)),
    )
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
      <PageHead title="Contatti">
        <button className="primary" onClick={() => setEditing('new')}>
          Nuovo contatto
        </button>
      </PageHead>

      <div className="filters">
        <input
          type="search"
          aria-label="Cerca contatti"
          placeholder="Cerca nome, azienda o email"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select
          aria-label="Filtra per stato"
          value={status}
          onChange={(event) => setStatus(event.target.value as typeof status)}
        >
          <option value="tutti">Tutti gli stati</option>
          {contactStatuses.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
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

      {rows.length === 0 ? (
        <p className="empty">
          {crm.contacts.length === 0
            ? 'Non ci sono contatti. Aggiungi il primo.'
            : 'Nessun contatto corrisponde a ricerca e filtri.'}
        </p>
      ) : (
        <div className="card table-card">
          <table>
            <thead>
              <tr>
                <th>Contatto</th>
                <th>Stato</th>
                <th>Commerciale</th>
                <th className="wide-only">Ultimo contatto</th>
                <th className="wide-only number">Trattative aperte</th>
                <th className="number">Punteggio</th>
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
                  </td>
                  <td>
                    {contactStatuses.find((item) => item.id === contact.status)?.label}
                  </td>
                  <td className={contact.ownerId === null ? 'late' : undefined}>
                    {ownerName(crm.salespeople, contact.ownerId)}
                  </td>
                  <td className="wide-only">{formatDate(contact.lastContact)}</td>
                  <td className="wide-only number">
                    {open.length > 0
                      ? `${formatEuro(totalValue(open))} (${open.length})`
                      : 'Nessuna'}
                  </td>
                  <td className="number">
                    <strong>
                      {score.total}/{score.max}
                    </strong>
                    <div className={`level ${score.level.toLowerCase()}`}>
                      {score.level}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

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
