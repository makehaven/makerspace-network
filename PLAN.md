# Makerspace Network — Roadmap

**Status as of 2026-11-05.** What actually exists and what comes next. Keep this
file accurate; it is the starting point for "what is real here."

## Thesis

Be the **regional steward layer** for makerspace data, and the only project that
measures whether a space is *well run* rather than merely what it owns.
Everything else — the directory, the map, the schema — is in service of those
two, and should interoperate with the existing standards rather than replace
them. See `docs/INTEROP.md` for the survey that produced this position.

Connecticut first, but multi-region in the data shape from day one:
`<region>.makerspace.network`, `region_ids` on every record. The people layer
(phase 0b) is national from day one: regions steward records and slice
meetings, but a person can see and reach a verified person in any state.

## Current state

| Area | Status |
|---|---|
| Space schema + vocabularies (`data/schema/`) | **Built** — OKW profile, 42 capabilities, 14 space kinds, provenance model |
| CT directory records | **22 records**, 6 steward-verified or space-confirmed, 16 imported — 13 with street addresses, 17 mappable, 16 with websites. Campus spaces included (Yale CEID, SCSU, SHU, UNH) |
| Validator (`scripts/validate.mjs`) | **Built** — dependency-free, enum + gap checking, passes clean |
| Interop survey (`docs/INTEROP.md`) | **Built** |
| Website (`src/`, Vite + React + TS) | **Built and deployed** — Firebase Hosting, project `makerspace-net`. See `docs/DEPLOY.md` |
| Public visual design | **Updated 2026-11-14** — attributed MakeHaven photography, plain homepage and directory copy, factual photo captions, restrained typography, illustrated activity filters, compact space cards and an expandable map. Responsive WebP assets and locally hosted fonts; checked on desktop/mobile and in dark mode; all 11 browser checks pass |
| Navigation and search usability | **Implemented 2026-11-14** — task-based navigation, public Events list (announced/open only), organiser roster/group entry points, audience-specific sign-in, URL-backed space/maker filters, and separate loading/error/empty states with retry. Five network browser checks plus the five checkout checks pass |
| Region map (`data/geo/`, `src/components/RegionMap.tsx`) | **Built** — inline SVG county map, no tiles and no CSP exemption |
| People layer (`docs/GOVERNANCE.md`, `docs/PEOPLE.md`) | **Live since 2026-10-07** — sign-in, claim, roster, steward page, partners, invitations, meetings, groups (on the site; email needs Postmark). First real use at the 2026-10-07 CT meeting |
| Your space: listing, annual data | **Live** — staff answer the listing (a submission the steward merges) and the annual data standard, saved as they type |
| Achievement namespace | **Live** — `makerspace.network/achievements/<id>/v<n>`, HTML + static JSON |
| Custom domains | **Live** — apex, `connecticut.` and `standards.` all resolve to Firebase and serve 200 over TLS (checked 2026-08-29) |
| Standards of Excellence | **Moved into the site 2026-10-08** — framework as data (`data/standards/`), assessment under Your space, private to staff, summary shared on request. `docs/STANDARDS.md` |
| fablabs.io importer | **Run once by hand**, not scripted |
| Tool search for makers and AI assistants (`docs/TOOLS.md`) | **Built 2026-12-24, not deployed** — public read-only MCP server, "Find a tool" page, plain JSON files. 358 tools at 17 spaces, copied from public pages; none confirmed by a shop lead. No fabrication partners yet |
| SpaceAPI consume / publish | **Not started** |
| OKW export | **Not started** |
| Events: tickets, sponsors, network follow-through (`docs/EVENTS.md`) | **Live Stripe configured 2026-11-14; sales closed.** Full sandbox checkout/refund/email tests passed; live checkout creation/expiry and local signature checks passed without charging. Bonanza times, terms and publication remain pending |
| Events from other makerspaces | **Live 2026-11-18** — the Events tab lists classes and open events at Connecticut makerspaces and craft studios, by topic, from the Community Calendar's `ct-makerspaces` calendar (~/development/makehaven/Community-Calendar: consenting sources only, links go to each organisation). Refreshed nightly at 04:15 by a systemd user timer on JR's workstation (scripts/nightly.sh there); a server schedule needs the Community Calendar project on Blaze plus an Anthropic key |
| Makers: profiles for anyone who makes things (`docs/GOVERNANCE.md` §Makers) | **Functions deployed 2026-11-14.** Production photo upload / Storage setup still needs verification |
| Reciprocity architecture (`docs/RECIPROCITY.md`) | **Designed, not started** — Open Badges 3.0, member-carried |
| Network achievement framework | **Not started** — the scarce work in phase 3 |

