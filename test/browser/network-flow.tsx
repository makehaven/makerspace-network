// Synthetic reads only. Not a production entry point.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { MakerDirectory } from '../../src/makers/MakerPages';
import EventsPage from '../../src/events/EventsPage';
import { ListingEditor } from '../../src/network/pages/SpaceData';
import { blankMaker } from '../../src/makers/model';
import { ConnectSpaceView } from '../../src/network/pages/ConnectSpace';
import AnnualImport from '../../src/network/pages/AnnualImport';
import { AssistantView } from '../../src/network/pages/Assistant';
import type { EventDoc } from '../../src/events/model';
import seed from '../../data/events/maker-bonanza-2027.json';
import '../../src/styles.css';
const q = new URLSearchParams(location.search);
let attempts = 0;
const loadMakers = async () => {
  await new Promise((resolve) => setTimeout(resolve, 100));
  if (q.get('mode') === 'retry' && ++attempts === 1) throw new Error('Offline');
  return q.get('mode') === 'empty' ? [] : [{ ...blankMaker('Test Maker', '2026-11-14T00:00:00Z'), id: 'fixture', town: 'New Haven' }];
};
const day = (n: number, h = 18) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 11) + `${String(h).padStart(2, '0')}:00:00.000Z`;
const loadCommunity = async () => q.get('mode') === 'calfail' ? Promise.reject(new Error('down')) : [
  { id: 'a', title: 'Intro to Woodturning', orgName: 'Guilford Art Center', start: day(2), timeKnown: true, categories: ['woodworking'], audience: 'adult' as const, moreDates: [{ id: 'a2', start: day(9) }], link: 'https://example.test/go/a' },
  { id: 'b', title: 'Kids Clay Camp', orgName: 'Creative Arts Workshop', start: day(5), timeKnown: true, categories: ['ceramics'], audience: 'youth' as const, moreDates: [], link: 'https://example.test/go/b' },
  { id: 'c', title: 'Spoon Carving', orgName: 'Eli Whitney Museum & Workshop', start: day(80), timeKnown: true, categories: ['woodworking'], audience: 'adult' as const, moreDates: [], link: 'https://example.test/go/c' },
];
const loadEvents = async () => q.get('mode') === 'empty' ? [] : [{ ...seed, id: 'fixture-event', status: 'announced' } as EventDoc];
// A submission saved before enums 0.7.0, so the form has to read it in the new terms.
const oldSubmission = async () => ({
  listing: { summary: 'A fixture space', capabilities: ['woodworking_machine', 'three_d_printing_fdm'], membership_models: ['monthly_membership', 'free_gated', 'sponsored'] },
  status: 'submitted' as const, submitted_by: 'u1', submitted_name: 'Jo', updated_at: '2026-11-01T12:00:00Z',
});
const sent = async (f: unknown) => { (window as unknown as { __sent: unknown }).__sent = f; };
// Stands in for /api/assistant: one connection until it is disconnected.
let connections = [{ id: 'c1', app: 'Claude', created_at: '2026-12-01T12:00:00Z', last_used_at: '2026-12-20T12:00:00Z' }];
const assistantCall = async (b: Record<string, unknown>) => {
  if (b.action === 'approve') return { redirect: `https://claude.ai/api/mcp/auth_callback?code=x&state=${b.state}` };
  if (b.action === 'disconnect') connections = [];
  return { connections };
};
const view = q.get('view');
const saveSpace = async (id: string) => { (window as unknown as { __space: string }).__space = id; };
createRoot(document.getElementById('root')!).render(view === 'connect' ? <main className="wrap narrow"><ConnectSpaceView save={saveSpace} /></main>
  : view === 'events' ? <EventsPage load={loadEvents} loadCommunity={loadCommunity} />
  : view === 'assistant' ? <main className="wrap narrow"><AssistantView spaces={[{ id: 'makehaven', name: 'MakeHaven' }]} call={assistantCall} go={(u) => { (window as unknown as { __to: string }).__to = u; }} /></main>
  : view === 'annual-import' ? <main className="wrap narrow annual"><AnnualImport year={2025} current={{ membersEnd: 100 }} untracked={[]} show={(_f, v) => String(v)} onAdd={sent} /></main>
  : view === 'listing' ? <main className="wrap narrow"><ListingEditor spaceId="fixture" canEdit load={oldSubmission} submit={sent} /></main>
  : <MakerDirectory load={loadMakers} />);
