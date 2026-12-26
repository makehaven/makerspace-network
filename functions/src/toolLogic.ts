// Pure decisions for the public tool search: reading a host's tool profile
// safely, matching a part against a machine, distance. No I/O, so it is tested
// in test/tools.test.mjs, and the website and the MCP server share it.
//
// The one rule this file exists to keep: a fact nobody has recorded is
// "unknown", never "no" and never "yes". An AI repeats what it is told, so a
// gap reported as an answer becomes somebody's ruined material.

export type Unit = 'in' | 'mm';
export interface Length { value: number; unit: Unit }
export interface WorkArea { x?: number; y?: number; z?: number; unit: Unit }
export interface Tool {
  id: string; name: string; capability: string;
  /** Id in data/machines.json. */
  machine?: string;
  brand?: string; model?: string; count?: number; url?: string;
  work_area?: WorkArea;
  materials?: string[]; materials_prohibited?: string[]; materials_note?: string;
  max_thickness?: { material: string; value: number; unit: Unit; note?: string }[];
  tolerance?: Length; min_feature?: Length; power_w?: number;
  file_formats?: string[]; software?: string[];
  requires?: { badge?: string; prerequisites?: string[]; staff_present?: boolean; note?: string };
  cost_note?: string; jobs_for_others?: boolean;
  status?: { state: string; label?: string; as_of?: string };
  notes?: string; source?: string; checked?: string; confirmed_by?: string;
}
/** A machine model, with its maker's published limits. */
export interface Machine {
  id: string; brand: string; model: string; capability: string;
  work_area?: WorkArea; materials?: string[]; max_thickness?: Tool['max_thickness'];
  notes?: string; source: string; checked: string;
}
export interface Need { name: string; capability?: string; note?: string; url?: string }
export interface Profile { schema: string; host: string; updated: string; license?: string; tools: Tool[]; needs?: Need[]; gaps?: string[] }

export interface Host {
  id: string; name: string; type: 'makerspace' | 'fabricator'; kind: string;
  summary?: string; website?: string; locality?: string; region?: string;
  latitude?: number; longitude?: number;
  /** anyone, affiliated_only, or absent when not recorded. */
  eligibility?: string; access?: string; monthly_cost?: string; agreed?: boolean;
  capabilities: string[]; tools_url?: string; tool_mcp?: string;
  verification: string; verified_on?: string; page?: string;
}
export interface Vocab { id: string; label: string; parent?: string }
export interface Directory {
  built: string; hosts: Host[]; profiles: Record<string, Profile>;
  capabilities: Vocab[]; materials: Vocab[]; machines: Machine[]; zips: Record<string, [number, number]>;
}

export const SCHEMA_ID = 'https://makerspace.network/schema/tool-profile/0.1.0.json';
export const toMm = (v: number, unit: Unit) => (unit === 'in' ? v * 25.4 : v);

// ---------- reading a profile somebody else published ----------

const str = (v: unknown, max = 600): string | undefined => {
  if (typeof v !== 'string') return undefined;
  // Control characters have no business in a tool name and can hide text.
  // eslint-disable-next-line no-control-regex
  const s = v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s ? s.slice(0, max) : undefined;
};
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);
const unit = (v: unknown): Unit | undefined => (v === 'in' || v === 'mm' ? v : undefined);
const url = (v: unknown): string | undefined => {
  const s = str(v, 500);
  try { return s && new URL(s).protocol === 'https:' ? s : undefined; } catch { return undefined; }
};
const list = (v: unknown, allowed?: Set<string>): string[] | undefined => {
  if (!Array.isArray(v)) return undefined;
  const out = [...new Set(v.slice(0, 60).map((x) => str(x, 80)).filter((x): x is string => !!x && (!allowed || allowed.has(x))))];
  return out.length ? out : undefined;
};
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
const length = (v: unknown): Length | undefined => {
  const o = obj(v); const value = num(o.value); const u = unit(o.unit);
  return value && u ? { value, unit: u } : undefined;
};
const clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/** A host's file, reduced to the fields and words we know. Anything malformed
 *  is dropped rather than guessed at. Returns null if it is not a profile for
 *  this host at all. */
