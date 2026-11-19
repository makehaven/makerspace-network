# Sign in with your space

Status: **spec, not built.** Written 2026-11-19. MakeHaven is the first provider.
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

1. The maker clicks **Sign in with MakeHaven**. It sits on the sign-in card (for
   providers whose space is in the current region) and on MakeHaven's member
   dashboard, which links to `?page=sso&provider=makehaven`.
2. The browser makes a PKCE verifier and goes to MakeHaven's `/oauth/authorize`
   with the scopes `openid email profile maker_profile`. MakeHaven shows its
   consent screen.
3. MakeHaven redirects back to `?page=sso-callback`. The browser posts the code
   and verifier to a Function, `spaceSignIn`.
4. `spaceSignIn`:
   1. Exchanges the code using the stored client secret.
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
3. **New.** Create the Firebase user, then a `people/{uid}` record, as the
   ordinary sign-in does.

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

A term the crosswalk doesn't know is dropped, not guessed at. The editor
shows it as *"From MakeHaven, no match here: Culinary & Brewing"*, so the
maker sees what didn't carry over. The Function also logs unknown ids, so the
crosswalk can be fixed when MakeHaven adds a term.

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

## Work, by side

**MakeHaven (`entrepreneurship_api`):**
- Add the `maker_profile` scope (config entity, like `entrepreneurship`).
- Return the `entrepreneurship` block only with that scope, and the `maker` block
  plus `member_status` only with `maker_profile`.
  Check first that Nexus's registered scopes include `entrepreneurship`, so
  nothing it reads today disappears.
- Add `email_verified`.
- Update the README with the never-sent list.
- Add the network's redirect URIs to a consumer: prod, `localhost:5173`.

**Network:**
- `identity_providers` and `identity_links`, with rules: providers Functions-only;
  links readable by the owner and stewards, Functions-only writes.
- `spaceSignIn` and `connectSpaceAccount` Functions. Lift the PKCE, exchange
  and userinfo code from Nexus's `oidcExchangeToken` rather than rewriting it.
- `?page=sso` and `?page=sso-callback`.
- The provider button on the sign-in card.
- The draft banner and the "no match here" note in the maker editor.
- The "Member of MakeHaven" mark on maker pages.
- Connected accounts on My network.
- Emulator tests:
  - first link creates an account and draft;
  - second sign-in reuses it;
  - email link with `trust_email` true;
  - refusal with `trust_email` false;
  - conflict;
  - lapsed member loses the mark;
  - the owner cannot write `identity_links` or `review`.

**Nexus:** nothing needed. Optionally, read `email_verified` before its tier-2
email link.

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
