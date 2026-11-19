// What a space is asked once it has people: its public listing, and the
// network's annual data. The annual fields are the Standards tool's Annual
// Data tab (tools/standards/app/index.html, `data-m` keys) so a share file and
// a saved record describe the same thing in the same words.

import { collection, deleteField, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { Space } from '../types';

const now = () => new Date().toISOString();

// ---------- the public listing ----------

export interface ListingAnswers {
  summary?: string;
  capabilities?: string[];
  /** KeyMachine ids. Each implies its capability, which the form ticks too. */
  key_machines?: string[];
  other_equipment?: string;
  square_feet?: number | null;
  access_model?: string;
  public_access?: boolean | null;
  membership_models?: string[];
  eligibility?: string;
  monthly_cost_min?: number | null;
  monthly_cost_max?: number | null;
  day_pass_usd?: number | null;
  minor_policy?: string;
  hours_note?: string;
  email?: string;
  phone?: string;
  notes?: string;
}

export interface ListingSubmission {
  listing: ListingAnswers;
  status: 'submitted' | 'merged';
  submitted_by: string;
  submitted_name: string;
  updated_at: string;
}

/** Enums 0.7.0 split the old ways-to-use list (data/schema/enums.json
 *  $comment_membership). A submission saved before then is read in the new
 *  terms, so the form never holds a value it no longer shows. */
export function upgradeListing(l: ListingAnswers): ListingAnswers {
  const old = l.membership_models ?? [];
  const map: Record<string, string | null> = {
    monthly_membership: 'membership', annual_membership: 'membership', class_only: 'classes',
    free_open: 'free_access', free_gated: 'free_access', sponsored: null,
  };
  const models = [...new Set(old.map((m) => (m in map ? map[m] : m)).filter((m): m is string => !!m))];
  const eligibility = l.eligibility || (old.includes('free_gated') ? 'affiliated_only' : old.includes('free_open') ? 'anyone' : '');
  // Enums 0.9.0 replaced how-much levels with key machines; an old answer's levels are dropped.
  const { capability_levels: _levels, ...rest } = l as ListingAnswers & { capability_levels?: unknown };
  return { ...rest, membership_models: models, eligibility, key_machines: l.key_machines ?? [], other_equipment: l.other_equipment ?? '', square_feet: l.square_feet ?? null };
}

/** Start from what the directory already says, so people correct rather than retype. */
export function listingFromRecord(s?: Space): ListingAnswers {
  const o = s?.operations ?? {};
  return {
    summary: s?.summary ?? '',
    capabilities: s?.capabilities ?? [],
    key_machines: s?.key_machines ?? [],
    other_equipment: s?.other_equipment ?? '',
    square_feet: o.square_feet ?? null,
    access_model: o.access_model ?? '',
    public_access: o.public_access ?? null,
    membership_models: o.membership_models ?? [],
    eligibility: o.eligibility ?? '',
    monthly_cost_min: o.monthly_cost_usd?.min ?? null,
    monthly_cost_max: o.monthly_cost_usd?.max ?? null,
    day_pass_usd: o.day_pass_usd ?? null,
    minor_policy: o.minor_policy ?? '',
    hours_note: o.hours_note ?? '',
    email: s?.contact?.email ?? '',
    phone: s?.contact?.phone ?? '',
    notes: '',
  };
}

export async function getListingSubmission(spaceId: string): Promise<ListingSubmission | null> {
  const d = await getDoc(doc(db, 'listing_submissions', spaceId));
  return d.exists() ? (d.data() as ListingSubmission) : null;
}

export async function submitListing(spaceId: string, uid: string, name: string, listing: ListingAnswers) {
  const s: ListingSubmission = { listing, status: 'submitted', submitted_by: uid, submitted_name: name, updated_at: now() };
  await setDoc(doc(db, 'listing_submissions', spaceId), s);
}

/** Stewards only: every submission waiting for, or past, merging. */
export async function listListingSubmissions(): Promise<(ListingSubmission & { id: string })[]> {
  const s = await getDocs(collection(db, 'listing_submissions'));
  return s.docs.map((d) => ({ id: d.id, ...(d.data() as ListingSubmission) }))
    .sort((a, b) => (a.status === b.status ? b.updated_at.localeCompare(a.updated_at) : a.status === 'submitted' ? -1 : 1));
}

export async function markListingMerged(spaceId: string) {
  await updateDoc(doc(db, 'listing_submissions', spaceId), { status: 'merged', updated_at: now() });
}

// ---------- annual network data ----------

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
export interface SpaceMetrics {
  space_id: string;
  year: number;
  metrics: Record<string, MetricValue>;
  capabilities: string[];
  /** Questions the space says it does not track — an answer, not a blank. */
  untracked?: string[];
  /** Figures given as estimates rather than from records. */
  estimated?: string[];
  updated_by: string;
  updated_at: string;
}

/** Reporting covers the last full calendar year (due January 31), so 2025 is reported during 2026. */
export const reportingYear = (d = new Date()) => d.getFullYear() - 1;

export const metricsId = (spaceId: string, year: number) => `${spaceId}~${year}`;

export async function getSpaceMetrics(spaceId: string, year: number): Promise<SpaceMetrics | null> {
  const d = await getDoc(doc(db, 'space_metrics', metricsId(spaceId, year)));
  return d.exists() ? (d.data() as SpaceMetrics) : null;
}

export async function saveSpaceMetrics(spaceId: string, year: number, uid: string,
                                       metrics: Record<string, MetricValue>, capabilities: string[],
                                       untracked: string[] = [], estimated: string[] = []) {
  const m: SpaceMetrics = { space_id: spaceId, year, metrics, capabilities, untracked, estimated, updated_by: uid, updated_at: now() };
  await setDoc(doc(db, 'space_metrics', metricsId(spaceId, year)), m);
}

/** Write only what changed, merged into what is there, so two colleagues (or
 *  two tabs) answering different questions do not erase each other's figures.
 *  A metric set to null is removed. The first save must carry the lists,
 *  because the rules require them on the document. */
export async function saveSpaceMetricsPatch(spaceId: string, year: number, uid: string, patch: {
  metrics: Record<string, MetricValue | null>; capabilities?: string[]; untracked?: string[]; estimated?: string[];
}) {
  const metrics = Object.fromEntries(Object.entries(patch.metrics).map(([k, v]) => [k, v === null ? deleteField() : v]));
  await setDoc(doc(db, 'space_metrics', metricsId(spaceId, year)), {
    space_id: spaceId, year, metrics,
    ...(patch.capabilities ? { capabilities: patch.capabilities } : {}),
    ...(patch.untracked ? { untracked: patch.untracked } : {}),
    ...(patch.estimated ? { estimated: patch.estimated } : {}),
    updated_by: uid, updated_at: now(),
  }, { merge: true });
}

// ---------- suggestions: what we already know ----------

export interface Suggestion { value: MetricValue; from: string }

const STRUCTURE: Record<string, string> = {
  nonprofit_501c3: '501(c)(3) nonprofit', for_profit: 'For-profit',
  university: 'Institution-based', public_library: 'Institution-based', public_school: 'Institution-based', government: 'Institution-based',
};
const REFERRAL_FROM_DOMAIN: Record<string, string> = {
  digital_fabrication: 'digifab', woodworking: 'wood', metalworking: 'metal', electronics: 'electronics', textiles: 'textiles', science: 'lab',
};

/** Answers we can offer before anyone types: last year's figures, then what
 *  the directory record already says. Offered, never saved until accepted —
 *  last year's member count is not this year's. */
export async function suggestionsFor(space: Space | undefined, spaceId: string, year: number,
                                     capabilityDomain: (id: string) => string | undefined) {
  const out: Record<string, Suggestion> = {};
  let caps: string[] = [];
  const last = await getSpaceMetrics(spaceId, year - 1).catch(() => null);
  if (last) {
    for (const [k, v] of Object.entries(last.metrics)) out[k] = { value: v, from: `${year - 1}` };
    caps = last.capabilities;
  }
  const o = space?.operations ?? {};
  const fromListing = (k: string, v: MetricValue | undefined) => { if (v !== undefined && !(k in out)) out[k] = { value: v, from: 'your listing' }; };
  fromListing('structure', STRUCTURE[o.tax_status ?? '']);
  if (o.access_model) fromListing('access247', o.access_model === 'member_24_7');
  fromListing('sqftTotal', o.square_feet);
  if (space?.external_refs?.some((r) => r.system === 'fablabs_io')) fromListing('affilFabLab', true);
  if (!caps.length && space?.capabilities?.length) {
    caps = [...new Set(space.capabilities.map((c) => (c === 'computer_workstations' ? 'computer' : REFERRAL_FROM_DOMAIN[capabilityDomain(c) ?? ''])).filter(Boolean))] as string[];
  }
  return { fields: out, capabilities: caps, from: last ? `${year - 1}` : 'your listing' };
}
