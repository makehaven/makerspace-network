// A group's page for the people in it: who else is here, and adding more.
// peerGroups.ts names the group in public; its members are groups/{same id},
// the same record the mailing lists at ?page=groups use. Someone who is not in
// the group gets the public page instead (`outside`).

import { useEffect, useMemo, useState } from 'react';
import { SessionProvider, useSession } from './session';
import {
  addGroupMembers, addSpaceToInvite, createGroup, createInvitations, getGroup, joinGroup, listGroupMembers, listInvitations,
  listRoster, listSpaceIndex, myGroupMemberships, removeGroupMember, updateInvitation,
} from './db';
import {
  invitationId, normalizeUrl, STAFF_ROLES, stateName, US_STATES,
  type Group, type GroupMember, type Invitation, type RosterEntry, type SpaceIndex, type SpaceRole,
} from './model';
import { managesGroup } from './pages/Groups';
import { inviteLink } from './pages/Invitations';
import { PageLink, roleLabel } from './pages/shared';
import { REGIONS } from '../data';
import type { PeerGroup } from '../peerGroups';

type WithId<T> = T & { id: string };
type Props = { group: PeerGroup; outside: React.ReactNode; compare: React.ReactNode };
const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function GroupHome(props: Props) {
  return <SessionProvider><Inner {...props} /></SessionProvider>;
}

