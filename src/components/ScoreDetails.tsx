import type { Score } from '../crm/scoring.ts'

export function ScoreDetails({ score }: { score: Score }) {
  return (
    <section className="detail score">
      <h3>
        Punteggio: {score.total} su {score.max} ({score.level.toLowerCase()})
      </h3>
      <ul>
        {score.criteria.map((item) => (
          <li key={item.label}>
            <div>
              <strong>{item.label}</strong>
              <p>{item.reason}</p>
              <p>
                {item.improve
                  ? `${item.fixed ? '' : 'Per migliorare: '}${item.improve}`
                  : 'Già al massimo.'}
              </p>
            </div>
            <span>
              {item.points} su {item.max}
            </span>
          </li>
        ))}
      </ul>
      <p>
        Calcolato con regole fisse sui dati salvati. Alta da 70 punti, media da
        40.
      </p>
    </section>
  )
}
