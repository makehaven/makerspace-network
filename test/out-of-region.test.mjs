// A makerspace outside the directory's regions: joins, waits, is accepted,
// then saves its yearly numbers through the rules and through an assistant.
// Run: npm run test:out-of-region  (auth, firestore and functions emulators)
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, writeBatch } from 'firebase/firestore';

const require = createRequire(new URL('../functions/package.json', import.meta.url));
assert.ok(process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST, 'emulators only');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
initializeApp({ projectId: 'makerspace-net' });
const admin = getFirestore();
const BASE = 'http://127.0.0.1:5101/makerspace-net/us-central1/assistant';
const CB = 'https://claude.ai/api/mcp/auth_callback';
const SPACE = 'proposed-example-works-tn';
const t = '2026-12-23T17:00:00.000Z';
let env;
const as = (uid, email) => env.authenticatedContext(uid, { email, email_verified: true }).firestore();
const asker = () => as('tn', 'director@example-works.org');
const boss = () => as('boss', 'boss@example.net');
const other = () => as('other', 'someone@example-works.org');
const metrics = (space, uid) => ({ space_id: space, year: 2025, metrics: { membersEnd: 640 }, capabilities: [], untracked: [], estimated: [], updated_by: uid, updated_at: t });
const membership = (uid, over = {}) => ({ person_id: uid, space_id: SPACE, role: 'space_contact', status: 'pending', functions: [], contact_preference: 'relay', invitations: true, state: 'TN', region_id: null, confirmed_by: null, created_at: t, updated_at: t, ...over });
const person = (email) => ({ name: 'Test Person', email, email_domain: 'example-works.org', phone: null, primary_space_id: SPACE, created_at: t, updated_at: t });

