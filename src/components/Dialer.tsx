import { useState } from 'react'
import {
  dialerView,
  outcomeLabel,
  shiftWeek,
  suggestTargets,
} from '../crm/calls.ts'
import type { CallRow } from '../crm/calls.ts'
import { companyName } from '../crm/companies.ts'
import { dateFromToday, formatDate, ownerName } from '../crm/model.ts'
import { ALL_OWNERS } from '../crm/owners.ts'
import { currentPeriod, periodLabel, periodRange } from '../crm/periods.ts'
import type { Crm } from '../crm/useCrm.ts'
import { usePreferences } from '../usePreferences.ts'
import { CallDialog } from './CallDialog.tsx'
import { ContactOptions } from './CompanyField.tsx'
import { ContactDialog } from './ContactDialog.tsx'
import { OwnerFilter } from './OwnerOptions.tsx'
import { PageHead } from './PageHead.tsx'

const SUGGESTIONS_SHOWN = 5

type Opened =
  | { type: 'contact'; id: string }
  | { type: 'call'; contactId?: string; ownerId?: string | null }

/** Lista e chiamate della settimana. Le chiamate si fanno fuori e si registrano qui. */
export function Dialer({ crm }: { crm: Crm }) {
  const [week, setWeek] = useState(() => currentPeriod('settimana'))
  const [owner, setOwner] = useState<string>(ALL_OWNERS)
  const [opened, setOpened] = useState<Opened | null>(null)
  const [adding, setAdding] = useState('')
  const { recallDays } = usePreferences()

  const today = dateFromToday(0)
  const { from, to } = periodRange(week)
  const isFuture = from > today
  const view = dialerView(crm, week, owner)
  const suggestions = suggestTargets(crm, week, owner, recallDays)

  function add(contactId: string, reason: string) {
    const contact = crm.contacts.find((item) => item.id === contactId)
    if (!contact) return
    crm.addCallTarget({
      id: crypto.randomUUID(),
      week: week.key,
      contactId,
      ownerId: contact.ownerId,
      reason,
    })
  }

  const contactLink = (id: string, name: string) => (
    <button className="link" onClick={() => setOpened({ type: 'contact', id })}>
      {name}
    </button>
  )

  const rows = (items: CallRow[]) =>
    items.map(({ target, contact, calls, reached }) => {
      const last = calls.at(-1)
      const status = last ? outcomeLabel(last) : 'Da chiamare'
      return (
        <tr key={target.id}>
          <td>
            {contactLink(contact.id, contact.name)}
            <div>{companyName(crm.companies, contact.companyId) || 'Nessuna azienda'}</div>
            <div className="compact-info">
              {contact.phone || 'Telefono non indicato'}
              {target.reason && `, ${target.reason}`}
            </div>
          </td>
          <td className="wide-only">{contact.phone || 'Non indicato'}</td>
          <td className="wide-only">
            {target.reason || 'Aggiunto a mano'}
            <div>{ownerName(crm.salespeople, target.ownerId)}</div>
          </td>
          <td>
            {status}
            {calls.length > 0 && (
              <div>{calls.length === 1 ? '1 chiamata' : `${calls.length} chiamate`}</div>
            )}
          </td>
          <td className="number">
            <div className="row-actions">
              {!isFuture && !reached && (
                <button
                  aria-label={`Registra chiamata a ${contact.name}`}
                  onClick={() =>
                    setOpened({
                      type: 'call',
                      contactId: contact.id,
                      ownerId: target.ownerId,
                    })
                  }
                >
                  Registra
                </button>
              )}
              <button
                aria-label={`Togli ${contact.name} dalla lista`}
                onClick={() => crm.removeCallTarget(target.id)}
              >
                Togli
              </button>
            </div>
          </td>
        </tr>
      )
    })

  const table = (items: CallRow[]) => (
    <table>
      <thead>
        <tr>
          <th>Contatto</th>
          <th className="wide-only">Telefono</th>
          <th className="wide-only">Motivo</th>
          <th>Esito</th>
          <th className="number">Azioni</th>
        </tr>
      </thead>
      <tbody>{rows(items)}</tbody>
    </table>
  )

  const stats = [
    { label: 'Da chiamare', value: view.counts.toCall },
    { label: 'Chiamate effettuate', value: view.counts.calls },
    { label: 'Contatti raggiunti', value: view.counts.reached },
    { label: 'Richiami fissati', value: view.counts.recalls },
    { label: 'Appuntamenti fissati', value: view.counts.appointments },
  ]

  return (
    <>
      <PageHead
        title="Weekly Dialer"
        subtitle="Prepara le chiamate della settimana e registra com'è andata. L'app non telefona."
      >
        {!isFuture && crm.contacts.length > 0 && (
          <button className="primary" onClick={() => setOpened({ type: 'call' })}>
            Registra chiamata
          </button>
        )}
      </PageHead>

      <div className="filters week-filters">
        <button
          aria-label="Settimana precedente"
          title="Settimana precedente"
          onClick={() => setWeek(shiftWeek(week, -1))}
        >
          ←
        </button>
        <strong role="status">{periodLabel(week)}</strong>
        <button
          aria-label="Settimana successiva"
          title="Settimana successiva"
          onClick={() => setWeek(shiftWeek(week, 1))}
        >
          →
        </button>
        <OwnerFilter salespeople={crm.salespeople} value={owner} onChange={setOwner} />
      </div>

      <dl className="stats report-stats">
        {stats.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <div className="today calls">
        <section className="card list" aria-labelledby="dialer-list">
          <h2 id="dialer-list">Da chiamare</h2>
          {view.toCall.length > 0 ? (
            table(view.toCall)
          ) : (
            <p>
              {view.done.length > 0
                ? 'Hai raggiunto tutti i contatti della lista.'
                : 'La lista di questa settimana è vuota: aggiungi i contatti qui sotto.'}
            </p>
          )}
          {view.done.length > 0 && (
            <details className="hint">
              <summary>Già raggiunti ({view.done.length})</summary>
              {table(view.done)}
            </details>
          )}

          <form
            className="filters add-row"
            onSubmit={(event) => {
              event.preventDefault()
              add(adding, '')
              setAdding('')
            }}
          >
            <select
              aria-label="Contatto da aggiungere alla lista"
              required
              value={adding}
              onChange={(event) => setAdding(event.target.value)}
            >
              <option value="" disabled>
                Aggiungi un contatto
              </option>
              <ContactOptions
                crm={crm}
                excluded={crm.callList
                  .filter((item) => item.week === week.key)
                  .map((item) => item.contactId)}
              />
            </select>
            <button type="submit">Aggiungi alla lista</button>
          </form>

          {suggestions.length > 0 && (
            <>
              <h3>Suggeriti</h3>
              <ul className="agenda">
                {suggestions.slice(0, SUGGESTIONS_SHOWN).map(({ contact, reason }) => (
                  <li key={contact.id}>
                    <div>
                      {contactLink(contact.id, contact.name)}
                      <p>{reason}</p>
                    </div>
                    <button
                      aria-label={`Aggiungi ${contact.name} alla lista`}
                      onClick={() => add(contact.id, reason)}
                    >
                      Aggiungi
                    </button>
                  </li>
                ))}
              </ul>
              {suggestions.length > SUGGESTIONS_SHOWN && (
                <p className="hint">
                  Altri {suggestions.length - SUGGESTIONS_SHOWN} compaiono dopo aver
                  aggiunto questi.
                </p>
              )}
            </>
          )}
        </section>

        <section className="card" aria-labelledby="dialer-calls">
          <h2 id="dialer-calls">
            Chiamate della settimana <span className="tally">{view.calls.length}</span>
          </h2>
          {view.calls.length === 0 ? (
            <p>Nessuna chiamata registrata.</p>
          ) : (
            <ul className="agenda">
              {view.calls.map((call) => {
                const contact = crm.contacts.find((item) => item.id === call.contactId)
                return (
                  <li key={call.id}>
                    <div>
                      {contact && contactLink(contact.id, contact.name)}
                      <p>
                        {outcomeLabel(call)},{' '}
                        {call.ownerId === undefined
                          ? 'autore non registrato'
                          : ownerName(crm.salespeople, call.ownerId)}
                      </p>
                      {(call.notes || call.call?.summary) && (
                        <p>{call.notes || call.call?.summary}</p>
                      )}
                    </div>
                    <span>{formatDate(call.date)}</span>
                  </li>
                )
              })}
            </ul>
          )}
          <p className="hint">
            Per eliminare una chiamata apri il contatto. Hai appunti più lunghi?{' '}
            <a href="#assistente">Analizzali con l'Assistente</a>, che usa regole fisse.
          </p>
        </section>
      </div>

      {opened?.type === 'contact' && (
        <ContactDialog
          key={opened.id}
          contact={crm.contacts.find((item) => item.id === opened.id)}
          crm={crm}
          onClose={() => setOpened(null)}
        />
      )}
      {opened?.type === 'call' && (
        <CallDialog
          contactId={opened.contactId}
          ownerId={opened.ownerId}
          // In una settimana passata si parte dal suo ultimo giorno.
          date={to < today ? to : today}
          crm={crm}
          onClose={() => setOpened(null)}
        />
      )}
    </>
  )
}
