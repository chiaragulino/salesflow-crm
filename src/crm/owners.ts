/** Valori speciali dei filtri per commerciale; gli altri sono id. */
export const ALL_OWNERS = 'tutti'
export const NO_OWNER = 'nessuno'

export function matchesOwner(filter: string, ownerId: string | null) {
  return filter === ALL_OWNERS || (ownerId ?? NO_OWNER) === filter
}

/** Conversione tra il commerciale salvato e il valore dei menu a tendina. */
export function ownerToValue(ownerId: string | null) {
  return ownerId ?? NO_OWNER
}

export function ownerFromValue(value: string) {
  return value === NO_OWNER ? null : value
}
