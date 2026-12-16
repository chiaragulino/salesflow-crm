import { useState } from 'react'
import { companyName, findCompany, similarCompanies } from '../crm/companies.ts'
import type { Company } from '../crm/model.ts'
import type { Crm } from '../crm/useCrm.ts'

/**
 * Azienda di un contatto: si scrive il nome e si collega quella esistente, o se
 * ne crea una. Prima di salvare dice cosa succederà.
 */
export function CompanyField({
  companies,
  defaultValue,
  movesFrom,
}: {
  companies: Company[]
  defaultValue: string
  /** Azienda attuale, se il contatto ha trattative; altrimenti vuoto */
  movesFrom: string
}) {
  const [name, setName] = useState(defaultValue)
  const known = name.trim() === '' ? undefined : findCompany(companies, name)
  const similar = known ? [] : similarCompanies(companies, name)

  return (
    <div>
      <label>
        Azienda
        <input
          name="company"
          list="aziende"
          placeholder="Scegli o scrivi un nome"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <datalist id="aziende">
        {companies.map((item) => (
          <option key={item.id} value={item.name} />
        ))}
      </datalist>
      {similar.map((item) => (
        <p key={item.id}>
          Somiglia a {item.name}.{' '}
          <button type="button" className="link" onClick={() => setName(item.name)}>
            Usa {item.name}
          </button>
        </p>
      ))}
      {name.trim() !== '' && !known && <p>Salvando verrà creata una nuova azienda.</p>}
      {movesFrom !== '' && known?.name !== movesFrom && (
        <p>Le trattative esistenti restano a {movesFrom}.</p>
      )}
    </div>
  )
}

/** Contatti attivi, più quello già scelto anche se archiviato. */
export function ContactOptions({
  crm,
  currentId,
  companyId,
  excluded = [],
}: {
  crm: Crm
  currentId?: string
  /** Solo i contatti di un'azienda */
  companyId?: string
  excluded?: string[]
}) {
  return crm.contacts
    .filter(
      (item) =>
        item.id === currentId ||
        (item.archivedOn === null &&
          !excluded.includes(item.id) &&
          (companyId === undefined || item.companyId === companyId)),
    )
    .map((item) => (
      <option key={item.id} value={item.id}>
        {[item.name, companyName(crm.companies, item.companyId)]
          .filter(Boolean)
          .join(', ')}
      </option>
    ))
}
