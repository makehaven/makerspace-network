// The network's annual questions, and how an answer to one is read. Shared by
// the form (src/network/pages/AnnualData.tsx), the paste-in import
// (AnnualImport.tsx) and the assistant server (assistant.ts), so all three ask
// the same thing and accept the same answers. No imports, so src/ and plain
// node can load it.

export type MetricKind = 'number' | 'percent' | 'money' | 'yesno' | 'text' | 'choice';
/** `core` marks the questions asked first, under "Start here" (the count may change): the figures that say most about a space
 *  and that nearly every space can answer without digging. */
export interface MetricField { key: string; label: string; kind: MetricKind; hint?: string; choices?: string[]; core?: boolean;
  /** May be below zero: a deficit. Every other figure is a count, an amount or a share. */
  signed?: boolean }
export interface MetricSection { title: string; fields: MetricField[] }

export const METRIC_SECTIONS: MetricSection[] = [
  { title: 'Structure and access', fields: [
    { key: 'structure', label: 'Legal structure', kind: 'choice',
      choices: ['501(c)(3) nonprofit', 'For-profit', 'Institution-based', 'Grassroots / unincorporated'], core: true },
    { key: 'weeklyHours', label: 'Average weekly open hours', kind: 'number', core: true },
    { key: 'access247', label: '24/7 access for trusted members?', kind: 'yesno' },
    { key: 'acBuilding', label: 'Electronic access control — building', kind: 'yesno', hint: 'card / fob / PIN entry system' },
    { key: 'acTools', label: 'Electronic access control — tools', kind: 'yesno', hint: 'per-tool interlocks or badge readers' },
    { key: 'affilFabLab', label: 'Fab Lab Network member', kind: 'yesno', hint: 'listed on fablabs.io' },
    { key: 'affilNOM', label: 'Nation of Makers member', kind: 'yesno' },
    { key: 'affilOther', label: 'Other network affiliations', kind: 'text' },
  ] },
  { title: 'Staffing and people', fields: [
    // Count each person once, in the first of these that fits.
    { key: 'staffFT', label: 'Employees — full-time', kind: 'number', core: true,
      hint: 'On payroll, 30 or more hours a week.' },
    { key: 'staffPT', label: 'Employees — part-time', kind: 'number', core: true,
      hint: 'On payroll, under 30 hours a week.' },
    { key: 'instructors', label: 'Instructors', kind: 'number', core: true,
      hint: "People paid to teach at least one class this year, however they were paid. Don't count employees already counted above." },
    { key: 'contractors', label: 'Other contractors', kind: 'number',
      hint: 'Paid regularly for other work during the year: shop techs, cleaning, bookkeeping. Not instructors.' },
    { key: 'contractorExpense', label: 'Contractor expense', kind: 'money',
      hint: 'Everything paid to contractors, instructors included.' },
    { key: 'volunteers', label: 'Titled regular volunteers', kind: 'number', core: true },
    { key: 'volunteerHours', label: 'Estimated volunteer hours (annual)', kind: 'number' },
  ] },
  { title: 'Finances', fields: [
    { key: 'expenses', label: 'Total operating expenses', kind: 'money', core: true },
    { key: 'surplus', label: 'Year surplus / deficit', kind: 'money', signed: true, hint: 'A deficit is a negative number, e.g. -4200.' },
    { key: 'revEarned', label: 'Earned income as a share of revenue (memberships, classes, services, rent)', kind: 'percent', core: true },
    { key: 'revContributed', label: 'Contributed income (grants, donations, sponsorships)', kind: 'percent' },
    { key: 'revInstitutional', label: 'Institutional support (university / library / town)', kind: 'percent' },
  ] },
  { title: 'Facility (square feet)', fields: [
    { key: 'sqftTotal', label: 'Total facility, square feet', kind: 'number', core: true },
    { key: 'sqftShops', label: 'Shops / work areas', kind: 'number' },
    { key: 'sqftStorage', label: 'Storage', kind: 'number' },
    { key: 'sqftClass', label: 'Classrooms / event space', kind: 'number' },
    { key: 'sqftOther', label: 'Other', kind: 'number' },
  ] },
  { title: 'Membership and engagement', fields: [
    { key: 'membersEnd', label: 'Active paying members (year end)', kind: 'number', core: true },
    { key: 'membersNew', label: 'New members joined (during year)', kind: 'number', core: true },
    { key: 'membersLost', label: 'Members lost / churned (during year)', kind: 'number' },
    { key: 'eventRegs', label: 'Total event registrations (all types)', kind: 'number' },
    { key: 'publicEvents', label: 'Free / low-cost public events held', kind: 'number',
      hint: 'Open houses, tours, demo nights, repair cafés. Count events, not attendees.' },
    { key: 'coachingSessions', label: 'Individual coaching / skill sessions', kind: 'number' },
  ] },
  { title: 'Impact and reach', fields: [
    { key: 'authIssued', label: 'Tool authorizations issued', kind: 'number', hint: 'Count each authorization, not each person.' },
    { key: 'guestWaivers', label: 'Guest / visitor waivers signed', kind: 'number' },
    { key: 'reducedMembers', label: 'Members on need-based reduced dues', kind: 'number' },
    { key: 'reducedDollars', label: 'Need-based discounts given', kind: 'money', hint: 'Standard price minus what was paid, summed for the year.' },
    { key: 'incidents', label: 'Incident reports recorded', kind: 'number', hint: 'Injuries plus near misses. Zero is only valid if you keep a log.' },
    { key: 'pctBIPOC', label: 'Members identifying as BIPOC — optional', kind: 'percent', hint: 'Only from collected data. Leave blank rather than estimate.' },
    { key: 'pctWomenNB', label: 'Women / non-binary members — optional', kind: 'percent', hint: 'Only from collected data.' },
    { key: 'pctActive90', label: 'Members active in past 90 days — optional', kind: 'percent', hint: 'Needs an access-control or sign-in system.' },
  ] },
];

