// The assistant server's decisions. Run with `npm run test:assistant`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const L = createRequire(import.meta.url)('../functions/lib/assistantLogic.js');

const CLAUDE = 'https://claude.ai/api/mcp/auth_callback';
const RES = 'https://makerspace.network/mcp';
const cur = (o = {}) => ({ metrics: {}, capabilities: [], untracked: [], estimated: [], ...o });
const plan = (current, given, replace = [], now = false) => L.planSave(cur(current), given, replace, now);

test('only known assistants and apps on this computer can receive a sign-in', () => {
  assert.equal(L.appFor(CLAUDE), 'Claude');
  assert.equal(L.appFor('http://localhost:51234/callback'), 'An app on this computer');
  for (const bad of ['https://evil.example/cb', 'https://claude.ai.evil.example/api/mcp/auth_callback', 'https://claude.ai/other', 'http://claude.ai/api/mcp/auth_callback',
    'https://claude.ai@evil.example/api/mcp/auth_callback', 'https://localhost.evil.example/', 'http://localhost.evil.example/', 'javascript:alert(1)', null]) assert.equal(L.appFor(bad), null, String(bad));
});

test('a client id cannot smuggle in another address', () => {
  const id = L.clientIdFor([CLAUDE]);
  assert.ok(L.redirectKnown(id, CLAUDE));
  assert.ok(!L.redirectKnown(id, 'https://claude.com/api/mcp/auth_callback'), 'known, but not registered');
  assert.ok(!L.redirectKnown(L.clientIdFor(['https://evil.example/cb']), 'https://evil.example/cb'));
  assert.ok(!L.redirectKnown('mn1.garbage', CLAUDE));
  const local = L.clientIdFor(['http://localhost:1000/callback']);
  assert.ok(L.redirectKnown(local, 'http://localhost:2000/callback'));
  assert.ok(!L.redirectKnown(local, 'http://localhost:2000/other'));
});

test('a sign-in request needs PKCE, and names this server', () => {
  const ok = { client_id: L.clientIdFor([CLAUDE]), redirect_uri: CLAUDE, response_type: 'code', code_challenge: 'a'.repeat(43), code_challenge_method: 'S256', state: 's', resource: RES };
  assert.equal(L.readAuthRequest(ok, RES).app, 'Claude');
  assert.equal(L.readAuthRequest({ ...ok, code_challenge_method: 'plain' }, RES).error, 'invalid_request');
  assert.equal(L.readAuthRequest({ ...ok, resource: 'https://other.example/mcp' }, RES).error, 'invalid_target');
  assert.equal(L.readAuthRequest({ ...ok, redirect_uri: 'https://evil.example' }, RES).redirect, false);
});

test('blanks and estimates save; confirmed answers wait for a yes', () => {
  const now = { metrics: { membersEnd: 795, expenses: 600000, access247: true }, estimated: ['expenses'], untracked: ['incidents'] };
  const given = {
    membersEnd: { value: 735, source: 'Snapshot' }, expenses: { value: 633728, source: 'Xero 2025' },
    access247: { value: true, source: 'Listing' }, membersNew: { value: 484, source: 'Website' }, incidents: { value: 7, source: 'Form' },
  };
  const p = plan(now, given);
  assert.deepEqual(p.changes.map((c) => c.key), ['expenses', 'membersNew'].sort((a, b) => p.changes.findIndex((c) => c.key === a) - p.changes.findIndex((c) => c.key === b)));
  assert.deepEqual(p.unchanged, ['access247']);
  assert.deepEqual(p.needs_confirmation.map((c) => c.key).sort(), ['incidents', 'membersEnd']);
  assert.equal(p.next.metrics.membersEnd, 795);
  assert.deepEqual(p.next.estimated, []);
  const yes = plan(now, given, ['membersEnd', 'incidents']);
  assert.equal(yes.next.metrics.membersEnd, 735);
  assert.deepEqual(yes.next.untracked, []);
});

test('a year in progress refreshes freely, and its numbers stay estimates', () => {
  const p = plan({ metrics: { membersEnd: 790, structure: 'For-profit' } }, { membersEnd: { value: 799, source: 'Dec 1' }, structure: { value: 'Institution-based', source: 'x' } }, [], true);
  assert.equal(p.next.metrics.membersEnd, 799);
  assert.deepEqual(p.next.estimated, ['membersEnd']);
  assert.deepEqual(p.needs_confirmation.map((c) => c.key), ['structure'], 'legal structure is not a running total');
});

test('no source, no save; a doubtful percent and a wrong key are reported', () => {
  const p = plan({}, { membersEnd: { value: 5 }, revEarned: { value: 0.85, source: 'P&L' }, member_names: { value: 'x', source: 'y' }, volunteerHours: { untracked: true } });
  assert.deepEqual(p.changes.map((c) => [c.key, c.to]), [['volunteerHours', 'not tracked']]);
  assert.deepEqual(p.needs_confirmation.map((c) => c.key), ['revEarned']);
  assert.equal(p.problems.length, 2);
});

test('years run from 2015 to this one', () => {
  const now = new Date('2026-12-23T12:00:00Z');
  assert.equal(L.checkYear(2026, now), 2026);
  for (const y of [2014, 2027, '2025', 2025.5]) assert.equal(typeof L.checkYear(y, now), 'string');
});
