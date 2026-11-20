# Sign in with your space

Status: **built, not yet live** (2026-11-19). MakeHaven is the first provider.
See **Turning it on** for the steps that remain.
This is the "Join with your space's account" item in PLAN.md.

A member of a makerspace clicks **Sign in with MakeHaven**. They sign in on
MakeHaven's own site and arrive here signed in, with MakeHaven confirming that
they are a member and with a maker profile drafted from what they already told
MakeHaven. They check that draft and save it themselves.

The contract is shared with Entrepreneurship Nexus. Nexus has already built its
side (`partnerRegisterOidcProvider`, `oidcExchangeToken` in
`functions/src/partnerApi.ts`, and the buttons in `AuthGateView.tsx`), and
MakeHaven already runs the endpoint (`entrepreneurship_api` module,
`GET /api/entrepreneurship/me`). This spec adds to both. It does not start a
third, parallel version.

## What it is for, and what it is not

**For:**
- **Signing in without a new password.** Makers already have a MakeHaven account.
- **A home space that someone has confirmed.** Today `home_space_id` is
  self-described. A confirmed one can show as "Member of MakeHaven", and lets
  the profile skip the moderation wait, for the same reason a confirmed ticket
  does (GOVERNANCE §Makers).
- **Not typing a profile twice.** MakeHaven asks new members for a bio, what they
  are available for, and their areas of interest. This site's profile was
  modelled on those questions, so they carry over almost directly.

**Not, in this version:**
- **It grants no roster role.** A MakeHaven member is not MakeHaven staff. Being
  a space admin or editor still comes from claiming a space with an email at its
  domain, or from an invitation (GOVERNANCE §Claiming). Mapping a space's own
  staff roles onto roster roles is a separate, later decision.
- **No ongoing sync.** The profile is drafted once, at the first link. After that
  it belongs to the maker and is edited here. Nothing is written back to MakeHaven.
- **No reciprocity.** Being confirmed as a member of one space grants nothing at
  another space. That is RECIPROCITY.md's job.

## One generic mechanism; MakeHaven is configuration

As in Nexus, nothing in the code names MakeHaven. A space that runs an OAuth 2.0
server with a userinfo endpoint registers as a provider. Its record says which
space it vouches for and how its vocabulary maps onto ours.

`identity_providers/{provider_id}`, readable only by Functions:

| Field | Example | Notes |
|---|---|---|
| `space_id` | `makehaven` | The directory record this provider vouches for. Its region's steward approves the registration. |
| `display_name` | `MakeHaven` | Button text: "Sign in with MakeHaven". |
| `authorization_endpoint`, `token_endpoint`, `userinfo_endpoint` | `https://www.makehaven.org/oauth/authorize` … | |
| `client_id`, `client_secret` | | The secret stays server-side. Same handling as Nexus. |
| `scopes` | `openid email profile maker_profile` | See below. |
| `ref_sources` | `{ "drupal_uid": "makehaven_drupal", "civi_contact_id": "makehaven_civicrm" }` | Same names Nexus and MakeHaven's bridge already use, so the network and Nexus can tell they hold the same person. |
| `trust_email` | `true` | Whether an email this provider returns may be linked to an existing account here (see **Linking**). |
| `crosswalk` | see **Appendix** | The provider's vocabulary mapped onto ours, keyed by **its ids, not labels**: labels get renamed, ids don't. |
| `status` | `active` \| `disabled` | |

The crosswalk lives on the provider record, not in `enums.json`. That file
records mappings to *standards* (OKW, fablabs.io, Nexus). One space's private
taxonomy is configuration for that space.

## Flow

The same steps as Nexus, so one Drupal OAuth consumer configuration serves both.

1. The maker clicks **Member of MakeHaven? Sign in with MakeHaven** on the
   sign-in card. Someone already signed in uses **Connect your MakeHaven
   account** on My network. (A link from MakeHaven's own member dashboard is
   for later.)
2. The browser makes a PKCE verifier and goes to MakeHaven's `/oauth/authorize`
   with the scopes `openid email profile maker_profile`. MakeHaven shows its
   consent screen.
3. MakeHaven redirects back to `https://makerspace.network/?page=sso-callback`.
   The browser checks the `state`, then posts the code and verifier to the
   `ssoExchange` Function (`/api/sso/exchange`).
4. `ssoExchange`:
   1. Exchanges the code, with the client secret if the provider has one.
   2. Calls the userinfo endpoint.
   3. Finds the account (see **Linking**).
   4. Writes the link record.
   5. Returns a Firebase custom token, and the profile draft if this is the first link.