/** The Standards tool's capability referral map — coarser than the directory's vocabulary. */
export const REFERRAL_CAPABILITIES: [string, string, string][] = [
  ['wood', 'Woodshop', 'saws, sanders, drill press'],
  ['metal', 'Metalshop', 'welding, milling, lathe, sheet metal'],
  ['digifab', 'Digital fabrication', '3D printers, laser cutters, CNC routers'],
  ['electronics', 'Electronics / robotics', 'soldering, oscilloscopes, PCB mill'],
  ['textiles', 'Textiles / soft goods', 'sewing, embroidery, vinyl'],
  ['lab', 'Clean lab / bio / science', 'vent hoods, microscopes, wet lab'],
  ['computer', 'Computer lab / design', 'CAD stations, VR/AR'],
];

export type MetricValue = string | number | boolean;
/** Reporting covers the last full calendar year (due January 31), so 2025 is reported during 2026. */
export const reportingYear = (d = new Date()) => d.getFullYear() - 1;

// ---------- reading answers ----------

export interface ImportedAnswer {
  field: MetricField;
  /** Null when the space does not track it. */
  value: MetricValue | null;
  untracked: boolean;
  estimate: boolean;
  /** Where the assistant says the figure came from. Shown while checking, never saved. */
  source: string;
  /** Usable, but worth a second look. */
  warning: string | null;
}
export interface ImportResult {
  answers: ImportedAnswer[];
  /** Answers left out, and why. */
  problems: string[];
}

const FORMAT: Record<MetricField['kind'], string> = {
  number: 'number', money: 'whole US dollars', percent: 'percent from 0 to 100, so 72 means 72%',
  yesno: 'true or false', text: 'short text', choice: 'one of',
};
export const question = (f: MetricField) =>
  `- ${f.key}: ${f.label}. [${f.kind === 'choice' ? `one of: ${f.choices!.join(' | ')}` : FORMAT[f.kind]}${f.signed ? '; negative for a deficit' : ''}]${f.hint ? ` ${f.hint}` : ''}`;

