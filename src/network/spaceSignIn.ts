// Sign in with your space (docs/SPACE-SIGN-IN.md), the browser half: PKCE
// against the space's OAuth server, then the code goes to ssoExchange, which
// answers with a Firebase custom token. No secret ever reaches the browser.

import { signInWithCustomToken } from 'firebase/auth';
import { auth } from './firebase';
import type { MakerDoc } from '../makers/model';

export interface SpaceProvider { id: string; space_id: string; display_name: string; authorization_endpoint: string; client_id: string; scopes: string[] }
export type ProfileDraft = Pick<MakerDoc, 'display_name' | 'bio' | 'town' | 'state' | 'home_space_id' | 'disciplines' | 'open_to' | 'looking_for' | 'instagram' | 'website'> & { unmatched: string[] };
type Mode = 'signin' | 'connect';

const FLOW = 'msn-sso-flow';
const DRAFT = 'msn-sso-draft';
const CALLBACK = '/?page=sso-callback';

class SsoError extends Error { constructor(public code: string, msg: string) { super(msg); } }

async function post<T>(path: 'providers' | 'exchange' | 'unlink', body: unknown, idToken?: string): Promise<T> {
  const res = await fetch(`/api/sso/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}) },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({})) as { code?: string; error?: string };
  if (!res.ok) throw new SsoError(json.code ?? 'error', json.error ?? 'Something went wrong. Please try again.');
  return json as T;
}

let cached: Promise<SpaceProvider[]> | null = null;
/** The spaces people can sign in with. A failure just means no buttons. */
export const spaceProviders = () => (cached ??= post<{ providers: SpaceProvider[] }>('providers', {}).then((r) => r.providers).catch(() => []));

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = (n: number) => b64url(crypto.getRandomValues(new Uint8Array(n)));

/** Off to the space's own sign-in page. `back` is where to land afterwards. */
export async function startSpaceSignIn(p: SpaceProvider, mode: Mode, back = '/?page=home') {
  const verifier = random(48);
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const state = random(16);
  sessionStorage.setItem(FLOW, JSON.stringify({ provider_id: p.id, name: p.display_name, verifier, state, mode, back }));
  const q = new URLSearchParams({
    response_type: 'code', client_id: p.client_id, redirect_uri: `${window.location.origin}${CALLBACK}`,
    scope: p.scopes.join(' '), state, code_challenge: challenge, code_challenge_method: 'S256',
  });
  window.location.assign(`${p.authorization_endpoint}?${q}`);
}

export interface Finished { back: string; draft: ProfileDraft | null; name: string; mode: Mode }

/** Back from the space: check it is the flow this tab started, trade the code,
 *  and sign in. Throws with a message fit to show. */
export async function finishSpaceSignIn(): Promise<Finished> {
  const q = new URLSearchParams(window.location.search);
  let flow: { provider_id: string; name: string; verifier: string; state: string; mode: Mode; back: string } | null = null;
  try { flow = JSON.parse(sessionStorage.getItem(FLOW) ?? 'null'); } catch { /* storage blocked */ }
  sessionStorage.removeItem(FLOW);
  // The code is single-use; keep it out of history and the Referer header.
  window.history.replaceState({}, '', CALLBACK);
  if (!flow) throw new SsoError('no_flow', 'This sign-in was started in another tab or has expired. Please start again.');
  if (q.get('error')) throw new SsoError('declined', q.get('error') === 'access_denied' ? `You chose not to share your ${flow.name} details. Nothing was changed.` : `${flow.name} could not sign you in. Please try again.`);
  if (!q.get('code') || q.get('state') !== flow.state) throw new SsoError('bad_state', 'That sign-in did not match the one started here. Please start again.');

  const idToken = flow.mode === 'connect' ? await auth.currentUser?.getIdToken() : undefined;
  if (flow.mode === 'connect' && !idToken) throw new SsoError('signed_out', 'Sign in first, then connect your space account.');
  const r = await post<{ token: string | null; draft: ProfileDraft | null }>('exchange', {
    provider_id: flow.provider_id, code: q.get('code'), code_verifier: flow.verifier,
    redirect_uri: `${window.location.origin}${CALLBACK}`, mode: flow.mode,
  }, idToken);
  if (r.token) await signInWithCustomToken(auth, r.token);
  if (r.draft) sessionStorage.setItem(DRAFT, JSON.stringify({ name: flow.name, draft: r.draft }));
  return { back: flow.back, draft: r.draft, name: flow.name, mode: flow.mode };
}

/** The draft the profile editor offers. Kept until the profile is created, so
 *  leaving the page before saving does not lose it. */
export function peekSpaceDraft(): { name: string; draft: ProfileDraft } | null {
  try { return JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null'); } catch { return null; }
}
export function clearSpaceDraft() { try { sessionStorage.removeItem(DRAFT); } catch { /* ignore */ } }

export async function disconnectSpace(providerId: string) {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) throw new SsoError('signed_out', 'Sign in first.');
  await post('unlink', { provider_id: providerId }, idToken);
}
