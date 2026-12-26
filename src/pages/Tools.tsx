import { useMemo } from 'react';
import { CAPABILITIES, SPACES, VOCAB, MATERIALS, label } from '../data';
import { MACHINES, TOOL_PROFILES } from '../toolData';
import { href, navigate, internalClick } from '../App';
import { useUrlFilters, setQueryValues } from '../useUrlFilters';
import { checkPart, currentState, missingFacts, score, SHEET, VOLUME, type Tool, type Unit, type Verdict } from '../../functions/src/toolLogic';

const MCP_URL = 'https://makerspace.network/tools/mcp';

interface Filters { q: string; capability: string; material: string; l: string; w: string; t: string; unit: Unit }
const read = (p: URLSearchParams): Filters => ({
  q: p.get('q') ?? '', capability: p.get('capability') ?? '', material: p.get('material') ?? '',
  l: p.get('l') ?? '', w: p.get('w') ?? '', t: p.get('t') ?? '', unit: p.get('unit') === 'mm' ? 'mm' : 'in',
});
const write = (p: URLSearchParams, f: Filters) => {
  for (const [k, v] of Object.entries({ ...f, unit: f.unit === 'mm' ? 'mm' : '' })) setQueryValues(p, k, [v]);
};
const size = (s: string) => { const n = Number(s); return s.trim() && Number.isFinite(n) && n > 0 ? n : undefined; };

const VERDICT: Record<Verdict, string> = { fits: 'Within published limits', fits_maker_spec: 'Within the maker’s specs', unknown: 'Ask the host', does_not_fit: 'Will not fit' };

const areaText = (t: Tool) => {
  const a = t.work_area;
  return a ? `${[a.x, a.y, a.z].filter(Boolean).join(' × ')} ${a.unit}` : '';
};