## Phases

### Phase 0 — Replace the Google Site *(in progress)*

The current site is a Google Site with eight spaces grouped by county and no
structured data behind it. County alone is a weak filter; the fields people
actually choose on — what can I make here, can I get in at 2am, what does it
cost, can my kid come — were never captured.

- [x] Repository, licences, schema, vocabularies, validator
- [x] Ten CT space records with explicit provenance and gaps
- [x] Recovered the superseded Google Site (still live at
      `sites.google.com/makerspace.network/connecticut`) — street addresses,
      websites, eight logos, and its "CT Makerspaces Map", which carried seven
      locations the directory did not have
- [ ] **Verify the imported records by phone** — the addresses and coordinates
      now on file came from the old site and its map, not from the spaces. Still
      missing everywhere: access model, membership cost, minor policy, hours.
      This remains the highest-value work in phase 0 and it is phone calls, not
      code. The seven map-pin stubs need confirming that they exist at all.
- [x] Static site: directory with capability / access / cost / youth facets and
      live counts, per-space pages showing provenance and gaps. Vite + React +
      TS, matching the Nexus stack so code and patterns move between them
- [x] Map view — inline SVG of CT's eight counties, clickable to filter.
      Generated by `scripts/build-geo.mjs` from public-domain Census geometry,
      so there is no tile provider and no third-party request
- [x] Publish `makerspace.network` and point `connecticut.makerspace.network`
      at the CT region
- [x] Research pass on the imported records — prices, hours, access model and
      equipment transcribed from the spaces' own sites; two closures caught by
      the steward that no website reflected (`docs/NOT-LISTED.md`)
- [ ] Script the fablabs.io import; add a Nation of Makers import

### Phase 0b — People, sign-in and the roster *(next)*

Added after the 2026-09-23 network meeting. The ask from the room was simple:
let a person sign up as connected to a space, update what they are allowed to
update, and be reachable for the right meetings. The point is to **interconnect
people between spaces**, not only to keep records current. Spec:
`docs/GOVERNANCE.md`, which the meeting turned from "not yet" into "now".

Three things it has to do, in order of why anyone asked for it:

1. **Convening.** Who at each space should be invited to what. Meetings will
   sometimes be all spaces, sometimes only the large ones, sometimes one
   county. Invitation lists are queries over the roster and the space record,
   not a spreadsheet someone maintains by hand.
2. **Continuity.** A space is represented by its people, plural. When the
   person who came to the meetings leaves, someone else at the same space
   already has standing to pick up the record, the assessment and the seat.
3. **Editing.** A verified person updates their own space's listing directly.
   Pull requests stay open for everyone else.

- [x] Sign-in with Firebase Auth (Google, email link), on the Nexus pattern
- [x] Claim flow as specified: domain match is immediate, everything else is
      reviewed by the steward. Enforced in `firestore.rules`, tested in
      `test/rules.test.mjs`
- [x] Membership rows (`person_id`, `space_id`, `region_id`, `role`, `status`)
      with the `space_contact` role added for people who belong to a space but
      do not edit its listing
- [x] Roster entry per person: function at the space, contact preference,
      whether they want meeting invitations. Editable by the person and the
      space admin; readable per the visibility rules in GOVERNANCE §Roster
