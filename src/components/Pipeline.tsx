import { useState } from 'react'
import {
  formatDate,
  formatEuro,
  isLate,
  isOpen,
  nextStep,
  ownerName,
  stages,
  totalValue,
  weightedValue,
} from '../crm/model.ts'
import type { Opportunity, Stage } from '../crm/model.ts'
import { companyName } from '../crm/companies.ts'
import type { Crm } from '../crm/useCrm.ts'
import { LossDialog } from './LossDialog.tsx'
import { PageHead } from './PageHead.tsx'
import { OpportunityDialog } from './OpportunityDialog.tsx'

const openStages = stages.filter((stage) => isOpen({ stage: stage.id }))

/** Le concluse non sono fasi da attraversare: si vedono con un filtro. */
const views = [
  { id: 'aperte', label: 'Aperte', empty: '' },
  { id: 'vinto', label: 'Vinte', empty: 'Nessuna trattativa vinta.' },
  { id: 'perso', label: 'Perse', empty: 'Nessuna trattativa persa.' },
] as const

export function Pipeline({ crm }: { crm: Crm }) {
  const [view, setView] = useState<(typeof views)[number]>(views[0])
  // Id della trattativa aperta, oppure 'new'
  const [editing, setEditing] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<Stage | null>(null)
  // Id della trattativa di cui si sta chiedendo il motivo di perdita
  const [losing, setLosing] = useState<string | null>(null)
  const losingDeal = crm.opportunities.find((item) => item.id === losing)
  const open = crm.opportunities.filter(isOpen)
  const inView = (id: (typeof views)[number]['id']) =>
    id === 'aperte' ? open : crm.opportunities.filter((item) => item.stage === id)
  const shown = inView(view.id)
  const stats = [
    {
      label: 'Pipeline aperta',
      value: formatEuro(totalValue(open)),
      note: `${open.length} ${open.length === 1 ? 'trattativa' : 'trattative'}`,
    },
    {
      label: 'Pipeline ponderata',
      value: formatEuro(weightedValue(open)),
      note: 'Valore × probabilità',
    },
    { label: 'Vinte', value: formatEuro(totalValue(inView('vinto'))), note: 'Da sempre' },
    { label: 'Perse', value: formatEuro(totalValue(inView('perso'))), note: 'Da sempre' },
  ]
  const noContacts = crm.contacts.length === 0

  function moveTo(id: string, stage: Stage) {
    const deal = crm.opportunities.find((item) => item.id === id)
    if (!deal || deal.stage === stage) return
    if (stage === 'perso') setLosing(id)
    else crm.changeStage(id, stage)
  }

  const column = (stage: (typeof stages)[number], step: number) => {
    const deals = crm.opportunities.filter((deal) => deal.stage === stage.id)
    return (
      <section
        key={stage.id}
        aria-label={stage.label}
        className={dropTarget === stage.id ? 'column over' : 'column'}
        onDragOver={(event) => {
          event.preventDefault()
          setDropTarget(stage.id)
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setDropTarget(null)
          }
        }}
        onDrop={(event) => {
          event.preventDefault()
          setDropTarget(null)
          moveTo(event.dataTransfer.getData('text/plain'), stage.id)
        }}
      >
        <header>
          <h3>
            <span className="step">{step}</span>
            {stage.label}
            <span className="tally" title="Numero di trattative">
              {deals.length}
            </span>
          </h3>
          <p className="amount">{formatEuro(totalValue(deals))}</p>
        </header>
        {deals.length === 0 ? (
          <p className="none">Nessuna trattativa</p>
        ) : (
          <div className="deals">{deals.map(card)}</div>
        )}
      </section>
    )
  }

  /** L'essenziale per decidere: il resto si legge aprendo la trattativa. */
  const card = (deal: Opportunity) => {
    const late = isLate(deal)
    const next = nextStep(crm, deal.id)
    return (
      <article
        key={deal.id}
        className="deal"
        draggable={isOpen(deal)}
        onDragStart={(event) => {
          event.dataTransfer.setData('text/plain', deal.id)
          event.dataTransfer.effectAllowed = 'move'
        }}
        onDragEnd={() => setDropTarget(null)}
      >
        <button className="link" onClick={() => setEditing(deal.id)}>
          {deal.title}
        </button>
        <p className="quiet-text">
          {companyName(crm.companies, deal.companyId) ||
            crm.contacts.find((item) => item.id === deal.contactId)?.name}
        </p>
        <div className="deal-value">
          <strong>{formatEuro(deal.value)}</strong>
          {isOpen(deal) && <span title="Probabilità di chiusura">{deal.probability}%</span>}
        </div>
        <p className={late ? 'late' : undefined}>
          {late ? 'Scaduta il ' : isOpen(deal) ? 'Chiusura ' : 'Chiusa il '}
          {formatDate(deal.closedOn ?? deal.expectedClose)}
        </p>
        {deal.lossReason && <p>Motivo: {deal.lossReason}</p>}
        {isOpen(deal) && (
          <p>
            {next ? `${next.title}, ${formatDate(next.date)}` : 'Nessuna attività pianificata'}
          </p>
        )}
        <p className="quiet-text">{ownerName(crm.salespeople, deal.ownerId)}</p>
        <select
          aria-label={`Fase di ${deal.title}`}
          value={deal.stage}
          onChange={(event) => moveTo(deal.id, event.target.value as Stage)}
        >
          {stages.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </article>
    )
  }

  return (
    <>
      <PageHead
        title="Trattative"
        subtitle="Trascina una scheda o scegli la fase per farla avanzare. Dal menu si segna anche come vinta o persa."
      >
        <button
          className="primary"
          disabled={noContacts}
          onClick={() => setEditing('new')}
        >
          + Nuova trattativa
        </button>
      </PageHead>
      <dl className="stats">
        {stats.map(({ label, value, note }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
            <dd className="note">{note}</dd>
          </div>
        ))}
      </dl>

      {noContacts && (
        <p className="empty">
          Prima di creare una trattativa, <a href="#contatti">aggiungi un contatto</a>.
        </p>
      )}

      <div className="chips" role="group" aria-label="Filtra le trattative">
        {views.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === view.id}
            onClick={() => setView(item)}
          >
            {item.label} <span>{inView(item.id).length}</span>
          </button>
        ))}
      </div>
      {view.id === 'aperte' ? (
        <div className="board">
          {openStages.map((stage, index) => column(stage, index + 1))}
        </div>
      ) : shown.length === 0 ? (
        <p className="empty">{view.empty}</p>
      ) : (
        <div className="deals">{shown.map(card)}</div>
      )}

      {losingDeal && (
        <LossDialog
          key={losingDeal.id}
          opportunity={losingDeal}
          crm={crm}
          onClose={() => setLosing(null)}
        />
      )}
      {editing && (
        <OpportunityDialog
          key={editing}
          opportunity={crm.opportunities.find((item) => item.id === editing)}
          crm={crm}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
