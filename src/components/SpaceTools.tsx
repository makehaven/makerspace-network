import { CAPABILITIES, label } from '../data';
import { TOOL_PROFILES } from '../toolData';
import { currentState } from '../../functions/src/toolLogic';

/** The tools on file for one space, grouped by process. Nothing if there are none. */
export default function SpaceTools({ id }: { id: string }) {
  const p = TOOL_PROFILES[id];
  if (!p?.tools.length) return null;
  const groups = CAPABILITIES.map((c) => ({ c, tools: p.tools.filter((t) => t.capability === c.id) })).filter((g) => g.tools.length);
  return (
    <section className="section">
      <h2>Tools</h2>
      <p>{p.tools.length} on file, from the space's own pages. <a href={`/?page=tools`}>Check whether a part fits</a>.</p>
      {groups.map(({ c, tools }) => (
        <details className="tool-group" key={c.id}>
          <summary>{label('Capability', c.id)} <span className="muted">({tools.length})</span></summary>
          <ul>
            {tools.map((t) => {
              const a = t.work_area; const st = currentState(t, Date.now());
              return (
                <li key={t.id}>
                  {t.url ? <a href={t.url}>{t.name}</a> : t.name}
                  <span className="muted">
                    {a && `, up to ${[a.x, a.y, a.z].filter(Boolean).join(' × ')} ${a.unit}`}
                    {t.requires?.badge && `, needs ${t.requires.badge}`}
                    {(st.state === 'down' || st.state === 'reported_problem') && `. ${st.note}`}
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      ))}
    </section>
  );
}
