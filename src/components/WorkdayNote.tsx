import { isWorkday } from '../crm/preferences.ts'

/** Avviso, non blocco: a volte si lavora anche in un giorno non lavorativo. */
export function WorkdayNote({ date }: { date: string }) {
  return isWorkday(date) ? null : (
    <span role="status">Cade in un giorno non lavorativo.</span>
  )
}
