import { useState } from 'react'
import { formatDays, formatRate } from '../crm/analytics.ts'
import type { Filters } from '../crm/analytics.ts'
import { formatEuro, ownerName } from '../crm/model.ts'
import { ALL_OWNERS, NO_OWNER } from '../crm/owners.ts'
import { reportMetrics } from '../crm/report.ts'
import type { ReportMetrics } from '../crm/report.ts'
import type { Crm } from '../crm/useCrm.ts'
import { OwnerDeals } from './OwnerDeals.tsx'

const columns: {
  key: keyof ReportMetrics
  label: string
  format: (metrics: ReportMetrics) => string
  /** Numero di trattative dietro al valore */
  count?: (metrics: ReportMetrics) => number
}[] = [
  { key: 'contacts', label: 'Contatti', format: (m) => String(m.contacts) },
  { key: 'created', label: 'Nuove', format: (m) => String(m.created) },
  { key: 'advanced', label: 'Avanzate', format: (m) => String(m.advanced) },
  { key: 'wonValue', label: 'Vinte', format: (m) => formatEuro(m.wonValue), count: (m) => m.won },
  { key: 'lostValue', label: 'Perse', format: (m) => formatEuro(m.lostValue), count: (m) => m.lost },
  { key: 'successRate', label: 'Successo', format: (m) => formatRate(m.successRate) },
  { key: 'cycleDays', label: 'Ciclo', format: (m) => formatDays(m.cycleDays) },
  { key: 'openValue', label: 'Aperte', format: (m) => formatEuro(m.openValue), count: (m) => m.open },
  { key: 'weightedValue', label: 'Ponderato', format: (m) => formatEuro(m.weightedValue) },
]

/** Un commerciale per riga; il nome apre le sue trattative. */
export function ReportTeam({
  crm,
  filters,
  onOpenDeal,
}: {
  crm: Crm
  filters: Filters
  onOpenDeal: (id: string) => void
}) {
  const { owner } = filters
  const [sort, setSort] = useState<{
    key: keyof ReportMetrics
    descending: boolean
  } | null>(null)
  const [openedId, setOpenedId] = useState<string | null>(null)

  const row = (id: string) => ({
    id,
    name: ownerName(crm.salespeople, id),
    metrics: reportMetrics(crm, { ...filters, owner: id }),
  })
  const hasData = ({ metrics: m }: { metrics: ReportMetrics }) =>
    m.contacts + m.created + m.open + m.won + m.lost > 0

  // Chi è disattivato e "Non assegnato" compaiono se hanno dati o sono scelti.
  const people = crm.salespeople
    .map((item) => ({ ...row(item.id), active: item.active }))
    .filter((item) => item.active || item.id === owner || hasData(item))
  if (sort) {
    // Gli indicatori che non si possono calcolare vanno sempre in fondo.
    const value = (item: { metrics: ReportMetrics }) => item.metrics[sort.key]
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
    owner === ALL_OWNERS ? everyone : everyone.filter((item) => item.id === owner)
  const team = {
    ...reportMetrics(crm, { ...filters, owner: ALL_OWNERS }),
    contacts: crm.contacts.filter((item) => item.archivedOn === null).length,
  }
  const opened = rows.find((item) => item.id === openedId)

  return (
    <>
      <div className="table-scroll">
        <table className="report-team">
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
                    onClick={() => setOpenedId(item.id === openedId ? null : item.id)}
                  >
                    {item.name}
                  </button>
                </td>
                <Cells metrics={item.metrics} />
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Totale team</th>
              <Cells metrics={team} strong />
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
    </>
  )
}

function Cells({ metrics, strong }: { metrics: ReportMetrics; strong?: boolean }) {
  return columns.map((column) => (
    <td key={column.key} className="number" data-label={column.label}>
      {strong ? <strong>{column.format(metrics)}</strong> : column.format(metrics)}
      {column.count && <small> ({column.count(metrics)})</small>}
    </td>
  ))
}
