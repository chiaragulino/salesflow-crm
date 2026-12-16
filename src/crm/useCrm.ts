import { useEffect, useState } from 'react'
import type {
  Activity,
  Appointment,
  CallTarget,
  Company,
  Contact,
  CrmData,
  EmailDraft,
  Opportunity,
  Prospect,
  Salesperson,
  Stage,
} from './model.ts'
import { openSession } from './session.ts'
import { DATA_KEY } from './storage.ts'
import * as store from './store.ts'

export function useCrm() {
  const [session] = useState(() => openSession(localStorage))
  const [data, setData] = useState(session.current)
  const [saveFailed, setSaveFailed] = useState(false)
  const [changedElsewhere, setChangedElsewhere] = useState(false)

  useEffect(() => {
    // Arriva solo quando a salvare è un'altra scheda del browser.
    const onStorage = (event: StorageEvent) => {
      if (event.key !== DATA_KEY || !session.sync()) return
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
    saveSalesperson: (salesperson: Salesperson) =>
      commit((data) => store.saveSalesperson(data, salesperson)),
    saveCompany: (company: Company) =>
      commit((data) => store.saveCompany(data, company)),
    deleteCompany: (id: string) =>
      commit((data) => store.deleteCompany(data, id)),
    /** false se non è riuscita la copia dei dati: in quel caso non unisce. */
    mergeCompanies: (fromId: string, intoId: string) => {
      const merged = session.mergeCompanies(fromId, intoId)
      // Salva di nuovo gli stessi dati: così un errore viene segnalato.
      commit((data) => data)
      return merged
    },
    lastMerge: session.lastMerge,
    undoMerge: () => {
      const undone = session.undoMerge()
      commit((data) => data)
      return undone
    },
    archiveCompany: (id: string, archive: boolean) =>
      commit((data) => store.archiveCompany(data, id, archive)),
    saveContact: (contact: Contact, company?: string) =>
      commit((data) => store.saveContact(data, contact, company)),
    archiveContact: (id: string, archive: boolean) =>
      commit((data) => store.archiveContact(data, id, archive)),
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
    saveAppointment: (appointment: Appointment) =>
      commit((data) => store.saveAppointment(data, appointment)),
    undoHeld: (appointment: Appointment, lastContact: string) =>
      commit((data) => store.undoHeld(data, appointment, lastContact)),
    deleteAppointment: (id: string) =>
      commit((data) => store.deleteAppointment(data, id)),
    saveCall: (call: Activity, next: Parameters<typeof store.saveCall>[2]) =>
      commit((data) => store.saveCall(data, call, next)),
    addCallTarget: (target: CallTarget) =>
      commit((data) => store.addCallTarget(data, target)),
    removeCallTarget: (id: string) =>
      commit((data) => store.removeCallTarget(data, id)),
    saveProspect: (prospect: Prospect) =>
      commit((data) => store.saveProspect(data, prospect)),
    deleteProspect: (id: string) =>
      commit((data) => store.deleteProspect(data, id)),
    convertProspect: (id: string, existingId: string | null) =>
      commit((data) => store.convertProspect(data, id, existingId)),
    saveDraft: (draft: EmailDraft) =>
      commit((data) => store.saveDraft(data, draft)),
    deleteDraft: (id: string) => commit((data) => store.deleteDraft(data, id)),
  }
}

export type Crm = ReturnType<typeof useCrm>
