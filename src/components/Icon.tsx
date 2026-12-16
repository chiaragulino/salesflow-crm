/** Tracciati su una griglia di 24, disegnati con lo stesso spessore. */
const paths = {
  dashboard: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
  report: 'M4 20h16M7 16v-5M12 16V5M17 16V9',
  deals: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  contact: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20c0-3.5 3-5 7-5s7 1.5 7 5',
  company: 'M5 20V4h9v16M14 9h5v11M3 20h18M8 8h3M8 12h3M8 16h3',
  assistant: 'M4 5h16v11H11l-4 4v-4H4zM8 9h8M8 12h5',
  team: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.2 2.6-5 6-5s6 1.8 6 5M16 4.5a3.5 3.5 0 0 1 0 6.5M17.5 15.2c2.1.7 3.5 2.3 3.5 4.8',
  data: 'M12 9c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
} as const

export type IconName = keyof typeof paths

/** Solo accanto a un testo: da sola non avrebbe un nome per chi non la vede. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
