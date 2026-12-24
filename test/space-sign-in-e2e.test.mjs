// Sign in with your space, end to end in the emulator: the real Functions
// against a stand-in OAuth server this test runs, which plays MakeHaven.
// Run with `npm run test:sso:e2e`. docs/SPACE-SIGN-IN.md is the spec.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');

initializeApp({ projectId: 'makerspace-net' });
const db = getFirestore();
const auth = getAuth();
const FN = 'http://127.0.0.1:5101/makerspace-net/us-central1';
const PROVIDER_PORT = 5198;
const REDIRECT = 'http://localhost:3100/?page=sso-callback';
const VERIFIER = 'v'.repeat(43);
const T = new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(f, ms = 8000) {
  for (let t = 0; t < ms; t += 200) { const v = await f(); if (v) return v; await sleep(200); }
  return f();
}

// The stand-in provider: the code is the access token, and the access token
// names which member /me describes. What it was sent is kept for checking.
const members = new Map();
const seen = [];
const server = createServer(async (req, res) => {
  let body = '';
  for await (const c of req) body += c;
  if (req.url === '/oauth/token') {
    const f = new URLSearchParams(body);
    seen.push(Object.fromEntries(f));
    if (f.get('code') === 'expired') { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end('{"error":"invalid_grant"}'); return; }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ access_token: f.get('code'), token_type: 'Bearer' }));
    return;
  }
  if (req.url === '/me') {
    const m = members.get((req.headers.authorization ?? '').replace('Bearer ', ''));
    res.writeHead(m ? 200 : 401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(m ?? { error: 'Unauthorized' }));
    return;
  }
  res.writeHead(404); res.end();
});

const member = (uid, email, o = {}) => ({
  drupal_uid: uid, email, email_verified: true, display_name: `Member ${uid}`, member_status: 'active',
  maker: { bio: 'I make furniture.', availability: ['teach_paid'], areas_of_interest: [{ id: 2421, label: 'Woodworking', parent_id: 3330 }], inventor_needs: [], instagram: null, links: [], town: 'New Haven', state: 'CT' },
  ...o,
});
const provider = (o = {}) => ({
  space_id: 'makehaven', display_name: 'MakeHaven',
  authorization_endpoint: `http://127.0.0.1:${PROVIDER_PORT}/oauth/authorize`,
  token_endpoint: `http://127.0.0.1:${PROVIDER_PORT}/oauth/token`,
  userinfo_endpoint: `http://127.0.0.1:${PROVIDER_PORT}/me`,
  client_id: 'network', client_secret: null, scopes: ['openid', 'email', 'profile', 'maker_profile'],
  ref_sources: { drupal_uid: 'makehaven_drupal' }, trust_email: true, status: 'active',
  crosswalk: { availability: { teach_paid: ['paid_teaching'] }, inventor_needs: {}, areas_of_interest: { 2421: ['woodworking'] } },
  ...o,
});
const call = async (name, body, idToken) => {
  const res = await fetch(`${FN}/${name}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}) }, body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json() };
};
const exchange = (code, o = {}, idToken) => call('ssoExchange', { provider_id: 'makehaven', code, code_verifier: VERIFIER, redirect_uri: REDIRECT, mode: 'signin', ...o }, idToken);
/** What the browser does with the custom token: trade it for an ID token. */
async function idTokenFor(customToken) {
  const res = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=fake`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: customToken, returnSecureToken: true }),
  });
  return (await res.json()).idToken;
}
const maker = (o = {}) => ({
  display_name: 'X', headline: '', bio: '', town: '', state: 'CT', home_space_id: null, disciplines: [], open_to: [], looking_for: [],
  website: null, instagram: null, contact_email: null, visibility: 'community', review: 'pending', events: [], cover_url: null, work_count: 0, work_pending: 0,
  created_at: T, updated_at: T, ...o,
});

before(async () => {
  await new Promise((r) => server.listen(PROVIDER_PORT, '127.0.0.1', r));
  for (const c of ['identity_providers', 'identity_links', 'makers', 'sso_rate_limits']) await db.recursiveDelete(db.collection(c));
  const { users } = await auth.listUsers();
  if (users.length) await auth.deleteUsers(users.map((u) => u.uid));
  await db.doc('identity_providers/makehaven').set(provider());
  await db.doc('identity_providers/loose').set(provider({ display_name: 'Loose Space', space_id: 'loose', trust_email: false }));
});
after(() => server.close());

test('the buttons list active providers and never their secrets', async () => {
  await db.doc('identity_providers/makehaven').update({ client_secret: 'shh' });
  const { json } = await call('ssoProviders', {});
  await db.doc('identity_providers/makehaven').update({ client_secret: null });
  const mh = json.providers.find((p) => p.id === 'makehaven');
  assert.equal(mh.display_name, 'MakeHaven');
  assert.ok(!JSON.stringify(json).includes('shh'));
  assert.ok(!('token_endpoint' in mh) && !('crosswalk' in mh));
});

