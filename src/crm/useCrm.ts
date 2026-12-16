import { useState } from 'react'
import type {
  Activity,
  Contact,
  CrmData,
  EmailDraft,
  Opportunity,
  Salesperson,
  Stage,
} from './model.ts'
import { loadData, saveData } from './storage.ts'
import * as store from './store.ts'

export function useCrm() {
  const [data, setData] = useState(() => loadData(localStorage))
  const [saveFailed, setSaveFailed] = useState(false)

  function commit(next: CrmData) {
    setData(next)
    setSaveFailed(!saveData(localStorage, next))
  }

  return {
    ...data,
    saveFailed,
    saveSalesperson: (salesperson: Salesperson) =>
      commit(store.saveSalesperson(data, salesperson)),
    saveContact: (contact: Contact) => commit(store.saveContact(data, contact)),
    deleteContact: (id: string) => commit(store.deleteContact(data, id)),
    saveOpportunity: (
      opportunity: Opportunity,
      next: { title: string; date: string } | null,
    ) => commit(store.saveOpportunity(data, opportunity, next)),
    changeStage: (
      id: string,
      stage: Stage,
      closing?: Parameters<typeof store.changeStage>[3],
    ) => commit(store.changeStage(data, id, stage, closing)),
    deleteOpportunity: (id: string) =>
      commit(store.deleteOpportunity(data, id)),
    saveActivity: (activity: Activity) =>
      commit(store.saveActivity(data, activity)),
    deleteActivity: (id: string) => commit(store.deleteActivity(data, id)),
    saveDraft: (draft: EmailDraft) => commit(store.saveDraft(data, draft)),
    deleteDraft: (id: string) => commit(store.deleteDraft(data, id)),
  }
}

export type Crm = ReturnType<typeof useCrm>
