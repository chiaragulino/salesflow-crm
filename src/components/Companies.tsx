import { useState } from 'react'
import { companyData, similarCompanies } from '../crm/companies.ts'
import { formatEuro, isOpen, ownerName, totalValue } from '../crm/model.ts'
import { ALL_OWNERS, matchesOwner } from '../crm/owners.ts'
import type { Crm } from '../crm/useCrm.ts'
import { ArchiveFilter } from './Archive.tsx'
import { CompanyDialog } from './CompanyDialog.tsx'
import { UndoMerge } from './MergeCompany.tsx'
import { OwnerFilter } from './OwnerOptions.tsx'
import { PageHead } from './PageHead.tsx'

export function Companies({ crm }: { crm: Crm }) {
  const [query, setQuery] = useState('')
  const [owner, setOwner] = useState<string>(ALL_OWNERS)
  const [archived, setArchived] = useState(false)
  // Id dell'azienda aperta, oppure 'new'
  const [editing, setEditing] = useState<string | null>(null)

  const search = query.trim().toLowerCase()
  const rows = crm.companies
    .filter(
      (company) =>
        (company.archivedOn !== null) === archived &&
        matchesOwner(owner, company.ownerId) &&
        [company.name, company.industry, company.location].some((text) =>
          text.toLowerCase().includes(search),
        ),
    )
    .map((company) => {
      const { contacts, opportunities } = companyData(crm, company.id)
      return {
        company,
        contacts: contacts.length,
        open: opportunities.filter(isOpen),
        won: opportunities.filter((item) => item.stage === 'vinto'),
        similar: similarCompanies(crm.companies, company.name, company.id).length > 0,
      }
    })
    .sort((a, b) => a.company.name.localeCompare(b.company.name, 'it'))

  return (
    <>
      <PageHead title="Aziende">
        <button className="primary" onClick={() => setEditing('new')}>
          Nuova azienda
        </button>
      </PageHead>

      <UndoMerge crm={crm} />

      <div className="filters">
        <input
          type="search"
          aria-label="Cerca aziende"
          placeholder="Cerca nome, settore o sede"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <OwnerFilter
          salespeople={crm.salespeople}
          value={owner}
          onChange={setOwner}
        />
        <ArchiveFilter
          label="Aziende attive o archiviate"
          options={['Attive', 'Archiviate']}
          value={archived}
          onChange={setArchived}
        />
      </div>

      {rows.length === 0 ? (
        <p className="empty">
          {crm.companies.length === 0
            ? 'Non ci sono aziende. Aggiungi la prima.'
            : 'Nessuna azienda corrisponde a ricerca e filtri.'}
        </p>
      ) : (
        <div className="card table-card">
          <table>
            <thead>
              <tr>
                <th>Azienda</th>
                <th>Commerciale</th>
                <th className="wide-only number">Contatti</th>
                <th className="number">Trattative aperte</th>
                <th className="wide-only number">Valore vinto</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ company, contacts, open, won, similar }) => (
                <tr key={company.id}>
                  <td>
                    <button className="link" onClick={() => setEditing(company.id)}>
                      {company.name}
                    </button>
                    <div>
                      {[company.industry, company.location].filter(Boolean).join(', ')}
                    </div>
                    {similar && <div className="late">Possibile doppione</div>}
                  </td>
                  <td>{ownerName(crm.salespeople, company.ownerId)}</td>
                  <td className="wide-only number">{contacts}</td>
                  <td className="number">
                    {open.length > 0
                      ? `${formatEuro(totalValue(open))} (${open.length})`
                      : 'Nessuna'}
                  </td>
                  <td className="wide-only number">{formatEuro(totalValue(won))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <CompanyDialog
          key={editing}
          company={crm.companies.find((item) => item.id === editing)}
          crm={crm}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