- [x] `size_tier` on the space record (minor schema bump, enums 0.3.0), so
      "large spaces" is a filter and not a judgement call. Set by stewards on
      the Steward page; county already derives from `address`
- [x] Steward view: people in scope, filter by state, size tier, function,
      status; copy an invitation list; see which spaces have fewer than two
      active people. County filter not yet — state is
- [x] Network view for verified people: see who is at the other spaces and
      reach them, **across states**. The meeting had spaces from several
      states; the graph is national and regions are only how it is stewarded
      and how meetings are sliced
- [x] Join at the apex, `makerspace.network`, not under a state. `region_ids`
      becomes optional on a space record, so a space anywhere in the US can be
      added and its people can join now. A region is created when a state or
      group asks for one and names a steward. See GOVERNANCE §The network
      first, regions on request
- [x] Enforce every rule server-side from the first commit — see the Nexus
      custom-claims warning at the end of GOVERNANCE. There is no Function in
      the write path; the rules are the server
- [x] **Switch it on**: Firestore and Auth in the console, deploy, bootstrap
      the network admin, sync the index (2026-10-07). Email-link sign-in is
      capped at a few emails a day on the Spark plan; Blaze lifts it
- [x] Steward Listings tab: each submission against the record on file, field
      by field; merged into `data/spaces` with the space as source, then marked
      merged (2026-10-08). Merging is still a repository change
- [x] Merge a duplicate organisation into the real one from the Spaces tab,
      moving its people with their role and status (network admin)
- [ ] Turn a proposed makerspace into a directory record from the Steward page
- [x] Annual data made easy (2026-10-08): the core ten first, the rest
      folded; last year's answers and the listing offered as suggestions to
      accept; "we don't track this" and "estimate" recorded as answers; "Ask a
      colleague" emails a link to one section
- [x] Annual data from an AI assistant (built 2026-12-23): copy a prompt, work
      from the space's own reports in any assistant, paste the reply back,
      check each figure, add it. `functions/src/annualLogic.ts`.
- [x] Assistant server (MCP, live 2026-12-23): staff connect
      Claude, ChatGPT or Perplexity once and it keeps the annual data current
      from their own records. `docs/ASSISTANTS.md`. Sharing figures within a
      group still waits on the large-makerspace group
- [x] Clearer questions (2026-11-18, enums 0.7.0): staffing counts each person
      once (employees full- and part-time, instructors, other contractors);
      each capability can say how much (basic, equipped, full shop); and the
      old ways-to-use list is split into how people get access, who may use
      it, and (moved to annual data) who pays. Old values are deprecated, not
      removed, and records were migrated
- [x] Key machines (2026-11-18, enums 0.9.0): depth in each making area is
      shown by which of a short list of machines a space has (jointer,
      planer, TIG, serger, oscilloscope…), not by basic/equipped/full shop,
      which is deprecated. The listing form asks per area, with optional
      "other notable equipment" and square feet; the directory ranks spaces
      by key machines within the chosen area and lists them on the cards.
      Seven spaces were filled in from their own equipment pages
- [x] Meetings: a steward turns a roster filter into a meeting with a frozen
      invitation list; invitees answer and add it to their calendar on the
      People page; the steward records attendance and sees how many spaces
      were represented. See PEOPLE.md §Meetings
- [ ] Email delivery (`functions/`: relayed messages and meeting invitations
      with `.ics`). Written and building; needs Blaze + Postmark to deploy
- [x] Ecosystem partners: agencies, funders, support organisations, schools,
      companies and networks join as `partner` at a partner organisation,
      steward-confirmed, on the roster alongside the spaces (enums 0.4.0,
      GOVERNANCE §Ecosystem partners)
- [ ] County filter on the roster — membership carries state, not county
- [x] Invitations: stewards and space admins invite named people, singly or
      by pasted CSV, prefilled; the invitee accepts by signing in with that
      address. Emailed by the `invitationMailer` or sent by hand (PEOPLE.md
      §Invitations)
