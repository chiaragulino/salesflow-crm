import { UNASSIGNED, ownerName } from '../crm/model.ts'
import type { Salesperson } from '../crm/model.ts'
import { ALL_OWNERS, NO_OWNER } from '../crm/owners.ts'

/** "Non assegnato" se ammesso, i commerciali attivi e quello attuale anche se disattivato. */
export function OwnerOptions({
  salespeople,
  currentId,
  required = false,
}: {
  salespeople: Salesperson[]
  currentId?: string | null
  /** true dove un commerciale è obbligatorio */
  required?: boolean
}) {
  return (
    <>
      {!required && <option value={NO_OWNER}>{UNASSIGNED}</option>}
      {salespeople
        .filter((item) => item.active || item.id === currentId)
        .map((item) => (
          <option key={item.id} value={item.id}>
            {ownerName(salespeople, item.id)}
          </option>
        ))}
    </>
  )
}

export function OwnerFilter({
  salespeople,
  value,
  onChange,
}: {
  salespeople: Salesperson[]
  value: string
  onChange: (value: string) => void
}) {
  return (
    <select
      aria-label="Filtra per commerciale"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value={ALL_OWNERS}>Tutti i commerciali</option>
      {salespeople.map((item) => (
        <option key={item.id} value={item.id}>
          {ownerName(salespeople, item.id)}
        </option>
      ))}
      <option value={NO_OWNER}>{UNASSIGNED}</option>
    </select>
  )
}
