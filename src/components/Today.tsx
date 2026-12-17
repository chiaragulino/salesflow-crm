import { useState } from 'react'
import type { ReactNode } from 'react'
import { companyName } from '../crm/companies.ts'
import { daysSince, formatDate, formatEuro, ownerName, stageInfo } from '../crm/model.ts'
import type { Activity, Opportunity } from '../crm/model.ts'
import { ALL_OWNERS, NO_OWNER } from '../crm/owners.ts'
import { UPCOMING_DAYS, attentionGroups, todayView } from '../crm/today.ts'
import type { Crm } from '../crm/useCrm.ts'
import { usePersistentState } from '../usePersistentState.ts'
import { usePreferences } from '../usePreferences.ts'
import { AttentionRules } from './AttentionRules.tsx'
import { ContactDialog } from './ContactDialog.tsx'
import { OpportunityDialog } from './OpportunityDialog.tsx'
import { OwnerFilter } from './OwnerOptions.tsx'
import { PageHead } from './PageHead.tsx'
import { TodayAppointments } from './TodayAppointments.tsx'

type Opened = { type: 'contact' | 'opportunity'; id: string }

const todayName = () =>
  new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }).format(
    new Date(),
  )

/** Cosa fare adesso. I numeri e gli andamenti stanno nel Report settimanale. */
export function Today({ crm }: { crm: Crm }) {
  const [opened, setOpened] = useState<Opened | null>(null)
  const [done, setDone] = useState<{ message: string; undo: () => void } | null>(null)
  const { thresholds, recallDays } = usePreferences()
  const [owner, setOwner] = usePersistentState(
    'salesflow-oggi-commerciale',
    ALL_OWNERS,
    (stored) =>
      [ALL_OWNERS, NO_OWNER, ...crm.salespeople.map((item) => item.id)].includes(stored),
  )
  const view = todayView(crm, owner, thresholds, recallDays)

  const openDeal = (id: string) => setOpened({ type: 'opportunity', id })
  const openContact = (id: string) => setOpened({ type: 'contact', id })

  const activityList = (items: Activity[], late = false) => (
    <ul className="agenda">
      {items.map((activity) => (
        <ActivityRow
          key={activity.id}
          activity={activity}
          late={late}
          crm={crm}
          onOpenDeal={openDeal}
          onOpenContact={openContact}
          onComplete={() => {
            crm.saveActivity({ ...activity, status: 'completata' })
            setDone({
              message: `"${activity.title}" è completata.`,
              undo: () => crm.saveActivity({ ...activity, status: 'pianificata' }),
            })
          }}
        />
      ))}
    </ul>
  )

  return (
    <>
      <PageHead title="Oggi" subtitle={todayName()}>
        <OwnerFilter salespeople={crm.salespeople} value={owner} onChange={setOwner} />
      </PageHead>

      <div role="status">
        {done && (
          <p className="notice">
            {done.message}{' '}
            <button
              className="link"
              onClick={() => {
                done.undo()
                setDone(null)
              }}
            >
              Annulla
            </button>
          </p>
        )}
      </div>

      <div className="today">
        <section className="card" aria-labelledby="today-activities">
          <h2 id="today-activities">Attività</h2>
          <Group title="Da fare oggi" count={view.dueToday.length}>
            {view.dueToday.length > 0 ? (
              activityList(view.dueToday)
            ) : (
              <p>Nessuna attività prevista per oggi.</p>
            )}
          </Group>
          <Group title="In ritardo" count={view.overdue.length} late>
            {view.overdue.length > 0 ? (
              activityList(view.overdue, true)
            ) : (
              <p>Nessuna attività in ritardo.</p>
            )}
          </Group>
          <Group title={`Prossimi ${UPCOMING_DAYS} giorni`} count={view.upcoming.length}>
            {view.upcoming.length > 0 ? (
              activityList(view.upcoming)
            ) : (
              <p>Nessuna attività pianificata.</p>
            )}
          </Group>
          {view.later.length > 0 && (
            <details className="hint">
              <summary>Più avanti ({view.later.length})</summary>
              {activityList(view.later)}
            </details>
          )}
        </section>

        <div className="today-side">
          <TodayAppointments
            view={view.appointments}
            crm={crm}
            onDone={(message, undo) => setDone({ message, undo })}
          />

          <section className="card" aria-labelledby="today-calls">
            <h2 id="today-calls">
              Da richiamare <span className="tally">{view.toCall.length}</span>
            </h2>
            {view.toCall.length === 0 ? (
              <p>Nessun contatto da riprendere.</p>
            ) : (
              <ul className="agenda">
                {view.toCall.map((contact) => (
                  <li key={contact.id}>
                    <div>
                      <button className="link" onClick={() => openContact(contact.id)}>
                        {contact.name}
                      </button>
                      <p>
                        {companyName(crm.companies, contact.companyId) || 'Nessuna azienda'}
                      </p>
                      <p>{contact.phone || 'Telefono non indicato'}</p>
                    </div>
                    <span>Sentito {daysSince(contact.lastContact)} giorni fa</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

        </div>
      </div>

      <section className="card list" aria-labelledby="today-deals">
        <h2 id="today-deals">
          Trattative che richiedono attenzione{' '}
          <span className="tally">{view.attention.length}</span>
        </h2>
        {view.attention.length === 0 ? (
          <p>Nessuna trattativa da segnalare.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Trattativa</th>
                <th>Perché</th>
                <th className="wide-only">Commerciale</th>
                <th className="wide-only number">Valore</th>
              </tr>
            </thead>
            {attentionGroups.map((group) => {
              const rows = view.attention.filter((item) => item.group === group.id)
              return (
                rows.length > 0 && (
                  <tbody key={group.id}>
                    <tr className="group-row">
                      <th colSpan={4} scope="rowgroup">
                        {group.label} <span className="tally">{rows.length}</span>
                      </th>
                    </tr>
                    {rows.map(({ deal, reasons }) => (
                      <DealRow key={deal.id} deal={deal} crm={crm} onOpen={openDeal}>
                        <ul className="reasons">
                          {reasons.map((reason) => (
                            <li key={reason}>{reason}</li>
                          ))}
                        </ul>
                      </DealRow>
                    ))}
                  </tbody>
                )
              )
            })}
          </table>
        )}
        {view.others.length > 0 && (
          <details className="hint">
            <summary>Altre trattative aperte ({view.others.length})</summary>
            <table>
              <thead>
                <tr>
                  <th>Trattativa</th>
                  <th>Fase</th>
                  <th className="wide-only">Commerciale</th>
                  <th className="wide-only number">Valore</th>
                </tr>
              </thead>
              <tbody>
                {view.others.map((deal) => (
                  <DealRow key={deal.id} deal={deal} crm={crm} onOpen={openDeal}>
                    {stageInfo(deal.stage).label}
                    <div>Chiusura prevista {formatDate(deal.expectedClose)}</div>
                  </DealRow>
                ))}
              </tbody>
            </table>
          </details>
        )}
        <AttentionRules />
      </section>

      <p className="hint">
        Ambiente dimostrativo: utilizza esclusivamente dati di esempio.
      </p>

      {opened?.type === 'contact' && (
        <ContactDialog
          key={opened.id}
          contact={crm.contacts.find((item) => item.id === opened.id)}
          crm={crm}
          onClose={() => setOpened(null)}
        />
      )}
      {opened?.type === 'opportunity' && (
        <OpportunityDialog
          key={opened.id}
          opportunity={crm.opportunities.find((item) => item.id === opened.id)}
          crm={crm}
          onClose={() => setOpened(null)}
        />
      )}
    </>
  )
}

function Group({
  title,
  count,
  late = false,
  children,
}: {
  title: string
  count: number
  late?: boolean
  children: ReactNode
}) {
  return (
    <div className="agenda-group">
      <h3>
        {title}{' '}
        <span className={late && count > 0 ? 'tally late' : 'tally'}>{count}</span>
      </h3>
      {children}
    </div>
  )
}

function ActivityRow({
  activity,
  late,
  crm,
  onOpenDeal,
  onOpenContact,
  onComplete,
}: {
  activity: Activity
  late: boolean
  crm: Crm
  onOpenDeal: (id: string) => void
  onOpenContact: (id: string) => void
  onComplete: () => void
}) {
  const deal = crm.opportunities.find((item) => item.id === activity.opportunityId)
  const contact = crm.contacts.find((item) => item.id === activity.contactId)
  return (
    <li>
      <div>
        <button
          className="link"
          onClick={() =>
            deal ? onOpenDeal(deal.id) : onOpenContact(activity.contactId)
          }
        >
          {activity.title}
        </button>
        <p>
          {contact && (
            <button className="link quiet" onClick={() => onOpenContact(contact.id)}>
              {contact.name}
            </button>
          )}
          {deal && `, ${deal.title}`}
        </p>
      </div>
      <span className={late ? 'late' : undefined}>
        {!activity.date
          ? 'Data da completare'
          : `${late ? 'Scaduta il ' : ''}${formatDate(activity.date)}`}
      </span>
      <button aria-label={`Segna come completata: ${activity.title}`} onClick={onComplete}>
        Completa
      </button>
    </li>
  )
}

function DealRow({
  deal,
  crm,
  onOpen,
  children,
}: {
  deal: Opportunity
  crm: Crm
  onOpen: (id: string) => void
  children: ReactNode
}) {
  const owner = ownerName(crm.salespeople, deal.ownerId)
  return (
    <tr>
      <td>
        <button className="link" onClick={() => onOpen(deal.id)}>
          {deal.title}
        </button>
        <div>{companyName(crm.companies, deal.companyId) || 'Nessuna azienda'}</div>
        <div className="compact-info">
          {owner}, {formatEuro(deal.value)}
        </div>
      </td>
      <td>{children}</td>
      <td className="wide-only">
        <span className={deal.ownerId === null ? 'badge' : undefined}>{owner}</span>
      </td>
      <td className="wide-only number">{formatEuro(deal.value)}</td>
    </tr>
  )
}
