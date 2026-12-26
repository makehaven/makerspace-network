#!/usr/bin/env node
// Validates every record in data/spaces and data/regions against the schema's
// required fields and the controlled vocabularies in data/schema/enums.json.
// Dependency-free on purpose: the data layer must be checkable by anyone with
// node installed, before any of the site tooling exists.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));

const enums = read('data/schema/enums.json');
const schema = read('data/schema/space.schema.json');
const ids = (name) => new Set((enums[name] ?? []).map((e) => e.id));
// Kept so older records still validate and still have labels; new data should not use them.
const deprecated = (name) => new Set((enums[name] ?? []).filter((e) => e.deprecated).map((e) => e.id));

// Which enum guards which field. The schema records this as $comment because
// JSON Schema has no way to reference an external vocabulary by name.
const ENUM_FIELDS = [
  ['kind', 'SpaceKind', (s) => [s.kind]],
  ['status', 'OperatingStatus', (s) => [s.status]],
  ['capabilities', 'Capability', (s) => s.capabilities ?? []],
  ['operations.access_model', 'AccessModel', (s) => [s.operations?.access_model]],
  ['operations.tax_status', 'TaxStatus', (s) => [s.operations?.tax_status]],
  ['operations.membership_models', 'MembershipModel', (s) => s.operations?.membership_models ?? []],
  ['operations.eligibility', 'Eligibility', (s) => [s.operations?.eligibility]],
  ['capability_levels{}', 'CapabilityLevel', (s) => Object.values(s.capability_levels ?? {})],
  ['capability_levels keys', 'Capability', (s) => Object.keys(s.capability_levels ?? {})],
  ['operations.minor_policy', 'MinorPolicy', (s) => [s.operations?.minor_policy]],
  ['size_tier', 'SizeTier', (s) => [s.size_tier]],
  ['verification.status', 'VerificationStatus', (s) => [s.verification?.status]],
  ['sources[].system', 'SourceSystem', (s) => (s.sources ?? []).map((x) => x.system)],
  ['external_refs[].system', 'SourceSystem', (s) => (s.external_refs ?? []).map((x) => x.system)],
  ['equipment[].capability', 'Capability', (s) => (s.equipment ?? []).map((x) => x.capability)],
  ['key_machines', 'KeyMachine', (s) => s.key_machines ?? []],
];

const regionIds = new Set(
  readdirSync(join(root, 'data/regions'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => read(`data/regions/${f}`).id),
);

const errors = [];
const warnings = [];

// The key-machine list points into Capability and the directory's six areas.
const AREAS = new Set(['woodworking', 'metalworking', 'textiles', 'electronics', 'digital_fabrication', 'craft']);
for (const m of enums.KeyMachine ?? []) {
  if (m.capability && !ids('Capability').has(m.capability)) errors.push(`enums KeyMachine ${m.id}: capability "${m.capability}" is not in Capability`);
  if (!(m.areas ?? []).length || m.areas.some((a) => !AREAS.has(a))) errors.push(`enums KeyMachine ${m.id}: areas must be some of ${[...AREAS].join(', ')}`);
}
const spaceIds = new Set();
let count = 0;

for (const file of readdirSync(join(root, 'data/spaces')).filter((f) => f.endsWith('.json'))) {
  const s = read(`data/spaces/${file}`);
  const at = (msg) => errors.push(`${file}: ${msg}`);
  spaceIds.add(s.id);
  count++;

  for (const req of schema.required) {
    if (s[req] === undefined) at(`missing required field "${req}"`);
  }

  if (s.id !== file.replace(/\.json$/, '')) at(`id "${s.id}" does not match filename`);
  if (s.id && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.id)) at(`id "${s.id}" is not a valid slug`);

  for (const [path, enumName, get] of ENUM_FIELDS) {
    const allowed = ids(enumName);
    for (const v of get(s)) {
      if (v !== undefined && v !== null && !allowed.has(v)) {
        at(`${path}: "${v}" is not in the ${enumName} vocabulary`);
      } else if (v != null && deprecated(enumName).has(v)) {
        warnings.push(`${file}: ${path}: "${v}" is deprecated in ${enumName}; use ${(enums[enumName].find((e) => e.id === v).replaced_by ?? []).join(' or ') || 'nothing'} instead`);
      }
    }
  }
  for (const c of Object.keys(s.capability_levels ?? {})) {
    if (!(s.capabilities ?? []).includes(c)) at(`capability_levels: "${c}" has a level but is not in capabilities`);
  }
  // A ticked machine implies its capability, so the directory's capability
  // filters and its key-machine ranking never disagree about a space.
  const machineCap = new Map((enums.KeyMachine ?? []).map((m) => [m.id, m.capability]));
  for (const m of s.key_machines ?? []) {
    const c = machineCap.get(m);
    if (c && !(s.capabilities ?? []).includes(c)) at(`key_machines: "${m}" implies capability "${c}", which is not in capabilities`);
  }

  for (const r of s.region_ids ?? []) {
    if (!regionIds.has(r)) at(`region_ids: unknown region "${r}"`);
  }
  // A space outside any region is fine (the network comes first, regions on
  // request) but it must at least say which state it is in, or nobody can
  // convene it.
  if (!(s.region_ids ?? []).length && !s.address?.region) {
    at('no region_ids and no address.region — a space outside a region must name its state');
  }

  const known = new Set(Object.keys(schema.properties));
  for (const k of Object.keys(s)) if (!known.has(k)) at(`unknown field "${k}"`);

  // Not errors — a record with honest gaps is publishable, a record that
  // quietly omits them is not. This is the whole point of the OKW provenance
  // model; see docs/INTEROP.md.
  const gaps = s.verification?.gaps ?? [];

  // A closed space is history, not a stub waiting to be finished. Prompting
  // someone to go and find its missing website would be asking them to fill in
  // a blank that no longer has an answer.
  if (s.status === 'closed') continue;

  const hasAddress = s.address?.street && s.address?.latitude !== undefined;
  if (!hasAddress && !gaps.some((g) => /address|coordinate/i.test(g))) {
    warnings.push(`${file}: no street address or coordinates, and verification.gaps does not say so`);
  }
  if (!s.contact?.website && !gaps.some((g) => /website/i.test(g))) {
    warnings.push(`${file}: no website, and verification.gaps does not say so`);
  }
}

