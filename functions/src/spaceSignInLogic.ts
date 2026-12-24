// Sign in with your space (docs/SPACE-SIGN-IN.md): the decisions, without
// Firestore, Firebase Auth or the provider. spaceSignIn.ts does the I/O.
//
// A provider is a makerspace that runs an OAuth server and vouches for its own
// members. Nothing here names MakeHaven: its endpoints and its vocabulary
// crosswalk are configuration (config/identity-providers/makehaven.json).

import { createHash } from 'node:crypto';

export interface Crosswalk {
  /** Provider's availability keys → MakerOpenTo ids. */
  availability: Record<string, string[]>;
  /** Provider's inventor-need keys → LookingFor ids. */
  inventor_needs: Record<string, string[]>;
  /** Provider's area-of-interest term ids (as strings) → MakerDiscipline ids. */
  areas_of_interest: Record<string, string[]>;
}

export interface ProviderRecord {
  space_id: string;
  display_name: string;
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint: string;
  client_id: string;
  /** Optional: a public PKCE client has none. Never sent to a browser. */
  client_secret?: string | null;
  scopes: string[];
  /** userinfo key → external_ref source, the names Nexus and the space's own bridges use. */
  ref_sources: Record<string, string>;
  /** Whether an email this provider vouches for may be linked to an existing account here. */
  trust_email: boolean;
  crosswalk: Crosswalk;
  status: 'active' | 'disabled';
}

export type MemberStatus = 'active' | 'pending' | 'ended' | null;

export interface Userinfo {
  external_id: string;
  email: string;
  email_verified: boolean;
  display_name: string;
  member_status: MemberStatus;
  refs: { source: string; id: string }[];
  maker: {
    bio: string | null;
    availability: string[];
    areas_of_interest: { id: string; label: string }[];
    inventor_needs: string[];
    instagram: string | null;
    links: string[];
    town: string | null;
    state: string | null;
  };
}

export interface ProfileDraft {
  display_name: string;
  bio: string;
  town: string;
  state: string;
  home_space_id: string | null;
  disciplines: string[];
  open_to: string[];
  looking_for: string[];
  instagram: string | null;
  website: string | null;
  /** What the provider said that has no match here, shown to the maker rather than guessed at. */
  unmatched: string[];
}

export { consentLine, MARK_DAYS, markIsFresh } from './spaceSignInShared';
import { consentLine } from './spaceSignInShared';
export const consentHash = (spaceName: string) => createHash('sha256').update(consentLine(spaceName)).digest('hex');

const str = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
};
const strs = (v: unknown, max = 50): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 100).slice(0, max) : [];

/** Reads a provider's userinfo response defensively: it is another system's
 *  output, so anything missing or malformed becomes empty rather than an error,
 *  except the two things sign-in cannot do without. */
