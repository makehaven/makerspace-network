#!/usr/bin/env node
// Registers (or updates) a makerspace as a sign-in provider (docs/SPACE-SIGN-IN.md).
//
//   node scripts/register-identity-provider.mjs config/identity-providers/makehaven.json \
//     --client-id <from the space's OAuth consumer> [--client-secret <if it has one>] [--disable]
//
// Writes identity_providers/<id>, which no browser can read. Uses Application
// Default Credentials (`gcloud auth application-default login`), or the
// emulator when FIRESTORE_EMULATOR_HOST is set. The region's steward runs it
// once the space has made an OAuth consumer for the network.

import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const flag = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
if (!file) { console.error('usage: register-identity-provider.mjs <config.json> --client-id X [--client-secret Y] [--disable]'); process.exit(2); }

const cfg = JSON.parse(readFileSync(file, 'utf8'));
const clientId = flag('client-id');
if (!clientId) { console.error('--client-id is required: the client id of the OAuth consumer the space made for the network.'); process.exit(2); }
if (!existsSync(new URL(`../data/spaces/${cfg.space_id}.json`, import.meta.url))) {
  console.error(`space_id "${cfg.space_id}" is not in data/spaces/. A provider vouches for a listed space.`); process.exit(2);
}
for (const k of ['authorization_endpoint', 'token_endpoint', 'userinfo_endpoint']) {
  if (!/^https:\/\//.test(cfg[k] ?? '') && !process.env.FIRESTORE_EMULATOR_HOST) { console.error(`${k} must be https.`); process.exit(2); }
}

initializeApp({ projectId: process.env.GCLOUD_PROJECT ?? 'makerspace-net' });
const { $comment, id, ...rest } = cfg;
void $comment;
const now = new Date().toISOString();
const ref = getFirestore().doc(`identity_providers/${id}`);
const prior = await ref.get();
await ref.set({
  ...rest,
  client_id: clientId,
  client_secret: flag('client-secret') ?? null,
  status: args.includes('--disable') ? 'disabled' : 'active',
  created_at: prior.exists ? prior.get('created_at') : now,
  updated_at: now,
});
console.log(`${prior.exists ? 'Updated' : 'Registered'} ${id} (${cfg.display_name}), ${args.includes('--disable') ? 'disabled' : 'active'}.`);
