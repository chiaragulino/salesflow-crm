import { dealStatuses } from '../crm/analytics.ts'
import type { DealStatus, Filters } from '../crm/analytics.ts'
import { stages } from '../crm/model.ts'
import type { Stage } from '../crm/model.ts'
import { currentPeriod, periodKinds, periodLabel, periodsSince } from '../crm/periods.ts'
import type { PeriodKind } from '../crm/periods.ts'
import type { Crm } from '../crm/useCrm.ts'
import { OwnerFilter } from './OwnerOptions.tsx'

export function DashboardFilters({
  crm,
  filters,
  onChange,
  label = 'Filtri della Dashboard',
  withWeeks = false,
}: {
  crm: Crm
  filters: Filters
  onChange: (filters: Filters) => void
  label?: string
  /** Solo il Report lavora per settimane */
  withWeeks?: boolean
}) {
  const { period } = filters
  const [from = '', to = ''] = period.key.split('/')
  const setRange = (a: string, b: string) =>
    onChange({ ...filters, period: { kind: 'intervallo', key: `${a}/${b}` } })

  return (
    <div className="filters" role="group" aria-label={label}>
      <OwnerFilter
        salespeople={crm.salespeople}
        value={filters.owner}
        onChange={(owner) => onChange({ ...filters, owner })}
      />
      <select
        aria-label="Filtra per fase"
        value={filters.stage}
        onChange={(event) =>
          onChange({ ...filters, stage: event.target.value as Stage | 'tutte' })
        }
      >
        <option value="tutte">Tutte le fasi</option>
        {stages.map((stage) => (
          <option key={stage.id} value={stage.id}>
            {stage.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Filtra per stato"
        value={filters.status}
        onChange={(event) =>
          onChange({ ...filters, status: event.target.value as DealStatus })
        }
      >
        {dealStatuses.map((status) => (
          <option key={status.id} value={status.id}>
            {status.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Tipo di periodo"
        value={period.kind}
        onChange={(event) =>
          onChange({
            ...filters,
            period: currentPeriod(event.target.value as PeriodKind),
          })
        }
      >
        {periodKinds
          .filter((kind) => withWeeks || kind.id !== 'settimana')
          .map((kind) => (
            <option key={kind.id} value={kind.id}>
              {kind.label}
            </option>
          ))}
      </select>
      {period.kind === 'intervallo' ? (
        <>
          <input
            type="date"
            aria-label="Dal"
            value={from}
            onChange={(event) => setRange(event.target.value, to)}
          />
          <input
            type="date"
            aria-label="Al"
            value={to}
            onChange={(event) => setRange(from, event.target.value)}
          />
        </>
      ) : (
        period.kind !== 'sempre' && (
          <select
            aria-label="Periodo"
            value={period.key}
            onChange={(event) =>
              onChange({
                ...filters,
                period: { kind: period.kind, key: event.target.value },
              })
            }
          >
            {periodsSince(
              period.kind,
              crm.opportunities.flatMap((deal) =>
                [deal.createdOn, deal.closedOn].filter((date) => date !== null),
              ),
            ).map((item) => (
              <option key={item.key} value={item.key}>
                {periodLabel(item)}
              </option>
            ))}
          </select>
        )
      )}
    </div>
  )
}
