// The 12 basics, by hand. The same answers an assistant can save, through the
// same server check (functions/src/assistant.ts), so the two never disagree.
// Private to the space's staff.

import { useEffect, useState } from 'react';
import { BASICS, BASICS_NOTE, BASIC_CHOICES, OUR_WAY_MAX, type BasicChoice } from '../../../functions/src/basics';
import { useSession } from '../session';
import { PageLink } from './shared';

type Mine = Record<string, { answer: BasicChoice; our_way: string }>;
type Reply = { basics?: { key: string; on_file?: { answer: BasicChoice; our_way: string } }[]; not_saved?: string[] };

export default function Basics({ spaceId }: { spaceId: string }) {
  const s = useSession();
  const call = async (body: Record<string, unknown>) => {
    const res = await fetch('/api/assistant', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await s.user!.getIdToken()}` },
      body: JSON.stringify({ space_id: spaceId, ...body }),
    });
    const json = await res.json().catch(() => ({})) as Reply & { error_description?: string };
    if (!res.ok) throw new Error(json.error_description ?? 'Something went wrong. Please try again.');
    return json;
  };
  const [mine, setMine] = useState<Mine | null>(null);
  const [state, setState] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    call({ action: 'basics' }).then((r) => setMine(Object.fromEntries((r.basics ?? []).filter((b) => b.on_file).map((b) => [b.key, b.on_file!]))))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [spaceId]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (key: string, to: Mine[string] | null) => {
    const before = mine![key];
    setMine((m) => { const n = { ...m }; if (to) n[key] = to; else delete n[key]; return n; });
    setState('Saving…'); setError(null);
    try {
      const r = await call({ action: 'save_basics', answers: { [key]: to } });
      if (r.not_saved?.length) throw new Error(r.not_saved[0]);
      setState('All changes saved');
    } catch (e) {
      setMine((m) => { const n = { ...m }; if (before) n[key] = before; else delete n[key]; return n; });
      setState(''); setError(`Not saved. ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <div className="card form-card basics">
      <h2 style={{ marginTop: 0 }}>The 12 basics</h2>
      <p>Good things to make sure none of us forget. This is the first section of the Standards, and still a draft: tell us what's unclear or doesn't fit with the Feedback button.</p>
      <p className="muted">{BASICS_NOTE}</p>
      <ul className="muted">{BASIC_CHOICES.map((c) => <li key={c.id}><strong>{c.label}:</strong> {c.means}.</li>)}</ul>
      <p className="muted">Only your own staff can see your answers. <PageLink page="assistant">An AI assistant can go through these with you.</PageLink></p>
      {error && <p className="error" role="alert">{error}</p>}
      {!mine ? !error && <p>Loading…</p> : <>
        <p role="status"><strong>{BASICS.filter((b) => mine[b.key]).length} of {BASICS.length} answered</strong> <span className="muted">{state}</span></p>
        {BASICS.map((b, i) => (
          <fieldset key={b.key} className="basic">
            <legend>{i + 1}. {b.title}</legend>
            <p>{b.text[0].toUpperCase() + b.text.slice(1)}</p>
            <p className="muted">One example that counts: {b.example}</p>
            <div className="btn-row">
              {BASIC_CHOICES.map((c) => (
                <button key={c.id} type="button" aria-pressed={mine[b.key]?.answer === c.id} className={`btn small ${mine[b.key]?.answer === c.id ? '' : 'ghost'}`}
                        onClick={() => void save(b.key, mine[b.key]?.answer === c.id ? null : { answer: c.id, our_way: mine[b.key]?.our_way ?? '' })}>{c.label}</button>
              ))}
            </div>
            {mine[b.key] && (
              <label className="field"><span>How you do it <em>optional, one line, no names</em></span>
                <input key={mine[b.key].our_way} maxLength={OUR_WAY_MAX} defaultValue={mine[b.key].our_way}
                       onBlur={(e) => { const v = e.target.value.trim(); if (v !== mine[b.key].our_way) void save(b.key, { ...mine[b.key], our_way: v }); }} /></label>
            )}
          </fieldset>
        ))}
      </>}
    </div>
  );
}
