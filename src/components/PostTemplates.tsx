import {
  postGoalLabel,
  postKindLabel,
  postPillarLabel,
  postTemplates,
} from '../crm/posts.ts'
import type { PostTemplate } from '../crm/posts.ts'

/** Modelli fissi: usarne uno apre un post nuovo, il modello non cambia. */
export function PostTemplates({ onUse }: { onUse: (template: PostTemplate) => void }) {
  return (
    <ul className="templates">
      {postTemplates.map((item) => (
        <li key={item.kind} className="card">
          <h2>{postKindLabel(item.kind)}</h2>
          <p>{item.use}</p>
          <p className="template-text">{item.text}</p>
          <p>
            Obiettivo: {postGoalLabel(item.goal)}
            <br />
            Pilastro: {postPillarLabel(item.pillar)}
          </p>
          <button
            aria-label={`Usa modello: ${postKindLabel(item.kind)}`}
            onClick={() => onUse(item)}
          >
            Usa modello
          </button>
        </li>
      ))}
    </ul>
  )
}