5. The browser signs in with the custom token. If the person has no maker profile
   yet, they land on the profile editor with the draft filled in and a banner:
   *"Filled in from your MakeHaven profile. Check it, change anything, then save.
   Nothing is shown to anyone until you do."*

## Linking

Where the Firebase uid comes from, in priority order. This follows Nexus's
dedup tiers.

1. **Already linked.** `identity_links` has this provider plus external id, so
   use that uid.
2. **Same email.** A Firebase user with that email exists, and the provider has
   `trust_email: true`: link to it. MakeHaven is the steward of this region and
   its accounts are email-verified, so this is safe for MakeHaven.
   For a provider with `trust_email: false`, refuse and say: *"You already have an
   account here. Sign in the usual way, then connect MakeHaven from My network."*
   Otherwise any space's server could sign in as anyone whose email it claims.
3. **New.** Create the Firebase user. As with Google or an email link, no
   `people/{uid}` record is made until the person joins a space.

**Conflict.** If the external id is already linked to a *different* uid, stop
and say so plainly. Never relink silently, as in Nexus.

**Connecting later.** Someone who signed in with Google or an email link can
**Connect MakeHaven** from My network. This runs the same flow while they are
signed in, and steps 1–2 are replaced by "link to the current uid".

`identity_links/{uid}~{provider_id}`, readable by its owner and stewards,
written only by Functions:

```
{ uid, provider_id, space_id, external_id, refs: [{ source, id }],
  member_status, checked_at, linked_at, scopes, consent_text_hash }
```

`member_status` is refreshed on each sign-in with that provider, never by
polling. A **"Member of MakeHaven"** mark shows on the maker profile only while
the status is `active` and `checked_at` is less than 13 months old. A lapsed
member keeps their account and profile but loses the mark. Unlinking deletes the
record and the mark, and leaves the account and profile alone.

## The contract: what MakeHaven's endpoint adds

Extend the existing `GET /api/entrepreneurship/me`; don't add a second endpoint.
One module and one OAuth consumer stay one thing to keep running. The new block
is gated by a **new scope, `maker_profile`**, so each consumer only receives
what it asked for:
- **Nexus** keeps asking for `entrepreneurship`: ventures and employer.
- **The network** asks for `maker_profile`: the maker block and membership status.

As built, a token **without** `maker_profile` gets exactly the old response,
whatever its other scopes. So Nexus cannot lose anything it reads today, even if
its registration never listed `entrepreneurship`.

| Key | Scope | Source on MakeHaven | Notes |
|---|---|---|---|
| `drupal_uid`, `email`, `display_name` | (always) | user entity | Exists today. |
| `email_verified` | (always) | `true` for accounts that have signed in | New. Nexus can use it too. |
| `civi_contact_id`, `employer_org`, `ventures`, `is_entrepreneur`, `venture_stage` | `entrepreneurship` | | Exists today. Sent only with that scope. |
| `member_status` | `maker_profile` | `member` role: `active`; `member_pending_approval`: `pending`; neither, with a past `field_member_end_date`: `ended`; otherwise `null` | New. |
| `member_since` | `maker_profile` | `field_member_join_date` (year only) | New. Optional. |
| `maker.bio` | `maker_profile` | `field_member_bio` | New. Plain text. |
| `maker.availability` | `maker_profile` | `field_member_availability` | Raw list keys: `mentor`, `teach_volunteer`, `teach_paid`, `freelance`, `full_time`. |
| `maker.areas_of_interest` | `maker_profile` | `field_member_areas_interest` | `[{ id, label, parent_id }]`, the term ids. |
| `maker.inventor_needs` | `maker_profile` | `profile.inventor.field_inventor_needs` | Raw list keys. Empty array if no inventor profile. |
| `maker.instagram` | `maker_profile` | `field_member_instagram` | Username, `@` stripped. |
| `maker.links` | `maker_profile` | `field_member_links` | URIs only. |
| `maker.town`, `maker.state` | `maker_profile` | CiviCRM primary address: city and state code | Never the street. |

**Never sent, under any scope:** street address, phone, birthday, gender,
ethnicity, emergency contacts, payment or Chargebee/Stripe fields, card and
access data, waiver data, legacy notes, and the deprecated skills, badges and
privacy fields. List these in the module README, so that adding one later has
to be a deliberate change to the contract.

The photo is not carried in this version. This site's CSP allows images only
from Google, and photos here are re-encoded in the browser to strip location.
Copying MakeHaven headshots would need a server-side re-encode. Leave it for
later.

## Building the draft

The draft is built in the Function and shown to the maker. It is **never saved
without them**. The rules already make `makers/{uid}` the owner's to write.

