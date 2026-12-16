import { useState } from 'react'

/**
 * Come useState, ma il valore resta nel browser dopo cambio pagina e refresh.
 * Un valore salvato che non supera `isValid` viene ignorato.
 */
export function usePersistentState<T>(
  key: string,
  initial: T,
  isValid: (stored: T) => boolean,
) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(key) ?? 'null')
      return stored !== null && isValid(stored) ? stored : initial
    } catch {
      return initial
    }
  })

  function update(next: T) {
    setValue(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // Il valore resta comunque disponibile finché la pagina è aperta.
    }
  }

  return [value, update] as const
}
