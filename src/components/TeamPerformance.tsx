import { useEffect, useRef, useState } from 'react'
import {
  formatDays,
  formatRate,
  metricsOf,
  salesTrend,
  selectDeals,
} from '../crm/analytics.ts'
import type { Filters, Metrics } from '../crm/analytics.ts'
import { companyName } from '../crm/companies.ts'
import {
  formatDate,
  formatEuro,
  ownerName,
  stageInfo,
  stages,
  totalValue,
} from '../crm/model.ts'
import type { Opportunity } from '../crm/model.ts'
import { ALL_OWNERS, NO_OWNER } from '../crm/owners.ts'
import { formatMonth, periodLabel } from '../crm/periods.ts'
import type { Crm } from '../crm/useCrm.ts'
import { Bars } from './Bars.tsx'
import { Columns } from './Columns.tsx'

const columns: {
  key: keyof Metrics
  label: string
  format: (metrics: Metrics) => string
}[] = [
  { key: 'contacts', label: 'Contatti', format: (m) => String(m.contacts) },
  { key: 'created', label: 'Create', format: (m) => String(m.created) },
  { key: 'open', label: 'Aperte', format: (m) => String(m.open) },
  { key: 'openValue', label: 'Valore aperto', format: (m) => formatEuro(m.openValue) },
  { key: 'weightedValue', label: 'Ponderato', format: (m) => formatEuro(m.weightedValue) },
  { key: 'won', label: 'Vinte', format: (m) => String(m.won) },
  { key: 'wonValue', label: 'Valore vinto', format: (m) => formatEuro(m.wonValue) },
  { key: 'lost', label: 'Perse', format: (m) => String(m.lost) },
  { key: 'lostValue', label: 'Valore perso', format: (m) => formatEuro(m.lostValue) },
  { key: 'successRate', label: 'Successo', format: (m) => formatRate(m.successRate) },
  { key: 'cycleDays', label: 'Durata media', format: (m) => formatDays(m.cycleDays) },
]

