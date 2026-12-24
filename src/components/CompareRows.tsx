// One space beside its peers: for each measure, the middle half of the group as
// a bar, the middle space as a tick and this space as a dot. Every number on
// the picture is also written out, so nothing depends on seeing it.

import { MEASURES, MIN_PEERS, place, showMeasure, type Metrics, type PeerSummary } from '../network/compare';

const PLACE = { below: 'below the middle half', within: 'in the middle half', above: 'above the middle half' };

export default function CompareRows({ mine, peers, name }: { mine: Metrics; peers: PeerSummary; name: string }) {
  const groups = [...new Set(MEASURES.map((x) => x.group))];
  const waiting = MEASURES.filter((x) => !peers[x.key]);
  return (
    <div className="compare">
      <p className="compare-key">
        <span><i className="k-dot" /> {name}</span><span><i className="k-band" /> Middle half of the group</span><span><i className="k-mid" /> Middle space</span>
      </p>
      {groups.map((g) => {
        const rows = MEASURES.filter((x) => x.group === g && peers[x.key]);
        if (!rows.length) return null;
        return (
          <section key={g}>
            <h3>{g}</h3>
            {rows.map((x) => {
              const p = peers[x.key], v = x.of(mine);
              const top = Math.max(p.high * 1.5, (v ?? 0) * 1.08);
              const at = (n: number) => `${Math.max(0, Math.min(100, (n / top) * 100))}%`;
              return (
                <div className="compare-row" key={x.key}>
                  <div className="compare-name"><strong>{x.label}</strong><span className="muted">{x.about}</span></div>
                  <div className="compare-you">{v === null
                    ? <span className="muted">Not answered yet</span>
                    : <><strong>{showMeasure(x, v)}</strong> <span className="muted">{PLACE[place(v, p)]}</span></>}</div>
                  <div className="compare-strip" aria-hidden="true">
                    <span className="band" style={{ left: at(p.low), width: `calc(${at(p.high)} - ${at(p.low)})` }} />
                    <span className="mid" style={{ left: at(p.mid) }} />
                    {v !== null && <span className="dot" style={{ left: at(v) }} />}
                  </div>
                  <p className="compare-range">Middle half: {showMeasure(x, p.low)} to {showMeasure(x, p.high)}. Middle space: {showMeasure(x, p.mid)}. {p.n} spaces.</p>
                </div>
              );
            })}
          </section>
        );
      })}
      {waiting.length > 0 && <p className="muted">Not shown yet, because fewer than {MIN_PEERS} spaces have answered: {waiting.map((x) => x.label.toLowerCase()).join(', ')}.</p>}
    </div>
  );
}
