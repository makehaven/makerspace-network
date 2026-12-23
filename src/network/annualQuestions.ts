// The annual data questions and what each one means. No Firebase here: the
// public pages show the same wording a space sees when it answers, without
// loading the sign-in code.
//
// `define` is part of the question. Two spaces that count differently cannot
// be compared, so it says what to count, what to leave out and what to do when
// the records don't match. Keys are stored with the answers: never reuse one.

export type MetricKind = 'number' | 'percent' | 'money' | 'yesno' | 'text' | 'choice';
/** `core` marks the questions asked first, under "Start here" (the count may change):
 *  the figures that say most about a space and that nearly every space can answer. */
export interface MetricField {
  key: string; label: string; kind: MetricKind; define: string;
  /** Where the answer usually is. Shown in the definitions and given to an assistant. */
  find?: string;
  choices?: string[]; core?: boolean;
  /** May be below zero: a deficit. Every other figure is a count, an amount or a share. */
  signed?: boolean;
  /** The most it can be, such as the hours in a week. Percentages stop at 100 without this. */
  max?: number;
}
export interface MetricSection { title: string; fields: MetricField[] }
export type MetricValue = string | number | boolean;
export interface Suggestion { value: MetricValue; from: string }

export const METRIC_SECTIONS: MetricSection[] = [
  { title: 'Structure and access', fields: [
    { key: 'structure', label: 'Legal structure', kind: 'choice',
      choices: ['501(c)(3) nonprofit', 'For-profit', 'Institution-based', 'Grassroots / unincorporated'], core: true,
      define: 'Choose Institution-based if a university, school, library or town runs the space, even when that host is itself a nonprofit.' },
    { key: 'weeklyHours', label: 'Weekly hours members can come in', kind: 'number', core: true, max: 168,
      define: 'Hours in a normal week when members or users can work in the space. If members can come in at any hour, enter 168.',
      find: 'posted hours or access policy' },
    { key: 'staffedHours', label: 'Weekly hours with someone on duty', kind: 'number', max: 168,
      define: 'Hours in a normal week when a staff member or scheduled volunteer is there to help. Leave out classes and private bookings.', find: 'posted hours or staff schedule' },
    { key: 'access247', label: '24/7 access for trusted members?', kind: 'yesno',
      define: 'Yes if at least one ordinary membership or earned status includes access at any hour. Staff keys don’t count.' },
    { key: 'acBuilding', label: 'Electronic access control, building', kind: 'yesno', define: 'A card, fob, phone or PIN opens the door.' },
    { key: 'acTools', label: 'Electronic access control, tools', kind: 'yesno', define: 'At least one tool needs a badge, card or code to switch on.' },
    { key: 'affilFabLab', label: 'Fab Lab Network member', kind: 'yesno', define: 'Listed on fablabs.io.' },
    { key: 'affilNOM', label: 'Nation of Makers member', kind: 'yesno', define: 'Was a member at any time in the year.' },
    { key: 'affilOther', label: 'Other network affiliations', kind: 'text', define: 'Makerspace or maker-education networks you belong to.' },
  ] },
  { title: 'Staffing and people', fields: [
    // Count each person once, in the first of these that fits.
    { key: 'staffFT', label: 'Employees, full-time', kind: 'number', core: true,
      define: 'People on payroll on December 31 who usually work 30 hours a week or more. In a library or university, count only people assigned to the makerspace.', find: 'payroll' },
    { key: 'staffPT', label: 'Employees, part-time', kind: 'number', core: true,
      define: 'People on payroll on December 31 who usually work under 30 hours a week.', find: 'payroll' },
    { key: 'staffTemp', label: 'Seasonal or temporary employees', kind: 'number',
      define: 'People on payroll at some point in the year but not on December 31, hired for a season or a fixed time, such as summer program staff. Leave out regular employees who left, and contractors.', find: 'payroll' },
    { key: 'instructors', label: 'Instructors', kind: 'number', core: true,
      define: 'People paid to teach at least one class during the year, however they were paid. Don’t count employees already counted above.', find: 'class schedule, 1099 list or accounts payable' },
    { key: 'contractors', label: 'Other contractors', kind: 'number',
      define: 'People or firms paid regularly for other work during the year, such as shop techs, cleaning or bookkeeping. Leave out instructors.', find: '1099 list or accounts payable' },
    { key: 'contractorExpense', label: 'Contractor expense', kind: 'money', define: 'Everything paid to contractors during the year, instructors included.', find: 'income statement' },
    { key: 'volunteers', label: 'Regular volunteers with a named role', kind: 'number', core: true,
      define: 'People who held a named role, such as shop lead or facilitator, and served regularly at some point in the year. Leave out one-day helpers, and board members with no other role.', find: 'volunteer roster' },
    { key: 'volunteerHours', label: 'Volunteer hours (whole year)', kind: 'number',
      define: 'All unpaid hours for the year, one-day helpers included. Volunteers × usual weekly hours × weeks is a fair estimate; mark it as one.' },
  ] },
  { title: 'Finances', fields: [
    { key: 'expenses', label: 'Total operating expenses', kind: 'money', core: true,
      define: 'Everything spent to run the space in the year. Leave out building purchases and equipment you list as assets. If you file a Form 990, use its total expenses. If a host pays some costs, give what you know and mark it an estimate.',
      find: 'Form 990 total expenses, or the year-end income statement' },
    { key: 'surplus', label: 'Year surplus / deficit', kind: 'money', signed: true, define: 'Total income minus total expenses for the same year. Use a minus sign for a deficit, such as -4200.',
      find: 'Form 990 or income statement, whichever you used for expenses' },
    { key: 'revEarned', label: 'Earned income, as a share of all income', kind: 'percent', core: true,
      define: 'What people paid for memberships, classes, services, sales and space, divided by all income. Count dues as earned, even if your Form 990 lists them under contributions.', find: 'income statement, not Form 990' },
    { key: 'revContributed', label: 'Contributed income (grants, donations, sponsorships)', kind: 'percent',
      define: 'Gifts, grants and sponsorships, divided by all income. Leave out donated goods and time. The three income shares should add up to about 100; interest and odd items make up the rest.', find: 'income statement' },
    { key: 'revInstitutional', label: 'Institutional support (university / library / town)', kind: 'percent',
      define: 'Money from the host that runs the space, divided by all income. Enter 0 if there is no host. A town grant you applied for is contributed income.', find: 'income statement or host budget' },
  ] },
  { title: 'Facility (square feet)', fields: [
    { key: 'sqftTotal', label: 'Total square feet', kind: 'number', core: true,
      define: 'All indoor space you use, with offices, storage and halls. Use the figure in your lease if it has one. In a shared building, count only the makerspace’s rooms.', find: 'lease or floor plan' },
    { key: 'sqftShops', label: 'Shops / work areas', kind: 'number', define: 'Rooms where people make things, including shared project tables.', find: 'floor plan' },
    { key: 'sqftStorage', label: 'Storage', kind: 'number', define: 'Member storage, materials and supplies.', find: 'floor plan' },
    { key: 'sqftClass', label: 'Classrooms / event space', kind: 'number', define: 'Rooms used mainly for teaching or events. Put each room in one group only.', find: 'floor plan' },
    { key: 'sqftOther', label: 'Other', kind: 'number', define: 'Offices, halls, restrooms and rented studios. The four parts should add up to about the total.', find: 'floor plan' },
  ] },
  { title: 'Membership and engagement', fields: [
    { key: 'membersEnd', label: 'Paying members on December 31', kind: 'number', core: true,
      define: 'People whose membership was current on December 31 and paid for by them or a sponsor. Count each person on a family plan. Include reduced-price members; leave out paused and free ones.', find: 'membership system, as of December 31' },
    { key: 'membersFree', label: 'Members with free membership', kind: 'number',
      define: 'People with a current membership on December 31 that nobody pays for, such as volunteers, staff or partners. Don’t count them as paying members too. Leave out people who pay nothing because of financial need; they go under need-based reduced dues. Volunteers here are also in the volunteer count, so don’t add the two together.', find: 'membership system, as of December 31' },
    { key: 'membersNew', label: 'New members who joined during the year', kind: 'number', core: true,
      define: 'People who started a paid membership during the year, even if they left before it ended. Count each person once. Someone coming back from a pause is not new.', find: 'membership system' },
    { key: 'uniqueUsers', label: 'Different people who used the space (during year)', kind: 'number',
      define: 'One person, counted once for the year, member or not, including people who came only for a class. If you can’t match your lists for duplicates, add them up and mark it an estimate.', find: 'door or sign-in system, plus class lists' },
    { key: 'visits', label: 'Visits (during year)', kind: 'number',
      define: 'One person on one day is one visit, however many times they come and go. A door counter’s total is entries, not visits, so don’t use it alone.', find: 'door or sign-in system' },
    { key: 'eventRegs', label: 'Class and event registrations', kind: 'number',
      define: 'Sign-ups for classes, workshops and events, less cancellations. One person at three classes is three. Leave out drop-in events nobody signs up for.', find: 'event or ticketing system' },
    { key: 'publicEvents', label: 'Free / low-cost public events held', kind: 'number',
      define: 'Open houses, tours, demo nights and repair cafés open to non-members. Count events, not attendees.', find: 'calendar' },
    { key: 'coachingSessions', label: 'Individual coaching / skill sessions', kind: 'number',
      define: 'Booked one-to-one sessions, paid or free. Leave out tool checkouts, which are counted as authorizations.', find: 'booking system' },
  ] },
  { title: 'Impact and reach', fields: [
    { key: 'authIssued', label: 'Tool authorizations issued', kind: 'number',
      define: 'In-house badges or checkouts given during the year. Count each authorization, not each person. Leave out credentials from outside bodies, such as OSHA 10.', find: 'badge or training records' },
    { key: 'guestWaivers', label: 'Guest / visitor waivers signed', kind: 'number', define: 'Waivers signed in the year by people who were not members at the time.', find: 'waiver system' },
    { key: 'reducedMembers', label: 'Members on need-based reduced dues', kind: 'number',
      define: 'Members on December 31 who pay less, or nothing, because of financial need. Leave out student, family and volunteer discounts.', find: 'membership system' },
    { key: 'reducedDollars', label: 'Need-based discounts given', kind: 'money', define: 'Standard price minus what was paid, added up for the year, for need-based discounts only.', find: 'membership system' },
    { key: 'incidents', label: 'Incident reports recorded', kind: 'number', define: 'Injuries plus near misses. Enter 0 only if you keep a log.', find: 'incident log' },
    { key: 'pctBIPOC', label: 'Members identifying as BIPOC', kind: 'percent',
      define: 'Of members who answered the question, the share who identify as Black, Indigenous or a person of color. Only from what members told you; never estimate.', find: 'member survey or profile totals' },
    { key: 'pctWomenNB', label: 'Women / non-binary members', kind: 'percent',
      define: 'Of members who answered the question, the share who identify as a woman or non-binary. Only from what members told you; never estimate.', find: 'member survey or profile totals' },
    { key: 'pctActive90', label: 'Members active in past 90 days', kind: 'percent',
      define: 'Of members on December 31, the share who came in at least once in the last 90 days of the year. Needs a door or sign-in record.', find: 'door or sign-in system' },
  ] },
];

