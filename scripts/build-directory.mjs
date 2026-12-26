#!/usr/bin/env node
// Turns data/ into what the public tool search reads:
//
//   functions/data/directory.json      bundled with the MCP function
//   dist/data/v1/...                   the same facts as plain JSON files
//   dist/schema/tool-profile/0.1.0.json   the format a host publishes
//
//   node scripts/build-directory.mjs functions   (firebase predeploy)
//   node scripts/build-directory.mjs site        (npm run build)
//
// Only public fields are copied, by name. A new field in a space record stays
// out of here until someone adds it on purpose.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const all = (dir) => (existsSync(join(root, dir)) ? readdirSync(join(root, dir)).filter((f) => f.endsWith('.json')).map((f) => read(`${dir}/${f}`)) : []);
const SITE = 'https://makerspace.network';

export function buildDirectory(now = new Date()) {
  const enums = read('data/schema/enums.json');
  const label = (name, id) => (enums[name] ?? []).find((e) => e.id === id)?.label ?? id;
  const strip = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  const cost = (c) => {
    if (!c) return undefined;
    const range = [...new Set([c.min, c.max].filter((x) => x !== undefined))].map((x) => `$${x}`).join(' to ');
    return range ? `${range} a month${c.as_of ? ` (as of ${c.as_of})` : ''}` : undefined;
  };

  const spaces = all('data/spaces').filter((s) => s.status !== 'closed').map((s) => strip({
    id: s.id, name: s.name, type: 'makerspace', kind: label('SpaceKind', s.kind), summary: s.summary,
    website: s.contact?.website, locality: s.address?.locality, region: s.address?.region,
    latitude: s.address?.latitude, longitude: s.address?.longitude,
    eligibility: s.operations?.eligibility,
    access: s.operations?.access_model && label('AccessModel', s.operations.access_model),
    monthly_cost: cost(s.operations?.monthly_cost_usd),
    capabilities: s.capabilities ?? [], tools_url: s.endpoints?.tools, tool_mcp: s.endpoints?.tool_mcp,
    verification: label('VerificationStatus', s.verification.status), verified_on: s.verification.verified_on,
    page: `${SITE}/?page=space&space=${s.id}`,
  }));
  const fabricators = all('data/fabricators').map((f) => strip({
    id: f.id, name: f.name, type: 'fabricator', kind: label('FabricatorKind', f.kind), summary: f.summary,
    website: f.website, locality: f.locality, region: f.region, latitude: f.latitude, longitude: f.longitude,
    agreed: f.agreed, capabilities: f.capabilities ?? [], tools_url: f.endpoints?.tools, tool_mcp: f.endpoints?.tool_mcp,
    verification: label('VerificationStatus', f.verification.status), verified_on: f.verification.verified_on,
  }));
  const hosts = [...spaces, ...fabricators].sort((a, b) => a.name.localeCompare(b.name));
  const ids = new Set(hosts.map((h) => h.id));
  const profiles = Object.fromEntries(all('data/tools').filter((p) => ids.has(p.host)).map((p) => [p.host, p]));

  const zips = {};
  for (const [z, ll] of Object.entries(read('data/geo/us-ct-zcta.json').points)) zips[z] = ll;
  const vocab = (name) => enums[name].map(({ id, label: l, parent }) => strip({ id, label: l, parent }));
  return { built: now.toISOString(), hosts, profiles, capabilities: vocab('Capability'), materials: vocab('MaterialClass'), machines: read('data/machines.json').machines, zips };
}

function write(path, value) {
  const full = join(root, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, JSON.stringify(value, null, 1) + '\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const target = process.argv[2];
  const d = buildDirectory();
  if (target === 'functions') write('functions/data/directory.json', d);
  else if (target === 'site') {
    const licence = { license: 'CC BY-SA 4.0', attribution: 'Makerspace Network, https://makerspace.network', built: d.built };
    write('dist/data/v1/hosts.json', { ...licence, hosts: d.hosts.map((h) => ({ ...h, tool_count: d.profiles[h.id]?.tools.length ?? 0, tools: d.profiles[h.id] ? `${SITE}/data/v1/tools/${h.id}.json` : null })) });
    write('dist/data/v1/vocabularies.json', { ...licence, capabilities: d.capabilities, materials: d.materials });
    write('dist/data/v1/machines.json', { built: d.built, machines: d.machines });
    for (const [id, p] of Object.entries(d.profiles)) write(`dist/data/v1/tools/${id}.json`, p);
    write('dist/schema/tool-profile/0.1.0.json', read('data/schema/tool-profile.schema.json'));
  } else { console.error('usage: build-directory.mjs functions|site'); process.exit(1); }
  console.log(`${target}: ${d.hosts.length} hosts, ${Object.keys(d.profiles).length} tool profiles, ${Object.values(d.profiles).reduce((n, p) => n + p.tools.length, 0)} tools`);
}
