import { useEffect, useRef } from 'react'
import { selectDeals } from '../crm/analytics.ts'
import type { Filters } from '../crm/analytics.ts'
import { companyName } from '../crm/companies.ts'
import { formatDate, formatEuro, ownerName, stageInfo } from '../crm/model.ts'
import type { Opportunity } from '../crm/model.ts'
import { periodLabel } from '../crm/periods.ts'
import type { Crm } from '../crm/useCrm.ts'

/** Trattative aperte, vinte e perse di un commerciale. */
export function OwnerDeals({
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
