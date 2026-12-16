import { useState } from 'react'
import { dateFromToday } from '../crm/model.ts'
import type { Post } from '../crm/model.ts'
import { postGoals, postKinds, postPillars, postStatuses } from '../crm/posts.ts'
import type { PostTemplate } from '../crm/posts.ts'
import type { Crm } from '../crm/useCrm.ts'
import { FormDialog } from './FormDialog.tsx'
import { OwnerOptions } from './OwnerOptions.tsx'

/** Scelta obbligatoria: in un post nuovo non c'è un valore già deciso. */
function Choice({
  name,
  label,
  options,
  value,
}: {
  name: string
  label: string
  options: readonly { id: string; label: string }[]
  value?: string
}) {
  return (
    <label>
      {label}
      <select name={name} required defaultValue={value ?? ''}>
        <option value="" disabled>
          Scegli
        </option>
        {options.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
    </label>
  )
}

export function PostDialog({
  post,
  template,
  crm,
  onClose,
}: {
  post?: Post
  template?: PostTemplate
  crm: Crm
  onClose: () => void
}) {
  const [status, setStatus] = useState<Post['status']>(post?.status ?? 'bozza')
  const start = post ?? template
  return (
    <FormDialog
      title={post ? 'Modifica post' : 'Nuovo post'}
      onClose={onClose}
      onDelete={post && (() => crm.deletePost(post.id))}
      deleteWarning="Il post verrà eliminato dal calendario. Su LinkedIn non cambia nulla."
      onSave={(values) =>
        crm.savePost({
          id: post?.id ?? crypto.randomUUID(),
          title: values.title,
          kind: values.kind as Post['kind'],
          goal: values.goal as Post['goal'],
          pillar: values.pillar as Post['pillar'],
          audience: values.audience,
          text: values.text,
          cta: values.cta,
          date: values.date,
          ownerId: values.owner,
          status,
        })
      }
    >
      <div className="fields">
        <label className="full">
          Titolo o argomento
          <input name="title" required pattern=".*\S.*" defaultValue={post?.title} />
        </label>
        <Choice name="kind" label="Tipologia" options={postKinds} value={start?.kind} />
        <Choice name="goal" label="Obiettivo" options={postGoals} value={start?.goal} />
        <Choice
          name="pillar"
          label="Pilastro editoriale"
          options={postPillars}
          value={start?.pillar}
        />
        <label>
          Pubblico di riferimento
          <input name="audience" defaultValue={start?.audience} />
        </label>
        <label className="full">
          Testo del post
          <textarea name="text" rows={9} defaultValue={start?.text} />
        </label>
        <label className="full">
          Call to action
          <input name="cta" defaultValue={start?.cta} />
        </label>
        <label>
          Stato
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as Post['status'])}
          >
            {postStatuses.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          {status === 'pubblicato'
            ? 'Data di pubblicazione'
            : status === 'bozza'
              ? 'Data prevista (facoltativa)'
              : 'Data prevista di pubblicazione'}
          <input
            name="date"
            type="date"
            required={status !== 'bozza'}
            max={status === 'pubblicato' ? dateFromToday(0) : undefined}
            defaultValue={post?.date}
          />
        </label>
        <label>
          Responsabile
          <select name="owner" required defaultValue={post?.ownerId ?? ''}>
            <option value="" disabled>
              Scegli
            </option>
            <OwnerOptions
              required
              salespeople={crm.salespeople}
              currentId={post?.ownerId}
            />
          </select>
        </label>
        {status === 'programmato' && (
          <p className="full">
            Alla data prevista il post non parte da solo: pubblicalo su LinkedIn e poi segnalo
            come pubblicato.
          </p>
        )}
      </div>
    </FormDialog>
  )
}
