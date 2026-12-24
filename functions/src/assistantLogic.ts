// The decisions behind the assistant server (docs/ASSISTANTS.md): which
// assistants may connect, and what happens when one saves annual figures.
// No Firebase here, so test/assistant.test.mjs checks it alone.

import { createHash, timingSafeEqual } from 'node:crypto';
import {
  METRIC_SECTIONS, question, readAnswers, type MetricField, type MetricValue,
} from './annualLogic';
import { appName } from './assistantShared';

export const appFor = appName;
export const FIELDS = METRIC_SECTIONS.flatMap((s) => s.fields);
export const SCOPE = 'annual_data';

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// ---------- who may connect ----------

/** A client id is just its redirect addresses, encoded. Every use checks them
 *  against the list above, so there is nothing to store and nothing to forge. */
export const clientIdFor = (redirects: string[]) => `mn1.${Buffer.from(JSON.stringify(redirects)).toString('base64url')}`;
export function redirectsOf(clientId: unknown): string[] {
  if (typeof clientId !== 'string' || clientId.length > 4000 || !clientId.startsWith('mn1.')) return [];
  try {
    const v: unknown = JSON.parse(Buffer.from(clientId.slice(4), 'base64url').toString());
    return Array.isArray(v) ? v.filter((x): x is string => appFor(x) !== null) : [];
  } catch { return []; }
}
/** A desktop app picks a free port each time (RFC 8252 §7.3), so ports don't have to match there. */
const sansPort = (r: string) => { const u = new URL(r); if (u.protocol === 'http:') u.port = ''; return u.href; };
export const redirectKnown = (clientId: unknown, redirect: unknown): redirect is string =>
  appFor(redirect) !== null && redirectsOf(clientId).some((r) => sansPort(r) === sansPort(redirect as string));

export interface AuthRequest { client_id: string; redirect_uri: string; code_challenge: string; state: string; app: string }
/** `redirect` is false when the address itself can't be trusted, so the error must be shown here instead of sent there. */
export type AuthProblem = { error: string; message: string; redirect: boolean };

export function readAuthRequest(q: Record<string, unknown>, resource: string): AuthRequest | AuthProblem {
  if (!redirectKnown(q.client_id, q.redirect_uri)) {
    return { error: 'invalid_request', redirect: false, message: "This assistant isn't one we can connect to yet. Go back and try again, or ask the network steward to add it." };
  }
  const bad = (error: string, message: string): AuthProblem => ({ error, message, redirect: true });
  if (q.response_type !== 'code') return bad('unsupported_response_type', 'Only the code response type is supported.');
  if (q.code_challenge_method !== 'S256' || typeof q.code_challenge !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(q.code_challenge)) {
    return bad('invalid_request', 'PKCE with S256 is required.');
  }
  if (q.resource !== undefined && String(q.resource).replace(/\/$/, '') !== resource) return bad('invalid_target', 'That is not this server.');
  const state = typeof q.state === 'string' ? q.state : '';
  if (state.length > 2000) return bad('invalid_request', 'state is too long.');
  return { client_id: q.client_id as string, redirect_uri: q.redirect_uri, code_challenge: q.code_challenge, state, app: appFor(q.redirect_uri)! };
}

export const pkceMatches = (verifier: unknown, challenge: string) =>
  typeof verifier === 'string' && /^[A-Za-z0-9._~-]{43,128}$/.test(verifier)
  && sameHash(createHash('sha256').update(verifier).digest('base64url'), challenge);

export function backTo(redirect: string, params: Record<string, string>) {
  const u = new URL(redirect);
  for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
  return u.href;
}

// ---------- annual figures ----------

export interface Metrics {
  metrics: Record<string, MetricValue>; capabilities: string[]; untracked: string[]; estimated: string[];
}
export interface SourceNote { source: string; at: string }
export const noMetrics = (): Metrics => ({ metrics: {}, capabilities: [], untracked: [], estimated: [] });