/** Connect an assistant as this person; returns a tool caller, or the refusal. */
async function connect(uid) {
  const post = (p, b, h = {}) => fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(b) });
  const reg = await (await post('/oauth/register', { redirect_uris: [CB] })).json();
  const verifier = randomBytes(48).toString('base64url');
  const page = { response_type: 'code', client_id: reg.client_id, redirect_uri: CB, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', state: 's' };
  const signIn = await (await fetch('http://127.0.0.1:9199/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=x', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: await getAuth().createCustomToken(uid), returnSecureToken: true }) })).json();
  const ok = await (await post('/api/assistant', { ...page, action: 'approve' }, { Authorization: `Bearer ${signIn.idToken}` })).json();
  if (!ok.redirect) return { refused: ok.error_description ?? ok.error };
  const tok = await (await fetch(BASE + '/oauth/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code: new URL(ok.redirect).searchParams.get('code'), client_id: reg.client_id, redirect_uri: CB, code_verifier: verifier }) })).json();
  const c = new Client({ name: 'out-of-region-test', version: '1' });
  await c.connect(new StreamableHTTPClientTransport(new URL(BASE + '/mcp'), { requestInit: { headers: { Authorization: `Bearer ${tok.access_token}` } } }));
  return { call: async (name, args = {}) => { const r = await c.callTool({ name, arguments: args }); return r.isError ? { error: r.content[0].text } : JSON.parse(r.content[0].text); }, close: () => c.close() };
}

before(async () => {
  const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
  env = await initializeTestEnvironment({ projectId: 'makerspace-net', firestore: { host, port: Number(port), rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') } });
  await env.clearFirestore();
  for (const u of (await getAuth().listUsers()).users) await getAuth().deleteUser(u.uid);
  for (const [uid, email] of [['tn', 'director@example-works.org'], ['other', 'someone@example-works.org']]) {
    await getAuth().createUser({ uid, email, emailVerified: true });
  }
  await admin.doc('stewardships/boss').set({ region_ids: ['us-ct'], network_admin: true, granted_by: 'boss', created_at: t });
  await admin.doc('spaces_index/ct-space').set({ name: 'A Connecticut space', kind: 'makerspace', region_id: 'us-ct', state: 'CT', proposed: false, claimed: true });
  await admin.doc('space_metrics/ct-space~2025').set(metrics('ct-space', 'x'));
});
after(() => env.cleanup());

test('someone in Tennessee can add their space, and then only waits', async () => {
  const db = asker();
  const b = writeBatch(db);
  b.set(doc(db, 'spaces_index', SPACE), { name: 'Example Works', kind: 'makerspace', partner_type: null, domain: 'example-works.org', state: 'TN', region_id: null, size_tier: null, proposed: true, proposed_by: 'tn', website: 'https://example-works.org', city: null, claimed: false, updated_at: t });
  b.set(doc(db, 'memberships', `tn_${SPACE}`), membership('tn'));
  b.set(doc(db, 'people', 'tn'), person('director@example-works.org'));
  await assertSucceeds(b.commit());
  await assertFails(setDoc(doc(db, 'space_metrics', `${SPACE}~2025`), metrics(SPACE, 'tn')));
  await assertFails(updateDoc(doc(db, 'memberships', `tn_${SPACE}`), { status: 'active', role: 'space_admin', updated_at: t }));
  await assertFails(updateDoc(doc(db, 'spaces_index', SPACE), { proposed: false, updated_at: t }));
});

test('while waiting, an assistant gets nothing', async () => {
  const c = await connect('tn');
  if (c.refused) return;
  assert.deepEqual((await c.call('my_spaces')).spaces ?? [], []);
  assert.ok((await c.call('save_annual_data', { space_id: SPACE, year: 2025, answers: { membersEnd: { value: 640, source: 's' } } })).error);
  assert.equal((await admin.doc(`space_metrics/${SPACE}~2025`).get()).exists, false);
  assert.ok((await c.call('save_basics', { space_id: SPACE, answers: { board: { answer: 'in_place' } } })).error);
  await c.close();
});

test('the network admin accepts it, with the same writes as the Accept button', async () => {
  const db = boss();
  const b = writeBatch(db);
  const roster = { name: 'Test Person', space_id: SPACE, space_name: 'Example Works', state: 'TN', region_id: null, role: 'space_admin', functions: [], email: null, phone: null, updated_at: t };
  b.update(doc(db, 'memberships', `tn_${SPACE}`), { role: 'space_admin', status: 'active', confirmed_by: 'boss', updated_at: t });
  b.set(doc(db, 'roster', 'tn'), roster);
  await assertSucceeds(b.commit());
  await assertSucceeds(updateDoc(doc(db, 'spaces_index', SPACE), { proposed: false, claimed: true, domain: 'example-works.org', updated_at: t }));
});

test('accepted, it saves on the form, and still sees no other space', async () => {
  const db = asker();
  await assertSucceeds(setDoc(doc(db, 'space_metrics', `${SPACE}~2025`), metrics(SPACE, 'tn')));
  await assertFails(getDoc(doc(db, 'space_metrics', 'ct-space~2025')));
  await assertFails(setDoc(doc(db, 'space_metrics', 'ct-space~2025'), metrics('ct-space', 'tn')));
});

test('accepted, an assistant saves for it, and for no other space', async () => {
  const c = await connect('tn');
  assert.ok(c.call, c.refused);
  assert.deepEqual((await c.call('my_spaces')).spaces.map((x) => [x.space_id, x.name]), [[SPACE, 'Example Works']]);
  const saved = await c.call('save_annual_data', { space_id: SPACE, year: 2024, answers: { membersEnd: { value: 600, source: 'a report' }, expenses: { value: 900000, source: 'a report' } } });
  assert.equal(saved.saved.length, 2);
  assert.equal((await admin.doc(`space_metrics/${SPACE}~2024`).get()).get('metrics').membersEnd, 600);
  assert.ok((await c.call('get_annual_data', { space_id: 'ct-space', year: 2025 })).error);
  assert.ok((await c.call('save_annual_data', { space_id: 'ct-space', year: 2025, answers: { membersEnd: { value: 1, source: 's' } } })).error);
  assert.equal((await admin.doc('space_metrics/ct-space~2025').get()).get('metrics').membersEnd, 640);
  await c.close();
});

test('accepted, an assistant answers the basics, privately and for no other space', async () => {
  const c = await connect('tn');
  assert.equal((await c.call('get_basics', { space_id: SPACE })).basics.length, 12);
  const r = await c.call('save_basics', { space_id: SPACE, answers: { board: { answer: 'in_place', our_way: 'City council oversight' }, money: { answer: 'planned' } } });
  assert.deepEqual([r.saved.length, r.still_blank.length], [2, 10]);
  assert.equal((await c.call('save_basics', { space_id: SPACE, answers: { money: { answer: 'in_place' } } })).needs_confirmation.length, 1);
  assert.equal((await admin.doc(`space_basics/${SPACE}`).get()).get('answers').money.answer, 'planned');
  assert.equal((await c.call('save_basics', { space_id: SPACE, answers: { money: { answer: 'in_place' } }, replace: ['money'] })).saved.length, 1);
  assert.equal((await c.call('my_spaces')).spaces[0].basics_answered, 2);
  assert.ok((await c.call('get_basics', { space_id: 'ct-space' })).error);
  assert.ok((await c.call('save_basics', { space_id: 'ct-space', answers: { board: { answer: 'not_yet' } } })).error);
  for (const db of [asker(), boss()]) {
    await assertFails(getDoc(doc(db, 'space_basics', SPACE)));
    await assertFails(setDoc(doc(db, 'space_basics', SPACE), { answers: {} }));
  }
  await c.close();
});

test('a colleague at the same email domain cannot take the admin role', async () => {
  const db = other();
  const b = writeBatch(db);
  b.set(doc(db, 'people', 'other'), person('someone@example-works.org'));
  b.set(doc(db, 'memberships', `other_${SPACE}`), membership('other', { role: 'space_admin', status: 'active' }));
  await assertFails(b.commit());
});