export function parseProfile(raw: unknown, hostId: string, capabilities: Set<string>, materials: Set<string>): Profile | null {
  const r = obj(raw);
  if (r.schema !== SCHEMA_ID || r.host !== hostId || !Array.isArray(r.tools)) return null;
  const tools: Tool[] = [];
  const seen = new Set<string>();
  for (const item of r.tools.slice(0, 1000)) {
    const t = obj(item);
    const id = str(t.id, 80); const name = str(t.name, 160); const capability = str(t.capability, 60);
    if (!id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || seen.has(id) || !name || !capability || !capabilities.has(capability)) continue;
    seen.add(id);
    const wa = obj(t.work_area); const waUnit = unit(wa.unit);
    const area = waUnit ? clean({ x: num(wa.x), y: num(wa.y), z: num(wa.z), unit: waUnit }) : undefined;
    const rq = obj(t.requires);
    const requires = clean({
      badge: str(rq.badge, 160), prerequisites: list(rq.prerequisites),
      staff_present: typeof rq.staff_present === 'boolean' ? rq.staff_present : undefined, note: str(rq.note),
    });
    const st = obj(t.status); const state = str(st.state, 40);
    const thick = Array.isArray(t.max_thickness) ? t.max_thickness.slice(0, 40).flatMap((x) => {
      const o = obj(x); const m = str(o.material, 60); const l = length(o);
      return m && materials.has(m) && l ? [clean({ material: m, ...l, note: str(o.note) })] : [];
    }) : [];
    tools.push(clean({
      id, name, capability,
      machine: str(t.machine, 80), brand: str(t.brand, 120), model: str(t.model, 120),
      count: Number.isInteger(t.count) ? num(t.count) : undefined, url: url(t.url),
      work_area: area && (area.x || area.y || area.z) ? area : undefined,
      materials: list(t.materials, materials), materials_prohibited: list(t.materials_prohibited, materials),
      materials_note: str(t.materials_note), max_thickness: thick.length ? thick : undefined,
      tolerance: length(t.tolerance), min_feature: length(t.min_feature), power_w: num(t.power_w),
      file_formats: list(t.file_formats), software: list(t.software),
      requires: Object.keys(requires).length ? requires : undefined,
      cost_note: str(t.cost_note), jobs_for_others: typeof t.jobs_for_others === 'boolean' ? t.jobs_for_others : undefined,
      status: state && ['usable', 'reported_problem', 'down', 'unknown'].includes(state)
        ? clean({ state, label: str(st.label, 80), as_of: str(st.as_of, 40) }) : undefined,
      notes: str(t.notes), source: url(t.source), checked: str(t.checked, 40), confirmed_by: str(t.confirmed_by, 160),
    }));
  }
  const needs = (Array.isArray(r.needs) ? r.needs.slice(0, 200) : []).flatMap((x) => {
    const o = obj(x); const name = str(o.name, 160); const c = str(o.capability, 60);
    return name ? [clean({ name, capability: c && capabilities.has(c) ? c : undefined, note: str(o.note), url: url(o.url) })] : [];
  });
  return clean({
    schema: SCHEMA_ID, host: hostId, updated: str(r.updated, 40) ?? '', license: str(r.license, 120),
    tools, needs: needs.length ? needs : undefined, gaps: list(r.gaps),
  });
}

/** The host's own file is the authority on which tools it has and on every
 *  field it fills in. Our stored copy only supplies fields the host left out. */
export function mergeProfiles(stored: Profile | undefined, live: Profile): Profile {
  const old = new Map((stored?.tools ?? []).map((t) => [t.id, t]));
  return {
    ...live,
    tools: live.tools.map((t) => {
      const o = old.get(t.id);
      if (!o) return t;
      const m = { ...o, ...t };
      // A status the host no longer publishes is not one we may keep repeating.
      if (!t.status) delete m.status;
      // If the host changed what the machine takes, an old ban or limit of ours
      // still stands until they publish their own: dropping it is the unsafe way.
      return m;
    }),
  };
}

// ---------- distance ----------

export function miles(a: [number, number], b: [number, number]): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b[0] - a[0]) * r) / 2) ** 2
    + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(((b[1] - a[1]) * r) / 2) ** 2;
  return 7917.5 * Math.asin(Math.sqrt(h));
}