| Profile field | From | Rule |
|---|---|---|
| `display_name` | `display_name` | |
| `bio` | `maker.bio` | Cut to 2000 characters at a sentence boundary. |
| `town`, `state` | `maker.town`, `maker.state` | |
| `home_space_id` | provider's `space_id` | Only if `member_status` is `active`. |
| `disciplines` | `maker.areas_of_interest`, through the crosswalk | Each term id maps to zero or more disciplines. Duplicates are dropped. |
| `open_to` | `maker.availability`, through the crosswalk | |
| `looking_for` | `maker.inventor_needs`, through the crosswalk | |
| `instagram` | `maker.instagram` | Only if it passes the rules' pattern. |
| `website` | first entry of `maker.links` that isn't Instagram | |
| `headline` | (not carried) | MakeHaven has no equivalent. The editor prompts for it. |
| `visibility` | (always `community`) | Never `public` by default. Being public is the maker's own choice. |
| `review` | Function sets `approved` | Only when `member_status` is `active`. Otherwise the usual `pending`. |

A term the crosswalk has never seen is dropped, not guessed at. The editor
shows it as *"From MakeHaven, with no match here: Kite building"*, so the maker
sees what didn't carry over. A term mapped to `[]` (Culinary & Brewing, say)
was looked at and deliberately carries nothing, so it is not listed. When
MakeHaven adds a term, add it to `config/identity-providers/makehaven.json` and
re-run the register script.

The draft stays in the browser tab until the profile is created, so leaving the
page first does not lose it. Signing out clears it.

## Privacy and consent

- **MakeHaven's consent screen** says what is shared. Here, the sign-in button
  carries one line under it: *"MakeHaven will share your name, email, membership
  status and the maker details on your MakeHaven profile. You check them before
  anything is saved."* The hash of that line is stored as `consent_text_hash`. It
  should move onto Nexus's `ConsentEvent` shape when the two consent records
  converge.
- **This is person-level data**, which is Nexus's privacy centre of gravity, not
  this site's (CLAUDE.md). Keep it minimal. The maker block is self-description
  the member already chose to give MakeHaven for its community, and nothing more.
- **Disconnecting** (My network → Connected accounts) deletes the link. MakeHaven
  can also revoke the consumer, which stops future sign-ins and nothing else.

## What was built

**MakeHaven** (`entrepreneurship_api`, branch `maker-profile-scope`, 281418a;
site config b1583c12f0):
- The `maker_profile` scope. It is created by
  `entrepreneurship_api_post_update_add_maker_profile_scope()`, with its UUID
  pinned to `config/simple_oauth.oauth2_scope.maker_profile.yml`.
- The scope-dependent response, the `maker` block, `member_status`,
  `member_since` and `email_verified`.
- The README's scope table and never-sent list.
- Run against a real member record on local: the shape comes back as expected.

**Network:**
- **Functions** (`functions/src/spaceSignIn.ts`, decisions in
  `spaceSignInLogic.ts`): `ssoProviders`, `ssoExchange` and `ssoUnlink`, behind
  `/api/sso/*`.
- **The trigger:** `makerCreated` gives the mark and skips review for a vouched
  member.
- **Rules:** `identity_links` is readable by its owner and stewards and written
  by no client. `identity_providers` is readable by no client. A maker can't
  write `member_of`.
- **Browser:** `src/network/spaceSignIn.ts` does the PKCE. The sign-in card has
  the button, `?page=sso-callback` is the return page, the editor shows the
  draft banner, maker pages show the mark, and My network has
  **Your makerspace accounts**.
- **Configuration:** `config/identity-providers/makehaven.json` holds the
  endpoints and crosswalk, no secrets. `scripts/register-identity-provider.mjs`
  writes it to Firestore.
- **Tests:**
  - `npm run test:sso`: crosswalk targets exist, all 35 terms covered, and the
    draft and linking decisions.
  - `npm run test:sso:e2e`: the real Functions against a stand-in OAuth server,
    with the ten cases above, plus a wrong return address, a bad verifier and a
    refused code.
  - Rules tests in `test/event-rules.test.mjs`.
- **Walk-through:** done in the browser against the emulator. Sign in → draft
  → save → "Member of MakeHaven" on the public page, with no moderation wait.

## Turning it on

In this order. Nothing is visible on the site until step 4.

1. **MakeHaven:** push the `entrepreneurship_api` branch, merge it, bump
   `composer.lock`, deploy to Dev, then Test. Run `drush updb` (it creates the
   scope), then check that `/api/entrepreneurship/me` with a Nexus token returns
   the same response as before. Promote to Live only after a person has
   reviewed Test.
