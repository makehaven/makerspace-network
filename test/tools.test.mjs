// The public tool search: what it says about a part, and how it treats a file
// some other organisation published. Run with: npm run test:tools
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer as http } from 'node:http';
import { readFileSync } from 'node:fs';

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const L = require('./lib/toolLogic.js');
const M = require('./lib/toolMcp.js');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { InMemoryTransport } = require('@modelcontextprotocol/sdk/inMemory.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');

const d = JSON.parse(readFileSync(new URL('../functions/data/directory.json', import.meta.url), 'utf8'));
const mh = (id) => d.profiles.makehaven.tools.find((t) => t.id === id);
const check = (t, p) => L.checkPart(t, p, d.materials, d.machines);
const NOW = Date.parse('2026-12-24T20:00:00Z');

test('laser: bed, thickness and banned materials', () => {
  const laser = mh('item-424');
  assert.equal(check(laser, { material: 'acrylic', length: 12, width: 8, thickness: 0.25, unit: 'in' }).verdict, 'fits');
  assert.equal(check(laser, { material: 'acrylic', length: 18, width: 30, thickness: 0.25, unit: 'in' }).verdict, 'fits', 'turned to fit');
  assert.equal(check(laser, { material: 'acrylic', length: 31, width: 8, thickness: 0.25, unit: 'in' }).verdict, 'does_not_fit');
  assert.equal(check(laser, { material: 'acrylic', length: 12, width: 8, thickness: 0.75, unit: 'in' }).verdict, 'does_not_fit');
  assert.equal(check(laser, { material: 'pvc', length: 1, width: 1, thickness: 0.1, unit: 'in' }).verdict, 'does_not_fit');
  assert.equal(check(laser, { material: 'plastic', length: 1, width: 1, thickness: 0.1, unit: 'in' }).verdict, 'unknown', '"plastic" could be PVC');
  assert.equal(check(laser, { material: 'glass', length: 1, width: 1, thickness: 0.1, unit: 'in' }).verdict, 'unknown', 'not listed is not no');
  assert.equal(check(laser, { material: 'acrylic', length: 304.8, width: 200, thickness: 6, unit: 'mm' }).verdict, 'fits', 'millimetres');
});

test('a missing fact is unknown, never yes', () => {
  const wj = check(mh('item-4553'), { material: 'aluminum', length: 20, width: 20, thickness: 0.5, unit: 'in' });
  assert.equal(wj.verdict, 'unknown');
  assert.equal(wj.unknown.length, 2);
  const laser = mh('item-424');
  assert.equal(check(laser, { material: 'acrylic', unit: 'in' }).verdict, 'unknown', 'no size given');
  assert.equal(check(laser, { material: 'acrylic', length: 5, unit: 'in' }).verdict, 'unknown');
  assert.equal(check(laser, { material: 'acrylic', length: 5, width: 5, thickness: 0.1, unit: 'in', tolerance: 0.005 }).verdict, 'unknown', 'tolerance asked, not published');
  assert.equal(check(mh('item-3740'), { material: 'steel', length: 1, width: 1, thickness: 1, unit: 'in' }).verdict, 'unknown', 'manual lathe');
});

