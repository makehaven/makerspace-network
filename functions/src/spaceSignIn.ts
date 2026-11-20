// Sign in with your space (docs/SPACE-SIGN-IN.md). The browser does PKCE
// against the space's own OAuth server and hands the code here; this exchanges
// it, asks the space who the person is, finds or makes their account, and
// returns a Firebase custom token. The decisions are in spaceSignInLogic.ts.
//
//   ssoProviders   the "Sign in with …" buttons: public fields of each active provider
//   ssoExchange    code → account (+ a profile draft the first time)
//   ssoUnlink      a signed-in person disconnects their space account
//
// identity_providers/{id} holds endpoints, the client secret and the crosswalk,
// and is readable by no client. identity_links/{uid~provider} is readable by
// its owner and stewards and written only here.

import { createHash } from 'node:crypto';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { onRequest, type Request } from 'firebase-functions/v2/https';
import { SITE } from './postmark';
import {
  type ProviderRecord, type Userinfo, buildDraft, consentHash, decideLink, readUserinfo, redirectAllowed,
} from './spaceSignInLogic';

const REGION = 'us-central1';
const db = () => getFirestore();
const nowIso = () => new Date().toISOString();
const isEmulator = process.env.FUNCTIONS_EMULATOR === 'true';
/** Where a provider may send the browser back to. Local dev only in the emulator. */
const ORIGINS = isEmulator ? [SITE, 'http://localhost:3100', 'http://127.0.0.1:3100'] : [SITE];

class Refused extends Error { constructor(public http: number, public code: string, msg: string) { super(msg); } }

function endpoint(fn: (req: Request, body: Record<string, unknown>) => Promise<Record<string, unknown>>) {
  return onRequest({ region: REGION, invoker: 'public', maxInstances: 10 }, async (req, res) => {
    if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      res.json(await fn(req, body));
    } catch (e) {
      if (e instanceof Refused) { res.status(e.http).json({ code: e.code, error: e.message }); return; }
      logger.error('sso endpoint failed', e);
      res.status(500).json({ code: 'error', error: 'Something went wrong on our side. Please try again.' });
    }
  });
}

const clientIp = (req: Request) => String(req.get('fastly-client-ip') || req.get('x-forwarded-for')?.split(',')[0] || req.ip || 'unknown').trim();
async function rateLimit(req: Request, perHour: number) {
  const ref = db().doc(`sso_rate_limits/${createHash('sha256').update(clientIp(req)).digest('hex')}`);
  const ok = await db().runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data() as { window: number; n: number } | undefined;
    const window = Math.floor(Date.now() / 3_600_000);
    const n = d?.window === window ? d.n : 0;
    if (n >= perHour) return false;
    tx.set(ref, { window, n: n + 1 });
    return true;
  });
  if (!ok) throw new Refused(429, 'rate_limited', 'Too many sign-in attempts from this connection. Please try again in an hour.');
}

async function provider(id: unknown): Promise<ProviderRecord & { id: string }> {
  if (typeof id !== 'string' || !/^[a-z0-9-]{1,60}$/.test(id)) throw new Refused(404, 'no_provider', 'No such sign-in option.');
  const d = await db().doc(`identity_providers/${id}`).get();
  const p = d.data() as ProviderRecord | undefined;
  if (!p || p.status !== 'active') throw new Refused(404, 'no_provider', 'That sign-in option is not available.');
  return { id, ...p };
}

async function bearerUid(req: Request): Promise<string | null> {
  const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const who = await getAuth().verifyIdToken(token).catch(() => null);
  if (!who) throw new Refused(401, 'signed_out', 'Your sign-in has expired. Sign in again and retry.');
  return who.uid;
}

/** The provider's word on who this is. A failure here is the provider's, and
 *  the message says so rather than blaming the person. */
async function whoIs(p: ProviderRecord & { id: string }, code: string, verifier: string, redirectUri: string): Promise<Userinfo> {
  const form = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: p.client_id, code_verifier: verifier });
  if (p.client_secret) form.set('client_secret', p.client_secret);
  const tok = await fetch(p.token_endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: form });
  const tj = await tok.json().catch(() => ({})) as { access_token?: string; error?: string };
  if (!tok.ok || !tj.access_token) {
    logger.warn('sso token exchange refused', { provider: p.id, status: tok.status, error: tj.error });
    throw new Refused(502, 'provider_refused', `${p.display_name} did not accept the sign-in. It may have taken too long; please start again.`);
  }
  const ui = await fetch(p.userinfo_endpoint, { headers: { Authorization: `Bearer ${tj.access_token}`, Accept: 'application/json' } });
  if (!ui.ok) {
    logger.warn('sso userinfo failed', { provider: p.id, status: ui.status });
    throw new Refused(502, 'provider_error', `${p.display_name} did not say who you are. Please try again in a minute.`);
  }
  try { return readUserinfo(await ui.json(), p.ref_sources ?? {}); }
  catch (e) {
    logger.error('sso userinfo unreadable', { provider: p.id, e: String(e) });
    throw new Refused(502, 'provider_error', `${p.display_name}'s answer was missing your account or email. Tell the network steward.`);
  }
}

const linkRef = (uid: string, providerId: string) => db().doc(`identity_links/${uid}~${providerId}`);

/** The "Member of …" mark on a maker profile follows the link: there while
 *  the space says the membership is active, gone otherwise. */
