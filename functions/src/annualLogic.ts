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

// Labels and hints match the public definitions in src/network/annualQuestions.ts,
// so a space answers the question it was shown. test/annual-import.test.mjs checks.
export const METRIC_SECTIONS: MetricSection[] = [
  { title: 'Structure and access', fields: [
    { key: 'structure', label: 'Legal structure', kind: 'choice',
      choices: ['501(c)(3) nonprofit', 'For-profit', 'Institution-based', 'Grassroots / unincorporated'], core: true,
      hint: 'Choose Institution-based if a university, school, library or town runs the space, even when that host is itself a nonprofit.' },
    { key: 'weeklyHours', label: 'Weekly hours members can come in', kind: 'number', core: true,
      hint: 'Hours in a normal week when members or users can work in the space. If members can come in at any hour, enter 168. Usually in: posted hours or access policy.' },
    { key: 'access247', label: '24/7 access for trusted members?', kind: 'yesno',
      hint: 'Yes if at least one ordinary membership or earned status includes access at any hour. Staff keys don’t count.' },
    { key: 'acBuilding', label: 'Electronic access control, building', kind: 'yesno',
      hint: 'A card, fob, phone or PIN opens the door.' },
    { key: 'acTools', label: 'Electronic access control, tools', kind: 'yesno',
      hint: 'At least one tool needs a badge, card or code to switch on.' },
    { key: 'affilFabLab', label: 'Fab Lab Network member', kind: 'yesno',
      hint: 'Listed on fablabs.io.' },
    { key: 'affilNOM', label: 'Nation of Makers member', kind: 'yesno',
      hint: 'Was a member at any time in the year.' },
    { key: 'affilOther', label: 'Other network affiliations', kind: 'text',
      hint: 'Makerspace or maker-education networks you belong to.' },
  ] },
  { title: 'Staffing and people', fields: [
    // Count each person once, in the first of these that fits.
    { key: 'staffFT', label: 'Employees, full-time', kind: 'number', core: true,
      hint: 'People on payroll on December 31 who usually work 30 hours a week or more. In a library or university, count only people assigned to the makerspace. Usually in: payroll.' },
    { key: 'staffPT', label: 'Employees, part-time', kind: 'number', core: true,
      hint: 'People on payroll on December 31 who usually work under 30 hours a week. Usually in: payroll.' },
    { key: 'staffTemp', label: 'Seasonal or temporary employees', kind: 'number',
      hint: 'People on payroll at some point in the year but not on December 31, hired for a season or a fixed time, such as summer program staff. Leave out regular employees who left, and contractors. Usually in: payroll.' },
    { key: 'instructors', label: 'Instructors', kind: 'number', core: true,
      hint: 'People paid to teach at least one class during the year, however they were paid. Don’t count employees already counted above. Usually in: class schedule, 1099 list or accounts payable.' },
    { key: 'contractors', label: 'Other contractors', kind: 'number',
      hint: 'People or firms paid regularly for other work during the year, such as shop techs, cleaning or bookkeeping. Leave out instructors. Usually in: 1099 list or accounts payable.' },
    { key: 'contractorExpense', label: 'Contractor expense', kind: 'money',
      hint: 'Everything paid to contractors during the year, instructors included. Usually in: income statement.' },
    { key: 'volunteers', label: 'Regular volunteers with a named role', kind: 'number', core: true,
      hint: 'People who held a named role, such as shop lead or facilitator, and served regularly at some point in the year. Leave out one-day helpers, and board members with no other role. Usually in: volunteer roster.' },
    { key: 'volunteerHours', label: 'Volunteer hours (whole year)', kind: 'number',
      hint: 'All unpaid hours for the year, one-day helpers included. Volunteers × usual weekly hours × weeks is a fair estimate; mark it as one.' },
  ] },
  { title: 'Finances', fields: [
    { key: 'expenses', label: 'Total operating expenses', kind: 'money', core: true,
      hint: 'Everything spent to run the space in the year. Leave out building purchases and equipment you list as assets. If you file a Form 990, use its total expenses. If a host pays some costs, give what you know and mark it an estimate. Usually in: Form 990 total expenses, or the year-end income statement.' },
    { key: 'surplus', label: 'Year surplus / deficit', kind: 'money', signed: true,
      hint: 'Total income minus total expenses for the same year. Use a minus sign for a deficit, such as -4200. Usually in: Form 990 or income statement, whichever you used for expenses.' },
    { key: 'revEarned', label: 'Earned income, as a share of all income', kind: 'percent', core: true,
      hint: 'What people paid for memberships, classes, services, sales and space, divided by all income. Count dues as earned, even if your Form 990 lists them under contributions. Usually in: income statement, not Form 990.' },
    { key: 'revContributed', label: 'Contributed income (grants, donations, sponsorships)', kind: 'percent',
      hint: 'Gifts, grants and sponsorships, divided by all income. Leave out donated goods and time. The three income shares should add up to about 100; interest and odd items make up the rest. Usually in: income statement.' },
    { key: 'revInstitutional', label: 'Institutional support (university / library / town)', kind: 'percent',
      hint: 'Money from the host that runs the space, divided by all income. Enter 0 if there is no host. A town grant you applied for is contributed income. Usually in: income statement or host budget.' },
  ] },
  { title: 'Facility (square feet)', fields: [
    { key: 'sqftTotal', label: 'Total square feet', kind: 'number', core: true,
      hint: 'All indoor space you use, with offices, storage and halls. Use the figure in your lease if it has one. In a shared building, count only the makerspace’s rooms. Usually in: lease or floor plan.' },
    { key: 'sqftShops', label: 'Shops / work areas', kind: 'number',
      hint: 'Rooms where people make things, including shared project tables. Usually in: floor plan.' },
    { key: 'sqftStorage', label: 'Storage', kind: 'number',
      hint: 'Member storage, materials and supplies. Usually in: floor plan.' },
    { key: 'sqftClass', label: 'Classrooms / event space', kind: 'number',
      hint: 'Rooms used mainly for teaching or events. Put each room in one group only. Usually in: floor plan.' },
    { key: 'sqftOther', label: 'Other', kind: 'number',
      hint: 'Offices, halls, restrooms and rented studios. The four parts should add up to about the total. Usually in: floor plan.' },
  ] },
  { title: 'Membership and engagement', fields: [
    { key: 'membersEnd', label: 'Paying members on December 31', kind: 'number', core: true,
      hint: 'People whose membership was current on December 31 and paid for by them or a sponsor. Count each person on a family plan. Include reduced-price members; leave out paused and free ones. Usually in: membership system, as of December 31.' },
    { key: 'membersFree', label: 'Members with free membership', kind: 'number',
      hint: 'People with a current membership on December 31 that nobody pays for, such as volunteers, staff or partners. Don’t count them as paying members too. Leave out people who pay nothing because of financial need; they go under need-based reduced dues. Volunteers here are also in the volunteer count, so don’t add the two together. Usually in: membership system, as of December 31.' },
    { key: 'membersNew', label: 'New members who joined during the year', kind: 'number', core: true,
      hint: 'People who started a paid membership during the year, even if they left before it ended. Count each person once. Someone coming back from a pause is not new. Usually in: membership system.' },
    { key: 'membersLost', label: 'Members lost / churned (during year)', kind: 'number' },
    { key: 'eventRegs', label: 'Class and event registrations', kind: 'number',
      hint: 'Sign-ups for classes, workshops and events, less cancellations. One person at three classes is three. Leave out drop-in events nobody signs up for. Usually in: event or ticketing system.' },
    { key: 'publicEvents', label: 'Free / low-cost public events held', kind: 'number',
      hint: 'Open houses, tours, demo nights and repair cafés open to non-members. Count events, not attendees. Usually in: calendar.' },
    { key: 'coachingSessions', label: 'Individual coaching / skill sessions', kind: 'number',
      hint: 'Booked one-to-one sessions, paid or free. Leave out tool checkouts, which are counted as authorizations. Usually in: booking system.' },
  ] },
  { title: 'Impact and reach', fields: [
    { key: 'authIssued', label: 'Tool authorizations issued', kind: 'number',
      hint: 'In-house badges or checkouts given during the year. Count each authorization, not each person. Leave out credentials from outside bodies, such as OSHA 10. Usually in: badge or training records.' },
    { key: 'guestWaivers', label: 'Guest / visitor waivers signed', kind: 'number',
      hint: 'Waivers signed in the year by people who were not members at the time. Usually in: waiver system.' },
    { key: 'reducedMembers', label: 'Members on need-based reduced dues', kind: 'number',
      hint: 'Members on December 31 who pay less, or nothing, because of financial need. Leave out student, family and volunteer discounts. Usually in: membership system.' },
    { key: 'reducedDollars', label: 'Need-based discounts given', kind: 'money',
      hint: 'Standard price minus what was paid, added up for the year, for need-based discounts only. Usually in: membership system.' },
    { key: 'incidents', label: 'Incident reports recorded', kind: 'number',
      hint: 'Injuries plus near misses. Enter 0 only if you keep a log. Usually in: incident log.' },
    { key: 'pctBIPOC', label: 'Members identifying as BIPOC (optional)', kind: 'percent',
      hint: 'Of members who answered the question, the share who identify as Black, Indigenous or a person of color. Only from what members told you; never estimate. Usually in: member survey or profile totals.' },
    { key: 'pctWomenNB', label: 'Women / non-binary members (optional)', kind: 'percent',
      hint: 'Of members who answered the question, the share who identify as a woman or non-binary. Only from what members told you; never estimate. Usually in: member survey or profile totals.' },
    { key: 'pctActive90', label: 'Members active in past 90 days (optional)', kind: 'percent',
      hint: 'Of members on December 31, the share who came in at least once in the last 90 days of the year. Needs a door or sign-in record. Usually in: door or sign-in system.' },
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