const countLabel = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`

export function TeamPerformance({
  crm,
  filters,
  onOpenDeal,
}: {
  crm: Crm
  filters: Filters
  onOpenDeal: (id: string) => void
}) {
  const { owner, period } = filters
  const [sort, setSort] = useState<{
    key: keyof Metrics
    descending: boolean
  } | null>(null)
  const [openedId, setOpenedId] = useState<string | null>(null)

  const row = (id: string) => ({
    id,
    name: ownerName(crm.salespeople, id),
    metrics: metricsOf(crm, { ...filters, owner: id }),
  })
  const hasData = ({ metrics: m }: { metrics: Metrics }) =>
    m.contacts + m.created + m.open + m.won + m.lost > 0

  // Chi è disattivato e "Non assegnato" compaiono se hanno dati o sono scelti.
  const people = crm.salespeople
    .map((item) => ({ ...row(item.id), active: item.active }))
    .filter((item) => item.active || item.id === owner || hasData(item))
  if (sort) {
    // Gli indicatori che non si possono calcolare vanno sempre in fondo.
    const value = (item: { metrics: Metrics }) => item.metrics[sort.key]
    people.sort((a, b) => {
      const [x, y] = [value(a), value(b)]
      if (x === null || y === null) return Number(x === null) - Number(y === null)
      return sort.descending ? y - x : x - y
    })
  }
  const unassigned = row(NO_OWNER)
  const everyone =
    owner === NO_OWNER || hasData(unassigned) ? [...people, unassigned] : people
  const rows =
    owner === ALL_OWNERS
      ? everyone
      : everyone.filter((item) => item.id === owner)
  const team = {
    ...metricsOf(crm, { ...filters, owner: ALL_OWNERS }),
    contacts: crm.contacts.filter((item) => item.archivedOn === null).length,
  }
  const opened = rows.find((item) => item.id === openedId)
  const label = periodLabel(period)
  const selected = selectDeals(crm, filters)
  const trend = salesTrend(selected.won, period)
  const trendName = ({ key, label: short }: { key: string; label: string }) =>
    key.length === 10
      ? formatDate(key)
      : key.length === 7
        ? formatMonth(key, 'long')
        : short
  const isMuted = (id: string) => owner !== ALL_OWNERS && id !== owner

  return (
    <section className="team" aria-labelledby="team-title">
      <h2 id="team-title">Performance del team commerciale</h2>
      <p>
        Create, vinte e perse: {label}. Aperte: quelle aperte oggi e create entro la
        fine del periodo. I contatti non dipendono dal periodo.
      </p>

      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Commerciale</th>
              {columns.map((column) => {
                const direction =
                  sort?.key !== column.key
                    ? undefined
                    : sort.descending
                      ? 'descending'
                      : 'ascending'
                return (
                  <th key={column.key} className="number" aria-sort={direction}>
                    <button
                      className="link"
                      title={`Ordina per ${column.label.toLowerCase()}`}
                      onClick={() =>
                        setSort({
                          key: column.key,
                          descending: direction !== 'descending',
                        })
                      }
                    >
                      {column.label}
                      {direction && (direction === 'descending' ? ' ↓' : ' ↑')}
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => (
              <tr key={item.id}>
                <td>
                  <button
                    className="link"
                    aria-expanded={item.id === openedId}
                    title="Mostra le trattative"
                    onClick={() =>
                      setOpenedId(item.id === openedId ? null : item.id)
                    }
                  >
                    {item.name}
                  </button>
                </td>
                {columns.map((column) => (
                  <td key={column.key} className="number">
                    {column.format(item.metrics)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Totale team</th>
              {columns.map((column) => (
                <td key={column.key} className="number">
                  <strong>{column.format(team)}</strong>
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>

      {opened ? (
        <OwnerDeals
          key={opened.id}
          id={opened.id}
          name={opened.name}
          crm={crm}
          filters={filters}
          onOpenDeal={onOpenDeal}
          onClose={() => setOpenedId(null)}
        />
      ) : (
        <p className="hint">Scegli un nome per vedere le sue trattative.</p>
      )}

      <details className="hint">
        <summary>Come si calcolano</summary>
        <ul>
          <li>Contatti: quelli assegnati al commerciale nella scheda del contatto.</li>
          <li>
            Trattative e valori: contano per il responsabile della trattativa,
            anche se il contatto è di un altro commerciale.
          </li>
          <li>Valore aperto: somma delle trattative non ancora vinte o perse.</li>
          <li>
            Valore vinto: somma delle trattative vinte con data di chiusura nel
            periodo.
          </li>
          <li>
            Ponderato: somma del valore di ogni trattativa aperta moltiplicato per
            la sua probabilità.
          </li>
          <li>
            Successo: vinte diviso vinte più perse nel periodo, per 100. Non si
            calcola senza trattative concluse o filtrando per fase o stato.
          </li>
          <li>
            Durata media: giorni dalla creazione alla chiusura effettiva delle
            trattative vinte e perse nel periodo.
          </li>
          <li>
            Il valore vinto non è il fatturato incassato: il CRM non contiene dati
            su fatture e pagamenti.
          </li>
        </ul>
      </details>

      <div className="panels">
        <section aria-labelledby="pipeline-chart">
          <h3 id="pipeline-chart">Valore della pipeline aperta</h3>
          <Bars
            format={formatEuro}
            items={everyone.map(({ id, name, metrics }) => ({
              id,
              label: name,
              note: countLabel(metrics.open, 'aperta', 'aperte'),
              value: metrics.openValue,
              muted: isMuted(id),
            }))}
          />
        </section>
        <section aria-labelledby="sales-chart">
          <h3 id="sales-chart">Vendite vinte, {label}</h3>
          <Bars
            format={formatEuro}
            items={everyone.map(({ id, name, metrics }) => ({
              id,
              label: name,
              note: countLabel(metrics.won, 'vinta', 'vinte'),
              value: metrics.wonValue,
              muted: isMuted(id),
            }))}
          />
        </section>
        <section aria-labelledby="rate-chart">
          <h3 id="rate-chart">Tasso di successo, {label}</h3>
          <Bars
            format={formatRate}
            max={100}
            items={everyone.map(({ id, name, metrics }) => ({
              id,
              label: name,
              note: `${countLabel(metrics.won, 'vinta', 'vinte')}, ${countLabel(metrics.lost, 'persa', 'perse')}`,
              value: metrics.successRate,
              muted: isMuted(id),
            }))}
          />
        </section>
        <section aria-labelledby="trend-chart">
          <h3 id="trend-chart">Vendite concluse nel tempo, {label}</h3>
          {trend.length === 0 ? (
            <p>Nessuna vendita conclusa con questi filtri.</p>
          ) : (
            <Columns
              format={formatEuro}
              items={trend.map((item) => ({
                ...item,
                text: `${trendName(item)}: ${formatEuro(item.value)} (${countLabel(item.count, 'vinta', 'vinte')})`,
              }))}
            />
          )}
        </section>
        <section aria-labelledby="stages-chart">
          <h3 id="stages-chart">Numero di trattative per fase</h3>
          <Bars
            format={String}
            items={stages.map((stage) => {
              const deals = selected.all.filter((deal) => deal.stage === stage.id)
              return {
                id: stage.id,
                label: stage.label,
                note: formatEuro(totalValue(deals)),
                value: deals.length,
              }
            })}
          />
        </section>
      </div>
    </section>
  )
}

function OwnerDeals({
  id,
  name,
  crm,
  filters,
  onOpenDeal,
  onClose,
}: {
  id: string
  name: string
  crm: Crm
  filters: Filters
  onOpenDeal: (id: string) => void
  onClose: () => void
}) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [])

  const { open, won, lost } = selectDeals(crm, { ...filters, owner: id })
  const label = periodLabel(filters.period)
  const groups = [
    { title: 'Aperte', deals: open },
    { title: `Vinte, ${label}`, deals: won },
    { title: `Perse, ${label}`, deals: lost },
  ]

  function describe(deal: Opportunity) {
    const contact = crm.contacts.find((item) => item.id === deal.contactId)
    return [
      companyName(crm.companies, deal.companyId),
      formatEuro(deal.value),
      deal.closedOn
        ? `chiusa il ${formatDate(deal.closedOn)}${deal.lossReason && `, motivo: ${deal.lossReason}`}`
        : `${stageInfo(deal.stage).label}, chiusura prevista ${formatDate(deal.expectedClose)}`,
      contact &&
        contact.ownerId !== deal.ownerId &&
        `commerciale del contatto: ${ownerName(crm.salespeople, contact.ownerId)}`,
    ]
      .filter(Boolean)
      .join(', ')
  }

  return (
    <section className="owner-deals" aria-labelledby="owner-deals-title">
      <div className="page-head">
        <h3 id="owner-deals-title" ref={title} tabIndex={-1}>
          Trattative: {name}
        </h3>
        <button onClick={onClose}>Chiudi</button>
      </div>
      <div className="panels">
        {groups.map((group) => (
          <div key={group.title} className="tasks">
            <h4>
              {group.title} ({group.deals.length})
            </h4>
            {group.deals.length === 0 ? (
              <p>Nessuna trattativa.</p>
            ) : (
              <ul>
                {group.deals.map((deal) => (
                  <li key={deal.id}>
                    <button className="link" onClick={() => onOpenDeal(deal.id)}>
                      {deal.title}
                    </button>
                    <p>{describe(deal)}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
