/** Elenco dei dati da controllare dopo una lettura; niente se è tutto a posto. */
export function RepairList({ repairs }: { repairs: string[] }) {
  if (repairs.length === 0) return null
  return (
    <details>
      <summary>Dati da controllare: {repairs.length}</summary>
      <ul>
        {repairs.map((problem, index) => (
          <li key={index}>{problem}</li>
        ))}
      </ul>
    </details>
  )
}
