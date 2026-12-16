/** Elenco vuoto: dice se mancano i dati o se sono i filtri a nasconderli. */
export function EmptyList({
  isEmpty,
  emptyText,
  filteredText,
  onReset,
}: {
  /** true se non c'è proprio nessuna voce, a prescindere dai filtri */
  isEmpty: boolean
  emptyText: string
  filteredText: string
  onReset: () => void
}) {
  return (
    <div className="empty-list">
      <p>{isEmpty ? emptyText : filteredText}</p>
      {!isEmpty && (
        <button type="button" onClick={onReset}>
          Azzera ricerca e filtri
        </button>
      )}
    </div>
  )
}