- [x] Groups: mailing lists with an archive, in place of the Google Groups.
      Post by email or on the site; replies by email come back into the
      thread through Postmark inbound; membership from the roster or by
      invitation. Built and tested in the emulator; needs Postmark and DNS
      (docs/GROUPS.md §Turning it on)
- [ ] Move the CT Google Group over (docs/GROUPS.md §Moving a Google Group over)
- [ ] Group digests; attachments
- [ ] Edit the listing from the site
- [ ] "Join with your space's account" — OIDC against a space's own member
      system, reusing Nexus's `makehaven-sso-plan.md` flow, so members arrive
      verified instead of waiting for a space admin to confirm each one.
      MakeHaven first. Built 2026-11-19, not live: docs/SPACE-SIGN-IN.md
      §Turning it on (MakeHaven module deploy, OAuth consumer, Functions
      deploy, register). Grants no roster role; a member is not staff
- [ ] Rate limits on messages and proposals before opening sign-up to members

Once this exists the Standards tool can save an assessment against a space
instead of a browser, which removes the "export a file and email it" step that
stalls pilot feedback. That is phase 1's remaining item, and it depends on this.

### Phase 0c — Events: Maker Bonanza *(live payments configured; event still draft)*

A statewide unconference on 2027-01-22, MakeHaven as fiduciary, Redwood Endeavors
co-hosting. Sponsors confirmed by 2026-11-20, registration opens 2026-12-01. It is
the network's first reach past the people who run spaces, to the makers
themselves. Spec and setup: `docs/EVENTS.md`.

- [x] Public event page, guest ticketing, waitlist, scholarship and comp tickets
- [x] Stripe Checkout on MakeHaven's account; only a signed webhook settles
- [x] Sponsor page: card or invoice; a person approves anything listed publicly
- [x] Separate opt-ins, changeable from an emailed link; attendee list by consent
- [x] Short checkout, optional contextual introduction, searchable space picker with logos, explained connections and private profile draft handoff; five browser workflow checks (2026-11-14)
- [x] Referral links per space; counts on Your space, names only by opt-in
- [x] Steward page: break-even, roster and check-in, codes, CSV, network follow-up
- [x] **Infrastructure**: billing, Postmark, restricted Stripe test key and webhook, event Functions deployed 2026-11-14; test email delivered
- [x] Complete test-card checkout, webhook settlement, confirmation and refund delivery; close the temporary test event (2026-11-14)
- [x] Configure and deploy live Stripe key and webhook secret; verify active bindings, unpaid checkout creation/expiry and local signature checks (2026-11-14)
- [ ] Publish Bonanza after settling times and terms
- [ ] Settle the gaps in `data/events/maker-bonanza-2027.json`
- [x] Self-service refund until the catering count, transfer after it

### Phase 0d — Makers *(Functions deployed; production uploads unverified)*

Everyone who makes things, with or without a space, and a pool of collaborators and
instructors for the spaces. Spec: `docs/GOVERNANCE.md` §Makers.

- [x] Self-described profile with photos of work; each person chooses who sees it
- [x] Public Makers page, filter by craft and by what people are open to
- [x] A person's look at each photo; attendance earned from check-in, not claimed
- [x] Fellow attendees see shared profiles through their event link
- [x] Home: what needs you, your tickets, your profile and your space; sign-in returns you to where you were
- [x] My network asks someone with no space "Are you connected to a makerspace?": a member picks it (saved on a hidden maker profile), staff go to Join, and anyone can see the three nearest spaces by ZIP, public ones first (Census ZCTA points, data/geo/us-ct-zcta.json). A ZIP suggests; it never assigns (2026-11-18)
- [ ] Switch on Storage for photos
- [ ] An open makers mailing list; groups still require `verified`
- [ ] Prefill a profile from a registration
- [ ] Demand by town, aggregate only, for the state's inventory work

### Phase 0e — Tools and what they can make *(built, not deployed)*

Spec: `docs/TOOLS.md`.