/** "06510" or "41.3,-72.9". */
export function parsePlace(near: string, zips: Directory['zips']): [number, number] | null {
  const s = near.trim();
  if (/^\d{5}$/.test(s)) return zips[s] ?? null;
  const m = /^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(s);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

// ---------- status ----------

export const STATUS_DAYS = 7;
/** What we may say about whether a tool is working right now. */
export function currentState(t: Tool, now: number): { state: string; note: string } {
  const s = t.status;
  if (!s) return { state: 'unknown', note: 'No status published.' };
  const at = s.as_of ? Date.parse(s.as_of) : NaN;
  if (!Number.isFinite(at) || now - at > STATUS_DAYS * 86_400_000) {
    return { state: 'unknown', note: `Last known status "${s.label ?? s.state}"${s.as_of ? ` on ${s.as_of.slice(0, 10)}` : ''}; too old to rely on.` };
  }
  return { state: s.state, note: `${s.label ?? s.state}, as of ${s.as_of!.slice(0, 10)}.` };
}

// ---------- does this part fit this machine? ----------

/** Machines that cut a flat outline: length and width go on the bed, thickness is the stock. */
export const SHEET = new Set(['laser_cutting', 'laser_fiber', 'waterjet', 'plasma_cutting', 'cnc_router', 'vinyl_cutting', 'large_format_printing']);
/** Machines with a working volume: the part may be turned any way up. */
export const VOLUME = new Set(['three_d_printing_fdm', 'three_d_printing_resin', 'three_d_printing_powder', 'cnc_mill']);

export interface Part { material?: string; length?: number; width?: number; thickness?: number; unit: Unit; tolerance?: number }
/** fits_maker_spec: nothing rules it out, but at least one limit is the maker's
 *  figure for that model and the host has not said it holds for theirs. */
export type Verdict = 'fits' | 'fits_maker_spec' | 'unknown' | 'does_not_fit';
export interface Check { verdict: Verdict; blocks: string[]; unknown: string[]; ok: string[]; maker: string[] }

const show = (mm: number, u: Unit) => (u === 'in' ? `${Math.round((mm / 25.4) * 1000) / 1000} in` : `${Math.round(mm * 100) / 100} mm`);

export function checkPart(t: Tool, p: Part, materials: Vocab[], machines: Machine[] = []): Check {
  const blocks: string[] = []; const unknown: string[] = []; const ok: string[] = []; const maker: string[] = [];
  const spec = machines.find((x) => x.id === t.machine);
  // Every use of the maker's figure is marked, so nobody takes it for the host's word.
  const by_maker = spec ? ` (${spec.brand}'s figure for the ${spec.model}, not confirmed by the host)` : '';
  const pass = (msg: string, fromMaker: boolean) => (fromMaker ? maker.push(msg.replace(/\.$/, `${by_maker}.`)) : ok.push(msg));
  const mm = (v: number | undefined) => (v === undefined ? undefined : toMm(v, p.unit));
  const by = new Map(materials.map((m) => [m.id, m]));
  const name = (id: string) => by.get(id)?.label ?? id;
  const EPS = 0.01;

  if (p.material) {
    const m = p.material; const parent = by.get(m)?.parent;
    const children = materials.filter((x) => x.parent === m).map((x) => x.id);
    const banned = (t.materials_prohibited ?? []);
    if (banned.includes(m) || (parent && banned.includes(parent))) {
      blocks.push(`${name(m)} must not be used in this tool.${t.materials_note ? ` ${t.materials_note}` : ''}`);
    } else if (banned.some((b) => children.includes(b))) {
      unknown.push(`Some kinds of ${name(m).toLowerCase()} are prohibited (${banned.filter((b) => children.includes(b)).map(name).join(', ')}); say which kind.`);
    } else if (t.materials?.includes(m)) ok.push(`Takes ${name(m).toLowerCase()}.`);
    else if (parent && t.materials?.includes(parent)) ok.push(`Takes ${name(parent).toLowerCase()} generally; confirm for ${name(m).toLowerCase()}.`);
    else if (spec?.materials?.includes(m)) pass(`Takes ${name(m).toLowerCase()}.`, true);
    else if (parent && spec?.materials?.includes(parent)) pass(`Takes ${name(parent).toLowerCase()} generally; confirm for ${name(m).toLowerCase()}.`, true);
    else unknown.push(t.materials ? `${name(m)} is not on the host's list for this tool, and not prohibited either.` : 'The host has not published which materials this tool takes.');
  } else unknown.push('No material given, so material was not checked.');

  const L = mm(p.length); const W = mm(p.width); const T = mm(p.thickness);
  const a = t.work_area ?? spec?.work_area; const areaByMaker = !t.work_area;
  const says = areaByMaker ? by_maker : '';
  const ax = a?.x && toMm(a.x, a.unit); const ay = a?.y && toMm(a.y, a.unit); const az = a?.z && toMm(a.z, a.unit);
  if (SHEET.has(t.capability)) {
    if (L || W) {
      if (ax && ay) {
        const part = [L ?? 0, W ?? 0].sort((x, y) => y - x); const bed = [ax, ay].sort((x, y) => y - x);
        const bedText = `${show(bed[0], a!.unit)} × ${show(bed[1], a!.unit)}`;
        // A longer piece may still pass through or be cut in sections, so say "in one piece".
        if (part[0] > bed[0] + EPS || part[1] > bed[1] + EPS) blocks.push(`Too big to cut in one piece: the bed is ${bedText}${says}.`);
        else if (!L || !W) unknown.push('Give both length and width to check the bed size.');
        else pass(`Fits the ${bedText} bed.`, areaByMaker);
      } else unknown.push('Bed size is not published.');
    } else unknown.push('No length and width given, so size was not checked.');
    if (T) {
      const about = (list: Tool['max_thickness']) => (list ?? []).filter((x) => x.material === p.material || x.material === by.get(p.material ?? '')?.parent);
      const own = about(t.max_thickness); const limits = own.length ? own : about(spec?.max_thickness); const limitByMaker = !own.length;
      if (az && T > az + EPS) blocks.push(`Thicker than the ${show(az, a!.unit)} clearance${says}.`);
      else if (limits.length) {
        const exact = limits.find((x) => x.material === p.material) ?? limits[0];
        const max = toMm(exact.value, exact.unit);
        if (T > max + EPS) blocks.push(`Published limit for ${name(exact.material).toLowerCase()} is ${show(max, exact.unit)}${exact.note ? ` (${exact.note})` : ''}${limitByMaker ? by_maker : ''}.`);
        else pass(`Within the published ${show(max, exact.unit)} limit for ${name(exact.material).toLowerCase()}${exact.note ? ` (${exact.note})` : ''}.`, limitByMaker);
      } else unknown.push('No published thickness limit for this material.');
    } else unknown.push('No thickness given, so thickness was not checked.');
  } else if (VOLUME.has(t.capability)) {
    const part = [L, W, T].filter((x): x is number => !!x).sort((x, y) => y - x);
    const box = [ax, ay, az].filter((x): x is number => !!x).sort((x, y) => y - x);
    if (!part.length) unknown.push('No size given, so size was not checked.');
    else if (box.length < 3) unknown.push('Working volume is not published.');
    else {
      const text = box.map((b) => show(b, a!.unit)).join(' × ');
      if (part.some((d, i) => d > box[i] + EPS)) blocks.push(`Too big in one piece: the working volume is ${text}${says}.`);
      else if (part.length < 3) unknown.push('Give length, width and thickness to check the working volume.');
      else pass(`Fits the ${text} volume.`, areaByMaker);
    }
  } else unknown.push('Manual or mixed tool: whether a part can be made here depends on setup and skill, so ask the host.');

  if (p.tolerance) {
    if (!t.tolerance) unknown.push('The accuracy people get on this tool is not published.');
    else {
      const got = toMm(t.tolerance.value, t.tolerance.unit);
      if (got > toMm(p.tolerance, p.unit) + 0.0005) blocks.push(`Expect about ±${show(got, t.tolerance.unit)}, looser than you asked for.`);
      else ok.push(`Expect about ±${show(got, t.tolerance.unit)}.`);
    }
  }
  return { verdict: blocks.length ? 'does_not_fit' : unknown.length ? 'unknown' : maker.length ? 'fits_maker_spec' : 'fits', blocks, unknown, ok, maker };
}

// ---------- text search ----------

const words = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);

