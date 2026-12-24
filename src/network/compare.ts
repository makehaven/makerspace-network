// Comparing one space with others like it. Pure arithmetic, no Firebase, so the
// public example and the tests use exactly what a signed-in space sees.
//
// The rule that matters: nobody can read another space's figure off this. A
// measure shows only when at least MIN_PEERS spaces answered it, and then only
// a middle value and the range of the middle half, both rounded. There is no
// lowest, highest, total or list of spaces here, because each of those is one
// space's own figure, or gives it away to anyone who knows the rest.

import type { MetricKind, MetricValue } from './annualQuestions';

export type Metrics = Record<string, MetricValue>;
export const MIN_PEERS = 5;
/** What anyone outside a space and its stewards can learn from its answers. One
 *  wording for every page that says so; it must match summarize() below. */
export const PRIVACY_LINE = `Everyone else sees only the group's middle figures, rounded, and only when at least ${MIN_PEERS} spaces have answered. Your name never appears beside a figure unless your space agrees to it first.`;

export interface Measure {
  key: string; label: string; kind: MetricKind; group: 'How it runs' | 'Size';
  /** What it is, in words. Every measure comes from the core questions. */
  about: string;
  of: (m: Metrics) => number | null;
}

const num = (v: MetricValue | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const ratio = (a: number | null, b: number | null, scale = 1) => (a === null || b === null || b <= 0 ? null : (a / b) * scale);
/** Two part-time employees count as one full-time. */
const fte = (m: Metrics) => { const f = num(m.staffFT), p = num(m.staffPT); return f === null || p === null ? null : f + p / 2; };

// Ratios first: they compare a 400-member space with a 1,200-member one. Counts
// on their own mostly say who is bigger.
export const MEASURES: Measure[] = [
  { key: 'costPerMember', label: 'Yearly cost per member', kind: 'money', group: 'How it runs', about: 'Operating expenses divided by paying members.',
    of: (m) => ratio(num(m.expenses), num(m.membersEnd)) },
  { key: 'membersPerStaff', label: 'Members per employee', kind: 'number', group: 'How it runs', about: 'Paying members divided by employees, two part-time counting as one full-time.',
    of: (m) => ratio(num(m.membersEnd), fte(m)) },
  { key: 'sqftPerMember', label: 'Square feet per member', kind: 'number', group: 'How it runs', about: 'Total square feet divided by paying members.',
    of: (m) => ratio(num(m.sqftTotal), num(m.membersEnd)) },
  { key: 'newShare', label: 'New members, compared with year-end members', kind: 'percent', group: 'How it runs', about: 'Members who joined during the year, as a percentage of paying members on December 31.',
    of: (m) => ratio(num(m.membersNew), num(m.membersEnd), 100) },
  { key: 'revEarned', label: 'Earned share of income', kind: 'percent', group: 'How it runs', about: 'Memberships, classes, services and sales, as a share of all income.',
    of: (m) => num(m.revEarned) },
  { key: 'membersEnd', label: 'Paying members', kind: 'number', group: 'Size', about: 'On December 31.', of: (m) => num(m.membersEnd) },
  { key: 'expenses', label: 'Operating expenses', kind: 'money', group: 'Size', about: 'For the whole year.', of: (m) => num(m.expenses) },
  { key: 'sqftTotal', label: 'Square feet', kind: 'number', group: 'Size', about: 'All indoor space.', of: (m) => num(m.sqftTotal) },
  { key: 'staff', label: 'Employees', kind: 'number', group: 'Size', about: 'Full-time, with two part-time counting as one.', of: fte },
];

/** Two significant figures: enough to compare with, too coarse to recognise a space by. */
export function round2(n: number): number {
  if (n === 0) return 0;
  const p = 10 ** (Math.floor(Math.log10(Math.abs(n))) - 1);
  // The second rounding only clears floating-point dust such as 0.30000000000000004.
  return Number((Math.round(n / p) * p).toPrecision(6));
}

function quantile(sorted: number[], q: number): number {
  const i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

export interface Peer { n: number; low: number; mid: number; high: number }
/** Measure key → what may be shown. A measure with too few answers is not in it at all. */
export type PeerSummary = Record<string, Peer>;

export function summarize(spaces: Metrics[]): PeerSummary {
  const out: PeerSummary = {};
  for (const x of MEASURES) {
    const v = spaces.map(x.of).filter((n): n is number => n !== null).sort((a, b) => a - b);
    if (v.length < MIN_PEERS) continue;
    out[x.key] = { n: v.length, low: round2(quantile(v, 0.25)), mid: round2(quantile(v, 0.5)), high: round2(quantile(v, 0.75)) };
  }
  return out;
}

/** Where a figure sits, without judging it: more is not always better. */
export const place = (v: number, p: Peer): 'below' | 'within' | 'above' => (v < p.low ? 'below' : v > p.high ? 'above' : 'within');

export const showMeasure = (x: Pick<Measure, 'kind'>, n: number): string => {
  const r = Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 10) / 10;
  return x.kind === 'money' ? `$${Math.round(n).toLocaleString('en-US')}` : x.kind === 'percent' ? `${Math.round(n)}%` : r.toLocaleString('en-US');
};
