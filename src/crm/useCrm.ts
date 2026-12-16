import { useEffect, useState } from 'react'
import type {
  Activity,
  Contact,
  CrmData,
  EmailDraft,
  Opportunity,
  Salesperson,
  Stage,
} from './model.ts'
import { openSession } from './session.ts'
import { BEFORE_IMPORT_KEY, V2_KEY, keepCopy } from './storage.ts'
import * as store from './store.ts'

export function useCrm() {
  const [session] = useState(() => openSession(localStorage))
  const [data, setData] = useState(session.current)
  const [saveFailed, setSaveFailed] = useState(false)
  const [changedElsewhere, setChangedElsewhere] = useState(false)

  useEffect(() => {
    // Arriva solo quando a salvare è un'altra scheda del browser.
    const onStorage = (event: StorageEvent) => {
      if (event.key !== V2_KEY || !session.sync()) return
      setData(session.current())
      setChangedElsewhere(true)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [session])

  function commit(change: (data: CrmData) => CrmData) {
    setSaveFailed(!session.update(change))
    setData(session.current())
  }

  return {
    ...data,
    /** Problemi trovati e riparati all'apertura dei dati */
    repairs: session.repairs,
    saveFailed,
    changedElsewhere,
    dismissChangedElsewhere: () => setChangedElsewhere(false),
    /** Sostituisce tutti i dati; false se non è riuscita la copia degli attuali. */
    replaceData: (next: CrmData) => {
      session.sync()
      const copy = JSON.stringify(session.current())
      if (!keepCopy(localStorage, BEFORE_IMPORT_KEY, copy)) return false
      commit(() => next)
      return true
    },
    saveSalesperson: (salesperson: Salesperson) =>
      commit((data) => store.saveSalesperson(data, salesperson)),
    saveContact: (contact: Contact) =>
      commit((data) => store.saveContact(data, contact)),
    deleteContact: (id: string) =>
      commit((data) => store.deleteContact(data, id)),
    saveOpportunity: (
      opportunity: Opportunity,
      next: { title: string; date: string } | null,
    ) => commit((data) => store.saveOpportunity(data, opportunity, next)),
    changeStage: (
      id: string,
      stage: Stage,
      closing?: Parameters<typeof store.changeStage>[3],
    ) => commit((data) => store.changeStage(data, id, stage, closing)),
    deleteOpportunity: (id: string) =>
      commit((data) => store.deleteOpportunity(data, id)),
    saveActivity: (activity: Activity) =>
      commit((data) => store.saveActivity(data, activity)),
    deleteActivity: (id: string) =>
      commit((data) => store.deleteActivity(data, id)),
    saveDraft: (draft: EmailDraft) =>
      commit((data) => store.saveDraft(data, draft)),
    deleteDraft: (id: string) => commit((data) => store.deleteDraft(data, id)),
  }
}

export type Crm = ReturnType<typeof useCrm>
