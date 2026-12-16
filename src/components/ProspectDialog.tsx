import { companyName, linkedinUrl } from '../crm/companies.ts'
import { dateFromToday, formatDate } from '../crm/model.ts'
import type { Prospect } from '../crm/model.ts'
import {
  interactionKinds,
  lastTouch,
  prospectStatuses,
  sameContacts,
  sortedInteractions,
} from '../crm/prospects.ts'
import type { Crm } from '../crm/useCrm.ts'
import { ConfirmButton } from './ConfirmButton.tsx'
import { FormDialog } from './FormDialog.tsx'
import { LinkField } from './LinkField.tsx'
import { OwnerOptions } from './OwnerOptions.tsx'

export function ProspectDialog({
  prospect,
  crm,
  onOpenContact,
  onClose,
}: {
  prospect?: Prospect
  crm: Crm
  onOpenContact: (id: string) => void
  onClose: () => void
}) {
  return (
    <FormDialog
      title={prospect ? prospect.name : 'Nuovo prospect'}
      onClose={onClose}
      onDelete={prospect && (() => crm.deleteProspect(prospect.id))}
      deleteWarning={`Il prospect e le sue interazioni verranno eliminati.${
        prospect?.contactId ? ' Il contatto collegato resta nel CRM.' : ''
      }`}
      onSave={(values) =>
        crm.saveProspect({
          id: prospect?.id ?? crypto.randomUUID(),
          name: values.name,
          role: values.role,
          company: values.company,
          linkedin: values.linkedin,
          ownerId: values.owner,
          // Convertito resta tale: dipende dal contatto collegato.
          status: (values.status as Prospect['status']) ?? prospect?.status,
          nextStep: values.nextStep,
          nextDate: values.nextDate,
          notes: values.notes,
          contactId: prospect?.contactId ?? null,
          createdOn: prospect ? prospect.createdOn : dateFromToday(0),
          interactions: prospect?.interactions ?? [],
        })
      }
      details={
        prospect && (
          <>
            <Interactions key={prospect.interactions.length} prospect={prospect} crm={crm} />
            <Conversion prospect={prospect} crm={crm} onOpenContact={onOpenContact} />
          </>
        )
      }
    >
      <div className="fields">
        <label>
          Nome e cognome
          <input name="name" required pattern=".*\S.*" defaultValue={prospect?.name} />
        </label>
        <label>
          Ruolo
          <input name="role" defaultValue={prospect?.role} />
        </label>
        <label>
          Azienda
          <input name="company" defaultValue={prospect?.company} />
        </label>
        <LinkField
          name="linkedin"
          label="Profilo LinkedIn"
          openLabel="Apri il profilo su LinkedIn"
          error="Scrivi un indirizzo di linkedin.com."
          defaultValue={prospect?.linkedin}
          toUrl={linkedinUrl}
        />
        <label>
          Commerciale
          <select name="owner" required defaultValue={prospect?.ownerId ?? ''}>
            <option value="" disabled>
              Scegli un commerciale
            </option>
            <OwnerOptions
              required
              salespeople={crm.salespeople}
              currentId={prospect?.ownerId}
            />
          </select>
        </label>
        {prospect?.contactId ? (
          <p>Stato: nel CRM, collegato a un contatto.</p>
        ) : (
          <label>
            Stato
            <select name="status" defaultValue={prospect?.status ?? 'da-contattare'}>
              {prospectStatuses
                .filter((item) => item.id !== 'convertito')
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
            </select>
          </label>
        )}
        <label>
          Prossimo passo
          <input name="nextStep" defaultValue={prospect?.nextStep} />
        </label>
        <label>
          Data del prossimo passo
          <input name="nextDate" type="date" defaultValue={prospect?.nextDate} />
        </label>
        <label className="full">
          Note
          <textarea name="notes" rows={3} defaultValue={prospect?.notes} />
        </label>
      </div>
    </FormDialog>
  )
}

/** La chiave cambia a ogni interazione salvata: il modulo riparte vuoto. */
function Interactions({ prospect, crm }: { prospect: Prospect; crm: Crm }) {
  const items = sortedInteractions(prospect)
  return (
    <section className="detail">
      <h3>Interazioni ({items.length})</h3>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <strong>{item.kind}</strong>
            <p>{formatDate(item.date)}</p>
            {item.text && <p>{item.text}</p>}
            <div className="item-actions">
              <ConfirmButton
                label="Elimina"
                ariaLabel={`Elimina: ${item.kind}, ${formatDate(item.date)}`}
                question="Eliminare questa interazione?"
                confirmLabel="Sì, elimina"
                onConfirm={() =>
                  crm.saveProspect({
                    ...prospect,
                    interactions: prospect.interactions.filter(
                      (other) => other.id !== item.id,
                    ),
                  })
                }
              />
            </div>
          </li>
        ))}
      </ul>
      <form
        className="fields add-interaction"
        onSubmit={(event) => {
          event.preventDefault()
          const values = new FormData(event.currentTarget)
          crm.saveProspect({
            ...prospect,
            interactions: [
              ...prospect.interactions,
              {
                id: crypto.randomUUID(),
                date: String(values.get('date')),
                kind: String(values.get('kind')),
                text: String(values.get('text')).trim(),
              },
            ],
          })
        }}
      >
        <label>
          Tipo di interazione
          <select name="kind">
            {interactionKinds.map((kind) => (
              <option key={kind}>{kind}</option>
            ))}
          </select>
        </label>
        <label>
          Data
          <input
            name="date"
            type="date"
            required
            max={dateFromToday(0)}
            defaultValue={dateFromToday(0)}
          />
        </label>
        <label className="full">
          Testo o appunti
          <textarea name="text" rows={2} />
        </label>
        <div className="item-actions full">
          <button type="submit">Aggiungi interazione</button>
        </div>
      </form>
    </section>
  )
}

function Conversion({
  prospect,
  crm,
  onOpenContact,
}: {
  prospect: Prospect
  crm: Crm
  onOpenContact: (id: string) => void
}) {
  const { contactId } = prospect
  const same = contactId ? [] : sameContacts(crm.contacts, prospect)
  return (
    <section className="detail">
      <h3>Contatto nel CRM</h3>
      {contactId ? (
        <div className="item-actions">
          <button type="button" onClick={() => onOpenContact(contactId)}>
            Apri il contatto
          </button>
        </div>
      ) : (
        <>
          <p>
            Finché resta un prospect non conta tra i contatti né negli indicatori. Salva
            prima eventuali modifiche fatte qui sopra.
          </p>
          {same.map((item) => (
            <div key={item.id}>
              <p>
                Potrebbe essere già presente: {item.name}
                {item.companyId && `, ${companyName(crm.companies, item.companyId)}`}.
              </p>
              <div className="item-actions">
                <button
                  type="button"
                  onClick={() => crm.convertProspect(prospect.id, item.id)}
                >
                  Collega a {item.name}
                </button>
              </div>
            </div>
          ))}
          <div className="item-actions">
            <ConfirmButton
              label="Crea il contatto nel CRM"
              question={`Verrà creato il contatto "${prospect.name}" con provenienza LinkedIn${
                prospect.company ? `, collegato all'azienda "${prospect.company}"` : ''
              }. Ultimo contatto: ${formatDate(lastTouch(prospect))}, da correggere se serve.`}
              confirmLabel="Sì, crea"
              onConfirm={() => crm.convertProspect(prospect.id, null)}
            />
          </div>
        </>
      )}
    </section>
  )
}
