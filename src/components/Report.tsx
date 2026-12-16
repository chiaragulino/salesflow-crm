import { useState } from 'react'
import type { ReactNode } from 'react'
import {
  bottlenecks,
  formatDays,
  formatRate,
  noFilters,
  salesTrend,
  selectDeals,
  stageReport,
} from '../crm/analytics.ts'
import type { Filters } from '../crm/analytics.ts'
import { formatDate, formatEuro, ownerName } from '../crm/model.ts'
import { currentPeriod, formatMonth, periodLabel, previousPeriod } from '../crm/periods.ts'
import { isOngoing, lossesByReason, reportMetrics, weeksUntil } from '../crm/report.ts'
import type { ReportMetrics } from '../crm/report.ts'
import type { Crm } from '../crm/useCrm.ts'
import { usePreferences } from '../usePreferences.ts'
import { Columns } from './Columns.tsx'
import { OpportunityDialog } from './OpportunityDialog.tsx'
import { PageHead } from './PageHead.tsx'
import { ReportFilters } from './ReportFilters.tsx'
import { ReportTeam } from './ReportTeam.tsx'

const WEEKS_SHOWN = 8

const deals = (count: number) => (count === 1 ? '1 trattativa' : `${count} trattative`)

/** Indicatori che riguardano il periodo, e quindi si possono confrontare. */
const periodStats: { label: string; format: (m: ReportMetrics) => string }[] = [
  { label: 'Nuove trattative', format: (m) => String(m.created) },
  { label: 'Trattative avanzate', format: (m) => String(m.advanced) },
  { label: 'Trattative vinte', format: (m) => String(m.won) },
  { label: 'Valore vinto', format: (m) => formatEuro(m.wonValue) },
  { label: 'Trattative perse', format: (m) => String(m.lost) },
  { label: 'Valore perso', format: (m) => formatEuro(m.lostValue) },
  { label: 'Tasso di successo', format: (m) => formatRate(m.successRate) },
  { label: 'Ciclo di vendita', format: (m) => formatDays(m.cycleDays) },
  { label: 'Appuntamenti fissati', format: (m) => String(m.booked ?? 'n.d.') },
  { label: 'Appuntamenti svolti', format: (m) => String(m.held ?? 'n.d.') },
]

