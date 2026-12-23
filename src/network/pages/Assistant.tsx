// Connect an AI assistant to a space's annual data (docs/ASSISTANTS.md).
// Two uses of one page: arriving from an assistant's own "connect" step, it
// asks whether to allow it; otherwise it says how to connect one and lists
// the ones already connected.

import { useEffect, useState } from 'react';
import { appName } from '../../../functions/src/assistantShared';
import { spaceById } from '../../data';
import { listSpaceIndex } from '../db';
import { useSession } from '../session';
import { PageLink, SignIn } from './shared';

const ADDRESS = 'https://makerspace.network/mcp';
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
interface Connection { id: string; app: string; created_at: string; last_used_at: string }
type Reply = { redirect?: string; connections?: Connection[] };
type Call = (body: Record<string, unknown>) => Promise<Reply>;

export default function Assistant() {
  const s = useSession();
  // A space outside the directory's regions has its name only in the index.
  const [names, setNames] = useState<Map<string, string> | null>(null);
  useEffect(() => {
    if (s.status !== 'signed_in') return;
    listSpaceIndex().then((xs) => setNames(new Map(xs.filter((x) => x.kind !== 'partner').map((x) => [x.id, x.name])))).catch(() => setNames(new Map()));
  }, [s.status]);
  if (s.status === 'loading' || (s.status === 'signed_in' && !names)) return <div className="wrap" style={{ paddingTop: 40 }}><p>Loading…</p></div>;
  if (s.status === 'signed_out') return (
    <div className="wrap narrow" style={{ paddingTop: 30, paddingBottom: 50 }}>
      <SignIn context="organisation" why="Sign in to connect an AI assistant to your makerspace's annual data and basics." />
    </div>
  );
  // The same people who can fill in the form. The server checks again.
  const spaces = s.memberships.filter((m) => m.status === 'active' && (m.role === 'space_admin' || m.role === 'space_editor'))
    .map((m) => ({ id: m.space_id, name: spaceById(m.space_id)?.name ?? names?.get(m.space_id) })).filter((x): x is { id: string; name: string } => !!x.name);
  const call: Call = async (body) => {
    const res = await fetch('/api/assistant', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await s.user!.getIdToken()}` }, body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({})) as Reply & { error_description?: string };
    if (!res.ok) throw new Error(json.error_description ?? 'Something went wrong. Please try again.');
    return json;
  };
  return (
    <div className="wrap narrow" style={{ paddingTop: 30, paddingBottom: 50 }}>
      <AssistantView spaces={spaces} call={call} go={(u) => window.location.assign(u)} email={s.user?.email} />
    </div>
  );
}

/** The page itself, given how to reach the server (the browser tests pass a fake). */
export function AssistantView({ spaces, call, go, email }: {
  spaces: { id: string; name: string }[]; call: Call; go: (url: string) => void; email?: string | null;
}) {
  const [q] = useState(() => new URLSearchParams(window.location.search));
  const asking = q.has('client_id');
  if (!spaces.length) return (
    <div className="card form-card">
      <h1>Connect an AI assistant</h1>
      <p>Only an admin or editor of a makerspace can do this{email ? <>, and {email} isn't one yet</> : ''}.</p>
      <PageLink className="btn small" page="join">Join your makerspace</PageLink>
    </div>
  );
  return asking ? <Allow q={q} spaces={spaces} call={call} go={go} email={email} /> : <Connections q={q} spaces={spaces} call={call} />;
}

function Allow({ q, spaces, call, go, email }: { q: URLSearchParams; spaces: { name: string }[]; call: Call; go: (url: string) => void; email?: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const redirect = q.get('redirect_uri') ?? '';
  const app = appName(redirect);
  if (!app) return <div className="notice" role="alert"><p>That assistant isn't one we can connect to. Nothing was shared.</p></div>;
  const known = !app.startsWith('An app');
  const allow = async () => {
    setBusy(true); setError(null);
    try {
      const r = await call({ ...Object.fromEntries(q), action: 'approve' });
      if (!r.redirect) throw new Error('Something went wrong. Please try again.');
      go(r.redirect);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); setBusy(false); }
  };
  const deny = () => {
    const u = new URL(redirect);
    u.searchParams.set('error', 'access_denied');
    if (q.get('state')) u.searchParams.set('state', q.get('state')!);
    go(u.href);
  };
  return (
    <div className="card form-card">
      <h1>{known ? `Let ${app} work on your makerspace's answers?` : 'Let an app on this computer work on your makerspace\'s answers?'}</h1>
      {email && <p className="muted">Signed in as {email}</p>}
      <p>For {spaces.map((s) => s.name).join(', ')}, it will be able to:</p>
      <ul>
        <li>read the annual data on file, finances included</li>
        <li>save figures to it, without you typing them in</li>
        <li>read and save your answers to the 12 basics, the start of the Standards</li>
      </ul>
      <p>It can't see member records, change your public listing, or do anything else here. What it reads goes to the company that runs it.</p>
      <p><strong>Only continue if you started this yourself</strong>{known ? ` in ${app}` : ', in an app you trust, just now'}.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="btn-row">
        <button type="button" className="btn" disabled={busy} onClick={() => void allow()}>{busy ? 'Connecting…' : 'Allow'}</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={deny}>Don't allow</button>
      </div>
    </div>
  );
}