// --- Achievement definitions ---
const achDir = join(root, 'data/achievements');
const achSchema = read('data/schema/achievement.schema.json');
const achievements = new Map();
let achCount = 0;

for (const file of readdirSync(achDir).filter((f) => f.endsWith('.json'))) {
  const a = read(`data/achievements/${file}`);
  const at = (msg) => errors.push(`${file}: ${msg}`);
  achCount++;

  for (const req of achSchema.required) {
    if (a[req] === undefined) at(`missing required field "${req}"`);
  }
  if (`${a.id}.v${a.version}.json` !== file) at(`filename should be ${a.id}.v${a.version}.json`);
  if (!ids('Capability').has(a.capability) && a.capability !== undefined) {
    at(`capability: "${a.capability}" is not in the Capability vocabulary`);
  }

  const seen = new Set();
  for (const c of a.competencies ?? []) {
    if (seen.has(c.id)) at(`duplicate competency id "${c.id}"`);
    seen.add(c.id);
  }
  achievements.set(`${a.id}/v${a.version}`, a);

  // A definition nobody outside its author has reviewed is a draft, whatever it says.
  if (a.status === 'published' && (a.authors ?? []).length < 2) {
    at(`status "published" but fewer than two authoring spaces — a definition written by one space is a draft`);
  }
}

// --- Local badge alignments ---
const alignSchema = read('data/schema/alignment.schema.json');
let alignCount = 0;

for (const file of readdirSync(join(root, 'data/alignments')).filter((f) => f.endsWith('.json'))) {
  const al = read(`data/alignments/${file}`);
  const at = (msg) => errors.push(`${file}: ${msg}`);
  alignCount++;

  for (const req of alignSchema.required) {
    if (al[req] === undefined) at(`missing required field "${req}"`);
  }
  if (al.space_id && !spaceIds.has(al.space_id)) at(`space_id "${al.space_id}" has no record in data/spaces/`);

  for (const a of al.alignments ?? []) {
    const def = achievements.get(a.achievement);
    if (!def) { at(`unknown achievement "${a.achievement}"`); continue; }

    const covered = new Map((a.coverage ?? []).map((c) => [c.competency, c]));
    for (const c of def.competencies) {
      if (!covered.has(c.id)) {
        warnings.push(`${file}: ${a.local_badge} — competency ${c.id} not addressed (treated as unknown)`);
      }
    }
    for (const c of a.coverage ?? []) {
      if (!def.competencies.some((d) => d.id === c.competency)) {
        at(`${a.local_badge}: coverage references "${c.competency}", not in ${a.achievement}`);
      }
    }
    if (a.brand_delta && !(def.brand_deltas ?? []).some((b) => b.key === a.brand_delta)) {
      at(`${a.local_badge}: brand_delta "${a.brand_delta}" is not defined on ${a.achievement}`);
    }

    // The gate that makes "aligned" mean something.
    if (a.status === 'aligned') {
      for (const c of def.competencies.filter((d) => d.critical)) {
        const cov = covered.get(c.id);
        if (!cov || cov.covered !== 'yes') {
          at(`${a.local_badge}: status "aligned" but critical competency ${c.id} is "${cov?.covered ?? 'unknown'}"`);
        }
      }
      if (!al.reviewed_with) at(`${a.local_badge}: status "aligned" requires reviewed_with — someone at the space must have confirmed it`);
    }
  }
}

