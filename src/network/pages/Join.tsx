import { useEffect, useMemo, useState } from 'react';
import { useSession } from '../session';
import { SPACES, spaceById } from '../../data';
import { href, navigate } from '../../App';
import {
  domainOfEmail, domainOfUrl, normalizeUrl, isCommonEmailDomain, US_STATES, stateName, ORGANISER_ROLES, STAFF_ROLES,
  type ContactPreference, type SpaceRole, type Membership, type PartnerType, type SpaceIndex,
} from '../model';
import {
  joinSpace, updateProfile, updateRosterSettings, bootstrapNetworkAdmin, getSpaceIndex, listSpaceIndex, type JoinOutcome,
} from '../db';
import { can } from '../capabilities';
import { PRIVACY_LINE } from '../compare';
import { PendingInvitations } from './Invitations';
import { METRIC_SECTIONS, getListingSubmission, getSpaceMetrics, reportingYear } from '../spaceData';
import { getAssessment } from '../standardsData';
import { FRAMEWORK } from '../../standards/framework';
import { eventsForSpace, setEventPartner } from '../db';
import { FUNCTIONS, PARTNER_TYPES, PageLink, SignIn, StatusPill, partnerTypeLabel, roleLabel } from './shared';

const BOOTSTRAP = ['jrlogan@makehaven.org'];

export default function Join({ spaceId }: { spaceId?: string }) {
  const s = useSession();
  const [joining, setJoining] = useState(false);
  const inviteId = new URLSearchParams(window.location.search).get('invite');
  const [accepted, setAccepted] = useState(0);
  const [invited, setInvited] = useState(0);

  if (s.status === 'loading') return <div className="wrap" style={{ paddingTop: 40 }}><p>Loading…</p></div>;

  return (
    <>
      <section className="hero">
        <div className="wrap narrow">
          <p className="eyebrow">For organisers</p>
          <h1>{s.person ? 'Your space' : 'Connect your space or organisation'}</h1>
          <p className="lede">
            For people who run or work at a makerspace, or at an agency, funder, school or other
            organisation that works with makerspaces. Once you join, you can find people at other
            spaces and get invited to meetings that concern you.
          </p>
          {!s.person && (
            <p className="notice info" style={{ marginTop: 16 }}>
              <strong>A member, not staff?</strong>{' '}
              <a href={href('maker-edit')}>Make a maker profile</a> instead and choose your
              makerspace as your home space.
            </p>
          )}
        </div>
      </section>
      <div className="wrap narrow" style={{ paddingTop: 30, paddingBottom: 60 }}>
        {s.status === 'signed_out' && <SignIn context={inviteId ? 'invitation' : 'organisation'} why={inviteId ? 'You have been invited. Sign in with the email address the invitation was sent to.' : undefined} />}
        {s.status === 'signed_in' && <BootstrapAdmin />}
        {s.status === 'signed_in' && <PendingInvitations key={accepted} focusId={inviteId} onAccepted={() => setAccepted((n) => n + 1)} onLoaded={setInvited} />}
        {s.status === 'signed_in' && invited > 0 && !s.person && !joining && (
          <p className="muted">Not right? <button type="button" className="linkish" onClick={() => setJoining(true)}>Join a different space or organisation instead</button></p>
        )}
        {s.status === 'signed_in' && !(invited > 0 && !s.person && !joining) && (!s.person || joining || (spaceId && !s.memberships.some((m) => m.space_id === spaceId)))
          ? <JoinForm presetSpaceId={spaceId} onDone={() => { setJoining(false); void s.refresh(); }} />
          // Someone invited who has no profile yet has only the invitation to answer.
          : s.status === 'signed_in' && s.person && <Profile onJoinAnother={() => setJoining(true)} />}
      </div>
    </>
  );
}

