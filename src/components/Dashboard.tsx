import { useState } from 'react'
import {
  CLOSING_SOON_DAYS,
  STALE_CONTACT_DAYS,
  dateFromToday,
  daysSince,
  formatDate,
  formatEuro,
  isClosingSoon,
  isLate,
  stages,
  totalValue,
} from '../crm/model.ts'
import type { Opportunity } from '../crm/model.ts'
import {
  formatDays,
  formatRate,
  metricsOf,
  noFilters,
  selectDeals,
} from '../crm/analytics.ts'
import type { Filters } from '../crm/analytics.ts'
import { companyName } from '../crm/companies.ts'
import { ALL_OWNERS, NO_OWNER, matchesOwner } from '../crm/owners.ts'
import { currentPeriod, periodLabel } from '../crm/periods.ts'
import type { Crm } from '../crm/useCrm.ts'
import { Bars } from './Bars.tsx'
import { Bottlenecks } from './Bottlenecks.tsx'
import { ContactDialog } from './ContactDialog.tsx'
import { DashboardFilters } from './DashboardFilters.tsx'
import { PageHead } from './PageHead.tsx'
import { OpportunityDialog } from './OpportunityDialog.tsx'
import { TeamPerformance } from './TeamPerformance.tsx'

type Editing = { type: 'contact' | 'opportunity'; id: string }

function countDeals(count: number) {
  return count === 1 ? '1 trattativa' : `${count} trattative`
}