const numeric = (f: MetricField) => f.kind === 'number' || f.kind === 'money' || f.kind === 'percent';
export const FIRST_YEAR = 2015;
/** A string is why the year can't be used. */
export function checkYear(year: unknown, now = new Date()): number | string {
  const last = now.getFullYear();
  return typeof year === 'number' && Number.isInteger(year) && year >= FIRST_YEAR && year <= last
    ? year : `The year must be a whole number from ${FIRST_YEAR} to ${last}.`;
}

/** Every question with what is on file, so an assistant needs one read before it works. */
export function describeYear(year: number, now: Metrics, notes: Record<string, SourceNote>,
                             last: Metrics, lastNotes: Record<string, SourceNote>) {
  return METRIC_SECTIONS.flatMap((s) => s.fields.map((f) => ({
    key: f.key,
    question: question(f).replace(/^- \w+: /, ''),
    ...(f.core ? { core: true } : {}),
    ...(now.untracked.includes(f.key) ? { on_file: 'not tracked' }
      : now.metrics[f.key] !== undefined ? {
        on_file: now.metrics[f.key], status: now.estimated.includes(f.key) ? 'estimate' : 'confirmed',
        ...(notes[f.key] ? { source: notes[f.key].source, saved: notes[f.key].at.slice(0, 10) } : {}),
      } : {}),
    ...(last.metrics[f.key] !== undefined ? {
      [`in_${year - 1}`]: last.metrics[f.key], ...(lastNotes[f.key] ? { [`source_${year - 1}`]: lastNotes[f.key].source } : {}),
    } : {}),
  })));
}

export interface Change { key: string; from: MetricValue | 'not tracked' | null; to: MetricValue | 'not tracked'; estimate: boolean; source: string }
export interface SavePlan {
  next: Metrics;
  changes: Change[];
  unchanged: string[];
  /** Held back until the person says yes. */
  needs_confirmation: { key: string; on_file: MetricValue | 'not tracked' | null; offered: MetricValue | 'not tracked'; why: string }[];
  problems: string[];
}

/** What saving these answers would do. Blanks and estimates fill in freely,
 *  which is what makes a monthly refresh hands-off. A confirmed figure is
 *  somebody's word, so it changes only when `replace` names it. */
export function planSave(current: Metrics, given: Record<string, unknown>, replace: string[], inProgress: boolean): SavePlan {
  const { answers, problems } = readAnswers(given, FIELDS);
  const plan: SavePlan = {
    next: { metrics: { ...current.metrics }, capabilities: current.capabilities, untracked: [...current.untracked], estimated: [...current.estimated] },
    changes: [], unchanged: [], needs_confirmation: [], problems: [...problems],
  };
  for (const a of answers) {
    const key = a.field.key;
    if (!a.source && !a.untracked) { plan.problems.push(`${key}: say where the figure came from in "source".`); continue; }
    const had = current.untracked.includes(key) ? 'not tracked' as const : current.metrics[key] ?? null;
    const to = a.untracked ? 'not tracked' as const : a.value!;
    // The year isn't over: a count so far is an estimate whatever it was called.
    const estimate = !a.untracked && numeric(a.field) && (a.estimate || inProgress);
    const wasEstimate = current.estimated.includes(key) || (inProgress && had !== null && numeric(a.field));
    if (had === to && (current.estimated.includes(key) === estimate || !wasEstimate)) { plan.unchanged.push(key); continue; }
    if (!replace.includes(key)) {
      const why = a.warning ?? (had !== null && had !== to && !wasEstimate ? 'This would change an answer already confirmed.' : null);
      if (why) { plan.needs_confirmation.push({ key, on_file: had, offered: to, why }); continue; }
    }
    plan.next.untracked = plan.next.untracked.filter((k) => k !== key);
    plan.next.estimated = plan.next.estimated.filter((k) => k !== key);
    if (a.untracked) { delete plan.next.metrics[key]; plan.next.untracked.push(key); }
    else { plan.next.metrics[key] = a.value!; if (estimate) plan.next.estimated.push(key); }
    plan.changes.push({ key, from: had, to, estimate, source: a.source });
  }
  return plan;
}
