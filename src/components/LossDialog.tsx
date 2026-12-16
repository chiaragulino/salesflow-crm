import { dateFromToday, lossReasons } from '../crm/model.ts'
import type { Opportunity } from '../crm/model.ts'
import type { Crm } from '../crm/useCrm.ts'
import { FormDialog } from './FormDialog.tsx'

export function LossReasonField({ defaultValue }: { defaultValue?: string }) {
  return (
    <label>
      Motivo della perdita
      <input
        name="lossReason"
        list="motivi-perdita"
        required
        pattern=".*\S.*"
        placeholder="Scegli o scrivi un motivo"
        defaultValue={defaultValue}
      />
      <datalist id="motivi-perdita">
        {lossReasons.map((reason) => (
          <option key={reason} value={reason} />
        ))}
      </datalist>
    </label>
  )
}

/** Chiede il motivo prima di segnare persa una trattativa fuori dalla scheda. */
export function LossDialog({
  opportunity,
  crm,
  onSaved,
  onClose,
}: {
  opportunity: Opportunity
  crm: Crm
  onSaved?: () => void
  onClose: () => void
}) {
  return (
    <FormDialog
      title={`Trattativa persa: ${opportunity.title}`}
      onClose={onClose}
      onSave={(values) => {
        crm.changeStage(opportunity.id, 'perso', {
          lossReason: values.lossReason,
          closedOn: values.closedOn,
        })
        onSaved?.()
      }}
    >
      <div className="fields">
        <LossReasonField />
        <label>
          Data di chiusura effettiva
          <input
            name="closedOn"
            type="date"
            required
            min={opportunity.createdOn ?? '2000-01-01'}
            max={dateFromToday(0)}
            defaultValue={opportunity.closedOn ?? dateFromToday(0)}
          />
        </label>
      </div>
    </FormDialog>
  )
}