// The first network admin has to exist before the directory can be synced into
// the index, and nobody can join a directory space until it is — so this sits
// above the join form, not behind having joined something.
function BootstrapAdmin() {
  const s = useSession();
  const [error, setError] = useState<string | null>(null);
  if (!BOOTSTRAP.includes((s.user?.email ?? '').toLowerCase()) || s.stewardship) return null;
  return (
    <div className="notice">
      <p style={{ margin: 0 }}>
        This address is the network's bootstrap admin and no stewardship exists yet.
        Set it up, then open the Steward page and sync the directory into the index.
      </p>
      <div className="btn-row">
        <button type="button" className="btn" onClick={async () => {
          try { await bootstrapNetworkAdmin(s.user!.uid); await s.refresh(); navigate('steward'); }
          catch (e) { setError(e instanceof Error ? e.message : String(e)); }
        }}>Set up network admin</button>
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  );
}

// ---------- the join form ----------

function JoinForm({ presetSpaceId, onDone }: { presetSpaceId?: string; onDone: () => void }) {
  const s = useSession();
  const user = s.user!;
  const email = (user.email ?? '').toLowerCase();
  const emailDomain = domainOfEmail(email);

  const [name, setName] = useState(s.person?.name ?? user.displayName ?? '');
  const [phone, setPhone] = useState(s.person?.phone ?? '');
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState<string | null>(presetSpaceId ?? null);
  const [proposing, setProposing] = useState(false);
  const [proposal, setProposal] = useState({ name: '', website: '', city: '', state: '', partner_type: '' as PartnerType | '' });
  // A makerspace comes from the public directory; a partner organisation only
  // exists in the index, so partner mode searches that instead.
  const [mode, setMode] = useState<'makerspace' | 'partner'>('makerspace');
  const [partners, setPartners] = useState<(SpaceIndex & { id: string })[]>([]);
  // No role is preselected when the email matches: preselecting "keep me in
  // the loop" meant someone who came to claim their listing and pressed Join
  // became a contact who could edit nothing, with the listing still unclaimed.
  const [picked, setPicked] = useState<SpaceRole | null>(null);
  const [functions, setFunctions] = useState<string[]>([]);
  const [pref, setPref] = useState<ContactPreference>('relay');
  const [invitations, setInvitations] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<JoinOutcome | null>(null);
  const [indexed, setIndexed] = useState<boolean | null>(null);

  const partnerOrg = mode === 'partner' && chosen ? partners.find((p) => p.id === chosen) : undefined;
  const space = mode === 'makerspace' && chosen ? spaceById(chosen) : undefined;
  const spaceDomain = domainOfUrl(space?.contact?.website);
  const domainOk = !!space && !!spaceDomain && spaceDomain === emailDomain
    && !isCommonEmailDomain(emailDomain) && user.emailVerified;
  const role: SpaceRole = domainOk ? picked ?? 'space_contact' : 'space_contact';
  const mustPick = mode === 'makerspace' && !proposing && domainOk && !picked;
  const organiser = mode === 'partner' || ORGANISER_ROLES.includes(role);

  useEffect(() => {
    if (mode !== 'partner') return;
    listSpaceIndex().then((xs) => setPartners(xs.filter((x) => x.kind === 'partner'))).catch(() => setPartners([]));
  }, [mode]);

  useEffect(() => {
    if (!chosen || proposing) { setIndexed(null); return; }
    getSpaceIndex(chosen).then((x) => setIndexed(!!x)).catch(() => setIndexed(false));
  }, [chosen, proposing]);
  useEffect(() => { if (!domainOk) setPicked(null); }, [domainOk]);
  useEffect(() => { if (!organiser) setPref('relay'); }, [organiser]);

  const partnerMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return partners.filter((p) => p.name.toLowerCase().includes(q) || (p.state ?? '').toLowerCase() === q).slice(0, 8);
  }, [search, partners]);

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return SPACES.filter((sp) => sp.status !== 'closed' && (
      sp.name.toLowerCase().includes(q) || (sp.address?.locality ?? '').toLowerCase().includes(q)
      || (sp.address?.region ?? '').toLowerCase() === q)).slice(0, 8);
  }, [search]);

  const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const proposedId = proposing && proposal.name && proposal.state
    ? `proposed-${slug(proposal.name)}-${proposal.state.toLowerCase()}` : null;

  const submit = async () => {
    setBusy(true); setError(null);
    try {
      const target = proposing ? proposedId! : chosen!;
      const out = await joinSpace({
        uid: user.uid, email, emailVerified: user.emailVerified,
        name, phone: phone.trim() || null, existingPerson: s.person,
        primaryStatus: s.memberships.find((m) => m.space_id === s.person?.primary_space_id)?.status ?? null,
        spaceId: target,
        proposal: proposing ? {
          name: proposal.name, website: normalizeUrl(proposal.website),
          city: proposal.city.trim() || null, state: proposal.state,
          partner_type: mode === 'partner' && proposal.partner_type ? proposal.partner_type : undefined,
        } : undefined,
        wantsRole: role, functions, contact_preference: pref, invitations,
      });
      setOutcome(out);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };

  if (outcome) {
    const spaceName = proposing ? proposal.name : (space?.name ?? partnerOrg?.name);
    return (
      <div className="card form-card">
        <h2>{outcome.kind === 'active' ? "You're in" : 'Request sent'}</h2>
        {outcome.kind === 'active' ? (
          <p>
            You're now {outcome.role === 'space_admin' ? 'the admin of' : 'listed at'} <strong>{spaceName}</strong>
            {outcome.claimed && ' and have claimed its listing'}. You can see and reach verified people
            across the network on the <PageLink page="people">space and partner roster</PageLink> page.
          </p>
        ) : outcome.role === 'partner' ? (
          <p>
            You're listed as a partner at <strong>{spaceName}</strong>, waiting for confirmation by{' '}
            {outcome.reason === 'proposed' ? 'the network admin, who will also add the organisation' : 'the regional steward'}.
            Once confirmed you'll see and reach people across the network and receive the meeting invitations meant for you.
          </p>
        ) : (
          <p>
            You're listed at <strong>{spaceName}</strong> as a contact, waiting for confirmation by{' '}
            {outcome.reason === 'proposed' ? "the network admin. Once your makerspace is accepted you become its admin, and can answer its numbers and connect an AI assistant. We'll email you"
              : outcome.reason === 'already_claimed' ? "the space's existing admin or the steward"
              : "the space's admin or the regional steward"}. You'll get meeting invitations once confirmed.
          </p>
        )}
        {outcome.kind === 'active' && STAFF_ROLES.includes(outcome.role) && space
          ? <StaffNext spaceId={space.id} onDone={onDone} />
          : <div className="btn-row"><button className="btn" onClick={onDone}>Continue</button></div>}
      </div>
    );
  }

  return (
    <form className="card form-card" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <h2>About you</h2>
      <p className="muted">Signed in as {email}. <button type="button" className="linkish" onClick={() => void s.signOut()}>Not you?</button></p>
      <label className="field"><span>Your name</span>
        <input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field"><span>Phone <em>optional</em></span>
        <input maxLength={40} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Only shown if you choose to" /></label>

      <h2>{mode === 'partner' ? 'Your organisation' : 'Your space'}</h2>
      {!chosen && !proposing && (
        <div className="radios compact">
          <label className="radio"><input type="radio" checked={mode === 'makerspace'} onChange={() => { setMode('makerspace'); setSearch(''); }} /> I work at, help run or volunteer for a makerspace</label>
          <label className="radio"><input type="radio" checked={mode === 'partner'} onChange={() => { setMode('partner'); setSearch(''); }} /> I'm at an organisation that works with makerspaces — an agency, funder, support organisation, school, company or network</label>
        </div>
      )}
      {mode === 'partner' && !proposing && !partnerOrg && (
        <>
          <label className="field"><span>Find your organisation</span>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or state code" /></label>
          {partnerMatches.length > 0 && (
            <ul className="picker">
              {partnerMatches.map((p) => (
                <li key={p.id}><button type="button" onClick={() => { setChosen(p.id); setSearch(''); }}>
                  <strong>{p.name}</strong> <span className="muted">{[partnerTypeLabel(p.partner_type), p.city, p.state].filter(Boolean).join(' · ')}</span>
                </button></li>
              ))}
            </ul>
          )}
          <p className="muted" style={{ marginTop: 10 }}>
            Not there?{' '}
            <button type="button" className="linkish" onClick={() => setProposing(true)}>Add your organisation</button>
          </p>
        </>
      )}
      {partnerOrg && !proposing && (
        <div className="chosen">
          <div><strong>{partnerOrg.name}</strong> <span className="muted">{[partnerTypeLabel(partnerOrg.partner_type), partnerOrg.state].filter(Boolean).join(' · ')}</span></div>
          <button type="button" className="linkish" onClick={() => setChosen(null)}>change</button>
        </div>
      )}
      {mode === 'makerspace' && !proposing && !space && (
        <>
          <label className="field"><span>Find your makerspace</span>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, town or state code" autoFocus /></label>
          {matches.length > 0 && (
            <ul className="picker">
              {matches.map((sp) => (
                <li key={sp.id}><button type="button" onClick={() => { setChosen(sp.id); setSearch(''); }}>
                  <strong>{sp.name}</strong> <span className="muted">{[sp.address?.locality, sp.address?.region].filter(Boolean).join(', ')}</span>
                </button></li>
              ))}
            </ul>
          )}
          <p className="muted" style={{ marginTop: 10 }}>
            Not listed? The public directory only covers Connecticut so far, but a makerspace anywhere can join.{' '}
            <button type="button" className="linkish" onClick={() => setProposing(true)}>Add your space</button>
          </p>
          <p className="muted">
            Not a makerspace — an agency, funder, school or support organisation?{' '}
            <button type="button" className="linkish" onClick={() => { setMode('partner'); setSearch(''); }}>Find your organisation instead</button>
          </p>
        </>
      )}
      {space && !proposing && (
        <div className="chosen">
          <div><strong>{space.name}</strong> <span className="muted">{[space.address?.locality, space.address?.region].filter(Boolean).join(', ')}</span></div>
          <button type="button" className="linkish" onClick={() => setChosen(null)}>change</button>
        </div>
      )}
      {proposing && (
        <div className="subform">
          {mode === 'partner' && (
            <label className="field"><span>What kind of organisation</span>
              <select required value={proposal.partner_type} onChange={(e) => setProposal({ ...proposal, partner_type: e.target.value as PartnerType })}>
                <option value="">Choose</option>
                {PARTNER_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select></label>
          )}
          <label className="field"><span>{mode === 'partner' ? 'Organisation name' : 'Space name'}</span>
            <input required maxLength={160} value={proposal.name} onChange={(e) => setProposal({ ...proposal, name: e.target.value })} /></label>
          <label className="field"><span>Website</span>
            <input inputMode="url" autoCapitalize="off" maxLength={300} value={proposal.website} onChange={(e) => setProposal({ ...proposal, website: e.target.value })} placeholder="example.org" /></label>
          <div className="two">
            <label className="field"><span>City</span>
              <input value={proposal.city} onChange={(e) => setProposal({ ...proposal, city: e.target.value })} /></label>
            <label className="field"><span>State</span>
              <select required value={proposal.state} onChange={(e) => setProposal({ ...proposal, state: e.target.value })}>
                <option value="">Choose</option>
                {US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
              </select></label>
          </div>
          <p className="muted">
            {mode === 'partner'
              ? <>You'll be a pending partner until the network admin confirms the organisation and you.{' '}</>
              : <>You'll be a pending contact until the network admin accepts your makerspace. Then you become its admin and can answer its numbers.{' '}</>}
            <button type="button" className="linkish" onClick={() => setProposing(false)}>{mode === 'partner' ? 'Pick a listed organisation instead' : 'Pick a listed space instead'}</button></p>
        </div>
      )}

      {(space || partnerOrg || proposedId) && (
        <>
          {indexed === false && !proposing && mode === 'makerspace' && (
            <p className="notice">This space isn't in the sign-up index yet. The network admin needs to sync the directory before you can join it — try again shortly.</p>
          )}
          <h2>Your role there</h2>
          {mode === 'partner' ? (
            <p className="muted">
              You'll join as a partner. A steward confirms every partner, even with an email at the
              organisation's domain. Once confirmed, you and people at makerspaces in the network
              can contact each other.
            </p>
          ) : domainOk ? (
            <div className="radios">
              {([
                ['space_admin', 'I run this space or its listing — admin', 'Claim the listing, answer its data, confirm and invite other people at the space.'],
                ['space_editor', 'I\'m on the staff — editor', 'Answer the listing and annual data. Your email or phone can be shown to verified people.'],
                ['space_contact', 'Keep me in the loop', 'Meeting invitations and the people directory. Messages reach you by relay.'],
              ] as const).map(([r, title, body]) => (
                <label key={r} className={`radio ${picked === r ? 'on' : ''}`}>
                  <input type="radio" name="role" checked={picked === r} onChange={() => setPicked(r)} />
                  <span><strong>{title}</strong><br /><span className="muted">{body}</span></span>
                </label>
              ))}
              <p className="muted">Your email is at <code>{spaceDomain}</code>, which matches {space?.name}'s website, so no approval is needed.</p>
            </div>
          ) : (
            <p className="muted">
              {space && spaceDomain
                ? <>Your email isn't at <code>{spaceDomain}</code>, so you'll join as a contact and {space.name}'s admin or the regional steward will confirm you. If you have an address at the space's domain, sign in with that instead.</>
                : <>You'll join as a contact, confirmed by the space's admin or the regional steward.</>}
            </p>
          )}

          <h3>{mode === 'partner' ? 'What you do' : 'What you do at the space'}</h3>
          <div className="checks">
            {FUNCTIONS.map((f) => (
              <label key={f.id} className={`check ${functions.includes(f.id) ? 'on' : ''}`}>
                <input type="checkbox" checked={functions.includes(f.id)}
                       onChange={(e) => setFunctions(e.target.checked ? [...functions, f.id] : functions.filter((x) => x !== f.id))} />
                {f.label}
              </label>
            ))}
          </div>

          <h3>How other verified people reach you</h3>
          {organiser ? (
            <div className="radios compact">
              <label className="radio"><input type="radio" checked={pref === 'relay'} onChange={() => setPref('relay')} /> Relay messages through the network, never show my address</label>
              <label className="radio"><input type="radio" checked={pref === 'email'} onChange={() => setPref('email')} /> Show my email address</label>
              <label className="radio"><input type="radio" checked={pref === 'phone'} onChange={() => setPref('phone')} disabled={!phone.trim()} /> Show my phone number</label>
            </div>
          ) : (
            <p className="muted">By relay. Verified people can message you through the network; your address is never shown.</p>
          )}
          <label className="check standalone">
            <input type="checkbox" checked={invitations} onChange={(e) => setInvitations(e.target.checked)} />
            Invite me to network meetings that concern {mode === 'partner' ? 'my work' : 'my space'}
          </label>

          {error && <p className="error">{error}</p>}
          <div className="btn-row">
            {mustPick && <span className="muted">Choose your role there to continue.</span>}
            <button className="btn" disabled={busy || !name.trim() || mustPick || (indexed === false && !proposing && mode === 'makerspace')
              || (proposing && mode === 'partner' && !proposal.partner_type)}>
              {busy ? 'Joining…' : 'Join'}
            </button>
          </div>
        </>
      )}
    </form>
  );
}

// Staff who have just joined are asked about their space — unless a colleague
// already answered, in which case it is a link they can come back to.
function StaffNext({ spaceId, onDone }: { spaceId: string; onDone: () => void }) {
  const [started, setStarted] = useState<boolean | null>(null);
  // Sent here by "Ask a colleague"? Go back to the part they were asked about.
  const q = new URLSearchParams(window.location.search);
  const dest = { space: spaceId, tab: q.get('tab') ?? 'annual', ...(q.get('section') ? { section: q.get('section')! } : {}) };
  useEffect(() => {
    Promise.all([getListingSubmission(spaceId), getSpaceMetrics(spaceId, reportingYear())])
      .then(([l, m]) => setStarted(!!l || !!m)).catch(() => setStarted(true));
  }, [spaceId]);
  if (started === null) return null;
  return started ? (
    <>
      <p className="muted">Your space's listing and annual data have been started by a colleague. You can review or add to them any time from your space card.</p>
      <div className="btn-row">
        <button className="btn" onClick={onDone}>Continue</button>
        <PageLink className="btn ghost" page="space-data" params={dest}>Review your space's data</PageLink>
      </div>
    </>
  ) : (
    <>
      <h3>Next: tell the network about your space</h3>
      <p>Start with the network's annual data — members, square feet, staff, finances. It saves as you go, and only your staff and the network's stewards see your answers. {PRIVACY_LINE} The public listing and the Standards self-assessment are there too, whenever you're ready.</p>
      <div className="btn-row">
        <PageLink className="btn" page="space-data" params={dest}>Answer now</PageLink>
        <button className="btn ghost" onClick={onDone}>Later</button>
      </div>
    </>
  );
}

// ---------- signed in and already a member ----------

/** Events a space's staff can bring their community to: their own link to share
 *  and how many have come through it. Names only for people who opted to share. */
function SpaceEvents({ spaceId, spaceName }: { spaceId: string; spaceName: string }) {
  const s = useSession();
  const [rows, setRows] = useState<Awaited<ReturnType<typeof eventsForSpace>>>([]);
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => { eventsForSpace(spaceId).then(setRows).catch(() => undefined); }, [spaceId]);
  return (
    <>
      {rows.map((e) => {
        const link = `${e.public_url}?ref=${spaceId}`;
        return (
          <div key={e.id} className="notice info" style={{ marginTop: 12 }}>
            <h4>{e.title}, {e.date_label}</h4>
            {e.partner
              ? <p style={{ margin: '0 0 8px' }}><span className="pill ok">Partner</span> {spaceName} is listed on the event page. <button className="linkish" onClick={async () => { await setEventPartner(e.id, spaceId, spaceName, s.user!.uid, false); setRows(await eventsForSpace(spaceId)); }}>Remove</button></p>
              : <p style={{ margin: '0 0 8px' }}><button className="btn small" onClick={async () => { await setEventPartner(e.id, spaceId, spaceName, s.user!.uid, true); setRows(await eventsForSpace(spaceId)); }}>Become a partner</button> <span className="muted">You agree to share it with your community and send at least one person. {spaceName} is listed on the event page, and you get a discount code for your members.</span></p>}
            <p style={{ margin: '0 0 8px' }}>
              Share this link with your community. {e.home + e.referred > 0
                ? <>So far: {e.home} registered with this as their home space, {e.referred} through your link.</>
                : 'People who register through it are counted for your space.'}
            </p>
            <code>{link}</code>{' '}
            <button className="linkish" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(e.id); }}>{copied === e.id ? 'Copied' : 'Copy'}</button>
            {e.partner && (e.kit ? <div style={{ marginTop: 10 }}>
              {e.kit.seat_code && <p style={{ margin: '0 0 4px' }}><strong>Your free seat</strong> (one person): <code>{e.kit.seat_code}</code> · <code>{`${e.public_url}?ref=${spaceId}&code=${e.kit.seat_code}#register`}</code></p>}
              <p style={{ margin: 0 }}><strong>A discount for your members</strong>{e.member_price_cents != null && ` ($${(e.member_price_cents / 100).toFixed(0)})`}: <code>{e.kit.member_code}</code> · <code>{`${e.public_url}?ref=${spaceId}&code=${e.kit.member_code}#register`}</code></p>
            </div> : <p className="muted" style={{ margin: '8px 0 0' }}>Your members' code is being made and emailed to you; refresh in a minute to see it here.</p>)}
            {e.people.length > 0 && <p style={{ margin: '8px 0 0' }}>Coming, and happy for you to know: {e.people.map((p) => `${p.name} (${p.email})`).join(', ')}</p>}
          </div>
        );
      })}
    </>
  );
}

function Profile({ onJoinAnother }: { onJoinAnother: () => void }) {
  const s = useSession();
  const person = s.person!;
  const [name, setName] = useState(person.name);
  const [phone, setPhone] = useState(person.phone ?? '');
  const [saved, setSaved] = useState(false);

  // Partner organisations and proposals are only in the index, not the directory.
  const [indexNames, setIndexNames] = useState<Map<string, string>>(new Map());
  useEffect(() => { listSpaceIndex().then((xs) => setIndexNames(new Map(xs.map((x) => [x.id, x.name])))).catch(() => undefined); }, []);
  const spaceName = (m: Membership) => spaceById(m.space_id)?.name ?? indexNames.get(m.space_id)
    ?? m.space_id.replace(/^(proposed|partner)-/, '').replace(/-/g, ' ');

  return (
    <>
      {/* The spaces first: managing them is why most people open this page. */}
      {s.memberships.map((m) => <MembershipCard key={m.id} m={m} spaceName={spaceName(m)} />)}

      <div className="card form-card">
        <h2>You</h2>
        <form className="inline-fields" onSubmit={async (e) => {
          e.preventDefault();
          await updateProfile(s.user!.uid, person, { name, phone: phone.trim() || null }, s.primary, s.primary ? spaceName(s.primary) : null);
          setSaved(true); void s.refresh();
        }}>
          <label className="field"><span>Name</span><input required maxLength={120} value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }} /></label>
          <label className="field"><span>Phone</span><input maxLength={40} value={phone} onChange={(e) => { setPhone(e.target.value); setSaved(false); }} /></label>
          <button className="btn ghost" disabled={saved}>{saved ? 'Saved' : 'Save'}</button>
        </form>
        <p className="muted" style={{ marginTop: 10 }}>
          {person.email} · <button type="button" className="linkish" onClick={() => void s.signOut()}>Sign out</button>
        </p>
      </div>


      <div className="btn-row">
        <button className="btn ghost" onClick={onJoinAnother}>Join another space or organisation</button>
        {(s.verified || s.stewardship) && <PageLink page="people" className="btn">Space and partner roster</PageLink>}
        {can(s, 'steward.view') && <PageLink page="steward" className="btn ghost">Steward tools</PageLink>}
      </div>
    </>
  );
}