/** Every word must appear somewhere in the tool; more of them in the name ranks higher. 0 = no match. */
export function score(t: Tool, query: string, capabilities: Vocab[], materials: Vocab[]): number {
  const q = words(query);
  if (!q.length) return 1;
  const label = (v: Vocab[], id: string) => v.find((x) => x.id === id)?.label ?? id;
  const title = words([t.name, t.brand, t.model].join(' ')).join(' ');
  const rest = words([label(capabilities, t.capability), t.capability, t.notes, t.requires?.badge,
    ...(t.materials ?? []).map((m) => label(materials, m)), ...(t.file_formats ?? [])].join(' ')).join(' ');
  let s = 0;
  for (const w of q) {
    if (title.includes(w)) s += 3;
    else if (rest.includes(w)) s += 1;
    else return 0;
  }
  return s;
}

/** Fields a designer needs that nobody has filled in, most useful first. */
export function missingFacts(t: Tool): string[] {
  const out: string[] = [];
  if (SHEET.has(t.capability) || VOLUME.has(t.capability)) {
    if (!t.work_area) out.push('work area');
    if (!t.materials) out.push('materials');
    if (SHEET.has(t.capability) && !t.max_thickness) out.push('maximum thickness');
    if (!t.tolerance) out.push('tolerance');
    if (!t.file_formats) out.push('file formats');
  }
  if (!t.requires) out.push('training required');
  return out;
}
