import { useState } from 'react'
import { dateFromToday, formatDate } from '../crm/model.ts'
import { currentPeriod, formatMonth } from '../crm/periods.ts'
import { calendarDays, postStatusLabel, shiftMonth } from '../crm/posts.ts'
import { isWorkday } from '../crm/preferences.ts'
import type { Crm } from '../crm/useCrm.ts'

const weekdays = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']

export function PostCalendar({
  crm,
  month,
  onMonth,
  onOpen,
}: {
  crm: Crm
  /** Per esempio "2026-12" */
  month: string
  onMonth: (month: string) => void
  onOpen: (id: string) => void
}) {
  // Giorno su cui si sta trascinando un post
  const [target, setTarget] = useState<string | null>(null)
  const today = dateFromToday(0)
  const undated = crm.posts.filter((item) => item.date === '').length
  const isEmpty = !crm.posts.some((item) => item.date.startsWith(month))

  return (
    <>
      <div className="calendar-nav">
        <button aria-label="Mese precedente" onClick={() => onMonth(shiftMonth(month, -1))}>
          ←
        </button>
        <h2 role="status">{formatMonth(month, 'long')}</h2>
        <button aria-label="Mese successivo" onClick={() => onMonth(shiftMonth(month, 1))}>
          →
        </button>
        <button className="quiet" onClick={() => onMonth(currentPeriod('mese').key)}>
          Oggi
        </button>
        <p className="roomy-calendar">
          Trascina un post su un altro giorno per spostarlo. I pubblicati restano fermi.
        </p>
      </div>

      <div className="calendar">
        <div className="calendar-week" aria-hidden="true">
          {weekdays.map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
        <ol>
          {calendarDays(month).map((day) => {
            const posts = crm.posts
              .filter((item) => item.date === day)
              .sort((a, b) => a.title.localeCompare(b.title, 'it'))
            const outside = !day.startsWith(month)
            const classes = [
              outside && 'outside',
              !isWorkday(day) && 'weekend',
              posts.length === 0 && 'free',
              target === day && 'over',
            ]
            return (
              <li
                key={day}
                className={classes.filter(Boolean).join(' ') || undefined}
                aria-current={day === today ? 'date' : undefined}
                onDragOver={(event) => {
                  event.preventDefault()
                  setTarget(day)
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                    setTarget(null)
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  setTarget(null)
                  crm.movePost(event.dataTransfer.getData('text/plain'), day)
                }}
              >
                <time dateTime={day}>
                  <span className="day-number" aria-hidden="true">
                    {Number(day.slice(8))}
                  </span>
                  <span className="day-name">{formatDate(day)}</span>
                </time>
                {posts.map((post) => (
                  // Non è un button: in alcuni browser non si potrebbe trascinare.
                  <div
                    key={post.id}
                    role="button"
                    tabIndex={0}
                    className={`post ${post.status}`}
                    title={post.title}
                    draggable={post.status !== 'pubblicato'}
                    onDragStart={(event) => {
                      event.dataTransfer.setData('text/plain', post.id)
                      event.dataTransfer.effectAllowed = 'move'
                    }}
                    onDragEnd={() => setTarget(null)}
                    onClick={() => onOpen(post.id)}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter' && event.key !== ' ') return
                      event.preventDefault()
                      onOpen(post.id)
                    }}
                  >
                    <span className="post-title">{post.title}</span>
                    <span className={`post-status ${post.status}`}>
                      {postStatusLabel(post.status)}
                    </span>
                  </div>
                ))}
              </li>
            )
          })}
        </ol>
        {isEmpty && <p className="calendar-empty">Nessun post in questo mese.</p>}
      </div>
      {undated > 0 && (
        <p className="hint">
          Bozze senza data: {undated}. Si trovano nella <a href="#linkedin/lista">Lista</a>.
        </p>
      )}
    </>
  )
}
