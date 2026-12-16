/** Numero di giorni: un valore non valido non viene usato e si torna all'ultimo. */
export function DaysField({
  label,
  value,
  min = 1,
  onChange,
}: {
  label: string
  value: number
  min?: number
  onChange: (days: number) => void
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={365}
        step={1}
        required
        defaultValue={value}
        onChange={(event) => {
          const days = event.target.valueAsNumber
          if (Number.isInteger(days) && days >= min && days <= 365) onChange(days)
        }}
        onBlur={(event) => {
          event.target.value = String(value)
        }}
      />
    </label>
  )
}