export const ALL_FIELDS = METRIC_SECTIONS.flatMap((x) => x.fields);
export const CORE_FIELDS = ALL_FIELDS.filter((f) => f.core);

/** Terms that apply to every question. */
export const GENERAL_TERMS: [string, string][] = [
  ['Reporting year', 'January 1 to December 31. If your books close on another date, answer the money questions for the fiscal year that ended during the reporting year.'],
  ['The space', 'Only the makerspace, not the library, university or company it sits inside.'],
  ['Counted', 'The number comes from a record: a membership system, books, a sign-in log.'],
  ['Estimate', 'Your best judgment without a full record. Tick “estimate”. A good estimate is better than a blank.'],
  ['We don’t track this', 'You have no record and can’t make a fair estimate. This is a real answer. Don’t enter 0 unless the true number is zero.'],
  ['Does not apply', 'The question makes no sense for your space, such as paying members at a library where everyone comes in free.'],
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

/** Members who left, worked out rather than asked: spaces count cancellations in
 *  too many ways to compare. (`membersLost` was a question until December 2026;
 *  don't reuse the key.) Null when a figure is missing or they don't add up. */
export function membersLost(lastYearEnd: unknown, joined: unknown, yearEnd: unknown): number | null {
  if (typeof lastYearEnd !== 'number' || typeof joined !== 'number' || typeof yearEnd !== 'number') return null;
  const lost = lastYearEnd + joined - yearEnd;
  return lost >= 0 ? lost : null;
}

/** Reporting covers the last full calendar year (due January 31), so 2025 is reported during 2026. */
export const reportingYear = (d = new Date()) => d.getFullYear() - 1;
/** The form is open all year: the year in progress first, then the three last full years. */
export const openYears = (d = new Date()) => [0, 1, 2, 3].map((i) => d.getFullYear() - i);
export const inProgress = (year: number, d = new Date()) => year >= d.getFullYear();

export const showValue = (f: Pick<MetricField, 'kind'>, v: MetricValue) =>
  typeof v === 'boolean' ? (v ? 'Yes' : 'No')
    : f.kind === 'money' ? `${Number(v) < 0 ? '-' : ''}$${Math.abs(Number(v)).toLocaleString('en-US')}`
    : f.kind === 'percent' ? `${v}%`
    : typeof v === 'number' ? v.toLocaleString('en-US') : String(v);
