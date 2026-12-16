import { formatDate } from '../crm/model.ts'

export function ArchiveFilter({
  label,
  options: [active, archived],
  value,
  onChange,
}: {
  label: string
  options: [string, string]
  /** true = mostra gli elementi archiviati */
  value: boolean
  onChange: (archived: boolean) => void
}) {
  return (
    <select
      aria-label={label}
      value={value ? 'archiviati' : 'attivi'}
      onChange={(event) => onChange(event.target.value === 'archiviati')}
    >
      <option value="attivi">{active}</option>
      <option value="archiviati">{archived}</option>
    </select>
  )
}

/** Archivia senza cancellare; spiega cosa manca se non si può ancora fare. */
export function ArchiveSection({
  archivedOn,
  blocked,
  onArchive,
}: {
  archivedOn: string | null
  /** Cosa va concluso prima; null se si può archiviare */
  blocked: string | null
  onArchive: (archive: boolean) => void
}) {
  return (
    <section className="detail">
      <h3>Archivio</h3>
      <p>
        {archivedOn
          ? `In archivio dal ${formatDate(archivedOn)}. Storico e vendite restano nei conteggi.`
          : blocked
            ? `Per archiviare, prima concludi o sposta: ${blocked}.`
            : 'Archiviando si toglie dagli elenchi, ma storico e vendite restano.'}
      </p>
      {(archivedOn || !blocked) && (
        <div className="item-actions">
          <button type="button" onClick={() => onArchive(!archivedOn)}>
            {archivedOn ? 'Togli dall\'archivio' : 'Archivia'}
          </button>
        </div>
      )}
    </section>
  )
}