export function buildPrompt(sections: MetricSection[], year: number, inProgress = false): string {
  const all = sections.flatMap((s) => s.fields);
  return `Help me gather my makerspace's annual figures for calendar year ${year} (${inProgress ? `January 1, ${year} to date. The year isn't over, so mark every running total as an estimate and give its end date in the source` : `January 1 to December 31, ${year}`}).

How to work:
1. Look in the files I attach and any systems I have connected to you. If you have neither, tell me which reports to export, such as a profit and loss statement, a membership summary and a class registration summary.
2. Do the "Start here" questions first. Then ask whether I want to continue with the others.
3. Never guess. If you can't find a figure, ask me. If I give a rough number, mark it as an estimate.
4. Our fiscal year may not match the calendar year. If a report covers other dates, tell me before you use it.
5. If a figure could be counted in more than one way, tell me which way you counted.
6. Use organisation-level totals only. Never put a person's name, email address or individual record in your answer.

Start here:
${all.filter((f) => f.core).map(question).join('\n')}

If we track it:
${all.filter((f) => !f.core).map(question).join('\n')}

When we're done, reply with one JSON code block in exactly this form, so I can paste it into the network's form:

{
  "year": ${year},
  "answers": {
    "membersEnd": { "value": 120, "estimate": false, "source": "Membership report, Dec 31" },
    "volunteerHours": { "untracked": true }
  }
}

The figures above only show the form; don't use them as answers. Use the question names exactly as written. Leave out anything we didn't answer. Use "untracked": true only when I say we don't track it. Keep each source to a few words.`;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The JSON in a reply, with or without the chat around it. */
function findJson(text: string): Record<string, unknown> | null {
  const fenced = [...text.matchAll(/```[a-z]*\s*([\s\S]*?)```/gi)].map((m) => m[1]).reverse();
  for (const t of [text, ...fenced, text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)]) {
    try { const v: unknown = JSON.parse(t); if (isObject(v)) return v; } catch { /* try the next */ }
  }
  return null;
}

function readValue(f: MetricField, raw: unknown): { value: MetricValue; warning: string | null } | string {
  if (f.kind === 'yesno') {
    const t = String(raw).trim().toLowerCase();
    if (t === 'true' || t === 'yes') return { value: true, warning: null };
    if (t === 'false' || t === 'no') return { value: false, warning: null };
    return 'needs yes or no';
  }
  if (f.kind === 'choice') {
    const hit = f.choices!.find((c) => c.toLowerCase() === String(raw).trim().toLowerCase());
    return hit ? { value: hit, warning: null } : `needs one of: ${f.choices!.join(', ')}`;
  }
  if (f.kind === 'text') {
    const t = typeof raw === 'string' ? raw.trim() : '';
    return !t ? 'needs text' : t.length > 300 ? 'is longer than 300 characters' : { value: t, warning: null };
  }
  const t = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw.replace(/[$,%\s]/g, '') : '';
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return 'needs a number';
  const n = Number(t);
  if (n < 0 && !f.signed) return 'can’t be below zero';
  if (f.kind === 'percent' && n > 100) return 'can’t be more than 100%';
  return { value: n, warning: f.kind === 'percent' && n > 0 && n <= 1 ? `This says ${n}%. Did it mean ${Math.round(n * 1000) / 10}%?` : null };
}

/** Read a pasted reply. A string is the reason none of it can be used. */
export function parseReply(text: string, fields: MetricField[], year: number): ImportResult | string {
  const reply = findJson(text);
  if (!reply || !isObject(reply.answers)) {
    return "We couldn't find the answers in that. Paste the whole reply, including the part that starts with {. If there isn't one, ask your assistant for “the JSON code block”.";
  }
  if (Number(reply.year) !== year) {
    return reply.year === undefined
      ? `The reply doesn't say which year it covers. Ask your assistant to include "year": ${year} if these are ${year} figures.`
      : `These figures are for ${String(reply.year)}, but you're filling in ${year}. Change the reporting year above, or copy the prompt again.`;
  }
  const { answers, problems } = readAnswers(reply.answers, fields);
  if (!answers.length && !problems.length) return 'That reply has no answers in it yet.';
  return { answers, problems };
}

/** Each answer checked against its question. */
export function readAnswers(given: Record<string, unknown>, fields: MetricField[]): ImportResult {
  const answers: ImportedAnswer[] = [];
  const problems: string[] = [];
  for (const [key, raw] of Object.entries(given)) {
    const field = fields.find((f) => f.key === key);
    if (!field) { problems.push(`“${key}” isn't one of our questions.`); continue; }
    const a: Record<string, unknown> = isObject(raw) ? raw : { value: raw };
    const source = typeof a.source === 'string' ? a.source.trim().slice(0, 200) : '';
    if (a.untracked === true) { answers.push({ field, value: null, untracked: true, estimate: false, source, warning: null }); continue; }
    if (a.value === null || a.value === undefined || a.value === '') continue;
    const v = readValue(field, a.value);
    if (typeof v === 'string') { problems.push(`${field.label}: ${v}.`); continue; }
    const numeric = field.kind === 'number' || field.kind === 'money' || field.kind === 'percent';
    answers.push({ field, value: v.value, untracked: false, estimate: numeric && a.estimate === true, source, warning: v.warning });
  }
  // The form's own order, whatever order the reply used.
  answers.sort((x, y) => fields.indexOf(x.field) - fields.indexOf(y.field));
  return { answers, problems };
}
