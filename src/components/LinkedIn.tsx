import { useState } from 'react'
import { currentPeriod } from '../crm/periods.ts'
import type { PostTemplate } from '../crm/posts.ts'
import type { Crm } from '../crm/useCrm.ts'
import { PageHead } from './PageHead.tsx'
import { PostCalendar } from './PostCalendar.tsx'
import { PostDialog } from './PostDialog.tsx'
import { PostList } from './PostList.tsx'
import { PostTemplates } from './PostTemplates.tsx'

const views = [
  { id: 'calendario', label: 'Calendario', title: 'Calendario LinkedIn' },
  { id: 'lista', label: 'Lista', title: 'Contenuti LinkedIn' },
  { id: 'template', label: 'Template', title: 'Template LinkedIn' },
] as const

/** Senza `id` è un post nuovo, eventualmente da un modello. */
type Opened = { id?: string; template?: PostTemplate }

/** Contenuti per il brand. `area` arriva dall'indirizzo, per esempio #linkedin/lista. */
export function LinkedIn({ crm, area }: { crm: Crm; area: string }) {
  const [month, setMonth] = useState(() => currentPeriod('mese').key)
  const [opened, setOpened] = useState<Opened | null>(null)
  const view = views.find((item) => item.id === area) ?? views[0]
  const count = (status: string) =>
    crm.posts.filter((item) => item.status === status).length

  return (
    <>
      <PageHead
        title={view.title}
        subtitle={`${count('programmato')} programmati · ${count('bozza')} bozze · ${count('pubblicato')} pubblicati`}
      >
        <div className="head-actions">
          <div className="segmented" role="navigation" aria-label="Viste di LinkedIn">
            {views.map((item) => (
              <a
                key={item.id}
                href={`#linkedin/${item.id}`}
                aria-current={item.id === view.id ? 'page' : undefined}
              >
                {item.label}
              </a>
            ))}
          </div>
          <button className="primary" onClick={() => setOpened({})}>
            + Nuovo post
          </button>
        </div>
      </PageHead>

      {view.id === 'calendario' ? (
        <PostCalendar
          crm={crm}
          month={month}
          onMonth={setMonth}
          onOpen={(id) => setOpened({ id })}
        />
      ) : view.id === 'lista' ? (
        <PostList crm={crm} onOpen={(id) => setOpened({ id })} />
      ) : (
        <PostTemplates onUse={(template) => setOpened({ template })} />
      )}
      <p className="hint">
        L'app non è collegata a LinkedIn: i post si pubblicano a mano e poi si segnano come
        pubblicati.
      </p>

      {opened && (
        <PostDialog
          post={crm.posts.find((item) => item.id === opened.id)}
          template={opened.template}
          crm={crm}
          onClose={() => setOpened(null)}
        />
      )}
    </>
  )
}
