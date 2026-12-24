// The 12 basics: the first round of the Standards of Excellence, version 2
// draft. The wording is still out for feedback, so it all lives here, and the
// site, the form and the assistant read it from this one list.
//
// To reword one, change its text and bump BASICS_ROUND. Keep the key: answers
// are filed under it. Version 1 (data/standards/framework.v1.json) is separate
// and is not changed by any of this.
//
// No Firebase or Node imports, so the site can use it and tests can check it.

export const BASICS_ROUND = '2026-12-draft-1';

export interface Basic { key: string; title: string; text: string; example: string }
export const BASICS: Basic[] = [
  { key: 'board', title: 'Board', text: "an independent board meets regularly, keeps approved minutes, and collects directors' conflicts of interest every year.",
    example: 'Quarterly meetings, and a short form each director signs yearly' },
  { key: 'filings', title: 'Legal filings', text: 'your legal status, registrations and filings are current, and a process keeps them that way.',
    example: "A calendar of due dates with one person's name on it" },
  { key: 'insurance', title: 'Insurance', text: 'once a year, you compare your coverage with what you really do.',
    example: 'A yearly call with your broker about new programs, tools and space' },
  { key: 'money', title: 'Money', text: 'for anything significant, no one person controls a payment from start to finish.',
    example: 'One person pays the bills, and another checks the bank statement' },
  { key: 'emergency_info', title: 'Emergency information', text: 'safety rules, emergency steps and who to contact are written down, checked on a schedule, and easy to find.',
    example: 'A sign by the door, and a chat channel that staff watch' },
  { key: 'safety_equipment', title: 'Safety equipment', text: 'exits, fire protection, first aid and emergency shutoffs are checked as often as they need, and problems get fixed.',
    example: 'A dated tag on each item' },
  { key: 'injuries', title: 'Injuries and near misses', text: 'people report them, and the follow-up matches how serious they are.',
    example: 'A short form, and a committee that reviews the reports' },
  { key: 'tool_risk', title: 'Tool risk levels', text: 'each tool has a level that sets its training, supervision and access.',
    example: 'Green, yellow and red tags' },
  { key: 'tool_training', title: 'Tool training', text: 'training matches the level. Anything that can badly hurt someone needs a hands-on check before a person uses it alone.',
    example: "A quiz for a sewing machine, and a trainer's sign-off for a table saw" },
  { key: 'repairs', title: 'Repairs', text: 'who may do a repair depends on the risk of that repair, and unsafe tools stay out of use until fixed.',
    example: 'Anyone can swap a knob, but only a qualified person touches the wiring' },
  { key: 'before_start', title: 'Before people start', text: "what they sign and learn matches what they'll do. Nobody gets in unsupervised without a waiver and an orientation.",
    example: 'A guest stays with a host, and a member with a key gets the full orientation' },
  { key: 'fair_access', title: 'Fair access', text: 'a nondiscrimination and accessibility policy covers everyone. Staff and instructors are trained when they start, with a regular refresher.',
    example: 'A policy in the member agreement, and a yearly read-through' },
];

export const BASIC_CHOICES = [
  { id: 'in_place', label: 'In place', means: "it's true today, and something keeps it that way" },
  { id: 'in_progress', label: 'In progress', means: 'part of it is true' },
  { id: 'planned', label: 'Planned', means: "you've decided to do it, but haven't started" },
  { id: 'not_yet', label: 'Not yet', means: 'nothing so far' },
] as const;
export type BasicChoice = typeof BASIC_CHOICES[number]['id'];
export const BASICS_NOTE = "The examples only show what can count. Paper, software or a person whose job it is are all fine, and so is your own way. If you're part of a library, school or city, what they do for you counts too. There's no grade.";
export const OUR_WAY_MAX = 300;

export interface BasicAnswer { answer: BasicChoice; our_way: string; via: string; at: string }
export type BasicAnswers = Record<string, BasicAnswer>;
export interface BasicChange { key: string; from: BasicAnswer | null; to: Pick<BasicAnswer, 'answer' | 'our_way'> | null }
export interface BasicsPlan {
  changes: BasicChange[]; unchanged: string[]; problems: string[];
  needs_confirmation: { key: string; on_file: Pick<BasicAnswer, 'answer' | 'our_way'>; offered: Pick<BasicAnswer, 'answer' | 'our_way'> }[];
}

/** What saving these would do. A blank fills in; an answer already on file is
 *  somebody's word, so it changes only when `replace` names it. `null` clears
 *  one, and only the form may do that. */
export function planBasics(current: BasicAnswers, given: Record<string, unknown>, replace: string[], mayClear = false): BasicsPlan {
  const p: BasicsPlan = { changes: [], unchanged: [], problems: [], needs_confirmation: [] };
  for (const [key, raw] of Object.entries(given)) {
    if (!BASICS.some((b) => b.key === key)) { p.problems.push(`${key.slice(0, 40)}: not one of the basics.`); continue; }
    const had = Object.hasOwn(current, key) ? current[key] : null;
    if (raw === null && mayClear) { if (had) p.changes.push({ key, from: had, to: null }); continue; }
    const v = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
    const choice = BASIC_CHOICES.find((c) => c.id === v.answer)?.id;
    if (!choice) { p.problems.push(`${key}: answer must be one of ${BASIC_CHOICES.map((c) => c.id).join(', ')}.`); continue; }
    if (v.our_way !== undefined && typeof v.our_way !== 'string') { p.problems.push(`${key}: our_way must be text.`); continue; }
    // Left out, the line already on file stays.
    const our_way = v.our_way === undefined ? had?.our_way ?? '' : (v.our_way as string).replace(/\s+/g, ' ').trim();
    if (our_way.length > OUR_WAY_MAX) { p.problems.push(`${key}: keep our_way to one line, ${OUR_WAY_MAX} characters at most.`); continue; }
    const to = { answer: choice, our_way };
    if (had && had.answer === to.answer && had.our_way === to.our_way) { p.unchanged.push(key); continue; }
    if (had && !replace.includes(key)) { p.needs_confirmation.push({ key, on_file: { answer: had.answer, our_way: had.our_way }, offered: to }); continue; }
    p.changes.push({ key, from: had, to });
  }
  return p;
}