async function syncMark(uid: string, spaceId: string, active: boolean, checkedAt: string) {
  const ref = db().doc(`makers/${uid}`);
  const snap = await ref.get();
  if (!snap.exists) return;
  const patch: Record<string, unknown> = { [`member_of.${spaceId}`]: active ? checkedAt : FieldValue.delete() };
  // Same reasoning as a confirmed ticket: someone their space vouches for is
  // unlikely to be spam. A moderator's "hidden" is never undone.
  if (active && snap.get('review') === 'pending') patch.review = 'approved';
  await ref.update(patch);
}

export const ssoProviders = endpoint(async () => {
  const snap = await db().collection('identity_providers').where('status', '==', 'active').get();
  return {
    providers: snap.docs.map((d) => {
      const p = d.data() as ProviderRecord;
      return { id: d.id, space_id: p.space_id, display_name: p.display_name, authorization_endpoint: p.authorization_endpoint, client_id: p.client_id, scopes: p.scopes };
    }),
  };
});

export const ssoExchange = endpoint(async (req, body) => {
  await rateLimit(req, 30);
  const p = await provider(body.provider_id);
  const { code, code_verifier: verifier, redirect_uri: redirectUri } = body;
  if (typeof code !== 'string' || !code || code.length > 2000 || typeof verifier !== 'string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) {
    throw new Refused(400, 'bad_request', 'That sign-in link is incomplete. Please start again.');
  }
  if (!redirectAllowed(redirectUri, ORIGINS)) throw new Refused(400, 'bad_redirect', 'That sign-in came back to the wrong address.');
  const currentUid = body.mode === 'connect' ? await bearerUid(req) : null;
  if (body.mode === 'connect' && !currentUid) throw new Refused(401, 'signed_out', 'Sign in first, then connect your space account.');

  const u = await whoIs(p, code, verifier, redirectUri);

  const existing = await db().collection('identity_links')
    .where('provider_id', '==', p.id).where('external_id', '==', u.external_id).limit(1).get();
  const linkedUid = existing.empty ? null : (existing.docs[0].get('uid') as string);
  const byEmail = currentUid ? null : await getAuth().getUserByEmail(u.email).catch(() => null);
  const currentLink = currentUid ? await linkRef(currentUid, p.id).get() : null;

  const decision = decideLink({
    spaceName: p.display_name, trustEmail: p.trust_email === true, emailVerified: u.email_verified,
    linkedUid, emailUid: byEmail?.uid ?? null, currentUid,
    currentHasOtherLink: !!currentLink?.exists && currentLink.get('external_id') !== u.external_id,
  });
  if (decision.kind === 'refuse') throw new Refused(409, decision.code, decision.message);

  let uid: string;
  let isNew = false;
  if (decision.kind === 'use') uid = decision.uid;
  else {
    const verified = p.trust_email === true && u.email_verified;
    const made = await getAuth().createUser({ email: u.email, emailVerified: verified, displayName: u.display_name })
      // Two first sign-ins racing: the other one made it, so use it.
      .catch(async (e: { code?: string }) => {
        if (e.code === 'auth/email-already-exists') return getAuth().getUserByEmail(u.email);
        throw e;
      });
    uid = made.uid; isNew = true;
  }

  // An address the space vouches for counts as verified here too, so the
  // person can make a profile without a second email round trip.
  if (!isNew && p.trust_email === true && u.email_verified) {
    const rec = await getAuth().getUser(uid);
    if (!rec.emailVerified && rec.email?.toLowerCase() === u.email) await getAuth().updateUser(uid, { emailVerified: true });
  }

  const t = nowIso();
  const ref = linkRef(uid, p.id);
  const prior = await ref.get();
  await ref.set({
    uid, provider_id: p.id, space_id: p.space_id, external_id: u.external_id, refs: u.refs,
    email: u.email, member_status: u.member_status, checked_at: t,
    linked_at: prior.exists ? prior.get('linked_at') : t,
    scopes: p.scopes, consent_text_hash: consentHash(p.display_name),
  });
  await syncMark(uid, p.space_id, u.member_status === 'active', t);

  const hasProfile = (await db().doc(`makers/${uid}`).get()).exists;
  logger.info('sso linked', { provider: p.id, uid, new_account: isNew, mode: currentUid ? 'connect' : 'signin', member_status: u.member_status });
  return {
    ok: true,
    // Connecting while signed in needs no new sign-in.
    token: currentUid ? null : await getAuth().createCustomToken(uid),
    space_id: p.space_id,
    member_status: u.member_status,
    draft: hasProfile ? null : buildDraft(p, u),
  };
});

export const ssoUnlink = endpoint(async (req, body) => {
  const uid = await bearerUid(req);
  if (!uid) throw new Refused(401, 'signed_out', 'Sign in first.');
  const p = await provider(body.provider_id).catch(async () => {
    // A disabled provider can still be disconnected from.
    const id = String(body.provider_id ?? '');
    const d = await db().doc(`identity_providers/${id}`).get();
    if (!d.exists) throw new Refused(404, 'no_provider', 'No such connection.');
    return { id, ...(d.data() as ProviderRecord) };
  });
  const ref = linkRef(uid, p.id);
  if (!(await ref.get()).exists) return { ok: true };
  await ref.delete();
  await syncMark(uid, p.space_id, false, nowIso());
  logger.info('sso unlinked', { provider: p.id, uid });
  return { ok: true };
});

/** A profile made after linking gets its mark (and skips review) at creation. */
export async function applySpaceLinks(uid: string): Promise<boolean> {
  const links = await db().collection('identity_links').where('uid', '==', uid).get();
  let any = false;
  for (const l of links.docs) {
    if (l.get('member_status') !== 'active') continue;
    await syncMark(uid, l.get('space_id') as string, true, l.get('checked_at') as string);
    any = true;
  }
  return any;
}
