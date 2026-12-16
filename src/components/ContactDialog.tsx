import { useState } from 'react'
import {
  contactStatuses,
  dateFromToday,
  formatDate,
  formatEuro,
  isOpen,
  ownerName,
  sources,
  stageInfo,
  totalValue,
} from '../crm/model.ts'
import type { Contact, ContactStatus, Source, Stage } from '../crm/model.ts'
import {
  companyName,
  hasHistory,
  linkedinUrl,
  pendingOfContact,
  sameEmail,
} from '../crm/companies.ts'
import { scoreContact } from '../crm/scoring.ts'
import type { Crm } from '../crm/useCrm.ts'
import { ArchiveSection } from './Archive.tsx'
import { CompanyField } from './CompanyField.tsx'
import { FormDialog } from './FormDialog.tsx'
import { LinkField } from './LinkField.tsx'
import { ownerFromValue, ownerToValue } from '../crm/owners.ts'
import { OwnerOptions } from './OwnerOptions.tsx'
import { OpportunityDialog } from './OpportunityDialog.tsx'
import { ScoreDetails } from './ScoreDetails.tsx'
import { Timeline } from './Timeline.tsx'

function deleteWarning(drafts: number) {
  return drafts === 0
    ? 'Il contatto verrà eliminato.'
    : `Il contatto verrà eliminato insieme a: ${drafts === 1 ? '1 bozza email' : `${drafts} bozze email`}.`
}