test('a new member arrives signed in, verified, linked, with a draft to check', async () => {
  members.set('c-new', member(101, 'new@example.org'));
  const { status, json } = await exchange('c-new');
  assert.equal(status, 200, JSON.stringify(json));
  assert.ok(json.token);
  assert.equal(json.member_status, 'active');
  assert.deepEqual(json.draft.disciplines, ['woodworking']);
  assert.deepEqual(json.draft.open_to, ['paid_teaching']);
  assert.equal(json.draft.home_space_id, 'makehaven');
  const user = await auth.getUserByEmail('new@example.org');
  assert.equal(user.emailVerified, true);
  const link = (await db.doc(`identity_links/${user.uid}~makehaven`).get()).data();
  assert.equal(link.external_id, '101');
  assert.deepEqual(link.refs, [{ source: 'makehaven_drupal', id: '101' }]);
  assert.equal(seen.at(-1).code_verifier, VERIFIER, 'the PKCE verifier reached the provider');
  assert.ok(!(await db.doc(`makers/${user.uid}`).get()).exists, 'nothing is saved to the profile without the member');
});

test('the profile they then save gets the mark and skips review', async () => {
  const user = await auth.getUserByEmail('new@example.org');
  await db.doc(`makers/${user.uid}`).set(maker());
  const m = await waitFor(async () => { const d = (await db.doc(`makers/${user.uid}`).get()).data(); return d?.review === 'approved' ? d : null; });
  assert.ok(m, 'approved by the trigger');
  assert.ok(m.member_of?.makehaven);
});

test('signing in again reuses the account and sends no draft once there is a profile', async () => {
  const before = await auth.getUserByEmail('new@example.org');
  const { json } = await exchange('c-new');
  assert.equal(json.draft, null);
  const ids = (await db.collection('identity_links').where('external_id', '==', '101').get()).docs.map((d) => d.get('uid'));
  assert.deepEqual(ids, [before.uid]);
});

test('an existing account with the same address is linked, for a trusted space', async () => {
  const existing = await auth.createUser({ email: 'had@example.org', emailVerified: false });
  members.set('c-had', member(102, 'had@example.org'));
  const { status, json } = await exchange('c-had');
  assert.equal(status, 200, JSON.stringify(json));
  assert.ok((await db.doc(`identity_links/${existing.uid}~makehaven`).get()).exists);
  assert.equal((await auth.getUser(existing.uid)).emailVerified, true, 'the space vouches for the address');
});

test('a space not trusted with email cannot sign in as an existing account', async () => {
  await auth.createUser({ email: 'mine@example.org', emailVerified: true });
  members.set('c-mine', member(103, 'mine@example.org'));
  const { status, json } = await exchange('c-mine', { provider_id: 'loose' });
  assert.equal(status, 409);
  assert.equal(json.code, 'sign_in_first');
});

test('connecting from a signed-in account; someone else\'s link is refused', async () => {
  const me = await auth.createUser({ email: 'google@example.org', emailVerified: true });
  const idToken = await idTokenFor(await auth.createCustomToken(me.uid));
  members.set('c-conn', member(104, 'different@makehaven.org'));
  const ok = await exchange('c-conn', { mode: 'connect' }, idToken);
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  assert.equal(ok.json.token, null, 'already signed in, so no new sign-in');
  assert.equal((await db.doc(`identity_links/${me.uid}~makehaven`).get()).get('external_id'), '104');

  const other = await auth.createUser({ email: 'other@example.org', emailVerified: true });
  const otherToken = await idTokenFor(await auth.createCustomToken(other.uid));
  const refused = await exchange('c-conn', { mode: 'connect' }, otherToken);
  assert.equal(refused.status, 409);
  assert.equal(refused.json.code, 'linked_elsewhere');
});

test('a lapsed membership loses the mark at the next sign-in; the profile stays', async () => {
  const user = await auth.getUserByEmail('new@example.org');
  members.set('c-new', member(101, 'new@example.org', { member_status: 'ended' }));
  await exchange('c-new');
  const m = (await db.doc(`makers/${user.uid}`).get()).data();
  assert.ok(!m.member_of?.makehaven);
  assert.equal(m.review, 'approved');
});

test('disconnecting removes the link and the mark, and nothing else', async () => {
  const user = await auth.getUserByEmail('new@example.org');
  members.set('c-new', member(101, 'new@example.org'));
  await exchange('c-new');
  const idToken = await idTokenFor(await auth.createCustomToken(user.uid));
  assert.equal((await call('ssoUnlink', { provider_id: 'makehaven' }, idToken)).status, 200);
  assert.ok(!(await db.doc(`identity_links/${user.uid}~makehaven`).get()).exists);
  const m = (await db.doc(`makers/${user.uid}`).get()).data();
  assert.ok(m && !m.member_of?.makehaven);
  assert.equal((await call('ssoUnlink', { provider_id: 'makehaven' })).status, 401);
});

test('a wrong return address, a bad verifier or a refused code goes nowhere', async () => {
  assert.equal((await exchange('c-new', { redirect_uri: 'https://evil.example/?page=sso-callback' })).json.code, 'bad_redirect');
  assert.equal((await exchange('c-new', { code_verifier: 'short' })).json.code, 'bad_request');
  assert.equal((await exchange('expired')).json.code, 'provider_refused');
  assert.equal((await exchange('c-new', { provider_id: 'nope' })).status, 404);
});
