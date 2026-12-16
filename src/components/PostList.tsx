import { useState } from 'react'
import { formatDate, ownerName } from '../crm/model.ts'
import type { Post } from '../crm/model.ts'
import { ALL_OWNERS, matchesOwner } from '../crm/owners.ts'
import {
  postGoalLabel,
  postGoals,
  postKindLabel,
  postKinds,
  postStatusLabel,
  postStatuses,
  sortedPosts,
} from '../crm/posts.ts'
import type { Crm } from '../crm/useCrm.ts'
import { EmptyList } from './EmptyList.tsx'
import { FilterChips } from './FilterChips.tsx'

type Status = Post['status'] | 'tutti'

export function PostList({ crm, onOpen }: { crm: Crm; onOpen: (id: string) => void }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<Status>('tutti')
  const [kind, setKind] = useState('')
  const [goal, setGoal] = useState('')
  const [owner, setOwner] = useState<string>(ALL_OWNERS)

  const search = query.trim().toLowerCase()
  const found = crm.posts.filter(
    (item) =>
      matchesOwner(owner, item.ownerId) &&
      (kind === '' || item.kind === kind) &&
      (goal === '' || item.goal === goal) &&
      [item.title, item.text, item.audience].some((text) =>
        text.toLowerCase().includes(search),
      ),
  )
  const rows = sortedPosts(
    found.filter((item) => status === 'tutti' || item.status === status),
  )

  const filter = (
    label: string,
    all: { id: string; label: string },
    options: readonly { id: string; label: string }[],
    value: string,
    onChange: (value: string) => void,
  ) => (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {[all, ...options].map((item) => (
        <option key={item.id} value={item.id}>
          {item.label}
        </option>
      ))}
    </select>
  )

  return (
    <section className="card list post-list" aria-label="Contenuti">
      <div className="filters">
        <input
          type="search"
          aria-label="Cerca post"
          placeholder="Cerca titolo, testo o pubblico"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {filter(
          'Filtra per tipologia',
          { id: '', label: 'Tutte le tipologie' },
          postKinds,
          kind,
          setKind,
        )}
        {filter(
          'Filtra per obiettivo',
          { id: '', label: 'Tutti gli obiettivi' },
          postGoals,
          goal,
          setGoal,
        )}
        {filter(
          'Filtra per responsabile',
          { id: ALL_OWNERS, label: 'Tutti i responsabili' },
          crm.salespeople.map(({ id }) => ({ id, label: ownerName(crm.salespeople, id) })),
          owner,
          setOwner,
        )}
        <span className="count" role="status">
          {rows.length} di {crm.posts.length}
        </span>
      </div>
      <FilterChips<Status>
        label="Filtra per stato"
        options={[
          { id: 'tutti' as const, label: 'Tutti', count: found.length },
          ...postStatuses.map((item) => ({
            ...item,
            count: found.filter((other) => other.status === item.id).length,
          })),
        ]}
        value={status}
        onChange={setStatus}
      />
      {rows.length === 0 ? (
        <EmptyList
          isEmpty={crm.posts.length === 0}
          emptyText="Non ci sono ancora post. Creane uno, oppure parti da un template."
          filteredText="Nessun post corrisponde a ricerca e filtri."
          onReset={() => {
            setQuery('')
            setStatus('tutti')
            setKind('')
            setGoal('')
            setOwner(ALL_OWNERS)
          }}
        />
      ) : (
        <table>
          <thead>
            <tr>
              <th>Titolo</th>
              <th>Data</th>
              <th className="wide-only">Tipologia</th>
              <th className="wide-only">Obiettivo</th>
              <th className="wide-only">Responsabile</th>
              <th>Stato</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => (
              <tr key={item.id}>
                <td>
                  <button className="link" onClick={() => onOpen(item.id)}>
                    {item.title}
                  </button>
                  <div className="compact-info">
                    {postKindLabel(item.kind)}, {postGoalLabel(item.goal)},{' '}
                    {ownerName(crm.salespeople, item.ownerId)}
                  </div>
                </td>
                <td>{item.date ? formatDate(item.date) : 'Da definire'}</td>
                <td className="wide-only">{postKindLabel(item.kind)}</td>
                <td className="wide-only">{postGoalLabel(item.goal)}</td>
                <td className="wide-only">{ownerName(crm.salespeople, item.ownerId)}</td>
                <td>
                  <span className={`post-status ${item.status}`}>
                    {postStatusLabel(item.status)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