const shortDay = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** The three things a space's staff look after, each with where it stands, so
 *  the next thing to do is the one that says "not started". */
function SpaceStatus({ spaceId }: { spaceId: string }) {
  const year = reportingYear();
  const [st, setSt] = useState<{ listing: string; annual: string; standards: string } | null>(null);
  useEffect(() => {
    const quiet = <T,>(p: Promise<T>) => p.catch(() => undefined);
    Promise.all([quiet(getListingSubmission(spaceId)), quiet(getSpaceMetrics(spaceId, year)), quiet(getAssessment(spaceId))]).then(([l, m, a]) => {
      const fields = METRIC_SECTIONS.reduce((n, sec) => n + sec.fields.length, 0);
      const answered = m ? Object.keys(m.metrics ?? {}).length + (m.untracked?.length ?? 0) : 0;
      const scored = a ? Object.keys(a.answers ?? {}).length : 0;
      setSt({
        listing: l === undefined ? '' : !l ? 'Not reviewed yet: check what the directory says about you'
          : l.status === 'merged' ? `In the directory, last updated ${shortDay(l.updated_at)}`
          : `Sent ${shortDay(l.updated_at)}, waiting for the steward to merge`,
        annual: m === undefined ? '' : !m ? 'Not started' : `${Math.min(answered, fields)} of ${fields} answered, saved ${shortDay(m.updated_at)}`,
        standards: a === undefined ? '' : !a ? 'Not started' : `${scored} of ${FRAMEWORK.standards.length} answered`,
      });
    });
  }, [spaceId, year]);
  const rows: [string, string, Record<string, string>, string | undefined][] = [
    // Only spaces in the directory have a public listing to look after.
    ...(spaceById(spaceId) ? [['Public listing', 'What the directory says about you', { space: spaceId }, st?.listing] as [string, string, Record<string, string>, string | undefined]] : []),
    [`${year} annual data`, 'Members, square feet, staff, finances. Private; others see only rounded middle figures', { space: spaceId, tab: 'annual' }, st?.annual],
    ['Standards self-assessment', 'For your own improvement; stays with your staff', { space: spaceId, tab: 'standards' }, st?.standards],
  ];
  return (
    <ul className="space-status">
      {rows.map(([title, what, params, status]) => (
        <li key={title}>
          <PageLink page="space-data" params={params}><strong>{title}</strong></PageLink>
          <span className="muted"> · {what}</span>
          {status && <div className={status.startsWith('Not') ? 'status todo' : 'status'}>{status}</div>}
        </li>
      ))}
    </ul>
  );
}