// --- Fabrication partners ---
const fabIds = new Set();
const fabDir = join(root, 'data/fabricators');
for (const file of existsSync(fabDir) ? readdirSync(fabDir).filter((f) => f.endsWith('.json')) : []) {
  const f = read(`data/fabricators/${file}`);
  const at = (msg) => errors.push(`fabricators/${file}: ${msg}`);
  const fs = read('data/schema/fabricator.schema.json');
  for (const req of fs.required) if (f[req] === undefined) at(`missing required field "${req}"`);
  for (const k of Object.keys(f)) if (!fs.properties[k]) at(`unknown field "${k}"`);
  if (f.id !== file.replace(/\.json$/, '')) at(`id "${f.id}" does not match filename`);
  if (spaceIds.has(f.id)) at(`id "${f.id}" is already a makerspace`);
  if (!ids('FabricatorKind').has(f.kind)) at(`kind: "${f.kind}" is not in the FabricatorKind vocabulary`);
  for (const c of f.capabilities ?? []) if (!ids('Capability').has(c)) at(`capabilities: "${c}" is not in the Capability vocabulary`);
  fabIds.add(f.id);
}

// --- Machine models ---
const machines = new Map();
for (const x of read('data/machines.json').machines) {
  const at = (msg) => errors.push(`machines.json ${x.id}: ${msg}`);
  for (const req of ['id', 'brand', 'model', 'capability', 'source', 'checked']) if (!x[req]) at(`missing "${req}"`);
  if (machines.has(x.id)) at('duplicate id');
  if (!ids('Capability').has(x.capability)) at(`capability "${x.capability}" is not in the vocabulary`);
  for (const c of [...(x.materials ?? []), ...(x.max_thickness ?? []).map((l) => l.material)]) if (!ids('MaterialClass').has(c)) at(`material "${c}" is not in the vocabulary`);
  machines.set(x.id, x);
}

// --- Tool profiles ---
// Machines get cut into real material on the strength of these, so every tool
// must say where its facts came from, and no material may be both allowed and banned.
const toolSchema = read('data/schema/tool-profile.schema.json');
const toolFields = toolSchema.$defs.tool.properties;
let toolCount = 0;
for (const file of readdirSync(join(root, 'data/tools')).filter((f) => f.endsWith('.json'))) {
  const p = read(`data/tools/${file}`);
  const at = (msg) => errors.push(`tools/${file}: ${msg}`);
  for (const req of toolSchema.required) if (p[req] === undefined) at(`missing required field "${req}"`);
  for (const k of Object.keys(p)) if (!toolSchema.properties[k]) at(`unknown field "${k}"`);
  if (p.schema !== toolSchema.properties.schema.const) at('wrong schema');
  if (p.host !== file.replace(/\.json$/, '')) at(`host "${p.host}" does not match filename`);
  if (!spaceIds.has(p.host) && !fabIds.has(p.host)) at(`host "${p.host}" is not in data/spaces or data/fabricators`);
  const host = spaceIds.has(p.host) ? read(`data/spaces/${p.host}.json`) : fabIds.has(p.host) ? read(`data/fabricators/${p.host}.json`) : null;
  const caps = ids('Capability'); const mats = ids('MaterialClass');
  const seen = new Set();
  for (const t of p.tools ?? []) {
    toolCount++;
    const on = (msg) => at(`${t.id ?? t.name}: ${msg}`);
    for (const req of toolSchema.$defs.tool.required) if (!t[req]) on(`missing "${req}"`);
    for (const k of Object.keys(t)) if (!toolFields[k]) on(`unknown field "${k}"`);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t.id ?? '')) on('id is not a valid slug');
    if (seen.has(t.id)) on('duplicate id');
    seen.add(t.id);
    if (!caps.has(t.capability)) on(`capability "${t.capability}" is not in the vocabulary`);
    else if (host && t.status?.state !== 'down' && !(host.capabilities ?? []).includes(t.capability)) on(`${p.host}'s record does not list the capability "${t.capability}"`);
    for (const m of [...(t.materials ?? []), ...(t.materials_prohibited ?? []), ...(t.max_thickness ?? []).map((x) => x.material)]) if (!mats.has(m)) on(`material "${m}" is not in the vocabulary`);
    for (const m of t.materials ?? []) if ((t.materials_prohibited ?? []).includes(m)) on(`"${m}" is both allowed and prohibited`);
    for (const l of [t.work_area, t.tolerance, t.min_feature, ...(t.max_thickness ?? [])].filter(Boolean)) if (!['in', 'mm'].includes(l.unit)) on(`unit "${l.unit}" must be in or mm`);
    if (t.status && !ids('ToolState').has(t.status.state)) on(`status "${t.status.state}" is not in the vocabulary`);
    if (!t.source && !t.confirmed_by) on('no source, and nobody at the host has confirmed it');
    if (!t.checked) on('no checked date');
    if (t.machine && machines.get(t.machine)?.capability !== t.capability) on(`machine "${t.machine}" is not in machines.json under "${t.capability}"`);
  }
}