- [x] Tool profile format a host publishes on its own site
- [x] Public MCP server: find hosts and tools, check a part against real limits
- [x] "Find a tool" page and tool lists on space pages
- [x] First data: 17 Connecticut spaces, from their own pages
- [x] Maker specifications for 14 machine models, used where a space has published nothing (`data/machines.json`)
- [ ] MakeHaven's waterjet: make and model, then its maker limits
- [ ] Deploy the function, then the site
- [ ] MakeHaven shop leads confirm limits for the waterjet, lasers, routers, Tormach and printers
- [ ] MakeHaven publishes its own file (`asset_status`), then set `endpoints.tools`
- [ ] Spark: confirm which studios are open at 7 Union Street; read its print, fiber and glass pages
- [ ] Tool lists for Hand Made (Madison) and NCHIC
- [ ] Records for the Connecticut library makerspaces not in the directory
- [ ] First fabrication partners, with their agreement
- [ ] Let staff enter and correct their tool profile through the staff assistant (`/mcp`)

### Phase 1 — Standards of Excellence *(done; moved into the site)*

First hosted verbatim as a single-file browser tool (git subtree from
`makehaven/Makerspace-Standards`). Pilot feedback in Sept 2026 stalled on file
exports being the only way data left the browser, so on 2026-10-08 it moved in:
one home for a space's listing, annual data and assessment.

- [x] Framework as versioned data: `data/standards/framework.v1.json`, checked
      by the validator; the original tool kept in `tools/standards/` as the
      reference `test/standards.test.mjs` runs the new arithmetic against
- [x] Assessment under Your space: pre-filled profile, 0–3 anchors, evidence and
      plan per standard, autosave, any colleague continues
- [x] Private to the space's staff, enforced in the rules; a summary (level,
      domain averages, health check) shared and withdrawn by the space
- [x] `standards.makerspace.network` 301s to the site
- [ ] Network benchmark: a steward view over shared summaries — counts,
      medians, ranges, never a named space
- [ ] Not carried over yet: evidence file uploads, the shared resource library,
      action-plan CSV export
- [ ] Settle open decision 7 before any level is shown publicly or linked from
      a directory record

### Phase 2 — Annual data and the network benchmark

- [x] The Annual Data instrument is collected on the site, per space and year,
      private to the space and its steward (2026-10-07)
- [ ] Run the Annual Data instrument on its own terms. `makethedata.org` has
      gone dark along with Nation of Makers, so there is no national dataset to
      align to — design the instrument so another state network can adopt it
      verbatim
- [ ] Aggregate share files into a published per-region benchmark — level
      counts, medians, ranges, never attributed to a named space
- [ ] Publish an Open Know-Where conformant export so CT data reaches the
      global map

### Phase 3 — Reciprocity via Open Badges

The point where a member in good standing at one space is recognised at another.
**Architecture: `docs/RECIPROCITY.md`.** The short version is that this needs far
less infrastructure than previously assumed — the member carries a signed
Open Badges 3.0 credential, so no space has to integrate with any other, and a
space with no developers can verify on a hosted page.

- [ ] **Network achievement framework v1** — versioned `Achievement` definitions
      at stable URLs that local badges align to. CO2 laser, 3D printing, woodshop
      machines, welding, shop orientation. Written *with* two or three CT spaces.
      This is the scarce work; 1EdTech already settled the credential mechanics.
- [ ] MakeHaven issues first — it has the ledger, taxonomy, issuer model and a
      plan already (`makehaven-website/docs/arch/PUBLIC_BADGE_TRANSCRIPT_AND_OPEN_BADGES_FRAMEWORK_PLAN.md`),
      needing a move from OB 2.0 hosted assertions to 3.0 signed proofs
- [ ] Hosted verifier at `makerspace.network/verify`
- [ ] **One second space accepts one credential at the door.** The milestone that
      matters; everything before it is preparation.
- [ ] Issuer trust registry derived from Standards assessments, not maintained
      by hand
- [ ] Propose Maker Passport to IoPA as an Open Badges 3.0 profile plus an
      achievement framework, rather than a new credential format