test('maker specs fill gaps, say so, and never outrank the host', () => {
  const mill = check(mh('item-589'), { material: 'aluminum', length: 6, width: 5, thickness: 2, unit: 'in' });
  assert.equal(mill.verdict, 'fits_maker_spec');
  assert.match(mill.maker[0], /Tormach's figure for the PCNC 440, not confirmed by the host/);
  assert.equal(check(mh('item-589'), { material: 'aluminum', length: 12, width: 5, thickness: 2, unit: 'in' }).verdict, 'does_not_fit');
  const jet = d.profiles['unh-schaub-makerspace'].tools.find((t) => t.machine === 'omax-protomax');
  assert.equal(check(jet, { material: 'aluminum', length: 10, width: 10, thickness: 0.5, unit: 'in' }).verdict, 'fits_maker_spec');
  assert.equal(check({ ...jet, work_area: { x: 6, y: 6, unit: 'in' } }, { material: 'aluminum', length: 10, width: 10, thickness: 0.5, unit: 'in' }).verdict, 'does_not_fit', 'the host says smaller');
  assert.equal(check({ ...jet, materials_prohibited: ['aluminum'], materials: undefined }, { material: 'aluminum', length: 1, width: 1, thickness: 0.5, unit: 'in' }).verdict, 'does_not_fit', 'a host ban wins');
  assert.equal(check(mh('item-25299'), { material: 'petg', length: 300, width: 300, thickness: 300, unit: 'mm' }).verdict, 'unknown', 'what the store stocks is not a limit, and nobody lists PETG');
});

test('printers: any way up, in millimetres', () => {
  const mf = mh('item-3925');
  assert.equal(check(mf, { material: 'nylon', length: 150, width: 130, thickness: 300, unit: 'mm' }).verdict, 'fits');
  assert.equal(check(mf, { material: 'nylon', length: 150, width: 140, thickness: 300, unit: 'mm' }).verdict, 'does_not_fit', '140 mm is over the 132 mm axis whichever way it lies');
});

test('real records: Wallingford takes acrylic and no other plastic; Westport prints to its published volume', () => {
  const find = (h, id) => d.profiles[h].tools.find((t) => t.id === id);
  const w = find('wallingford-collaboratory', 'epilog-fusion-pro-24-laser-cutter');
  assert.equal(check(w, { material: 'acrylic', length: 20, width: 20, thickness: 0.25, unit: 'in' }).verdict, 'fits');
  assert.equal(check(w, { material: 'polycarbonate', length: 2, width: 2, thickness: 0.1, unit: 'in' }).verdict, 'does_not_fit');
  const s5 = find('westport-library', 'ultimaker-s5');
  assert.equal(check(s5, { material: 'pla', length: 320, width: 230, thickness: 100, unit: 'mm' }).verdict, 'fits');
  assert.equal(check(s5, { material: 'pla', length: 340, width: 100, thickness: 100, unit: 'mm' }).verdict, 'does_not_fit');
});

test('an old status is not a status', () => {
  const t = { status: { state: 'usable', label: 'Operational', as_of: '2026-12-23' } };
  assert.equal(L.currentState(t, NOW).state, 'usable');
  assert.equal(L.currentState(t, NOW + 9 * 86400e3).state, 'unknown');
  assert.equal(L.currentState({}, NOW).state, 'unknown');
});

const caps = new Set(d.capabilities.map((c) => c.id)); const mats = new Set(d.materials.map((m) => m.id));
const file = (tools, extra = {}) => ({ schema: L.SCHEMA_ID, host: 'makehaven', updated: '2027-01-01', tools, ...extra });

test('a published file is reduced to what we know', () => {
  assert.equal(L.parseProfile(file([], { host: 'nesit' }), 'makehaven', caps, mats), null, 'someone else\'s file');
  assert.equal(L.parseProfile('hello', 'makehaven', caps, mats), null);
  const p = L.parseProfile(file([
    { id: 'ok', name: 'Laser\u202e\n one', capability: 'laser_cutting', url: 'javascript:alert(1)', materials: ['acrylic', 'unobtainium'], work_area: { x: -4, y: 'wide', unit: 'in' }, extra: 1, notes: 'x'.repeat(5000) },
    { id: 'ok', name: 'Duplicate', capability: 'laser_cutting' }, { id: 'BAD ID', name: 'x', capability: 'laser_cutting' }, { id: 'c', name: 'x', capability: 'teleport' }, null,
  ]), 'makehaven', caps, mats);
  assert.equal(p.tools.length, 1);
  assert.deepEqual(Object.keys(p.tools[0]).sort(), ['capability', 'id', 'materials', 'name', 'notes']);
  assert.equal(p.tools[0].name, 'Laser one');
  assert.equal(p.tools[0].notes.length, 600);
  assert.deepEqual(p.tools[0].materials, ['acrylic']);
});

test('the host outranks our copy, field by field, and bans survive', () => {
  const live = L.parseProfile(file([{ id: 'item-424', name: 'Lasers', capability: 'laser_cutting', work_area: { x: 32, y: 18, unit: 'in' } }]), 'makehaven', caps, mats);
  const m = L.mergeProfiles(d.profiles.makehaven, live);
  assert.equal(m.tools.length, 1, 'a tool the host dropped is gone');
  assert.equal(m.tools[0].work_area.x, 32);
  assert.ok(m.tools[0].materials_prohibited.includes('pvc'));
  assert.equal(m.tools[0].status, undefined, 'our old status is not carried over');
});

async function connect(tools) {
  const server = M.createServer(tools, () => NOW);
  const client = new Client({ name: 'test', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  const call = async (name, args = {}) => { const r = await client.callTool({ name, arguments: args }); return { error: r.isError, text: r.content[0].text, get json() { return JSON.parse(r.content[0].text); } }; };
  return { client, call };
}

test('MCP: read-only tools, and answers a designer can use', async () => {
  const { client, call } = await connect(new M.Tools(d));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ['check_part', 'find_hosts', 'find_tools', 'get_host', 'get_tool', 'list_capabilities']);
  assert.ok(tools.every((t) => t.annotations.readOnlyHint));
  assert.match(client.getInstructions(), /unknown/);

  const part = (await call('check_part', { capability: 'laser_cutting', material: 'acrylic', length: 12, width: 8, thickness: 0.25, unit: 'in', near: '06510' })).json;
  assert.equal(part.machines[0].host, 'makehaven');
  assert.equal(part.machines[0].verdict, 'fits');
  assert.equal(part.machines[0].training.badge, 'Laser Cutter');
  assert.ok(part.also_have_this_process_but_no_details.includes('hand-made-madison'));
  assert.equal(part.machines.find((m) => m.host === 'shu-makerspace').verdict, 'unknown', 'a machine with no published limits');

  const wj = (await call('find_hosts', { capability: 'waterjet', near: '06510', open_to_anyone: true })).json;
  assert.equal(wj.hosts[0].host, 'makehaven', 'a waterjet search finds MakeHaven');
  assert.ok(!wj.hosts.some((h) => h.host === 'unh-schaub-makerspace'), 'university-only space left out');
  assert.ok(!(await call('find_hosts')).json.hosts.some((h) => h.host === 'ct-hackerspace'), 'closed space left out');

  const tor = (await call('find_tools', { query: 'tormach' })).json;
  assert.equal(tor.total, 2);
  assert.ok((await call('get_tool', { host: 'makehaven', tool: 'item-589' })).json.tool.not_published.includes('work area'));
  assert.equal((await call('get_host', { host: 'nowhere' })).error, true);
  assert.match((await call('find_hosts', { near: 'Boston' })).json.note, /distance was ignored/);
  assert.equal((await call('find_hosts', { capability: 'teleport' })).error, true);
  // Nothing private is even in the bundle.
  assert.ok(!/uid"|assessment|roster|@/.test(JSON.stringify(d.hosts)), 'no people or contacts in the bundle');
});

test('MCP: a host\'s live file is used, and an outage falls back', async () => {
  const dir = structuredClone(d);
  dir.hosts.find((h) => h.id === 'makehaven').tools_url = 'https://example.test/live.json';
  const live = file([{ id: 'item-424', name: 'Lasers', capability: 'laser_cutting', status: { state: 'down', label: 'Offline', as_of: '2026-12-24' } }]);
  const a = await connect(new M.Tools(dir, async () => live));
  assert.match((await a.call('get_host', { host: 'makehaven' })).json.tool_list, /Published by the host/);
  assert.equal((await a.call('get_tool', { host: 'makehaven', tool: 'item-424' })).json.tool.status.state, 'down');
  dir.hosts.find((h) => h.id === 'makehaven').tools_url = 'https://example.test/broken.json';
  const b = await connect(new M.Tools(dir, async () => { throw new Error('down'); }));
  const h = (await b.call('get_host', { host: 'makehaven' })).json;
  assert.match(h.tool_list, /could not be read/);
  assert.ok(h.tools.length > 100);
});

test('MCP: a fabrication partner is a host too, and says if it has not agreed', async () => {
  const dir = structuredClone(d);
  dir.hosts.push({ id: 'acme', name: 'Acme Laser', type: 'fabricator', kind: 'Local fabrication shop', agreed: false, capabilities: ['laser_fiber'], verification: 'Imported' });
  dir.profiles.acme = { schema: L.SCHEMA_ID, host: 'acme', updated: '2026-12-24', tools: [{ id: 'f', name: 'Fiber laser', capability: 'laser_fiber', work_area: { x: 120, y: 60, unit: 'in' }, materials: ['metal'], max_thickness: [{ material: 'steel', value: 0.5, unit: 'in' }] }] };
  const { call } = await connect(new M.Tools(dir));
  const r = (await call('check_part', { capability: 'laser_fiber', material: 'steel', length: 90, width: 40, thickness: 0.25, unit: 'in' })).json;
  assert.equal(r.machines[0].verdict, 'fits');
  assert.match(r.machines[0].note, /has not joined/);
});

test('the staff assistant keeps /mcp, and ours has its own address', () => {
  const site = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8')).hosting.find((h) => h.target === 'site');
  const to = (source) => site.rewrites.find((r) => r.source === source)?.function?.functionId;
  assert.equal(to('/mcp'), 'assistant');
  assert.equal(to('/tools/mcp'), 'toolSearchMcp');
});

test('MCP over HTTP, as it is deployed', async () => {
  const express = require('express');
  const app = express();
  app.use(express.json({ verify: (req, _res, buf) => { req.rawBody = buf; } }));
  app.use((req, res) => M.toolSearchMcp(req, res));
  const srv = http(app); await new Promise((r) => srv.listen(0, r));
  const base = `http://127.0.0.1:${srv.address().port}/tools/mcp`;
  try {
    const client = new Client({ name: 'test', version: '1' });
    await client.connect(new StreamableHTTPClientTransport(new URL(base)));
    const r = await client.callTool({ name: 'find_hosts', arguments: { capability: 'waterjet' } });
    assert.ok(JSON.parse(r.content[0].text).hosts.length >= 3);
    await client.close();
    assert.equal((await fetch(new URL('/.well-known/oauth-protected-resource/tools/mcp', base))).status, 404, 'no sign-in advertised');
    const page = await fetch(base, { headers: { Accept: 'text/html' }, redirect: 'manual' });
    assert.equal(page.status, 302);
    assert.equal((await fetch(base, { headers: { Accept: 'text/event-stream' } })).status, 405);
    assert.equal((await fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '[]' })).status, 400);
  } finally { srv.close(); srv.closeAllConnections(); }
});
