/** Filtro con poche scelte sempre visibili, ognuna con il numero di voci. */
export function FilterChips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { id: T; label: string; count: number }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.label} <span>{option.count}</span>
        </button>
      ))}
    </div>
  )
}
