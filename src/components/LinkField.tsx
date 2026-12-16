import { useState } from 'react'

/** Campo per un indirizzo web, con il link per aprirlo in una nuova scheda. */
export function LinkField({
  name,
  label,
  openLabel,
  error,
  defaultValue = '',
  toUrl,
}: {
  name: string
  label: string
  openLabel: string
  /** Messaggio se l'indirizzo non è valido */
  error: string
  defaultValue?: string
  toUrl: (text: string) => string | null
}) {
  const [value, setValue] = useState(defaultValue)
  const url = toUrl(value)
  return (
    <div>
      <label>
        {label}
        <input
          name={name}
          inputMode="url"
          value={value}
          onChange={(event) => {
            const text = event.target.value
            setValue(text)
            event.target.setCustomValidity(
              text.trim() !== '' && toUrl(text) === null ? error : '',
            )
          }}
        />
      </label>
      {url && (
        <a href={url} target="_blank" rel="noreferrer">
          {openLabel}
        </a>
      )}
    </div>
  )
}
