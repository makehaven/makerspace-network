import type { Space, Region, EnumEntry, Achievement } from './types';
import enumsJson from '../data/schema/enums.json';

// data/ is globbed at build time rather than generated into src/. There is no
// codegen step to forget to run, and the JSON files stay the canonical artifact.
const spaceModules = import.meta.glob<Space>('../data/spaces/*.json', { eager: true, import: 'default' });
const regionModules = import.meta.glob<Region>('../data/regions/*.json', { eager: true, import: 'default' });
const achModules = import.meta.glob<Achievement>('../data/achievements/*.json', { eager: true, import: 'default' });

export const SPACES: Space[] = Object.values(spaceModules).sort((a, b) => a.name.localeCompare(b.name));
export const REGIONS: Region[] = Object.values(regionModules);
export const ACHIEVEMENTS: Achievement[] = Object.values(achModules);

type Enums = Record<string, EnumEntry[]>;
const enums = enumsJson as unknown as Enums;

const index = (name: string) => new Map((enums[name] ?? []).map((e) => [e.id, e]));

export const VOCAB = {
  SpaceKind: index('SpaceKind'),
  Capability: index('Capability'),
  AccessModel: index('AccessModel'),
  MembershipModel: index('MembershipModel'),
  Eligibility: index('Eligibility'),
  CapabilityLevel: index('CapabilityLevel'),
  KeyMachine: index('KeyMachine'),
  TaxStatus: index('TaxStatus'),
  MinorPolicy: index('MinorPolicy'),
  VerificationStatus: index('VerificationStatus'),
  SourceSystem: index('SourceSystem'),
};

export const CAPABILITIES = enums.Capability ?? [];
export const MATERIALS = enums.MaterialClass ?? [];
export const ACCESS_MODELS = enums.AccessModel ?? [];
export const SPACE_KINDS = enums.SpaceKind ?? [];
export const KEY_MACHINES = enums.KeyMachine ?? [];

/** The six making areas the directory is browsed by, and which capability
 *  domains each covers. Art & craft takes in print and media, because a screen
 *  printer or a podcast studio is found by someone looking for craft. */
export const MAKING_AREAS: { id: string; label: string; domains: string[] }[] = [
  { id: 'woodworking', label: 'Wood', domains: ['woodworking'] },
  { id: 'metalworking', label: 'Metal', domains: ['metalworking'] },
  { id: 'textiles', label: 'Textiles', domains: ['textiles'] },
  { id: 'electronics', label: 'Electronics', domains: ['electronics'] },
  { id: 'digital_fabrication', label: 'Digital fabrication', domains: ['digital_fabrication'] },
  { id: 'craft', label: 'Art & craft', domains: ['craft', 'print', 'media'] },
];

/** The key machines a space has in one area, in the vocabulary's order. */
export const keyMachinesIn = (s: Space, area: string): EnumEntry[] => {
  const have = new Set(s.key_machines ?? []);
  return KEY_MACHINES.filter((m) => have.has(m.id) && (m.areas ?? []).includes(area));
};

/** Whether a space does anything in an area: a key machine there, or a capability in one of its domains. */
export const inArea = (s: Space, area: string): boolean => {
  const domains = MAKING_AREAS.find((a) => a.id === area)?.domains ?? [area];
  return keyMachinesIn(s, area).length > 0
    || (s.capabilities ?? []).some((id) => domains.includes(VOCAB.Capability.get(id)?.domain ?? ''));
};

/** Human label for a vocabulary id, falling back to the raw id so an unmapped
 *  value is visible rather than silently blank. */
export const label = (vocab: keyof typeof VOCAB, id?: string): string =>
  (id && VOCAB[vocab].get(id)?.label) || id || '';

export const CAPABILITY_DOMAINS: { id: string; label: string }[] = [
  { id: 'digital_fabrication', label: 'Digital fabrication' },
  { id: 'woodworking', label: 'Woodworking' },
  { id: 'metalworking', label: 'Metal' },
  { id: 'electronics', label: 'Electronics' },
  { id: 'textiles', label: 'Textiles' },
  { id: 'print', label: 'Print' },
  { id: 'craft', label: 'Craft' },
  { id: 'media', label: 'Media' },
  { id: 'repair', label: 'Repair and reuse' },
  { id: 'science', label: 'Science' },
];

/** The region this visit is about, or null on the network apex.
 *
 *  Hostname first so connecticut.makerspace.network just works, then ?region=.
 *  Returning null rather than defaulting to the first region matters: the apex
 *  is the network, not whichever state happens to be listed first, and a
 *  visitor to makerspace.network should not silently land inside Connecticut. */
export function resolveRegion(): Region | null {
  const host = window.location.hostname.toLowerCase();
  const byHost = REGIONS.find((r) => r.hostname && host === r.hostname.toLowerCase());
  if (byHost) return byHost;

  const sub = host.split('.')[0];
  const byName = REGIONS.find((r) => r.name.toLowerCase().replace(/\s+/g, '-') === sub);
  if (byName) return byName;

  const param = new URLSearchParams(window.location.search).get('region');
  return REGIONS.find((r) => r.id === param) ?? null;
}

/** Where to send someone for a region: its own host if it has one, so the
 *  canonical URL is the regional domain rather than a query string. */
export const regionHref = (r: Region): string =>
  r.hostname ? `https://${r.hostname}/` : `/?region=${r.id}`;

export const spacesIn = (region: Region): Space[] =>
  SPACES.filter((s) => (s.region_ids ?? []).includes(region.id) && s.status !== 'closed');

export const spaceById = (id: string): Space | undefined => SPACES.find((s) => s.id === id);

export const REPO_URL = 'https://github.com/makehaven/makerspace-network';


/** How complete a record is, as a fraction of the fields a visitor actually
 *  wants. Drives the "help us" prompts — an honest gap is an invitation. */
export function completeness(s: Space): { score: number; missing: string[] } {
  const checks: [string, boolean][] = [
    ['street address', Boolean(s.address?.street)],
    ['map location', s.address?.latitude !== undefined],
    ['website', Boolean(s.contact?.website)],
    ['how to get in', Boolean(s.operations?.access_model)],
    ['what it costs', Boolean(s.operations?.monthly_cost_usd || s.operations?.membership_models?.length)],
    ['policy on minors', Boolean(s.operations?.minor_policy)],
    ['equipment', Boolean(s.capabilities?.length)],
  ];
  const missing = checks.filter(([, ok]) => !ok).map(([name]) => name);
  return { score: (checks.length - missing.length) / checks.length, missing };
}

/** Campus and school spaces exist mainly for their own students and staff. The
 *  directory says so, from recorded facts: `restricted` when the record says
 *  non-members cannot use it, `unconfirmed` for a campus or school space whose
 *  record does not say either way. Library makerspaces are public, so not here. */
const INSTITUTIONAL_KINDS = new Set(['university_makerspace', 'school_makerspace']);
export function institutionalAccess(s: Space): 'restricted' | 'unconfirmed' | null {
  if (s.operations?.public_access === false) return 'restricted';
  if (INSTITUTIONAL_KINDS.has(s.kind) && s.operations?.public_access !== true) return 'unconfirmed';
  return null;
}