- [ ] Keep the Nexus partner API for *organisational* records only. Facts about
      organisations sync; claims about people are carried by the person.

### Later — second region

Regions are added when a state or group asks and names a steward. Nothing here
should require a code change to add one. The test: a Rhode Island steward can
add `data/regions/us-ri.json`, tag the Rhode Island spaces that are already in
the network with `region_ids`, and get a working site.

## Open decisions

1. ~~Where the Standards tool lives.~~ **Settled**: git subtree at
   `tools/standards`. `makehaven/Makerspace-Standards` stays public and
   authoritative for the framework; changes flow either way with
   `git subtree pull` / `push`. Nothing was archived.
2. **Data licence.** Currently CC BY-SA 4.0, chosen for Open Know-Where
   compatibility. ODbL is the other defensible choice for a directory dataset.
3. **Whether to carry live open/closed state.** Real value, real operational
   burden. Probably: surface it only for spaces that already publish a SpaceAPI
   endpoint, never ask a space to maintain one for us.
4. **Governance for multi-state.** Nation of Makers ran a Regional Champion
   model and has since faded out. Mirror the structure, but not the single
   national backbone that funded it — a federation of self-funded state
   networks has no centre to lose.
5. **Who governs the achievement framework.** The namespace is settled —
   `makerspace.network/achievements/<id>/v<n>`, live and serving both HTML and
   JSON. What is not settled is who may add a definition, who may deprecate one,
   and what happens to credentials already signed against a superseded version.
   Needs an answer before MakeHaven signs the first credential.
6. **Roster visibility.** Settled at the 2026-09-23 meeting: the roster is
   never public. The steward sees all of it. A verified person at any space in
   the region can see the people at other spaces and contact them, because
   connecting people across spaces is the reason the roster exists. Contact
   is by role: organisers (`space_admin`, `space_editor`, steward) show a
   direct address; `space_contact`, the role ordinary members will hold, is
   always relayed. No hiding from peers. Spec in `docs/GOVERNANCE.md` §Roster.
7. **Standards as a gate.** `docs/RECIPROCITY.md` §5 makes the Standards level
   determine who is a recognised issuer. That turns a self-assessment tool into
   an access-control input, which raises the stakes on governance and appeals.
   Settle this before asking a non-MakeHaven space to trust it.

8. **A member app: MakeHaven's or the network's.** Leaning network, discussed
   2026-11-17, not yet scoped. The split:
   - *Network app* — what a member carries between spaces: the OB 3.0
     credential wallet (RECIPROCITY needs one), maker profile, events and
     tickets, directory, people. Works for a member of any space, including
     one with no software.
   - *Space's own system* — billing, door access, tool reservations, storage,
     the authorisation ledger. These stay in each space's system of record
     (Drupal at MakeHaven); the app links out rather than owning them, or it
     becomes a management system competing with Fabman, Nexudus and the rest.
   - *Spaces connect by standards, not custom code* — OIDC sign-in ("Join
     with your space's account"), OB 3.0 credentials in, SpaceAPI for live
     state, deep links to the space's portal. MakeHaven implements all of
     them first, so it is the richest experience without being a special case.
   - Don't generalise from one integration: build MakeHaven's plainly and
     pull out the contract when a second space connects.
   - PWA on the existing React site before any native app; go native only for
     something a PWA can't do (e.g. NFC at the door).

   Open: what the app does day to day. If it is mostly MakeHaven operations,
   that belongs in MakeHaven's stack and the network supplies sign-in and
   credentials only.

## Outreach owed

- Maps of Making — schema, licence, and whether federating beats listing
- Internet of Production Alliance — is Standards of Excellence welcome as a
  candidate companion spec to OKW, and would they consider specifying Maker
  Passport as an Open Badges 3.0 profile rather than a new credential format?
- Two or three CT spaces — co-author achievement framework v1
- Other state networks — with `makethedata.org` dark, is there appetite to run
  a shared Annual Data instrument?
- SpaceAPI — PR the CT spaces into the directory (there are currently none)
