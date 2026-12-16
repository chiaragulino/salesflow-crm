import type { ReactNode } from 'react'
import {
  bottlenecks,
  defaultThresholds,
  formatDays,
  stageReport,
} from '../crm/analytics.ts'
import type { selectDeals, Thresholds } from '../crm/analytics.ts'
import { companyName } from '../crm/companies.ts'
import { daysSince, formatDate, formatEuro, ownerName, stageInfo } from '../crm/model.ts'
import type { Opportunity } from '../crm/model.ts'
import type { Crm } from '../crm/useCrm.ts'
import { usePersistentState } from '../usePersistentState.ts'

/** Dove si bloccano le trattative: ogni elenco dichiara la regola che usa. */
export function Bottlenecks({
  crm,
  deals,
  onOpenDeal,
}: {
  crm: Crm
  /** Trattative già filtrate dalla Dashboard */
  deals: ReturnType<typeof selectDeals>
  onOpenDeal: (id: string) => void
}) {
  const [thresholds, setThresholds] = usePersistentState(
    'salesflow-soglie-inattivita',
    defaultThresholds,
    (stored) =>
      [stored.inactivityDays, stored.stageDays].every(
        (days) => days >= 1 && days <= 365,
      ),
  )
  const { inactive, longInStage, late, unknown, owners } = bottlenecks(
    crm,
    deals.open,
    thresholds,
  )

  const thresholdField = (key: keyof Thresholds, label: string) => (
    <label>
      {label}
      <input
        type="number"
        min="1"
        max="365"
        step="1"
        required
        defaultValue={thresholds[key]}
        onChange={(event) => {
          const days = Math.round(event.target.valueAsNumber)
          if (days >= 1 && days <= 365) setThresholds({ ...thresholds, [key]: days })
        }}
        // Un valore non valido non viene usato: si torna all'ultimo buono.
        onBlur={(event) => {
          event.target.value = String(thresholds[key])
        }}
      />
    </label>
  )

  const groups = [
    {
      title: 'Senza attività recente',
      rule: `Nessuna attività svolta e nessun cambio di fase da più di ${formatDays(thresholds.inactivityDays)}.`,
      rows: inactive.map(({ deal, idle }) => ({ deal, note: `ferma da ${formatDays(idle)}` })),
    },
    {
      title: 'Da troppo tempo nella stessa fase',
      rule: `Nella fase attuale da più di ${formatDays(thresholds.stageDays)}, anche se ci sono state attività.`,
      rows: longInStage.map(({ deal, inStage }) => ({
        deal,
        note: `in ${stageInfo(deal.stage).label} da ${formatDays(inStage)}`,
      })),
    },
    {
      title: 'Chiusura prevista superata',
      rule: 'Ancora aperte dopo la data prevista di chiusura.',
      rows: late.map(({ deal }) => ({
        deal,
        note: `prevista il ${formatDate(deal.expectedClose)}, ${formatDays(daysSince(deal.expectedClose))} fa`,
      })),
    },
  ]

  return (
    <section className="team" aria-labelledby="bottlenecks-title">
      <h2 id="bottlenecks-title">Colli di bottiglia</h2>
      <p>
        Una trattativa compare negli elenchi solo se supera la regola indicata. Le
        soglie si possono cambiare e restano salvate.
      </p>
      <div className="fields thresholds">
        {thresholdField('inactivityDays', 'Giorni senza attività')}
        {thresholdField('stageDays', 'Giorni nella stessa fase')}
      </div>

      <div className="panels">
        {groups.map((group) => (
          <div key={group.title} className="tasks">
            <h3>
              {group.title} ({group.rows.length})
            </h3>
            <p>{group.rule}</p>
            {group.rows.length > 0 && (
              <ul>
                {group.rows.map(({ deal, note }) => (
                  <li key={deal.id}>
                    <DealButton deal={deal} onOpen={onOpenDeal} />
                    <p>
                      {[
                        companyName(crm.companies, deal.companyId),
                        formatEuro(deal.value),
                        note,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                      .{' '}
                      {ownerName(crm.salespeople, deal.ownerId)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      {unknown.length > 0 && (
        <p className="hint">
          Per {unknown.length}{' '}
          {unknown.length === 1 ? 'trattativa aperta' : 'trattative aperte'} mancano
          le date: la regola di inattività non si può applicare. Indica la data di
          creazione nella scheda.
        </p>
      )}

      <div className="panels">
        <Table
          title="Trattative e giorni medi per fase"
          head={['Fase', 'Aperte ora', 'Valore', 'Giorni medi']}
          rows={stageReport(deals.all).map((stage) => ({
            key: stage.id,
            cells: [
              stage.label,
              stage.count,
              formatEuro(stage.value),
              stage.averageDays === null ? 'n.d.' : Math.round(stage.averageDays),
            ],
          }))}
          note="I giorni medi considerano ogni passaggio registrato nella fase, anche delle trattative concluse nel periodo. Per la fase attuale contano i giorni fino a oggi."
        />
        <Table
          title="Commerciali con trattative ferme da più tempo"
          head={['Commerciale', 'Ferme', 'Valore', 'Da più giorni']}
          rows={owners.map((item) => ({
            key: item.ownerId ?? 'nessuno',
            cells: [
              ownerName(crm.salespeople, item.ownerId),
              item.count,
              formatEuro(item.value),
              <>
                {item.oldest.idle}
                <br />
                <DealButton deal={item.oldest.deal} onOpen={onOpenDeal} />
              </>,
            ],
          }))}
          note={
            owners.length === 0
              ? 'Nessuna trattativa supera la soglia di inattività.'
              : 'Usa la regola "Senza attività recente".'
          }
        />
      </div>
    </section>
  )
}

function DealButton({
  deal,
  onOpen,
}: {
  deal: Opportunity
  onOpen: (id: string) => void
}) {
  return (
    <button className="link" onClick={() => onOpen(deal.id)}>
      {deal.title}
    </button>
  )
}

function Table({
  title,
  head,
  rows,
  note,
}: {
  title: string
  head: string[]
  rows: { key: string; cells: ReactNode[] }[]
  note: string
}) {
  return (
    <div>
      <h3>{title}</h3>
      {rows.length > 0 && (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {head.map((label, index) => (
                  <th key={label} className={index > 0 ? 'number' : undefined}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  {row.cells.map((cell, index) => (
                    <td key={head[index]} className={index > 0 ? 'number' : undefined}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="hint">{note}</p>
    </div>
  )
}
