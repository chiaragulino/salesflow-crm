import { useState } from 'react'
import {
  activitiesOfOpportunity,
  activityDay,
  formatDate,
  formatEuro,
  isLate,
  isOpen,
  lastActivity,
  nextActivity,
  ownerName,
  stages,
  totalValue,
  weightedValue,
} from '../crm/model.ts'
import type { Stage } from '../crm/model.ts'
import { companyName } from '../crm/companies.ts'
import { scoreOpportunity } from '../crm/scoring.ts'
import type { Crm } from '../crm/useCrm.ts'
import { LossDialog } from './LossDialog.tsx'
import { PageHead } from './PageHead.tsx'
import { OpportunityDialog } from './OpportunityDialog.tsx'

export function Pipeline({ crm }: { crm: Crm }) {
  // Id della trattativa aperta, oppure 'new'
  const [editing, setEditing] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<Stage | null>(null)
  // Id della trattativa di cui si sta chiedendo il motivo di perdita
  const [losing, setLosing] = useState<string | null>(null)
  const losingDeal = crm.opportunities.find((item) => item.id === losing)
  const open = crm.opportunities.filter(isOpen)
  const valueIn = (stage: Stage) =>
    formatEuro(totalValue(crm.opportunities.filter((item) => item.stage === stage)))
  const noContacts = crm.contacts.length === 0

  function moveTo(id: string, stage: Stage) {
    const deal = crm.opportunities.find((item) => item.id === id)
    if (!deal || deal.stage === stage) return
    if (stage === 'perso') setLosing(id)
    else crm.changeStage(id, stage)
  }

  return (
    <>
      <PageHead
        title="Trattative"
        subtitle={
          <>
            {open.length} {open.length === 1 ? 'trattativa aperta' : 'trattative aperte'},{' '}
            {formatEuro(totalValue(open))}. Valore ponderato per probabilità:{' '}
            {formatEuro(weightedValue(open))}
            <br />
            Fuori dalla pipeline aperta, da sempre: vinte {valueIn('vinto')}, perse{' '}
            {valueIn('perso')}
          </>
        }
      >
        <button
          className="primary"
          disabled={noContacts}
          onClick={() => setEditing('new')}
        >
          Nuova trattativa
        </button>
      </PageHead>
      {noContacts && (
        <p className="empty">
          Prima di creare una trattativa, <a href="#contatti">aggiungi un contatto</a>.
        </p>
      )}

      <div className="board" role="group" aria-label="Fasi della pipeline" tabIndex={0}>
        {stages.map((stage) => {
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
                <h2>
                  {stage.label} <span>({deals.length})</span>
                </h2>
                <p>
                  {formatEuro(totalValue(deals))}
                  {!isOpen({ stage: stage.id }) && ', fuori dal valore aperto'}
                </p>
              </header>
              {deals.map((deal) => {
                const late = isLate(deal)
                const score = scoreOpportunity(deal, crm)
                const activities = activitiesOfOpportunity(crm, deal.id)
                const next = nextActivity(activities)
                const last = lastActivity(activities)
                return (
                  <article
                    key={deal.id}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData('text/plain', deal.id)
                      event.dataTransfer.effectAllowed = 'move'
                    }}
                    onDragEnd={() => setDropTarget(null)}
                  >
                    <button className="link" onClick={() => setEditing(deal.id)}>
                      {deal.title}
                    </button>
                    <p>
                      {[
                        companyName(crm.companies, deal.companyId),
                        crm.contacts.find((item) => item.id === deal.contactId)?.name,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                    {deal.product && <p>{deal.product}</p>}
                    <p>Responsabile: {ownerName(crm.salespeople, deal.ownerId)}</p>
                    <strong>{formatEuro(deal.value)}</strong>
                    {isOpen(deal) && <p>Probabilità {deal.probability}%</p>}
                    <p className={late ? 'late' : undefined}>
                      {late
                        ? 'Scaduta il '
                        : isOpen(deal)
                          ? 'Chiusura '
                          : 'Chiusa il '}
                      {formatDate(deal.closedOn ?? deal.expectedClose)}
                    </p>
                    {deal.lossReason && <p>Motivo: {deal.lossReason}</p>}
                    {last && (
                      <p>
                        Ultima attività: {last.title}, {formatDate(activityDay(last))}
                      </p>
                    )}
                    {score && (
                      <>
                        <p>
                          {next
                            ? `Prossima: ${next.title}, ${formatDate(next.date)}`
                            : 'Nessuna attività pianificata'}
                        </p>
                        <p>
                          Punteggio {score.total}/{score.max}
                        </p>
                      </>
                    )}
                    <select
                      aria-label={`Fase di ${deal.title}`}
                      value={deal.stage}
                      onChange={(event) =>
                        moveTo(deal.id, event.target.value as Stage)
                      }
                    >
                      {stages.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </article>
                )
              })}
            </section>
          )
        })}
      </div>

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
