// Sign in with your space: the decisions, without Firestore or a provider.
// Run with `npm run test:sso`. docs/SPACE-SIGN-IN.md is the spec.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const L = require('../functions/lib/spaceSignInLogic.js');
const enums = JSON.parse(readFileSync(new URL('../data/schema/enums.json', import.meta.url), 'utf8'));
const ids = (k) => new Set(enums[k].map((e) => e.id));
const providers = readdirSync(new URL('../config/identity-providers/', import.meta.url))
  .map((f) => JSON.parse(readFileSync(new URL(`../config/identity-providers/${f}`, import.meta.url), 'utf8')));
const mh = providers.find((p) => p.id === 'makehaven');

const info = (o = {}) => ({
  drupal_uid: 42, email: 'Riley@Example.org', email_verified: true, display_name: 'Riley', civi_contact_id: 7,
  member_status: 'active',
  maker: { bio: 'I build boats.', availability: ['teach_paid', 'mentor'], areas_of_interest: [{ id: 3352, label: 'Boat, Camper & Tiny Home Projects', parent_id: 3330 }, { id: 2412, label: 'Culinary & Brewing' }],
    inventor_needs: ['investors', 'cofounders'], instagram: '@riley.makes', links: ['https://instagram.com/riley', 'https://riley.example'], town: 'New Haven', state: 'ct' },
  ...o,
});

test('every crosswalk target is a real value in our vocabularies', () => {
  const want = { availability: ids('MakerOpenTo'), inventor_needs: ids('LookingFor'), areas_of_interest: ids('MakerDiscipline') };
  for (const p of providers) for (const [table, allowed] of Object.entries(want)) {
    for (const [key, targets] of Object.entries(p.crosswalk[table])) {
      for (const t of targets) assert.ok(allowed.has(t), `${p.id} ${table} ${key} → ${t} is not in enums.json`);
    }
  }
});

test("MakeHaven's crosswalk covers every area of interest it has (35 terms on 2026-11-19)", () => {
  assert.equal(Object.keys(mh.crosswalk.areas_of_interest).length, 35);
  assert.deepEqual(Object.keys(mh.crosswalk.availability).sort(), ['freelance', 'full_time', 'mentor', 'teach_paid', 'teach_volunteer']);
});

test('a provider asks only for what the network uses', () => {
  for (const p of providers) {
    assert.ok(!p.scopes.includes('entrepreneurship'), `${p.id} should not ask for ventures and employer`);
    assert.ok(p.scopes.includes('maker_profile'));
    assert.ok(!('client_secret' in p), 'secrets are passed to the register script, never committed');
  }
});

test('userinfo is read defensively; no id or no email is the only failure', () => {
  const u = L.readUserinfo(info(), mh.ref_sources);
  assert.equal(u.external_id, '42');
  assert.equal(u.email, 'riley@example.org');
  assert.deepEqual(u.refs, [{ source: 'makehaven_drupal', id: '42' }, { source: 'makehaven_civicrm', id: '7' }]);
  assert.throws(() => L.readUserinfo(info({ email: '' }), {}));
  assert.throws(() => L.readUserinfo(info({ drupal_uid: undefined }), {}));
  const bare = L.readUserinfo({ drupal_uid: 1, email: 'a@b.co' }, {});
  assert.equal(bare.email_verified, false, 'a provider that never says is treated as unverified');
  assert.equal(bare.member_status, null);
  assert.deepEqual(bare.maker.availability, []);
  assert.equal(L.readUserinfo(info({ member_status: 'gold' }), {}).member_status, null);
});

test('the draft maps through the crosswalk and reports only what it has never seen', () => {
  const d = L.buildDraft(mh, L.readUserinfo(info({ maker: { ...info().maker, areas_of_interest: [{ id: 3352, label: 'Boats' }, { id: 2412, label: 'Culinary & Brewing' }, { id: 9999, label: 'Kite building' }] } }), {}));
  assert.deepEqual(d.disciplines, ['woodworking']);
  assert.deepEqual(d.open_to.sort(), ['paid_teaching', 'volunteer_teaching']);
  assert.deepEqual(d.looking_for, ['cofounders_funding'], 'two needs, one of ours, no duplicate');
  assert.deepEqual(d.unmatched, ['Kite building'], 'culinary is mapped to nothing on purpose; kite building is unknown');
  assert.equal(d.instagram, 'riley.makes');
  assert.equal(d.website, 'https://riley.example', 'an Instagram link is not the website');
  assert.equal(d.state, 'CT');
  assert.equal(d.home_space_id, 'makehaven');
});

test('only an active membership makes the space someone\'s home space', () => {
  for (const s of ['pending', 'ended', null]) {
    assert.equal(L.buildDraft(mh, L.readUserinfo(info({ member_status: s }), {})).home_space_id, null);
  }
});

test('a long bio is cut at a sentence, within the profile limit', () => {
  const long = 'This is a sentence about making. '.repeat(100);
  const d = L.buildDraft(mh, L.readUserinfo(info({ maker: { ...info().maker, bio: long } }), {}));
  assert.ok(d.bio.length <= 2000);
  assert.ok(d.bio.endsWith('.'));
});

test('a bad Instagram name or state is dropped, not saved', () => {
  const d = L.buildDraft(mh, L.readUserinfo(info({ maker: { ...info().maker, instagram: 'x/../y', state: 'Co' } }), {}));
  assert.equal(d.instagram, null);
});

test('a provider may only send people back to the network\'s own callback', () => {
  const o = ['https://makerspace.network'];
  assert.ok(L.redirectAllowed('https://makerspace.network/?page=sso-callback', o));
  assert.ok(!L.redirectAllowed('https://evil.example/?page=sso-callback', o));
  assert.ok(!L.redirectAllowed('https://makerspace.network/?page=home', o));
  assert.ok(!L.redirectAllowed(undefined, o));
});

const decide = (o) => L.decideLink({ spaceName: 'MakeHaven', trustEmail: true, emailVerified: true, linkedUid: null, emailUid: null, currentUid: null, currentHasOtherLink: false, ...o });

test('linking: already linked, then same email, then new', () => {
  assert.deepEqual(decide({ linkedUid: 'a', emailUid: 'b' }), { kind: 'use', uid: 'a' });
  assert.deepEqual(decide({ emailUid: 'b' }), { kind: 'use', uid: 'b' });
  assert.deepEqual(decide({}), { kind: 'create' });
});

test('an email match needs a trusted provider and a verified address', () => {
  assert.equal(decide({ emailUid: 'b', trustEmail: false }).code, 'sign_in_first');
  assert.equal(decide({ emailUid: 'b', emailVerified: false }).code, 'sign_in_first');
});

test('connecting while signed in never takes over someone else\'s link', () => {
  assert.deepEqual(decide({ currentUid: 'me' }), { kind: 'use', uid: 'me' });
  assert.deepEqual(decide({ currentUid: 'me', linkedUid: 'me' }), { kind: 'use', uid: 'me' });
  assert.equal(decide({ currentUid: 'me', linkedUid: 'other' }).code, 'linked_elsewhere');
  assert.equal(decide({ currentUid: 'me', currentHasOtherLink: true }).code, 'other_account');
});

test('a mark lasts 13 months from the last sign-in through the space', () => {
  const now = Date.parse('2027-01-01T00:00:00Z');
  assert.ok(L.markIsFresh('2026-06-01T00:00:00Z', now));
  assert.ok(!L.markIsFresh('2025-11-01T00:00:00Z', now));
  assert.ok(!L.markIsFresh(undefined, now));
});
