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
import { scoreContact } from '../crm/scoring.ts'
import type { Crm } from '../crm/useCrm.ts'
import { FormDialog } from './FormDialog.tsx'
import { ownerFromValue, ownerToValue } from '../crm/owners.ts'
import { OwnerOptions } from './OwnerOptions.tsx'
import { OpportunityDialog } from './OpportunityDialog.tsx'
import { ScoreDetails } from './ScoreDetails.tsx'
import { Timeline } from './Timeline.tsx'

function deleteWarning(opportunities: number, activities: number, drafts: number) {
  const linked = [
    opportunities > 0 &&
      (opportunities === 1 ? '1 trattativa' : `${opportunities} trattative`),
    activities > 0 && `${activities} attività in timeline`,
    drafts > 0 && (drafts === 1 ? '1 bozza email' : `${drafts} bozze email`),
  ].filter(Boolean)
  return linked.length === 0
    ? 'Il contatto verrà eliminato.'
    : `Il contatto verrà eliminato insieme a: ${linked.join(', ')}.`
}

export function ContactDialog({
  contact,
  crm,
  onClose,
}: {
  contact?: Contact
  crm: Crm
  onClose: () => void
}) {
  // Id della trattativa aperta sopra questa scheda, oppure 'new'
  const [opened, setOpened] = useState<string | null>(null)

  const mine = (item: { contactId: string }) => item.contactId === contact?.id
  const opportunities = crm.opportunities.filter(mine)
  const open = opportunities.filter(isOpen)
  const valueIn = (stage: Stage) =>
    formatEuro(totalValue(opportunities.filter((item) => item.stage === stage)))
  const activities = crm.activities.filter(mine)
  const drafts = crm.drafts.filter(mine)

  return (
    <>
      <FormDialog
        title={contact ? contact.name : 'Nuovo contatto'}
        onClose={onClose}
        onDelete={contact && (() => crm.deleteContact(contact.id))}
        deleteWarning={deleteWarning(
          opportunities.length,
          activities.length,
          drafts.length,
        )}
        onSave={(values) =>
          crm.saveContact({
            id: contact?.id ?? crypto.randomUUID(),
            name: values.name,
            company: values.company,
            role: values.role,
            email: values.email,
            phone: values.phone,
            status: values.status as ContactStatus,
            source: values.source as Source,
            lastContact: values.lastContact,
            ownerId: ownerFromValue(values.owner),
          })
        }
        details={
          contact && (
            <>
              <section className="detail">
                <h3>Opportunità</h3>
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
              <ScoreDetails score={scoreContact(contact, crm)} />
              <Timeline activities={activities} crm={crm} />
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
        <div className="fields">
          <label className="full">
            Commerciale assegnato
            <select
              name="owner"
              required
              defaultValue={contact ? ownerToValue(contact.ownerId) : ''}
            >
              {!contact && (
                <option value="" disabled>
                  Scegli un commerciale o "Non assegnato"
                </option>
              )}
              <OwnerOptions
                salespeople={crm.salespeople}
                currentId={contact?.ownerId}
              />
            </select>
          </label>
          <label>
            Nome e cognome
            <input name="name" required pattern=".*\S.*" defaultValue={contact?.name} />
          </label>
          <label>
            Azienda
            <input name="company" required pattern=".*\S.*" defaultValue={contact?.company} />
          </label>
          <label>
            Ruolo
            <input name="role" defaultValue={contact?.role} />
          </label>
          <label>
            Email
            <input name="email" type="email" defaultValue={contact?.email} />
          </label>
          <label>
            Telefono
            <input name="phone" type="tel" defaultValue={contact?.phone} />
          </label>
          <label>
            Ultimo contatto
            <input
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
