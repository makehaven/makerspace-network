// An assistant connects and keeps a space's figures, end to end in the
// emulator, with the official MCP client. Run with `npm run test:assistant:e2e`.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');

initializeApp({ projectId: 'makerspace-net' });
const db = getFirestore(), auth = getAuth();
const BASE = 'http://127.0.0.1:5101/makerspace-net/us-central1/assistant';
const CB = 'https://claude.ai/api/mcp/auth_callback';
const YEAR = new Date().getFullYear(), LAST = YEAR - 1;

const post = (path, body, headers = {}) => fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
const form = async (body) => { const r = await fetch(`${BASE}/oauth/token`, { method: 'POST', body: new URLSearchParams(body) }); return { status: r.status, json: await r.json() }; };
async function idToken(uid) {
  const r = await fetch('http://127.0.0.1:9199/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=x', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: await auth.createCustomToken(uid), returnSecureToken: true }) });
  return (await r.json()).idToken;
}
const site = async (uid, body) => { const r = await post('/api/assistant', body, uid ? { Authorization: `Bearer ${await idToken(uid)}` } : {}); return { status: r.status, json: await r.json() }; };

async function ask() {
  const reg = await (await post('/oauth/register', { client_name: 'Totally Claude', redirect_uris: [CB] })).json();
  const verifier = randomBytes(48).toString('base64url');
  const q = { response_type: 'code', client_id: reg.client_id, redirect_uri: CB, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', state: 'st&1', resource: `${BASE}/mcp` };
  const r = await fetch(`${BASE}/oauth/authorize?${new URLSearchParams(q)}`, { redirect: 'manual' });
  assert.equal(r.status, 302);
  const to = new URL(r.headers.get('location'));
  assert.equal(to.origin, 'https://makerspace.network');
  return { client_id: reg.client_id, verifier, page: Object.fromEntries(to.searchParams) };
}
async function connect(uid) {
  const a = await ask();
  const ok = await site(uid, { ...a.page, action: 'approve' });
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  const back = new URL(ok.json.redirect);
  assert.equal(back.origin + back.pathname, CB);
  assert.equal(back.searchParams.get('state'), 'st&1');
  const body = { grant_type: 'authorization_code', code: back.searchParams.get('code'), client_id: a.client_id, redirect_uri: CB, code_verifier: a.verifier };
  return { ...a, body };
}
const tokens = async (uid) => { const c = await connect(uid); return { ...c, ...(await form(c.body)).json }; };
async function use(access, fn) {
  const c = new Client({ name: 'test', version: '1' });
  await c.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${access}` } } }));
  try { return await fn(c, async (name, args = {}) => { const r = await c.callTool({ name, arguments: args }); return r.isError ? { error: r.content[0].text } : JSON.parse(r.content[0].text); }); } finally { await c.close(); }
}

before(async () => {
  const member = (uid, space, role, status = 'active') => db.doc(`memberships/${uid}_${space}`).set({ person_id: uid, space_id: space, role, status });
  await Promise.all(['jo', 'al', 'contact', 'pat'].map((uid) => auth.createUser({ uid, email: `${uid}@example.org`, emailVerified: true })));
  await db.doc('spaces_index/makehaven').set({ name: 'MakeHaven', region_id: 'us-ct' });
  await db.doc('spaces_index/other').set({ name: 'Other Space', region_id: 'us-ct' });
  await db.doc('spaces_index/decd').set({ name: 'DECD', kind: 'partner' });
  await Promise.all([member('jo', 'makehaven', 'space_admin'), member('jo', 'other', 'space_admin', 'pending'), member('al', 'other', 'space_editor'), member('contact', 'makehaven', 'space_contact'), member('pat', 'decd', 'space_admin')]);
});

test('an unknown caller is told where to sign in, and discovery answers', async () => {
  const r = await post('/mcp', {});
  assert.equal(r.status, 401);
  assert.match(r.headers.get('www-authenticate'), /resource_metadata=".*oauth-protected-resource\/mcp"/);
  assert.equal((await (await fetch(`${BASE}/.well-known/oauth-protected-resource/mcp`)).json()).resource, `${BASE}/mcp`);
  assert.deepEqual((await (await fetch(`${BASE}/.well-known/oauth-authorization-server`)).json()).code_challenge_methods_supported, ['S256']);
  assert.equal((await post('/oauth/register', { redirect_uris: ['https://evil.example/cb'] })).status, 400);
});

test('only an admin or editor of a makerspace can allow one, and must be signed in', async () => {
  const { page } = await ask();
  assert.equal((await site(null, { ...page, action: 'approve' })).status, 401);
  for (const uid of ['contact', 'pat']) assert.equal((await site(uid, { ...page, action: 'approve' })).status, 403, uid);
  assert.equal((await site('jo', { ...page, redirect_uri: 'https://evil.example/cb', action: 'approve' })).status, 400);
});

test('a code works once, for the assistant that asked', async () => {
  const wrong = await connect('jo');
  assert.equal((await form({ ...wrong.body, code_verifier: 'x'.repeat(43) })).json.error, 'invalid_grant');
  assert.equal((await form(wrong.body)).json.error, 'invalid_grant', 'spent by the failed try');
  const c = await connect('jo');
  const r = await form(c.body);
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal((await form(c.body)).status, 400);
  const raw = JSON.stringify((await db.collection('assistant_grants').get()).docs.map((d) => d.data()));
  assert.ok(!raw.includes(r.json.access_token.split('.')[1]) && !raw.includes(r.json.refresh_token.split('.')[1]), 'stored hashed');
});

test('refreshing rotates the token', async () => {
  const t = await tokens('jo');
  const refresh = (refresh_token) => form({ grant_type: 'refresh_token', refresh_token, client_id: t.client_id });
  const two = await refresh(t.refresh_token);
  assert.equal(two.status, 200);
  assert.equal((await refresh(t.refresh_token)).status, 200, 'a lost reply may be asked for again');
  const id = t.refresh_token.split('.')[0], ref = db.doc(`assistant_grants/${id}`);
  const prev = (await ref.get()).get('refresh_prev');
  await ref.update({ refresh_prev: { ...prev, until: 0 } });
  assert.equal((await refresh(two.json.refresh_token)).status, 400, 'an old one later is refused');
  assert.ok(!(await ref.get()).exists, 'and ends the connection');
});

test('figures are read, saved with their sources, and readable by the form', async () => {
  const t = await tokens('jo');
  await use(t.access_token, async (c, call) => {
    assert.deepEqual((await c.listTools()).tools.map((x) => x.name), ['my_spaces', 'get_annual_data', 'save_annual_data', 'get_basics', 'save_basics']);
    assert.equal((await c.listPrompts()).prompts.length, 2);
    assert.match((await c.getPrompt({ name: 'update_annual_data', arguments: {} })).messages[0].content.text, new RegExp(`${LAST}, then ${YEAR}`));
    assert.match(c.getInstructions(), /Never guess/);
    assert.deepEqual((await call('my_spaces')).spaces.map((s) => s.space_id), ['makehaven'], 'a pending role does not count');

    const s = await call('save_annual_data', { space_id: 'makehaven', year: LAST, makes: ['wood'], answers: {
      membersEnd: { value: 795, source: 'Website snapshot' }, expenses: { value: 633728, estimate: true, source: 'Xero' }, volunteerHours: { untracked: true }, bogus: { value: 1, source: 'x' } } });
    assert.deepEqual(s.saved.map((x) => x.key).sort(), ['expenses', 'membersEnd', 'volunteerHours']);
    assert.equal(s.not_saved.length, 1);
    const d = (await db.doc(`space_metrics/makehaven~${LAST}`).get()).data();
    assert.deepEqual(Object.keys(d).sort(), ['capabilities', 'estimated', 'metrics', 'space_id', 'untracked', 'updated_at', 'updated_by', 'year'], 'the shape the rules and the form expect');
    assert.deepEqual([d.metrics, d.estimated, d.untracked, d.capabilities, d.updated_by], [{ membersEnd: 795, expenses: 633728 }, ['expenses'], ['volunteerHours'], ['wood'], 'jo']);

    const again = await call('save_annual_data', { space_id: 'makehaven', year: LAST, answers: { membersEnd: { value: 735, source: 'Paying only' }, expenses: { value: 640000, source: 'Xero, final' } } });
    assert.deepEqual(again.saved.map((x) => x.key), ['expenses']);
    assert.deepEqual(again.needs_confirmation.map((x) => [x.key, x.on_file, x.offered]), [['membersEnd', 795, 735]]);
    const read = await call('get_annual_data', { space_id: 'makehaven', year: YEAR });
    const m = read.questions.find((x) => x.key === 'membersEnd');
    assert.equal(m[`in_${LAST}`], 795);
    assert.equal(m[`source_${LAST}`], 'Website snapshot');
    assert.equal((await db.collection('assistant_changes').get()).size, 2, 'what was there before is kept');
  });
});

test("nobody reaches another space's figures, and losing the role ends access at once", async () => {
  const al = await tokens('al');
  await use(al.access_token, async (_c, call) => {
    assert.match((await call('get_annual_data', { space_id: 'makehaven', year: LAST })).error, /isn't an admin or editor/);
    assert.match((await call('save_annual_data', { space_id: 'makehaven', year: LAST, answers: { membersEnd: { value: 1, source: 'x' } } })).error, /isn't an admin or editor/);
    assert.match((await call('get_annual_data', { space_id: 'other', year: 1999 })).error, /2015/);
    await db.doc('memberships/al_other').update({ status: 'removed' });
    assert.match((await call('get_annual_data', { space_id: 'other', year: LAST })).error, /isn't an admin or editor/);
  });
  assert.equal((await db.doc(`space_metrics/makehaven~${LAST}`).get()).get('metrics.membersEnd'), 795);
});

test('disconnecting stops the assistant immediately, and only its owner can', async () => {
  const t = await tokens('jo');
  const id = t.access_token.split('.')[0];
  await site('al', { action: 'disconnect', id });
  await use(t.access_token, (_c, call) => call('my_spaces'));
  assert.ok((await site('jo', { action: 'list' })).json.connections.some((c) => c.id === id && c.app === 'Claude'));
  await site('jo', { action: 'disconnect', id });
  assert.equal((await post('/mcp', {}, { Authorization: `Bearer ${t.access_token}` })).status, 401);
  assert.equal((await form({ grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id: t.client_id })).status, 400);
});
