import type { ReactNode } from 'react'

/** Titolo, contesto e azione principale: stessa posizione in ogni pagina. */
export function PageHead({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: ReactNode
  /** Azioni della pagina, una sola con classe "primary" */
  children?: ReactNode
}) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}
