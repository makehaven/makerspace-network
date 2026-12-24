// What a comparison may show. Run with: node --experimental-strip-types --test test/compare.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize, round2, place, MIN_PEERS, MEASURES } from '../src/network/compare.ts';

const space = (membersEnd, extra = {}) => ({ membersEnd, membersNew: 100, expenses: membersEnd * 1000, sqftTotal: 20000, staffFT: 4, staffPT: 4, revEarned: 70, ...extra });

test('nothing is shown until enough spaces have answered', () => {
  const four = [500, 600, 700, 800].map((n) => space(n));
  assert.equal(MIN_PEERS, 5);
  assert.deepEqual(summarize(four), {});
  assert.ok(summarize([...four, space(900)]).membersEnd);
});

test('a measure too few answered stays hidden while others show', () => {
  const five = [500, 600, 700, 800, 900].map((n, i) => space(n, i ? {} : { expenses: undefined }));
  const s = summarize(five);
  assert.ok(s.membersEnd);
  assert.equal(s.expenses, undefined);
  assert.equal(s.costPerMember, undefined);
});

test('a summary holds only a count and three rounded figures, never the lowest or highest', () => {
  const s = summarize([511, 623, 734, 845, 4321].map((n) => space(n)));
  assert.deepEqual(Object.keys(s.membersEnd).sort(), ['high', 'low', 'mid', 'n']);
  assert.deepEqual(s.membersEnd, { n: 5, low: 620, mid: 730, high: 850 });
  assert.ok(!JSON.stringify(s).includes('511') && !JSON.stringify(s).includes('4321'));
});

test('rounding, division and position', () => {
  assert.equal(round2(1234567), 1200000);
  assert.equal(round2(0.304), 0.3);
  assert.equal(round2(0), 0);
  const cost = MEASURES.find((m) => m.key === 'costPerMember');
  assert.equal(cost.of({ expenses: 10, membersEnd: 0 }), null);
  assert.equal(cost.of({ expenses: 'none', membersEnd: 5 }), null);
  const p = { n: 5, low: 2, mid: 3, high: 4 };
  assert.deepEqual([1, 2, 4, 5].map((v) => place(v, p)), ['below', 'within', 'within', 'above']);
});