export function MembershipCard({ m, spaceName, compact = false }: { m: Membership & { id: string }; spaceName: string; compact?: boolean }) {
  const s = useSession();
  const [functions, setFunctions] = useState(m.functions);
  const [pref, setPref] = useState<ContactPreference>(m.contact_preference);
  const [invitations, setInvitations] = useState(m.invitations);
  const [saved, setSaved] = useState(true);
  const organiser = ORGANISER_ROLES.includes(m.role);
  const dirty = () => setSaved(false);

  return (
    <div className="card form-card">
      <div className="card-top">
        <h2 style={{ fontSize: '1.25rem' }}>{spaceName}</h2>
        <span className="pill">{roleLabel(m.role)}</span>
        <StatusPill status={m.status} />
        {m.state && <span className="muted">{stateName(m.state)}</span>}
      </div>
      {m.status === 'active' && STAFF_ROLES.includes(m.role) && (
        <div className="manage">
          <h4>Manage {spaceName}</h4>
          <SpaceStatus spaceId={m.space_id} />
          <p className="manage-links">
            {spaceById(m.space_id)
              ? <PageLink page="space" params={{ space: m.space_id }}>See the public page</PageLink>
              : <PageLink page="assistant">Connect an AI assistant</PageLink>}
            {m.role === 'space_admin' && <>
              {' · '}<PageLink page="steward" params={{ tab: 'people' }}>People &amp; requests</PageLink>
              {' · '}<PageLink page="steward" params={{ tab: 'invitations' }}>Invite colleagues</PageLink>
            </>}
          </p>
          {spaceById(m.space_id) && <SpaceEvents spaceId={m.space_id} spaceName={spaceName} />}
        </div>
      )}
      {m.status === 'pending' && (
        <p className="muted">{m.role === 'partner'
          ? "Once a steward confirms you, you'll appear to other verified people and receive meeting invitations."
          : m.space_id.startsWith('proposed-') ? 'The network admin is checking your makerspace. Once it is accepted you can answer its numbers and connect an AI assistant. We\'ll email you.'
          : "Once the space's admin or the steward confirms you, you'll appear to other verified people and receive meeting invitations."}</p>
      )}

      {compact ? <p className="muted" style={{ margin: '10px 0 0' }}><PageLink page="join">Your role and how people reach you</PageLink></p> : <form className="you-at" onSubmit={async (e) => {
        e.preventDefault();
        await updateRosterSettings(s.user!.uid, s.person!, m, spaceName, { functions, contact_preference: organiser ? pref : 'relay', invitations });
        setSaved(true); void s.refresh();
      }}>
        <h3>You at {spaceName}</h3>
        <p className="muted">About you, not the space. Other people in the network see this next to your name, and stewards use it to invite the right people to the right meetings.</p>
        <h4>Which of these do you personally handle?</h4>
        <div className="checks">
          {FUNCTIONS.map((f) => (
            <label key={f.id} className={`check ${functions.includes(f.id) ? 'on' : ''}`}>
              <input type="checkbox" checked={functions.includes(f.id)}
                     onChange={(e) => { dirty(); setFunctions(e.target.checked ? [...functions, f.id] : functions.filter((x) => x !== f.id)); }} />
              {f.label}
            </label>
          ))}
        </div>
        <h4>How people in the network reach you</h4>
        {organiser ? (
          <div className="radios compact">
            <label className="radio"><input type="radio" checked={pref === 'relay'} onChange={() => { dirty(); setPref('relay'); }} /> Messages relayed through the site</label>
            <label className="radio"><input type="radio" checked={pref === 'email'} onChange={() => { dirty(); setPref('email'); }} /> Show my email</label>
            <label className="radio"><input type="radio" checked={pref === 'phone'} onChange={() => { dirty(); setPref('phone'); }} disabled={!s.person?.phone} /> Show my phone</label>
          </div>
        ) : <p className="muted">By relay. Contacts' addresses are never shown.</p>}
        <label className="check standalone">
          <input type="checkbox" checked={invitations} onChange={(e) => { dirty(); setInvitations(e.target.checked); }} />
          Invite me to network meetings that concern {spaceName}
        </label>
        <div className="btn-row"><button className="btn ghost" disabled={saved}>{saved ? 'Saved' : 'Save my settings'}</button></div>
      </form>}
    </div>
  );
}