export function readUserinfo(json: unknown, refSources: Record<string, string>): Userinfo {
  const j = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>;
  const rawId = j.drupal_uid ?? j.sub;
  const external_id = typeof rawId === 'number' || typeof rawId === 'string' ? String(rawId).trim() : '';
  const email = (str(j.email, 200) ?? '').toLowerCase();
  if (!external_id || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('userinfo has no id or email');
  const m = (j.maker && typeof j.maker === 'object' ? j.maker : {}) as Record<string, unknown>;
  const status = j.member_status;
  const refs: { source: string; id: string }[] = [];
  for (const [key, source] of Object.entries(refSources)) {
    const v = j[key];
    if (typeof v === 'number' || (typeof v === 'string' && v)) refs.push({ source, id: String(v) });
  }
  const areas = Array.isArray(m.areas_of_interest) ? m.areas_of_interest : [];
  return {
    external_id,
    email,
    // An absent flag is not a yes: an older provider that never says it is
    // treated as unverified, which only ever costs a convenience.
    email_verified: j.email_verified === true,
    display_name: str(j.display_name, 120) ?? email.split('@')[0],
    member_status: status === 'active' || status === 'pending' || status === 'ended' ? status : null,
    refs,
    maker: {
      bio: str(m.bio, 10_000),
      availability: strs(m.availability),
      areas_of_interest: areas
        .filter((a): a is Record<string, unknown> => !!a && typeof a === 'object')
        .map((a) => ({ id: String(a.id ?? ''), label: str(a.label, 120) ?? String(a.id ?? '') }))
        .filter((a) => a.id),
      inventor_needs: strs(m.inventor_needs),
      instagram: str(m.instagram, 60),
      links: strs(m.links, 10).filter((u) => /^https?:\/\//i.test(u)),
      town: str(m.town, 80),
      state: str(m.state, 2)?.toUpperCase() ?? null,
    },
  };
}

/** Cut at the last sentence end before the limit, or the last space if there is none. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const stop = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '));
  if (stop > max * 0.6) return head.slice(0, stop + 1);
  const space = head.lastIndexOf(' ');
  return (space > 0 ? head.slice(0, space) : head).trimEnd() + '…';
}

const through = (keys: string[], table: Record<string, string[]>, unmatched: string[], name: (k: string) => string) => {
  const out = new Set<string>();
  for (const k of keys) {
    const ids = table[k];
    if (ids === undefined) { unmatched.push(name(k)); continue; }
    for (const id of ids) out.add(id);
  }
  return [...out];
};

/** A maker profile drafted from what the member told their space. The maker
 *  sees it and saves it; nothing here is written without them. */
export function buildDraft(p: Pick<ProviderRecord, 'space_id' | 'crosswalk'>, u: Userinfo): ProfileDraft {
  const unmatched: string[] = [];
  const cw = p.crosswalk;
  const ig = u.maker.instagram?.replace(/^@/, '') ?? null;
  return {
    display_name: u.display_name,
    bio: u.maker.bio ? clip(u.maker.bio, 2000) : '',
    town: u.maker.town ?? '',
    state: u.maker.state && /^[A-Z]{2}$/.test(u.maker.state) ? u.maker.state : '',
    // Only a membership the space confirms makes it this person's home space.
    home_space_id: u.member_status === 'active' ? p.space_id : null,
    disciplines: through(u.maker.areas_of_interest.map((a) => a.id), cw.areas_of_interest, unmatched,
      (id) => u.maker.areas_of_interest.find((a) => a.id === id)?.label ?? id).slice(0, 14),
    open_to: through(u.maker.availability, cw.availability, unmatched, (k) => k).slice(0, 5),
    looking_for: through(u.maker.inventor_needs, cw.inventor_needs, unmatched, (k) => k).slice(0, 8),
    instagram: ig && /^[A-Za-z0-9_.]{1,30}$/.test(ig) ? ig : null,
    website: u.maker.links.find((l) => !/instagram\.com/i.test(l) && l.length <= 300) ?? null,
    // A key mapped to [] was looked at and deliberately carries nothing, so it
    // is not reported. Only keys the crosswalk has never seen are.
    unmatched: [...new Set(unmatched)],
  };
}

/** The only places a provider may send someone back to. */
export const CALLBACK_PATH = '/?page=sso-callback';
export function redirectAllowed(uri: unknown, origins: string[]): uri is string {
  return typeof uri === 'string' && origins.some((o) => uri === `${o}${CALLBACK_PATH}`);
}

export type LinkDecision =
  | { kind: 'use'; uid: string }
  | { kind: 'create' }
  | { kind: 'refuse'; code: string; message: string };

/** Which account a provider's sign-in belongs to (docs/SPACE-SIGN-IN.md §Linking).
 *  `linkedUid` is whoever already holds this provider identity; `emailUid` is an
 *  existing account with the same address; `currentUid` is set when a signed-in
 *  person is connecting their space account. */
export function decideLink(o: {
  spaceName: string; trustEmail: boolean; emailVerified: boolean;
  linkedUid: string | null; emailUid: string | null; currentUid: string | null;
  currentHasOtherLink: boolean;
}): LinkDecision {
  if (o.currentUid) {
    if (o.linkedUid && o.linkedUid !== o.currentUid) {
      return { kind: 'refuse', code: 'linked_elsewhere', message: `That ${o.spaceName} account is already connected to a different account here. Sign in with ${o.spaceName} to use that one, or disconnect it there first.` };
    }
    if (!o.linkedUid && o.currentHasOtherLink) {
      return { kind: 'refuse', code: 'other_account', message: `This account is already connected to a different ${o.spaceName} account. Disconnect it first.` };
    }
    return { kind: 'use', uid: o.currentUid };
  }
  if (o.linkedUid) return { kind: 'use', uid: o.linkedUid };
  if (o.emailUid) {
    if (o.trustEmail && o.emailVerified) return { kind: 'use', uid: o.emailUid };
    return { kind: 'refuse', code: 'sign_in_first', message: `You already have an account here with that email. Sign in the usual way, then connect ${o.spaceName} from My network.` };
  }
  return { kind: 'create' };
}
