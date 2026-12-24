// The 12 basics and the accept emails, without Firebase. Run: npm run test:basics
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { BASICS, planBasics } = require('../functions/lib/basics.js');
const { whatHappened, waitingText, acceptedText } = require('../functions/lib/spaceNoticeText.js');
const on = { board: { answer: 'planned', our_way: 'Quarterly', via: 'form', at: 't' } };

test('twelve basics, each with its own key', () => {
  assert.equal(BASICS.length, 12); assert.equal(new Set(BASICS.map((b) => b.key)).size, 12);
});
test('a blank saves; an answer on file needs a yes; the same again changes nothing', () => {
  const p = planBasics(on, { money: { answer: 'in_place' }, board: { answer: 'in_place' } }, []);
  assert.deepEqual(p.changes.map((c) => c.key), ['money']);
  assert.deepEqual(p.needs_confirmation[0], { key: 'board', on_file: { answer: 'planned', our_way: 'Quarterly' }, offered: { answer: 'in_place', our_way: 'Quarterly' } });
  assert.equal(planBasics(on, { board: { answer: 'in_place' } }, ['board']).changes[0].to.our_way, 'Quarterly');
  assert.deepEqual(planBasics(on, { board: { answer: 'planned' } }, []).unchanged, ['board']);
});
test('bad input is refused, and only the form can clear', () => {
  const p = planBasics({}, { nope: { answer: 'in_place' }, __proto__x: 1, money: { answer: 'yes' }, board: { answer: 'in_place', our_way: 'x'.repeat(301) }, repairs: null }, []);
  assert.equal(p.changes.length, 0); assert.equal(p.problems.length, 5);
  assert.equal(planBasics(on, { board: null }, [], true).changes[0].to, null);
  assert.equal(planBasics(on, { board: null }, []).changes.length, 0);
});
test('emails go out when a makerspace is added and when it is accepted, and not otherwise', () => {
  const s = { name: 'Example\r\nWorks', kind: 'makerspace', proposed: true, proposed_by: 'u', claimed: false, state: 'TN' };
  const done = { ...s, proposed: false, claimed: true };
  assert.equal(whatHappened(undefined, s), 'waiting'); assert.equal(whatHappened(s, done), 'accepted');
  for (const [a, b] of [[s, s], [done, done], [undefined, done], [s, undefined], [undefined, { ...s, kind: 'partner' }]]) assert.equal(whatHappened(a, b), null);
  const w = waitingText(s, { name: 'Terry', email: 't@example.org', verified: false });
  assert.equal(w.Subject, 'Example Works is waiting to be accepted'); assert.match(w.TextBody, /address not confirmed/); assert.match(w.TextBody, /tab=spaces/);
  assert.match(acceptedText(s, 'proposed-x-tn').TextBody, /space=proposed-x-tn&tab=standards/);
});