// --- Standards of Excellence framework ---
// Assessments are stored against a framework version, so a version's standard
// ids, domains and modules must stay internally consistent.
let stdCount = 0;
for (const file of readdirSync(join(root, 'data/standards')).filter((f) => /^framework\.v\d+\.json$/.test(f))) {
  const fw = read(`data/standards/${file}`);
  const at = (msg) => errors.push(`${file}: ${msg}`);
  if (file !== `framework.v${fw.version}.json`) at(`file name does not match version ${fw.version}`);
  const domains = new Set((fw.domains ?? []).map((d) => d.code));
  const modules = new Set((fw.modules ?? []).map((m) => m.id));
  const flags = new Set((fw.flags ?? []).map((f) => f.key));
  for (const m of fw.modules ?? []) if (!m.always && !flags.has(m.flag)) at(`module ${m.id}: unknown flag ${m.flag}`);
  const seen = new Set();
  for (const st of fw.standards ?? []) {
    if (seen.has(st.id)) at(`duplicate standard ${st.id}`);
    seen.add(st.id);
    if (!domains.has(st.domain)) at(`${st.id}: unknown domain ${st.domain}`);
    if (!modules.has(st.module)) at(`${st.id}: unknown module ${st.module}`);
    if (![1, 2, 3].includes(st.tier)) at(`${st.id}: tier must be 1–3`);
    if (!Array.isArray(st.anchors) || st.anchors.length !== 4 || st.anchors.some((a) => !a?.trim())) at(`${st.id}: needs four scoring anchors (0–3)`);
    if (!st.text?.trim()) at(`${st.id}: no text`);
  }
  for (const h of fw.health_check ?? []) if (!seen.has(h.standard)) at(`health check "${h.question}": unknown standard ${h.standard}`);
  stdCount += seen.size;
}

// ---------- event drafts ----------
// Prices and tiers reach real card charges, so their shape is worth checking
// here too, and a draft has to say what it has not settled.
let eventCount = 0;
const eventDir = join(root, 'data/events');
for (const file of readdirSync(eventDir).filter((f) => f.endsWith('.json'))) {
  const ev = read(`data/events/${file}`);
  const at = (m) => errors.push(`data/events/${file}: ${m}`);
  eventCount++;
  if (ev.id !== file.replace(/\.json$/, '')) at(`id "${ev.id}" does not match the filename`);
  if (ev.region_id && !regionIds.has(ev.region_id)) at(`unknown region ${ev.region_id}`);
  if (ev.status !== 'draft') at('a repository event must be status "draft"; publishing happens from Event admin');
  if (!Array.isArray(ev.sources) || !ev.sources.length) at('no sources');
  if (!Array.isArray(ev.gaps)) at('no gaps array');
  if (!Number.isInteger(ev.capacity) || ev.capacity < 1) at('capacity must be a positive integer');
  for (const [list, cents] of [[ev.tiers, 'price_cents'], [ev.sponsor_tiers, 'amount_cents']]) {
    const ids = new Set();
    for (const t of list ?? []) {
      if (ids.has(t.id)) at(`duplicate tier ${t.id}`);
      ids.add(t.id);
      if (!Number.isInteger(t[cents]) || t[cents] < 0) at(`tier ${t.id}: ${cents} must be whole cents`);
      if (t[cents] > 0 && t[cents] < 50) at(`tier ${t.id}: below Stripe's 50-cent minimum`);
    }
  }
  if ((ev.tiers ?? []).some((t) => t.price_cents === 0 && !t.requires_code)) warnings.push(`data/events/${file}: a free ticket with no code`);
  if ((ev.statement_descriptor ?? '').length > 22) at('statement_descriptor over 22 characters');
  // Stripe rejects these characters in a statement descriptor.
  if (/[<>\\'"*]/.test(ev.statement_descriptor ?? '')) at('statement_descriptor has a character Stripe refuses');
}

for (const w of warnings) console.warn(`  warn  ${w}`);
for (const e of errors) console.error(`  ERROR ${e}`);

console.log(
  `\n${count} spaces · ${regionIds.size} regions · ${achCount} achievements · ` +
    `${alignCount} alignment files · ${stdCount} standards · ${toolCount} tools · ${eventCount} events · ${errors.length} errors · ${warnings.length} warnings`,
);
process.exit(errors.length ? 1 : 0);