export function Report({ crm }: { crm: Crm }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [filters, setFilters] = useState<Filters>(() => ({
    ...noFilters,
    period: currentPeriod('settimana'),
  }))
  const { thresholds } = usePreferences()
  const { period } = filters

  const selected = selectDeals(crm, filters)
  const metrics = reportMetrics(crm, filters)
  const before = previousPeriod(period)
  const previous = before && reportMetrics(crm, { ...filters, period: before })
  const losses = lossesByReason(selected.lost)
  const stalled = bottlenecks(crm, selected.open, thresholds).owners
  const isWeek = period.kind === 'settimana'
  const weeks = isWeek ? weeksUntil(period, WEEKS_SHOWN) : []
  const trend = isWeek ? [] : salesTrend(selected.won, period)
  const trendName = ({ key, label }: { key: string; label: string }) =>
    key.length === 10
      ? formatDate(key)
      : key.length === 7
        ? formatMonth(key, 'long')
        : label

  return (
    <>
      <PageHead
        title="Report settimanale"
        subtitle={
          <>
            Periodo: {periodLabel(period)}
            {isOngoing(period) && ', ancora in corso'}.
            {before &&
              ` "Prima" indica il periodo ${periodLabel(before)}${isOngoing(period) ? ', cioè gli stessi giorni di quello precedente' : ''}.`}
          </>
        }
      />

      <ReportFilters crm={crm} filters={filters} onChange={setFilters} />

      <h2 className="section-title">Nel periodo</h2>
      <dl className="stats report-stats">
        {periodStats.map(({ label, format }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{format(metrics)}</dd>
            {previous && <dd className="note">Prima: {format(previous)}</dd>}
          </div>
        ))}
      </dl>

      <h2 className="section-title">Pipeline di oggi</h2>
      <dl className="stats">
        <div>
          <dt>Pipeline aperta</dt>
          <dd>{formatEuro(metrics.openValue)}</dd>
          <dd className="note">{deals(metrics.open)}</dd>
        </div>
        <div>
          <dt>Pipeline ponderata</dt>
          <dd>{formatEuro(metrics.weightedValue)}</dd>
          <dd className="note">Valore × probabilità di ogni trattativa</dd>
        </div>
        <div>
          <dt>Valore medio</dt>
          <dd>{formatEuro(metrics.averageValue)}</dd>
          <dd className="note">Aperte, più vinte e perse del periodo</dd>
        </div>
      </dl>

      <section className="team" aria-labelledby="report-team">
        <h2 id="report-team">Performance per commerciale</h2>
        <p>
          Aperte e ponderato sono di oggi. Tra parentesi il numero di trattative.
        </p>
        <ReportTeam crm={crm} filters={filters} onOpenDeal={setOpenId} />
      </section>

      <div className="panels report-panels">
        <section aria-labelledby="report-trend">
          <h2 id="report-trend">
            {isWeek ? `Andamento, ultime ${WEEKS_SHOWN} settimane` : 'Vendite vinte nel tempo'}
          </h2>
          {isWeek ? (
            <SimpleTable
              head={['Settimana', 'Nuove', 'Avanzate', 'Vinte', 'Perse', 'Valore vinto']}
              rows={weeks.map((week) => {
                const m = reportMetrics(crm, { ...filters, period: week })
                return {
                  key: week.key,
                  current: week.key === period.key,
                  cells: [
                    periodLabel(week),
                    m.created,
                    m.advanced,
                    m.won,
                    m.lost,
                    formatEuro(m.wonValue),
                  ],
                }
              })}
            />
          ) : trend.length === 0 ? (
            <p>Nessuna vendita vinta con questi filtri.</p>
          ) : (
            <Columns
              format={formatEuro}
              items={trend.map((item) => ({
                ...item,
                text: `${trendName(item)}: ${formatEuro(item.value)} (${item.count} ${item.count === 1 ? 'vinta' : 'vinte'})`,
              }))}
            />
          )}
        </section>

        <section aria-labelledby="report-stages">
          <h2 id="report-stages">Distribuzione per fase</h2>
          <SimpleTable
            head={['Fase', 'Aperte', 'Valore', 'Giorni medi']}
            rows={stageReport(selected.all).map((stage) => ({
              key: stage.id,
              cells: [
                stage.label,
                stage.count,
                formatEuro(stage.value),
                stage.averageDays === null ? 'n.d.' : Math.round(stage.averageDays),
              ],
            }))}
          />
          <p className="hint">Trattative aperte oggi e tempo medio passato in ogni fase.</p>
        </section>

        <section aria-labelledby="report-losses">
          <h2 id="report-losses">Motivi di perdita</h2>
          {losses.length === 0 ? (
            <p>Nessuna trattativa persa nel periodo.</p>
          ) : (
            <SimpleTable
              head={['Motivo', 'Perse', 'Valore']}
              rows={losses.map((item) => ({
                key: item.reason,
                cells: [item.reason, item.count, formatEuro(item.value)],
              }))}
            />
          )}
        </section>

        <section aria-labelledby="report-stalled">
          <h2 id="report-stalled">Trattative ferme per commerciale</h2>
          {stalled.length === 0 ? (
            <p>Nessuna trattativa ferma.</p>
          ) : (
            <SimpleTable
              head={['Commerciale', 'Ferme', 'Valore', 'Ferma da più tempo']}
              rows={stalled.map((item) => ({
                key: item.ownerId ?? 'nessuno',
                cells: [
                  ownerName(crm.salespeople, item.ownerId),
                  item.count,
                  formatEuro(item.value),
                  <>
                    <button
                      className="link"
                      onClick={() => setOpenId(item.oldest.deal.id)}
                    >
                      {item.oldest.deal.title}
                    </button>
                    <br />
                    {formatDays(item.oldest.idle)}
                  </>,
                ],
              }))}
            />
          )}
          <p className="hint">
            Oggi, senza attività né cambi di fase da più di{' '}
            {formatDays(thresholds.inactivityDays)}.
          </p>
        </section>
      </div>

      <section className="team" aria-labelledby="report-missing">
        <h2 id="report-missing">Non ancora misurabili</h2>
        <p>
          Email: il CRM non registra gli invii. Chiamate e contatti raggiunti si vedono
          nel <a href="#dialer">Weekly Dialer</a>. Conversioni tra le fasi: servono dati raccolti con
          fasi definite in modo univoco.
        </p>
      </section>

      <Definitions />

      {openId && (
        <OpportunityDialog
          key={openId}
          opportunity={crm.opportunities.find((item) => item.id === openId)}
          crm={crm}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  )
}

function SimpleTable({
  head,
  rows,
}: {
  head: string[]
  rows: { key: string; cells: ReactNode[]; current?: boolean }[]
}) {
  const align = (index: number) => (index > 0 ? 'number' : undefined)
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {head.map((label, index) => (
              <th key={label} className={align(index)}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className={row.current ? 'current' : undefined}>
              {row.cells.map((cell, index) => (
                <td key={head[index]} className={align(index)}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Definitions() {
  return (
    <details className="hint">
      <summary>Come si calcolano</summary>
      <ul>
        <li>Nuove: trattative con data di creazione nel periodo.</li>
        <li>
          Avanzate: trattative ancora aperte alla fine del periodo e in una fase più
          avanti rispetto all'inizio, o alla creazione se sono nate nel periodo. Ognuna
          conta una volta.
        </li>
        <li>
          Vinte, perse e valori: data di chiusura effettiva nel periodo. Il valore vinto
          non è il fatturato incassato: il CRM non contiene fatture e pagamenti.
        </li>
        <li>
          Successo: vinte diviso vinte più perse nel periodo, per 100. Non si calcola
          senza trattative concluse o filtrando per fase o stato.
        </li>
        <li>
          Ciclo: giorni medi dalla creazione alla chiusura effettiva di vinte e perse nel
          periodo.
        </li>
        <li>
          Appuntamenti fissati: registrati nel periodo, anche se poi annullati. Svolti:
          quelli avvenuti nel periodo. Contano per il loro responsabile e non si
          calcolano filtrando per fase o stato.
        </li>
        <li>
          Aperte: quelle aperte oggi e create entro la fine del periodo. Non si
          confrontano, perché il CRM non conserva il valore della pipeline nei giorni
          passati.
        </li>
        <li>
          Ponderato: somma del valore di ogni trattativa aperta moltiplicato per la sua
          probabilità.
        </li>
        <li>
          Giorni medi per fase: ogni passaggio registrato, anche delle trattative
          concluse nel periodo. Per la fase attuale contano i giorni fino a oggi.
        </li>
        <li>
          Trattative e valori contano per il responsabile della trattativa, i contatti
          per il commerciale del contatto.
        </li>
        <li>
          Confronto: se il periodo è in corso, si usano solo gli stessi giorni di quello
          precedente.
        </li>
      </ul>
    </details>
  )
}