export default function Tools() {
  const [f, set] = useUrlFilters(read, write);
  const put = (k: keyof Filters) => (e: { target: { value: string } }) => set((p) => ({ ...p, [k]: e.target.value }));
  const part = { material: f.material || undefined, length: size(f.l), width: size(f.w), thickness: size(f.t), unit: f.unit };
  const checking = !!(part.material || part.length || part.width || part.thickness);
  const sized = SHEET.has(f.capability) || VOLUME.has(f.capability);

  const rows = useMemo(() => {
    const order: Record<Verdict, number> = { fits: 0, fits_maker_spec: 1, unknown: 2, does_not_fit: 3 };
    return SPACES.filter((s) => s.status !== 'closed').flatMap((s) => (TOOL_PROFILES[s.id]?.tools ?? []).flatMap((t) => {
      if (f.capability && t.capability !== f.capability) return [];
      const n = score(t, f.q, CAPABILITIES, MATERIALS);
      if (!n) return [];
      return [{ s, t, n, check: checking ? checkPart(t, part, MATERIALS, MACHINES) : null }];
    })).sort((a, b) => (a.check && b.check ? order[a.check.verdict] - order[b.check.verdict] : 0) || b.n - a.n);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f]);
  const unlisted = f.capability
    ? SPACES.filter((s) => s.status !== 'closed' && s.capabilities?.includes(f.capability) && !TOOL_PROFILES[s.id]) : [];
  const total = Object.values(TOOL_PROFILES).reduce((n, p) => n + p.tools.length, 0);
  const active = !!(f.q || f.capability || checking);

  return (
    <>
      <section className="hero">
        <div className="wrap narrow">
          <h1>Find a tool</h1>
          <p className="lede">
            Search {total} tools at {Object.keys(TOOL_PROFILES).length} makerspaces, or enter the size and material of a
            part to see which machines can take it.
          </p>
        </div>
      </section>
      <div className="wrap" style={{ paddingTop: 26 }}>
        <div className="tool-form">
          <label>Tool or word<input className="search" type="search" value={f.q} onChange={put('q')} /></label>
          <label>Process
            <select className="search" value={f.capability} onChange={put('capability')}>
              <option value="">Any</option>
              {CAPABILITIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
          <label>Material
            <select className="search" value={f.material} onChange={put('material')}>
              <option value="">Any</option>
              {MATERIALS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
          {sized && <>
            <label>Length<input className="search" inputMode="decimal" value={f.l} onChange={put('l')} /></label>
            <label>Width<input className="search" inputMode="decimal" value={f.w} onChange={put('w')} /></label>
            <label>{SHEET.has(f.capability) ? 'Thickness' : 'Height'}<input className="search" inputMode="decimal" value={f.t} onChange={put('t')} /></label>
            <label>Unit
              <select className="search" value={f.unit} onChange={put('unit')}><option value="in">inches</option><option value="mm">mm</option></select>
            </label>
          </>}
        </div>
        {!sized && <p className="muted">Choose a process that cuts or prints, such as laser or waterjet, to check a part's size.</p>}

        {active && (
          <section className="section" aria-live="polite">
            <h2>{rows.length} {rows.length === 1 ? 'tool' : 'tools'}</h2>
            <div className="cards">
              {rows.slice(0, 60).map(({ s, t, check }) => {
                const st = currentState(t, Date.now());
                return (
                  <article className="card" key={`${s.id}/${t.id}`}>
                    <div className="card-top">
                      <h3>{t.url ? <a href={t.url}>{t.name}</a> : t.name}</h3>
                      <span className="where">
                        <a href={href('space', { space: s.id })} onClick={(e) => internalClick(e, () => navigate('space', { space: s.id }))}>{s.name}</a>
                        {s.operations?.eligibility === 'affiliated_only' && ' (its own students or members only)'}
                      </span>
                      {check && <span className={`verdict ${check.verdict}`}>{VERDICT[check.verdict]}</span>}
                    </div>
                    <p className="summary">
                      {[label('Capability', t.capability), areaText(t) && `up to ${areaText(t)}`, t.requires?.badge && `needs ${t.requires.badge}`, st.state !== 'unknown' && st.state !== 'usable' && st.note]
                        .filter(Boolean).join(' · ')}
                    </p>
                    {check
                      ? <ul className="plain">{[...check.blocks, ...check.ok, ...check.maker, ...check.unknown].map((x) => <li key={x}>{x}</li>)}</ul>
                      : missingFacts(t).length > 0 && (SHEET.has(t.capability) || VOLUME.has(t.capability)) && <p className="muted">Not published: {missingFacts(t).join(', ')}.</p>}
                  </article>
                );
              })}
            </div>
            {rows.length > 60 && <p className="muted">Showing the first 60. Add a word or a process to narrow it down.</p>}
            {unlisted.length > 0 && (
              <p>Also has {VOCAB.Capability.get(f.capability)?.label.toLowerCase()}, but we have no tool list: {unlisted.map((s) => s.name).join(', ')}.</p>
            )}
            <p className="muted">
              Limits come from each host's public pages, or from the maker's specifications where it says so, and most have not been confirmed by the host. Check before you buy material.
            </p>
          </section>
        )}

        <section className="section prose" id="connect">
          <h2>Use it from an AI assistant</h2>
          <p>
            Add this address as a custom connector in Claude, ChatGPT or any assistant that supports MCP. It needs no account and
            can only read. Then ask it to keep your design inside what a makerspace near you can make.
          </p>
          <p><code className="copy">{MCP_URL}</code></p>
          <p>
            The same facts are free to download as <a href="/data/v1/hosts.json">JSON</a>, under CC BY-SA 4.0.
          </p>
          <h2>List your tools</h2>
          <p>
            Your space can publish its tool list on its own site, and the network reads it from there. See{' '}
            <a href="https://github.com/makehaven/makerspace-network/blob/main/docs/TOOLS.md">how to publish a tool profile</a>.
          </p>
        </section>
      </div>
    </>
  );
}
