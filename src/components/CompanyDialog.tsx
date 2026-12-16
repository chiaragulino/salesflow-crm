import { useState } from 'react'
import {
  companyData,
  companySizes,
  findCompany,
  linkedinUrl,
  newCompany,
  pendingOfCompany,
  similarCompanies,
  webUrl,
} from '../crm/companies.ts'
import {
  formatDate,
  formatEuro,
  isOpen,
  ownerName,
  stageInfo,
  totalValue,
} from '../crm/model.ts'
import type { Company } from '../crm/model.ts'
import { ownerFromValue, ownerToValue } from '../crm/owners.ts'
import type { Crm } from '../crm/useCrm.ts'
import { ArchiveSection } from './Archive.tsx'
import { ContactDialog } from './ContactDialog.tsx'
import { FormDialog } from './FormDialog.tsx'
import { LinkField } from './LinkField.tsx'
import { MergeCompany } from './MergeCompany.tsx'
import { OpportunityDialog } from './OpportunityDialog.tsx'
import { OwnerOptions } from './OwnerOptions.tsx'
import { Timeline } from './Timeline.tsx'

type Opened = { type: 'contact' | 'opportunity'; id: string | null }

export function CompanyDialog({
  company,
  crm,
  onClose,
}: {
  company?: Company
  crm: Crm
  onClose: () => void
}) {
  // Scheda aperta sopra questa; id null = nuova voce
  const [opened, setOpened] = useState<Opened | null>(null)
  const [name, setName] = useState(company?.name ?? '')

  const { contacts, opportunities, activities, appointments } = companyData(
    crm,
    company?.id ?? '',
  )
  const used = contacts.length + opportunities.length + appointments.length > 0
  const open = opportunities.filter(isOpen)
  const similar = similarCompanies(crm.companies, name, company?.id)

  return (
    <>
      <FormDialog
        sheet
        title={company ? company.name : 'Nuova azienda'}
        subtitle={
          company && [company.industry, company.location].filter(Boolean).join(', ')
        }
        facts={
          company && [
            { label: 'Commerciale', value: ownerName(crm.salespeople, company.ownerId) },
            { label: 'Contatti', value: String(contacts.length) },
            {
              label: 'Trattative aperte',
              value: `${formatEuro(totalValue(open))} (${open.length})`,
            },
            {
              label: 'Valore vinto',
              value: formatEuro(
                totalValue(opportunities.filter((item) => item.stage === 'vinto')),
              ),
            },
          ]
        }
        onClose={onClose}
        onDelete={company && !used ? () => crm.deleteCompany(company.id) : undefined}
        deleteWarning="L'azienda verrà eliminata. Non ha contatti, trattative né appuntamenti."
        onSave={(values) =>
          crm.saveCompany({
            ...(company ?? newCompany(crypto.randomUUID(), '')),
            name: values.name,
            industry: values.industry,
            size: values.size,
            location: values.location,
            website: values.website,
            linkedin: values.linkedin,
            ownerId: ownerFromValue(values.owner),
          })
        }
        details={
          company && (
            <>
              {similar.length > 0 && (
                <section className="detail">
                  <h3>Possibili doppioni</h3>
                  <ul>
                    {similar.map((other) => (
                      <li key={other.id}>
                        <strong>{other.name}</strong>
                        <p>
                          {[other.industry, other.location].filter(Boolean).join(', ') ||
                            'Nessun altro dato'}
                        </p>
                        <MergeCompany
                          from={other}
                          into={company}
                          crm={crm}
                          onMerged={onClose}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <section className="detail">
                <h3>Contatti ({contacts.length})</h3>
                <ul>
                  {contacts.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="link"
                        onClick={() => setOpened({ type: 'contact', id: item.id })}
                      >
                        {item.name}
                      </button>
                      <p>
                        {[
                          item.role,
                          ownerName(crm.salespeople, item.ownerId),
                          item.archivedOn && 'in archivio',
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                    </li>
                  ))}
                </ul>
                <div className="item-actions">
                  <button
                    type="button"
                    onClick={() => setOpened({ type: 'contact', id: null })}
                  >
                    Nuovo contatto
                  </button>
                </div>
              </section>
              <section className="detail">
                <h3>Trattative ({opportunities.length})</h3>
                <p>
                  Aperte {formatEuro(totalValue(opportunities.filter(isOpen)))}, vinte{' '}
                  {formatEuro(
                    totalValue(opportunities.filter((item) => item.stage === 'vinto')),
                  )}
                  , perse{' '}
                  {formatEuro(
                    totalValue(opportunities.filter((item) => item.stage === 'perso')),
                  )}
                </p>
                <ul>
                  {opportunities.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="link"
                        onClick={() => setOpened({ type: 'opportunity', id: item.id })}
                      >
                        {item.title}
                      </button>
                      <p>
                        {formatEuro(item.value)}, {stageInfo(item.stage).label}
                        {item.closedOn && `, chiusa il ${formatDate(item.closedOn)}`}.
                        Contatto:{' '}
                        {crm.contacts.find((other) => other.id === item.contactId)?.name}.
                        Responsabile: {ownerName(crm.salespeople, item.ownerId)}
                      </p>
                    </li>
                  ))}
                </ul>
                {contacts.length > 0 ? (
                  <div className="item-actions">
                    <button
                      type="button"
                      onClick={() => setOpened({ type: 'opportunity', id: null })}
                    >
                      Nuova trattativa
                    </button>
                  </div>
                ) : (
                  <p>Per creare una trattativa serve un contatto dell'azienda.</p>
                )}
              </section>
              <Timeline
                activities={activities}
                appointments={appointments}
                crm={crm}
                showContact
              />
              <ArchiveSection
                archivedOn={company.archivedOn}
                blocked={companyBlock(crm, company.id)}
                onArchive={(archive) => crm.archiveCompany(company.id, archive)}
              />
            </>
          )
        }
      >
        <section className="detail">
          <h3>Azienda</h3>
          <div className="fields">
            <label className="full">
              Nome dell'azienda
              <input
                name="name"
                required
                pattern=".*\S.*"
                value={name}
                onChange={(event) => {
                  const text = event.target.value
                  const same = findCompany(crm.companies, text)
                  setName(text)
                  event.target.setCustomValidity(
                    same && same.id !== company?.id
                      ? "Esiste già un'azienda con questo nome."
                      : '',
                  )
                }}
              />
              {!company && similar.length > 0 && (
                <span>
                  Somiglia a {similar.map((item) => item.name).join(', ')}: controlla
                  che non sia la stessa azienda.
                </span>
              )}
            </label>
            <label>
              Settore
              <input name="industry" defaultValue={company?.industry} />
            </label>
            <label>
              Dimensione (dipendenti)
              <select name="size" defaultValue={company?.size ?? ''}>
                <option value="">Non indicata</option>
                {company && company.size && !companySizes.includes(company.size) && (
                  <option>{company.size}</option>
                )}
                {companySizes.map((size) => (
                  <option key={size}>{size}</option>
                ))}
              </select>
            </label>
            <label>
              Sede
              <input name="location" defaultValue={company?.location} />
            </label>
            <label>
              Commerciale responsabile
              <select
                name="owner"
                defaultValue={ownerToValue(company?.ownerId ?? null)}
              >
                <OwnerOptions
                  salespeople={crm.salespeople}
                  currentId={company?.ownerId}
                />
              </select>
            </label>
          </div>
        </section>
        <section className="detail">
          <h3>Presenza online</h3>
          <div className="fields">
            <LinkField
              name="website"
              label="Sito web"
              openLabel="Apri il sito"
              error="Scrivi un indirizzo web valido, per esempio www.azienda.it."
              defaultValue={company?.website}
              toUrl={webUrl}
            />
            <LinkField
              name="linkedin"
              label="Pagina LinkedIn"
              openLabel="Apri la pagina su LinkedIn"
              error="Scrivi un indirizzo di linkedin.com."
              defaultValue={company?.linkedin}
              toUrl={linkedinUrl}
            />
          </div>
        </section>
      </FormDialog>
      {company && opened?.type === 'contact' && (
        <ContactDialog
          key={opened.id ?? 'new'}
          contact={contacts.find((item) => item.id === opened.id)}
          companyId={company.id}
          crm={crm}
          onClose={() => setOpened(null)}
        />
      )}
      {company && opened?.type === 'opportunity' && (
        <OpportunityDialog
          key={opened.id ?? 'new'}
          opportunity={opportunities.find((item) => item.id === opened.id)}
          contactId={contacts.length === 1 ? contacts[0].id : undefined}
          companyId={company.id}
          crm={crm}
          onClose={() => setOpened(null)}
        />
      )}
    </>
  )
}

function companyBlock(crm: Crm, id: string) {
  const { contacts, open, meetings } = pendingOfCompany(crm, id)
  const parts = [
    contacts > 0 && `contatti attivi ${contacts}`,
    open > 0 && `trattative aperte ${open}`,
    meetings > 0 && `appuntamenti da svolgere ${meetings}`,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(', ') : null
}
