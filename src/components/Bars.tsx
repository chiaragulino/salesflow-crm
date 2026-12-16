/** Barre orizzontali con il valore sempre scritto accanto; null = non calcolabile. */
export function Bars({
  items,
  format,
  max,
}: {
  items: {
    id: string
    label: string
    note: string
    value: number | null
    /** In secondo piano: un altro elemento è selezionato */
    muted?: boolean
  }[]
  format: (value: number | null) => string
  /** Valore della barra intera; di norma il più alto tra quelli mostrati */
  max?: number
}) {
  const full = max ?? Math.max(...items.map((item) => item.value ?? 0))
  return (
    <ul className="bars">
      {items.map((item) => (
        <li key={item.id} className={item.muted ? 'muted' : undefined}>
          <span>
            {item.label} <small>({item.note})</small>
          </span>
          <strong>{format(item.value)}</strong>
          <div className="track" aria-hidden="true">
            <div
              style={{
                width: `${full > 0 ? ((item.value ?? 0) / full) * 100 : 0}%`,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}
