// Reading an assistant's reply into the annual data form.
// Run: node --test test/annual-import.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPrompt, METRIC_SECTIONS, parseReply } from '../functions/src/annualLogic.ts';
import { ALL_FIELDS } from '../src/network/annualQuestions.ts';

const F = [
  { key: 'structure', label: 'Legal structure', kind: 'choice', choices: ['For-profit', 'Institution-based'], core: true },
  { key: 'membersEnd', label: 'Members', kind: 'number', core: true },
  { key: 'expenses', label: 'Expenses', kind: 'money' },
  { key: 'surplus', label: 'Surplus', kind: 'money', signed: true },
  { key: 'revEarned', label: 'Earned', kind: 'percent' },
  { key: 'access247', label: '24/7', kind: 'yesno' },
];
const read = (answers, year = 2025) => parseReply(JSON.stringify({ year, answers }), F, 2025);
const value = (r, k) => r.answers.find((a) => a.field.key === k)?.value;

test('the prompt asks every question for the right year, core ones first', () => {
  const p = buildPrompt([{ title: 'All', fields: F }], 2025);
  for (const f of F) assert.ok(p.includes(`- ${f.key}: `));
  assert.ok(p.indexOf('- membersEnd: ') < p.indexOf('- expenses: '));
  assert.ok(p.includes('"year": 2025'));
  assert.ok(!p.includes('to date'));
  assert.ok(buildPrompt([{ title: 'All', fields: F }], 2026, true).includes('January 1, 2026 to date'));
});

test('finds the answers inside chat, taking the last code block', () => {
  const block = (n) => '```json\n' + JSON.stringify({ year: 2025, answers: { membersEnd: { value: n } } }) + '\n```';
  assert.equal(value(parseReply(`Draft {x}:\n${block(1)}\nCorrected:\n${block(2)}\nAnything else?`, F, 2025), 'membersEnd'), 2);
});

test('reads formatted figures, deficits, false and zero', () => {
  const r = read({ access247: { value: false }, expenses: { value: '$1,200,000', estimate: true, source: 'P&L' }, surplus: -4200, membersEnd: 0, structure: 'for-profit' });
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.answers.map((a) => [a.field.key, a.value]),
    [['structure', 'For-profit'], ['membersEnd', 0], ['expenses', 1200000], ['surplus', -4200], ['access247', false]]);
  assert.equal(r.answers[2].estimate, true);
});

test('leaves out what cannot be right and says so', () => {
  const r = read({ membersEnd: -3, revEarned: 140, expenses: 'about 5k', structure: 'Co-op', made_up: 1 });
  assert.equal(r.answers.length, 0);
  assert.equal(r.problems.length, 5);
});

test('untracked is an answer, blank is not, and a fraction is questioned', () => {
  const r = read({ membersEnd: { untracked: true }, expenses: { value: null }, revEarned: 0.72 });
  assert.deepEqual(r.answers.map((a) => a.field.key), ['membersEnd', 'revEarned']);
  assert.equal(r.answers[0].untracked, true);
  assert.match(r.answers[1].warning, /72%/);
});

test('refuses another year, a missing year and a reply with no answers', () => {
  assert.match(read({ membersEnd: 5 }, 2024), /2024/);
  assert.match(parseReply('{"answers":{"membersEnd":5}}', F, 2025), /which year/);
  assert.equal(typeof parseReply('Sorry, I need more information.', F, 2025), 'string');
});

test('the form asks what the public page says it asks', () => {
  const asked = Object.fromEntries(METRIC_SECTIONS.flatMap((s) => s.fields).map((f) => [f.key, f]));
  for (const p of ALL_FIELDS) {
    const f = asked[p.key];
    if (!f) continue; // on the page but not asked yet
    assert.ok(f.label.startsWith(p.label), p.key);
    assert.ok(f.hint?.startsWith(p.define), p.key);
    assert.equal(!!f.core, !!p.core, p.key);
  }
});