export function Dashboard({ crm }: { crm: Crm }) {
  const [editing, setEditing] = useState<Editing | null>(null)

  const [filters, setFilters] = useState<Filters>(() => ({
    ...noFilters,
    period: currentPeriod('anno'),
  }))
  const { owner } = filters
  const label = periodLabel(filters.period)

  // Ogni numero ed elenco della pagina parte da questi dati filtrati.
  const deals = selectDeals(crm, filters)
  const metrics = metricsOf(crm, filters)
  const { open } = deals
  const active = crm.contacts.filter((item) => item.archivedOn === null)
  const contacts = active.filter((item) => matchesOwner(owner, item.ownerId))
  // Un'attività segue la sua trattativa; senza trattativa segue il contatto, e
  // non può rispettare un filtro per fase o stato.
  const anyDeal = filters.stage === 'tutte' && filters.status === 'tutte'
  const activities = crm.activities.filter((item) =>
    item.opportunityId
      ? deals.all.some((deal) => deal.id === item.opportunityId)
      : anyDeal && contacts.some((contact) => contact.id === item.contactId),
  )

  const late = open
    .filter(isLate)
    .sort((a, b) => a.expectedClose.localeCompare(b.expectedClose))
  const closingSoon = open
    .filter(isClosingSoon)
    .sort((a, b) => a.expectedClose.localeCompare(b.expectedClose))
  const stale = contacts
    .filter((contact) => daysSince(contact.lastContact) > STALE_CONTACT_DAYS)
    .sort((a, b) => a.lastContact.localeCompare(b.lastContact))

  const dueActivities = activities
    .filter(
      (item) => item.status === 'pianificata' && item.date <= dateFromToday(0),
    )
    .sort((a, b) => a.date.localeCompare(b.date))

  const openStages = stages
    .filter((stage) => stage.id !== 'vinto' && stage.id !== 'perso')
    .map((stage) => {
      const deals = open.filter((deal) => deal.stage === stage.id)
      return { ...stage, count: deals.length, value: totalValue(deals) }
    })

  const openDeal = (id: string) => setEditing({ type: 'opportunity', id })
  const dealTask = (deal: Opportunity) => ({
    id: deal.id,
    label: deal.title,
    detail: [
      companyName(crm.companies, deal.companyId),
      formatEuro(deal.value),
      `chiusura ${formatDate(deal.expectedClose)}`,
    ]
      .filter(Boolean)
      .join(', '),
    onOpen: () => openDeal(deal.id),
  })

  const taskGroups = [
    {
      title: 'Attività di oggi o scadute',
      tasks: dueActivities.map((activity) => ({
        id: activity.id,
        label: activity.title,
        detail: `${crm.contacts.find((item) => item.id === activity.contactId)?.name ?? ''}, ${formatDate(activity.date)}`,
        onOpen: () =>
          setEditing(
            activity.opportunityId
              ? { type: 'opportunity', id: activity.opportunityId }
              : { type: 'contact', id: activity.contactId },
          ),
      })),
    },
    { title: 'Trattative scadute', tasks: late.map(dealTask) },
    {
      title: `In chiusura entro ${CLOSING_SOON_DAYS} giorni`,
      tasks: closingSoon.map(dealTask),
    },
    {
      title: `Non sentiti da più di ${STALE_CONTACT_DAYS} giorni`,
      tasks: stale.map((contact) => ({
        id: contact.id,
        label: contact.name,
        detail: [
          companyName(crm.companies, contact.companyId),
          `ultimo contatto ${daysSince(contact.lastContact)} giorni fa`,
        ]
          .filter(Boolean)
          .join(', '),
        onOpen: () => setEditing({ type: 'contact', id: contact.id }),
      })),
    },
  ].filter((group) => group.tasks.length > 0)

  const stats = [
    {
      label: owner === NO_OWNER ? 'Contatti non assegnati' : 'Contatti assegnati',
      value: metrics.contacts,
      note:
        owner === ALL_OWNERS
          ? `Senza commerciale: ${active.length - metrics.contacts}`
          : 'Non dipendono dal periodo',
    },
    { label: 'Trattative create', value: metrics.created, note: label },
    {
      label: 'Pipeline aperta',
      value: formatEuro(metrics.openValue),
      note: countDeals(metrics.open),
    },
    {
      label: 'Pipeline ponderata',
      value: formatEuro(metrics.weightedValue),
      note: 'Valore aperto × probabilità',
    },
    {
      label: 'Valore vinto',
      value: formatEuro(metrics.wonValue),
      note: `${label}, non è l'incassato`,
    },
    { label: 'Valore perso', value: formatEuro(metrics.lostValue), note: label },
    {
      label: 'Vinte e perse',
      value: `${metrics.won} / ${metrics.lost}`,
      note: label,
    },
    {
      label: 'Tasso di successo',
      value: formatRate(metrics.successRate),
      note: 'Vinte su concluse',
    },
    {
      label: 'Valore medio',
      value: formatEuro(metrics.averageValue),
      note: 'Trattative aperte, vinte e perse',
    },
    {
      label: 'Ciclo di vendita',
      value: formatDays(metrics.cycleDays),
      note: 'Media da creazione a chiusura',
    },
  ]

  return (
    <>
      <PageHead title="Dashboard" />

      <DashboardFilters crm={crm} filters={filters} onChange={setFilters} />

      <dl className="stats">
        {stats.map((stat) => (
          <div key={stat.label}>
            <dt>{stat.label}</dt>
            <dd>{stat.value}</dd>
            <dd className="note">{stat.note}</dd>
          </div>
        ))}
      </dl>

      <div className="panels">
        <section aria-labelledby="stage-title">
          <h2 id="stage-title">Valore aperto per fase</h2>
          {open.length === 0 ? (
            <p className="empty">
              Nessuna trattativa aperta. <a href="#trattative">Vai alle trattative</a>.
            </p>
          ) : (
            <Bars
              format={formatEuro}
              items={openStages.map((stage) => ({
                id: stage.id,
                label: stage.label,
                note: countDeals(stage.count),
                value: stage.value,
              }))}
            />
          )}
        </section>

        <section aria-labelledby="tasks-title">
          <h2 id="tasks-title">Da seguire</h2>
          {taskGroups.length === 0 ? (
            <p className="empty">Niente di urgente al momento.</p>
          ) : (
            taskGroups.map((group) => (
              <div key={group.title} className="tasks">
                <h3>
                  {group.title} ({group.tasks.length})
                </h3>
                <ul>
                  {group.tasks.map((task) => (
                    <li key={task.id}>
                      <button className="link" onClick={task.onOpen}>
                        {task.label}
                      </button>
                      <p>{task.detail}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </section>
      </div>

      <TeamPerformance crm={crm} filters={filters} onOpenDeal={openDeal} />
      <Bottlenecks crm={crm} deals={deals} onOpenDeal={openDeal} />

      {editing?.type === 'contact' && (
        <ContactDialog
          key={editing.id}
          contact={crm.contacts.find((item) => item.id === editing.id)}
          crm={crm}
          onClose={() => setEditing(null)}
        />
      )}
      {editing?.type === 'opportunity' && (
        <OpportunityDialog
          key={editing.id}
          opportunity={crm.opportunities.find((item) => item.id === editing.id)}
          crm={crm}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