function contactBlock(crm: Crm, id: string) {
  const { open, planned, meetings } = pendingOfContact(crm, id)
  const parts = [
    open > 0 && `trattative aperte ${open}`,
    planned > 0 && `attività da fare ${planned}`,
    meetings > 0 && `appuntamenti da svolgere ${meetings}`,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(', ') : null
}

export function ContactDialog({
  contact,
  companyId,
  crm,
  onClose,
}: {
  contact?: Contact
  /** Azienda già scelta per un nuovo contatto */
  companyId?: string
  crm: Crm
  onClose: () => void
}) {
  // Id della trattativa aperta sopra questa scheda, oppure 'new'
  const [opened, setOpened] = useState<string | null>(null)

  const [email, setEmail] = useState(contact?.email ?? '')
  const duplicates = sameEmail(crm.contacts, email, contact?.id)

  const mine = (item: { contactId: string }) => item.contactId === contact?.id
  const opportunities = crm.opportunities.filter(mine)
  const open = opportunities.filter(isOpen)
  const valueIn = (stage: Stage) =>
    formatEuro(totalValue(opportunities.filter((item) => item.stage === stage)))
  const activities = crm.activities.filter(mine)
  const drafts = crm.drafts.filter(mine)
  const score = contact && scoreContact(contact, crm)

  return (
    <>
      <FormDialog
        sheet
        title={contact ? contact.name : 'Nuovo contatto'}
        subtitle={
          contact &&
          [contact.role, companyName(crm.companies, contact.companyId)]
            .filter(Boolean)
            .join(', ')
        }
        facts={
          contact && score && [
            {
              label: 'Stato',
              value: contactStatuses.find((item) => item.id === contact.status)?.label ?? '',
            },
            { label: 'Commerciale', value: ownerName(crm.salespeople, contact.ownerId) },
            { label: 'Ultimo contatto', value: formatDate(contact.lastContact) },
            { label: 'Trattative aperte', value: `${formatEuro(totalValue(open))} (${open.length})` },
            { label: 'Punteggio', value: `${score.total}/${score.max}, ${score.level.toLowerCase()}` },
          ]
        }
        onClose={onClose}
        onDelete={
          contact && !hasHistory(crm, contact.id)
            ? () => crm.deleteContact(contact.id)
            : undefined
        }
        deleteWarning={deleteWarning(drafts.length)}
        onSave={(values) =>
          crm.saveContact(
            {
              id: contact?.id ?? crypto.randomUUID(),
              name: values.name,
              companyId: contact?.companyId ?? null,
              role: values.role,
              email: values.email,
              phone: values.phone,
              status: values.status as ContactStatus,
              source: values.source as Source,
              lastContact: values.lastContact,
              ownerId: ownerFromValue(values.owner),
              linkedin: values.linkedin,
              archivedOn: contact?.archivedOn ?? null,
            },
            values.company,
          )
        }
        details={
          contact && (
            <>
              <section className="detail">
                <h3>Trattative ({opportunities.length})</h3>
                <p>
                  Valore complessivo:{' '}
                  <strong>{formatEuro(totalValue(opportunities))}</strong> su{' '}
                  {opportunities.length}{' '}
                  {opportunities.length === 1 ? 'trattativa' : 'trattative'}
                </p>
                <p>
                  Aperte {formatEuro(totalValue(open))}, vinte {valueIn('vinto')},
                  perse {valueIn('perso')}
                </p>
                <ul>
                  {opportunities.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="link"
                        onClick={() => setOpened(item.id)}
                      >
                        {item.title}
                      </button>
                      <p>
                        {formatEuro(item.value)}, {stageInfo(item.stage).label}
                        {isOpen(item)
                          ? `, probabilità ${item.probability}%`
                          : item.closedOn &&
                            `, chiusa il ${formatDate(item.closedOn)}`}
                        . Responsabile: {ownerName(crm.salespeople, item.ownerId)}
                      </p>
                    </li>
                  ))}
                </ul>
                <div className="item-actions">
                  <button type="button" onClick={() => setOpened('new')}>
                    Nuova trattativa
                  </button>
                </div>
              </section>
              <Timeline
                activities={activities}
                appointments={crm.appointments.filter(mine)}
                newFor={{ contactId: contact.id }}
                crm={crm}
              />
              {score && <ScoreDetails score={score} />}
              <ArchiveSection
                archivedOn={contact.archivedOn}
                blocked={contactBlock(crm, contact.id)}
                onArchive={(archive) => crm.archiveContact(contact.id, archive)}
              />
              {drafts.length > 0 && (
                <p className="detail">
                  {drafts.length === 1
                    ? '1 bozza email salvata'
                    : `${drafts.length} bozze email salvate`}
                  : <a href="#assistente">apri nell'Assistente</a>.
                </p>
              )}
            </>
          )
        }
      >
        <section className="detail">
          <h3>Contatto</h3>
          <div className="fields">
            <label>
              Nome e cognome
              <input name="name" required pattern=".*\S.*" defaultValue={contact?.name} />
            </label>
            <CompanyField
              companies={crm.companies}
              defaultValue={companyName(
                crm.companies,
                contact ? contact.companyId : (companyId ?? null),
              )}
              movesFrom={
                contact && opportunities.length > 0
                  ? companyName(crm.companies, contact.companyId)
                  : ''
              }
            />
            <label>
              Ruolo
              <input name="role" defaultValue={contact?.role} />
            </label>
          </div>
        </section>
        <section className="detail">
          <h3>Recapiti</h3>
          <div className="fields">
            <label>
              Email
              <input
                name="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
              {duplicates.length > 0 && (
                <span>
                  Email già usata da {duplicates.map((item) => item.name).join(', ')}:
                  controlla che non sia la stessa persona.
                </span>
              )}
            </label>
            <label>
              Telefono
              <input name="phone" type="tel" defaultValue={contact?.phone} />
            </label>
            <LinkField
              name="linkedin"
              label="Profilo LinkedIn"
              openLabel="Apri il profilo su LinkedIn"
              error="Scrivi un indirizzo di linkedin.com."
              defaultValue={contact?.linkedin}
              toUrl={linkedinUrl}
            />
          </div>
        </section>
        <section className="detail">
          <h3>Gestione commerciale</h3>
          <div className="fields">
            <label>
              Commerciale assegnato
              <select
                name="owner"
                required
                defaultValue={contact ? ownerToValue(contact.ownerId) : ''}
              >
                {!contact && (
                  <option value="" disabled>
                    Scegli un commerciale
                  </option>
                )}
                {/* "Non assegnato" resta solo a chi lo è già: va completato. */}
                <OwnerOptions
                  required={contact?.ownerId !== null}
                  salespeople={crm.salespeople}
                  currentId={contact?.ownerId}
                />
              </select>
            </label>
            <label>
              Ultimo contatto
              <input
                // Un appuntamento segnato svolto da qui sotto aggiorna la data:
                // il campo riparte da quella, o salvando la sovrascriverebbe.
                key={contact?.lastContact}
                name="lastContact"
                type="date"
                required
                max={dateFromToday(0)}
                defaultValue={contact?.lastContact ?? dateFromToday(0)}
              />
            </label>
            <label>
              Stato
              <select name="status" defaultValue={contact?.status ?? 'lead'}>
                {contactStatuses.map((status) => (
                  <option key={status.id} value={status.id}>
                    {status.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Provenienza
              <select name="source" defaultValue={contact?.source ?? 'Sito web'}>
                {sources.map((source) => (
                  <option key={source}>{source}</option>
                ))}
              </select>
            </label>
          </div>
        </section>
      </FormDialog>
      {opened && contact && (
        <OpportunityDialog
          key={opened}
          opportunity={opportunities.find((item) => item.id === opened)}
          contactId={contact.id}
          crm={crm}
          onClose={() => setOpened(null)}
        />
      )}
    </>
  )
}
