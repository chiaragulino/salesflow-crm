import { useState } from 'react'

type Column = { key: string; label: string; value: number; text: string }

/**
 * Colonne nel tempo. Il dettaglio della colonna indicata compare sopra il
 * grafico; gli stessi valori sono disponibili anche come elenco.
 */
export function Columns({
  items,
  format,
}: {
  items: Column[]
  format: (value: number) => string
}) {
  const [active, setActive] = useState<string | null>(null)
  const max = Math.max(...items.map((item) => item.value))
  const shown = items.find((item) => item.key === active)
  // Con molte colonne si scrive solo un'etichetta ogni tanto.
  const step = Math.ceil(items.length / 12)

  return (
    <div className="columns-chart">
      <p>{shown ? shown.text : `Valore più alto: ${format(max)}`}</p>
      <div className="plot" onPointerLeave={() => setActive(null)}>
        {items.map((item, index) => (
          <div
            key={item.key}
            className={item.key === active ? 'slot active' : 'slot'}
            onPointerEnter={() => setActive(item.key)}
            onPointerDown={() => setActive(item.key)}
          >
            <div className="area">
              <div
                className="bar"
                style={{ height: `${max > 0 ? (item.value / max) * 100 : 0}%` }}
              />
            </div>
            <small>{index % step === 0 ? item.label : ''}</small>
          </div>
        ))}
      </div>
      <details className="hint">
        <summary>Mostra i valori</summary>
        <ul>
          {items
            .filter((item) => item.value > 0)
            .map((item) => (
              <li key={item.key}>{item.text}</li>
            ))}
        </ul>
      </details>
    </div>
  )
}