function Inner({ group: peer, outside, compare }: Props) {
  const s = useSession();
  const [group, setGroup] = useState<Group | null | undefined>(undefined);
  const [me, setMe] = useState<GroupMember | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<'people' | 'compare'>('people');
  const allowed = s.status === 'signed_in' && (s.verified || !!s.stewardship);
  const load = async () => {
    setFailed(false);
    try {
      const g = await getGroup(peer.id);
      const mine = g ? (await myGroupMemberships(s.user!.uid, [peer.id])).get(peer.id) ?? null : null;
      setMe(mine); setGroup(g);
    } catch { setFailed(true); }
  };
  useEffect(() => { if (allowed) void load(); }, [allowed, s.user?.uid, peer.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (s.status === 'loading' || (allowed && group === undefined && !failed)) {
    return <div className="wrap" style={{ paddingTop: 40 }}><p role="status">Loading…</p></div>;
  }
  const admin = !!s.stewardship?.network_admin;
  const manager = !!group && managesGroup(s, group);
  const note = (children: React.ReactNode) => <><div className="wrap narrow" style={{ paddingTop: 20 }}><div className="notice info">{children}</div></div>{outside}</>;
  if (!allowed) return <>{outside}</>;
  if (failed) return note(<p>We couldn't load the people in this group. <button className="linkish" onClick={() => void load()}>Try again</button></p>);
  if (!group) return admin ? <><SetUp peer={peer} onDone={load} />{outside}</> : <>{outside}</>;
  if (!me && !manager) {
    return note(group.join_policy === 'open' && !group.archived
      ? <p>You're not in this group yet. <button className="btn small" onClick={async () => { await joinGroup(s.user!.uid, s.person?.name ?? '', peer.id); await load(); }}>Join the group</button></p>
      : <p>You're signed in, but not in this group yet. Someone in charge of it can add you: use “Ask to join the group” below.</p>);
  }
  const space = s.memberships.find((m) => m.status === 'active' && STAFF_ROLES.includes(m.role));
  return (
    <>
      <section className="hero">
        <div className="wrap narrow">
          <p className="eyebrow">{me ? 'Your group' : 'Group'}</p>
          <h1>{peer.name}</h1>
          <p className="lede">For {peer.who}. {peer.meets}</p>
        </div>
      </section>
      <div className="wrap narrow" style={{ paddingBottom: 60 }}>
        <div className="tabs">
          <button className={tab === 'people' ? 'on' : ''} aria-pressed={tab === 'people'} onClick={() => setTab('people')}>People</button>
          <button className={tab === 'compare' ? 'on' : ''} aria-pressed={tab === 'compare'} onClick={() => setTab('compare')}>Compare your numbers</button>
          {space && <PageLink page="space-data" params={{ space: space.space_id, tab: 'annual' }}>Enter your numbers</PageLink>}
        </div>
        {tab === 'compare' ? compare : <People gid={peer.id} group={group} manager={manager} />}
      </div>
    </>
  );
}

function SetUp({ peer, onDone }: { peer: PeerGroup; onDone: () => Promise<void> }) {
  const s = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="wrap narrow" style={{ paddingTop: 20 }}>
      <div className="card form-card">
        <h2>Start the list of people</h2>
        <p>This group has no list of people yet. Start it, then add or invite people here. Only people in the group and those who run it will see who is in it. Starting it emails no one.</p>
        <p className="muted">Only network admins see this box. If you already made a list under another name, it is on <PageLink page="groups">your mailing lists</PageLink>.</p>
        {err && <p className="error" role="alert">{err}</p>}
        <div className="btn-row"><button className="btn" disabled={busy} onClick={async () => {
          setBusy(true); setErr(null);
          try {
            await createGroup(s.user!.uid, { name: peer.name, slug: peer.id, description: `For ${peer.who}.`, region_id: null, join_policy: 'managers', posting: 'members' }, s.person?.name ?? s.user!.displayName ?? 'Network admin');
          } catch (e) {
            // The group is made first and its maker added second; the second needs a roster entry.
            if (!(await getGroup(peer.id).catch(() => null))) { setErr(said(e)); setBusy(false); return; }
          }
          await onDone();
        }}>{busy ? 'Starting…' : 'Start the list'}</button></div>
      </div>
    </div>
  );
}

function People({ gid, group, manager }: { gid: string; group: Group; manager: boolean }) {
  const s = useSession();
  const inviter = manager && !!s.stewardship && (s.stewardship.network_admin || s.stewardship.region_ids.length > 0);
  const [members, setMembers] = useState<WithId<GroupMember>[] | null>(null);
  const [roster, setRoster] = useState<WithId<RosterEntry>[]>([]);
  const [invs, setInvs] = useState<WithId<Invitation>[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const load = async () => {
    const [m, r, i] = await Promise.all([listGroupMembers(gid), listRoster(), inviter ? listInvitations({ steward: true, adminSpaceIds: [] }) : []]);
    setMembers(m); setRoster(r); setInvs(i);
  };
  useEffect(() => { void load().catch((e) => setErr(said(e))); }, [gid]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (f: () => Promise<unknown>) => { setErr(null); try { await f(); await load(); } catch (e) { setErr(said(e)); } };
  const at = useMemo(() => new Map(roster.map((r) => [r.id, r])), [roster]);
  const waiting = invs.filter((i) => i.status === 'pending' && i.group_ids?.includes(gid));
  const me = { uid: s.user!.uid, name: s.person?.name ?? s.user!.displayName ?? 'A steward' };

  if (!members) return err ? <p className="error" role="alert">{err}</p> : <p role="status">Loading people…</p>;
  return (
    <>
      {manager && !group.archived && <AddPeople gid={gid} me={me} inviter={inviter} roster={roster.filter((r) => !members.some((m) => m.id === r.id))} invs={invs} onChange={load} />}
      {err && <p className="error" role="alert">{err}</p>}
      <h2>{members.length === 1 ? '1 person' : `${members.length} people`} in this group</h2>
      {!members.length && <p className="muted">Nobody yet.</p>}
      {members.length > 0 && <div className="scroll-x"><table className="data">
        <thead><tr><th>Name</th><th>Makerspace</th>{manager && <th></th>}</tr></thead>
        <tbody>{members.map((m) => {
          const r = at.get(m.id);
          return <tr key={m.id}>
            <td><strong>{m.name}</strong>{group.manager_uids.includes(m.id) && <> <span className="pill">runs this group</span></>}</td>
            <td>{r?.space_name ?? '—'}{r?.state && <span className="muted">, {stateName(r.state)}</span>}</td>
            {manager && <td className="actions">{m.id !== me.uid && <button className="btn ghost small" onClick={() => { if (confirm(`Remove ${m.name} from ${group.name}?`)) void act(() => removeGroupMember(me.uid, gid, m.id)); }}>Remove</button>}</td>}
          </tr>;
        })}</tbody>
      </table></div>}
      <p className="muted">Only people in this group and those who run it can see this list. To write to someone, find them on the <PageLink page="people">roster</PageLink>.
        {manager && <> Let someone else add people on the <PageLink page="group" params={{ g: gid }}>group's settings page</PageLink>, under Members.</>}</p>

      {waiting.length > 0 && <>
        <h2>Invited, not here yet</h2>
        <div className="scroll-x"><table className="data">
          <thead><tr><th>Person</th><th>Makerspace</th><th>Invitation</th><th></th></tr></thead>
          <tbody>{waiting.map((i) => {
            const old = i.expires_at.toMillis() < Date.now();
            return <tr key={i.id}>
              <td><strong>{i.name}</strong><br /><span className="muted">{i.email}</span></td><td>{i.space_name}</td>
              <td>{old ? 'expired' : i.emailed_at ? `emailed ${new Date(i.emailed_at).toLocaleDateString()}` : i.email_requested_at ? 'email asked for, not sent yet' : 'not emailed'}</td>
              <td className="actions">
                {old ? <button className="btn ghost small" onClick={() => void act(() => updateInvitation(me, i, { status: 'pending', renew: true }))}>Renew</button> : <>
                  <button className="btn ghost small" onClick={async () => { await navigator.clipboard.writeText(inviteLink(i.id)); setCopied(i.id); setTimeout(() => setCopied(null), 2000); }}>{copied === i.id ? 'Copied' : 'Copy link'}</button>
                  <button className="btn ghost small" onClick={() => void act(() => updateInvitation(me, i, { requestEmail: true }))}>{i.emailed_at ? 'Email again' : 'Email it'}</button></>}
                <button className="btn ghost small" onClick={() => void act(() => updateInvitation(me, i, { status: 'revoked' }))}>Cancel</button>
              </td>
            </tr>;
          })}</tbody>
        </table></div>
      </>}
    </>
  );
}

function AddPeople({ gid, me, inviter, roster, invs, onChange }: {
  gid: string; me: { uid: string; name: string }; inviter: boolean; roster: WithId<RosterEntry>[]; invs: WithId<Invitation>[]; onChange: () => Promise<void>;
}) {
  const [q, setQ] = useState('');
  const [inviting, setInviting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const text = q.trim().toLowerCase();
  const matches = text ? roster.filter((r) => `${r.name} ${r.space_name}`.toLowerCase().includes(text)).slice(0, 8) : [];
  return (
    <div className="card form-card" style={{ marginTop: 20 }}>
      <h2>Add or invite someone</h2>
      <label className="field"><span>Find someone already on the site</span>
        <input value={q} onChange={(e) => { setQ(e.target.value); setMsg(null); }} placeholder="Name or makerspace" /></label>
      {matches.length > 0 && <ul className="picker">{matches.map((r) => <li key={r.id}><button type="button" onClick={async () => {
        setErr(null);
        try { await addGroupMembers(me.uid, gid, [{ uid: r.id, name: r.name }]); setQ(''); setMsg(`${r.name} is in the group.`); await onChange(); } catch (e) { setErr(said(e)); }
      }}><strong>{r.name}</strong> <span className="muted">{r.space_name}</span></button></li>)}</ul>}
      {text && !matches.length && <p className="muted">Nobody outside the group matches that.{inviter && ' You can invite them by email.'}</p>}
      {msg && <p role="status">{msg}</p>}
      {err && <p className="error" role="alert">{err}</p>}
      {inviter
        ? inviting ? <Invite gid={gid} me={me} invs={invs} onChange={onChange} onClose={() => setInviting(false)} />
          : <div className="btn-row"><button type="button" className="btn" onClick={() => setInviting(true)}>Invite someone new by email</button></div>
        : <p className="muted">Someone who isn't on the site yet needs an invitation from a network admin or steward.</p>}
    </div>
  );
}

function Invite({ gid, me, invs, onChange, onClose }: {
  gid: string; me: { uid: string; name: string }; invs: WithId<Invitation>[]; onChange: () => Promise<void>; onClose: () => void;
}) {
  const s = useSession();
  const admin = !!s.stewardship?.network_admin;
  const [spaces, setSpaces] = useState<WithId<SpaceIndex>[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [find, setFind] = useState('');
  const [space, setSpace] = useState<WithId<SpaceIndex> | null>(null);
  const [adding, setAdding] = useState(false);
  const [fresh, setFresh] = useState({ website: '', city: '', state: '' });
  const [role, setRole] = useState<SpaceRole>('space_contact');
  const [note, setNote] = useState('');
  const [send, setSend] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: string; name: string; sent: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    listSpaceIndex().then((all) => setSpaces(all.filter((x) => !x.proposed && x.kind !== 'partner'
      && (admin || (!!x.region_id && s.stewardship!.region_ids.includes(x.region_id)))))).catch((e) => setErr(said(e)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const text = find.trim().toLowerCase();
  const matches = text && !space && !adding ? spaces.filter((x) => x.name.toLowerCase().includes(text)).slice(0, 8) : [];
  // The first person at a makerspace runs its page; after that, access to its private answers is a choice.
  const pick = (x: WithId<SpaceIndex>) => { setSpace(x); setRole(x.claimed ? 'space_contact' : 'space_admin'); };

  const submit = async () => {
    setBusy(true); setErr(null);
    try {
      let at = space;
      if (!at) {
        const website = fresh.website.trim() ? normalizeUrl(fresh.website) : null;
        if (fresh.website.trim() && !website) throw new Error('That website address doesn\'t look right.');
        at = await addSpaceToInvite(me.uid, { name: find.trim(), website, city: fresh.city.trim() || null, state: fresh.state },
          REGIONS.find((r) => r.id === `us-${fresh.state.toLowerCase()}`)?.id ?? null);
        const made = at; setSpaces((x) => [...x, made]); setSpace(made); setAdding(false); setRole('space_admin');
      }
      const as: SpaceRole = space ? role : 'space_admin';
      const id = invitationId(at.id, email.trim().toLowerCase());
      const prior = invs.find((i) => i.id === id);
      if (prior?.status === 'accepted') throw new Error(`${prior.name} already accepted an invitation to ${at.name}. Add them by name above.`);
      if (prior) {
        await updateInvitation(me, prior, { status: 'pending', renew: true, requestEmail: send,
          details: { name: name.trim(), role: as, note: note.trim() || prior.note, group_ids: [...new Set([...(prior.group_ids ?? []), gid])] } });
      } else {
        await createInvitations(me, [{ email, name, space_id: at.id, role: as, functions: [], note, group_ids: [gid] }], new Map([[at.id, at]]), { sendEmail: send });
      }
      setDone({ id, name: name.trim(), sent: send });
      setName(''); setEmail(''); setFind(''); setSpace(null); setAdding(false); setFresh({ website: '', city: '', state: '' });
      await onChange();
    } catch (e) { setErr(said(e)); }
    setBusy(false);
  };

  if (done) return (
    <div className="notice info" role="status">
      <p><strong>{done.name} is invited.</strong> {done.sent ? 'The site is sending the email. The list below says when it has gone.' : 'Nothing was emailed: send them this link yourself.'} They join the group when they sign in with that address and accept.</p>
      <div className="btn-row">
        <button type="button" className="btn small" onClick={() => { setDone(null); setCopied(false); }}>Invite another</button>
        <button type="button" className="btn ghost small" onClick={async () => { await navigator.clipboard.writeText(inviteLink(done.id)); setCopied(true); }}>{copied ? 'Copied' : 'Copy their link'}</button>
        <button type="button" className="btn ghost small" onClick={onClose}>Done</button>
      </div>
    </div>
  );
  return (
    <form className="subform" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <h3>Invite someone new</h3>
      <div className="inline-fields">
        <label className="field"><span>Their name</span><input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field"><span>Their email</span><input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      </div>
      {space ? <p>At <strong>{space.name}</strong>{space.state && `, ${stateName(space.state)}`} <button type="button" className="linkish" onClick={() => { setSpace(null); }}>Change</button></p> : <>
        <label className="field"><span>{adding ? "Their makerspace's name" : 'Their makerspace'}</span>
          <input required maxLength={160} value={find} onChange={(e) => setFind(e.target.value)} placeholder="Start typing its name" /></label>
        {matches.length > 0 && <ul className="picker">{matches.map((x) => <li key={x.id}><button type="button" onClick={() => pick(x)}><strong>{x.name}</strong> <span className="muted">{[x.city, x.state].filter(Boolean).join(', ')}</span></button></li>)}</ul>}
        {text && !adding && (admin ? <p><button type="button" className="linkish" onClick={() => setAdding(true)}>It isn't listed: add “{find.trim()}”</button></p>
          : !matches.length && <p className="muted">No makerspace in your region has that name. They can add it themselves at Add your makerspace.</p>)}
        {adding && <div className="inline-fields">
          <label className="field"><span>State</span><select required value={fresh.state} onChange={(e) => setFresh({ ...fresh, state: e.target.value })}><option value="">Choose…</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label>
          <label className="field"><span>City <em>optional</em></span><input maxLength={120} value={fresh.city} onChange={(e) => setFresh({ ...fresh, city: e.target.value })} /></label>
          <label className="field"><span>Website <em>optional</em></span><input maxLength={200} value={fresh.website} onChange={(e) => setFresh({ ...fresh, website: e.target.value })} /></label>
        </div>}
      </>}
      {space && <label className="field"><span>What they can do for {space.name}</span>
        <select value={role} onChange={(e) => setRole(e.target.value as SpaceRole)}>
          <option value="space_admin">{roleLabel('space_admin')}: edit its information and add colleagues</option>
          <option value="space_editor">{roleLabel('space_editor')}: edit its information</option>
          <option value="space_contact">{roleLabel('space_contact')}: be listed, edit nothing</option>
        </select></label>}
      {adding && !space && <p className="muted">They'll be its first admin, able to enter its numbers and add colleagues.</p>}
      <label className="field"><span>A line from you <em>optional</em></span><textarea rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <label className="check standalone"><input type="checkbox" checked={send} onChange={(e) => setSend(e.target.checked)} /> Email it to them now</label>
      {err && <p className="error" role="alert">{err}</p>}
      <div className="btn-row"><button className="btn" disabled={busy || (!space && !adding)}>{busy ? 'Inviting…' : 'Invite'}</button>
        <button type="button" className="btn ghost" onClick={onClose}>Cancel</button></div>
    </form>
  );
}