2. **MakeHaven admin:** create an OAuth consumer for the network. Grant type:
   Authorization Code with PKCE. Scopes: `openid email profile maker_profile`.
   Redirect URI: exactly `https://makerspace.network/?page=sso-callback`. Note
   the client id, and the secret if it has one.
3. **Network:** grant the Functions' service account *Service Account Token
   Creator* on itself, which `createCustomToken` needs in production. Then
   deploy Functions, Hosting (for the `/api/sso` rewrites) and the rules.
4. **Register** (a steward):
   `node scripts/register-identity-provider.mjs config/identity-providers/makehaven.json --client-id <id> [--client-secret <secret>]`.
   The button appears as soon as this is written. `--disable` takes it away
   again.

**Nexus:** nothing needed. Optionally, it could read `email_verified` before
its tier-2 email link.

## Appendix: MakeHaven crosswalk

These are read from MakeHaven's live site on 2026-11-19: allowed values in
`config/field.storage.profile.*`, and taxonomy terms from the
`area_of_interest` vocabulary. Ids are Drupal term ids. A dash means the term
deliberately carries nothing over.

**Availability → `MakerOpenTo`**

| MakeHaven | Ours |
|---|---|
| `mentor` Volunteer mentor a new member | `volunteer_teaching` |
| `teach_volunteer` Volunteer teaching / mentoring | `volunteer_teaching` |
| `teach_paid` Paid teaching / mentoring / coaching | `paid_teaching` |
| `freelance` Paid freelance work | `freelance` |
| `full_time` Full-time work | `employment` |

`collaborating` has no MakeHaven source. The maker ticks it themselves.

**Inventor needs → `LookingFor`**

| MakeHaven | Ours |
|---|---|
| `cofounders`, `investors` | `cofounders_funding` |
| `fabricators` | `fabricators` |
| `sale` | `customers` |
| `prototype`, `protection`, `business_entity`, `packaging` | – (Nexus's territory, not a maker match) |

**Areas of interest → `MakerDiscipline`**

| Term id | MakeHaven term | Ours |
|---|---|---|
| 2413 | Digital Fabrication *(group)* | `digital_fabrication` |
| 2406 | 2D Cutting (Laser, Vinyl, Waterjet) | `digital_fabrication` |
| 3324 | 3D Fabrication (3D Print, CNC, Milling) | `digital_fabrication` |
| 3328 | Electronics, Code & Robotics *(group)* | `electronics`, `software` |
| 2415 | Electronics, IoT & Radio | `electronics` |
| 3325 | Robotics | `electronics` |
| 2419 | Software, Coding & Computers | `software` |
| 3335 | Prototyping & Invention | `digital_fabrication`, `electronics` |
| 3326 | Fiber, Clay & Soft Arts *(group)* | `textiles`, `ceramics` |
| 2420 | Textiles & Fiber Arts | `textiles` |
| 3338 | Leather & Canvas | `textiles` |
| 2496 | Ceramics & Pottery | `ceramics` |
| 2410 | Casting & Mold Making | `craft` |
| 2495 | Jewelry & Small Metals | `jewelry` |
| 2408 | Traditional Handcrafts | `craft` |
| 3337 | Visual Arts & Media *(group)* | `art_design`, `media` |
| 3336 | Fine Art (Drawing, Painting, Sculpture) | `art_design` |
| 3331 | Graphic Design & Illustration | `art_design` |
| 3252 | Glassworks | `craft` |
| 2418 | Printmaking | `print` |
| 2407 | Photography | `media` |
| 2414 | Digital Media (Video, Audio, Podcasting) | `media` |
| 3330 | Wood, Metal & Fabrication *(group)* | `woodworking`, `metalworking` |
| 2421 | Woodworking | `woodworking` |
| 2416 | Metalworking | `metalworking` |
| 2417 | Plastics & Composites | `craft` |
| 3332 | Mechanics, Engine & Bike Repair | `repair` |
| 3333 | Home Improvement & Maintenance | `repair` |
| 3352 | Boat, Camper & Tiny Home Projects | `woodworking` |
| 3329 | Life, Food & Venture *(group)* | – |
| 2409 | Biology & Life Sciences | `science` |
| 3334 | Sustainability & Upcycling | `repair` (Repair and reuse) |
| 2412 | Culinary & Brewing | – |
| 2411 | Community & Social | – |
| 3249 | Entrepreneurship & Startups | – (`looking_for` is set only from inventor needs) |

A group term carries its children's disciplines only when the member ticked the
group itself. Ticking a child never adds its group's other children.

**To check with MakeHaven:**
- How `member_status` should treat a paused membership.
- Whether `field_member_links` is still in use. It may be empty for most members.
