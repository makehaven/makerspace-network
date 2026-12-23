# AI assistants (MCP)

Lets a space's staff have the assistant they already use keep the annual data
up to date, instead of typing it in. The assistant reads the space's own
records through its other connections (accounting, membership system,
spreadsheets) and saves the figures here.

**Address:** `https://makerspace.network/mcp`

People connect it at `/?page=assistant`, linked from the annual data form.

## What it can do

| Tool | |
|---|---|
| `my_spaces` | Spaces this person answers for, and how full each recent year is |
| `get_annual_data` | Every question for a year: definition, answer on file, its source, last year's answer |
| `save_annual_data` | Save some answers. The rest stay as they are |
| `get_basics` | The 12 basics (first section of the Standards, version 2 draft) and the space's answers |
| `save_basics` | Save answers the person has agreed to; changing one on file needs `replace` |

It cannot read people, send anything, change the public listing, or delete a year.

## Rules it keeps

- **It acts as the person, never as more.** Every call looks up their
  memberships again: active `space_admin` or `space_editor`, at a makerspace,
  as `isOrganiserAt` in `firestore.rules`. Stewards can read figures on the
  site but not through an assistant. Change that test in both places or neither.
- **Blanks and estimates save freely; a confirmed answer needs a yes.** It comes
  back under `needs_confirmation`, and is saved only when `replace` names it.
  The server cannot see whether the person was really asked. It relies on the
  assistant's instructions, and on `assistant_changes` to put things back.
- **The current year's numbers are always estimates,** so refreshing them never stops to ask.
- **Every figure needs a source.** Sources are kept in `assistant_sources` and
  handed back next time, which is what makes a refresh repeatable.
- **Organisation totals only.** The instructions forbid names and pay.

- **The basics are the space's own business.** `space_basics` is closed to every
  browser, stewards and network admins included. The form on the Standards tab
  goes through `/api/assistant`, so both use the check in `functions/src/basics.ts`.
  The wording lives there too: change the text, keep the key.

## Signing in

OAuth 2.1 for public clients: PKCE, codes that work once, one-hour access
tokens, rotating refresh tokens, all stored as SHA-256 (as Nexus stores its
partner API keys). A connection unused for 180 days ends. Disconnecting takes
effect on the next call.

Registration is open but stores nothing: a client id is its redirect addresses,
encoded, and each use checks them against the list in
`functions/src/assistantShared.ts`. That list is what stops a stranger
registering as "Claude" and collecting a sign-in. **To support another
assistant, add its callback address there.** Apps on the person's own computer
(Claude Code, for one) come back to `localhost`, which any program can do, so the page
warns people to allow only what they started.

Function-only collections, closed by the default deny: `assistant_codes`,
`assistant_grants`, `assistant_sources`, `assistant_changes`, `space_basics`.

## Deploying

One Function serves everything, and Hosting routes to it. It needs no secrets
of its own and no rules change.

```sh
npm run build
# Two commands, function first. In one command, Hosting refuses while any
# function named in firebase.json (today the three sso ones) is undeployed.
firebase deploy --project makerspace-net --account jrlogan@makehaven.org --only functions:assistant
firebase deploy --project makerspace-net --account jrlogan@makehaven.org --only hosting:site
```

## Tests

`npm run test:assistant` (decisions) and `npm run test:assistant:e2e` (the whole
sign-in and the official MCP client, in the emulator).
