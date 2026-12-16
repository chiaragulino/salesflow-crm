import { useState } from 'react'
import { companyData, companySizes, similarCompanies } from '../crm/companies.ts'
import { formatEuro, isOpen, ownerName, totalValue } from '../crm/model.ts'
import { ALL_OWNERS, matchesOwner } from '../crm/owners.ts'
import type { Crm } from '../crm/useCrm.ts'
import { ArchiveFilter } from './Archive.tsx'
import { CompanyDialog } from './CompanyDialog.tsx'
import { EmptyList } from './EmptyList.tsx'
import { UndoMerge } from './MergeCompany.tsx'
import { OwnerFilter } from './OwnerOptions.tsx'
import { PageHead } from './PageHead.tsx'

export function Companies({ crm }: { crm: Crm }) {
  const [query, setQuery] = useState('')
  const [owner, setOwner] = useState<string>(ALL_OWNERS)
  const [industry, setIndustry] = useState('')
  const [size, setSize] = useState('')
  const [archived, setArchived] = useState(false)
  // Id dell'azienda aperta, oppure 'new'
  const [editing, setEditing] = useState<string | null>(null)

  const active = crm.companies.filter((item) => item.archivedOn === null)
  const unassigned = active.filter((item) => item.ownerId === null).length
  const search = query.trim().toLowerCase()
  const industries = [
    ...new Set(crm.companies.map((item) => item.industry.trim()).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, 'it'))
  const rows = crm.companies
    .filter(
      (company) =>
        (company.archivedOn !== null) === archived &&
        matchesOwner(owner, company.ownerId) &&
        (industry === '' || company.industry.trim() === industry) &&
        (size === '' || company.size === size) &&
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
      <PageHead
        title="Aziende"
        subtitle={`Attive ${active.length}${unassigned > 0 ? `, senza commerciale ${unassigned}` : ''}. In ordine alfabetico.`}
      >
        <button className="primary" onClick={() => setEditing('new')}>
          + Nuova azienda
        </button>
      </PageHead>

      <UndoMerge crm={crm} />

      <div className="card list">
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
          <select
            aria-label="Filtra per settore"
            value={industry}
            onChange={(event) => setIndustry(event.target.value)}
          >
            <option value="">Tutti i settori</option>
            {industries.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            aria-label="Filtra per dimensione"
            value={size}
            onChange={(event) => setSize(event.target.value)}
          >
            <option value="">Tutte le dimensioni</option>
            {companySizes.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <ArchiveFilter
            label="Aziende attive o archiviate"
            options={['Attive', 'Archiviate']}
            value={archived}
            onChange={setArchived}
          />
          <span className="count" role="status">
            {rows.length} di {crm.companies.length}
          </span>
        </div>

        {rows.length === 0 ? (
          <EmptyList
            isEmpty={crm.companies.length === 0}
            emptyText="Non ci sono aziende. Aggiungi la prima."
            filteredText="Nessuna azienda corrisponde a ricerca e filtri."
            onReset={() => {
              setQuery('')
              setOwner(ALL_OWNERS)
              setIndustry('')
              setSize('')
              setArchived(false)
            }}
          />
        ) : (
          <table>
            <thead>
              <tr>
                <th>Azienda</th>
                <th className="roomy-only">Settore</th>
                <th className="roomy-only">Dimensione</th>
                <th className="roomy-only">Sede</th>
                <th>Commerciale</th>
                <th className="wide-only number">Contatti</th>
                <th className="number">Trattative aperte</th>
                <th className="wide-only number">Valore vinto</th>
                <th className="wide-only row-end">
                  <span className="hidden-text">Azioni</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ company, contacts, open, won, similar }) => (
                <tr key={company.id}>
                  <td>
                    <button className="link" onClick={() => setEditing(company.id)}>
                      {company.name}
                    </button>
                    {similar && <span className="badge">Possibile doppione</span>}
                    <div className="compact-info">
                      {[
                        company.industry,
                        company.size && `${company.size} dipendenti`,
                        company.location,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </div>
                  </td>
                  <td className="roomy-only">{company.industry || 'n.d.'}</td>
                  <td className="roomy-only">{company.size || 'n.d.'}</td>
                  <td className="roomy-only">{company.location || 'n.d.'}</td>
                  <td>
                    <span className={company.ownerId === null ? 'badge' : undefined}>
                      {ownerName(crm.salespeople, company.ownerId)}
                    </span>
                  </td>
                  <td className="wide-only number">{contacts}</td>
                  <td className="number">
                    {open.length > 0
                      ? `${formatEuro(totalValue(open))} (${open.length})`
                      : 'Nessuna'}
                  </td>
                  <td className="wide-only number">
                    <strong>{formatEuro(totalValue(won))}</strong>
                  </td>
                  <td className="wide-only row-end">
                    <button
                      aria-label={`Apri la scheda di ${company.name}`}
                      onClick={() => setEditing(company.id)}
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
