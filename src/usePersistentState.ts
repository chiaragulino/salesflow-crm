import { useState } from 'react'

/** Come useState, ma il valore resta nel browser dopo cambio pagina e refresh. */
export function usePersistentState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(key)
      return stored === null ? initial : JSON.parse(stored)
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