function Connections({ q, spaces, call }: { q: URLSearchParams; spaces: { id: string; name: string }[]; call: Call }) {
  const [list, setList] = useState<Connection[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const load = () => call({ action: 'list' }).then((r) => setList(r.connections ?? [])).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const disconnect = async (id: string) => {
    setError(null);
    try { await call({ action: 'disconnect', id }); await load(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <>
      {q.get('problem') && <div className="notice" role="alert"><p>That assistant isn't one we can connect to yet. Tell us which one it was with the Feedback button and we'll look at adding it.</p></div>}
      <div className="card form-card">
        <h1>Connect an AI assistant</h1>
        <p>
          Your assistant can fill in {spaces.map((s) => s.name).join(' and ')}'s annual data from your own records, and go through
          the 12 basics with you. It works best when it can also reach where your figures live, such as your accounting, membership system or spreadsheets.
        </p>
        <ol>
          <li>
            <p>In Claude, ChatGPT or Perplexity, open the settings for connectors (some call them apps or plugins) and add a custom one with this address:</p>
            <p><code>{ADDRESS}</code>{' '}
              <button type="button" className="linkish" onClick={async () => { try { await navigator.clipboard.writeText(ADDRESS); setCopied(true); } catch { setCopied(false); } }}>Copy</button>{' '}
              <span role="status">{copied ? 'Copied' : ''}</span></p>
          </li>
          <li><p>It sends you back here to allow it.</p></li>
          <li><p>Ask it: <strong>“Update our makerspace's annual data.”</strong> Then: <strong>“Go through the 12 basics with me.”</strong></p></li>
        </ol>
        <p className="muted">
          It saves blanks and estimates by itself, and asks you before changing a confirmed answer. Everything it saves shows on
          your <PageLink page="space-data" params={{ space: spaces[0].id, tab: 'annual' }}>annual data form</PageLink> and <PageLink page="space-data" params={{ space: spaces[0].id, tab: 'standards' }}>the basics</PageLink>.
          What it reads goes to the company that runs it. Some assistants need a paid plan to add a connector.
        </p>
      </div>
      <div className="card form-card">
        <h2>Connected</h2>
        {error && <p className="error" role="alert">{error}</p>}
        {list === null ? !error && <p>Loading…</p> : !list.length ? <p className="muted">Nothing connected yet.</p> : (
          <ul className="assistant-list">
            {list.map((c) => (
              <li key={c.id}>
                <span><strong>{c.app}</strong> <span className="muted">connected {day(c.created_at)}, last sign-in {day(c.last_used_at)}</span></span>
                <button type="button" className="linkish" onClick={() => void disconnect(c.id)}>Disconnect</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
