# Tools: what can be made, and where

Makers, and the AI assistants they design with, can ask the network which
machines can make a part. This page covers the public tool search, the file a
host publishes, and how to fill in a host's tools.

## Two audiences, two servers

| | Tool search (this page) | Staff assistant ([ASSISTANTS.md](ASSISTANTS.md)) |
|---|---|---|
| For | Makers and their AI assistants | People who run a space |
| Address | `https://makerspace.network/tools/mcp` | `https://makerspace.network/mcp` |
| Sign-in | None | Network account |
| Does | Finds tools, checks whether a part can be made | Annual data and the 12 basics |
| Can change data | No | Yes, for that person's own spaces |

They stay separate so that the open one has no way to change anything, however
it is asked, and so that a maker's assistant sees only the tools it needs.
Entering a space's machines and their limits belongs on the staff one, in the same
tool profile format. That part is not built: the staff one cannot edit tools yet.

`key_machines` on a space record says which of a short list of machines a space has,
for comparing spaces. A tool profile says what each machine can take.

## Where the facts live

1. **The host's own site**, at the address in `endpoints.tools`. It is read live
   (cached for ten minutes) and outranks everything else.
2. **`data/tools/<host>.json`**, our copy, for hosts that publish nothing yet. It
   also fills in fields a host's file leaves out, including banned materials.
3. **`data/machines.json`**, the maker's specifications for that model, when the tool
   names one in `machine`. Used only for facts the host has not published, and every
   answer that uses one says so. Never outranks the host.
4. **`capabilities[]`** on the space record, when there is no tool list at all.

`equipment[]` on the space record predates this. Put new detail in a tool profile.

A host can also run its own MCP server for manuals and repair history, as Cornell
Tech's MakerLab does. Put its address in `endpoints.tool_mcp`; we link to it and do
not relay it.

## The rule: a missing fact is "unknown"

Never "no", and never "yes". `check_part` answers `fits`,
`fits_maker_spec`, `does_not_fit` or `unknown`, and lists what to ask the host. `fits`
needs the host to have published every fact asked about; `fits_maker_spec` rests on the
manufacturer for at least one. A status more than a week old is also unknown.

## Publish a tool profile

Serve a JSON file over HTTPS from your own site. The full definition is
[`tool-profile.schema.json`](../data/schema/tool-profile.schema.json); material and
process names are in [`enums.json`](../data/schema/enums.json).

```json
{
  "schema": "https://makerspace.network/schema/tool-profile/0.1.0.json",
  "host": "your-space-id",
  "updated": "2027-01-15",
  "tools": [
    {
      "id": "laser-1",
      "name": "Laser cutter",
      "capability": "laser_cutting",
      "url": "https://example.org/tools/laser",
      "work_area": { "x": 24, "y": 18, "unit": "in" },
      "materials": ["wood", "acrylic"],
      "materials_prohibited": ["pvc", "polycarbonate"],
      "max_thickness": [{ "material": "acrylic", "value": 0.25, "unit": "in" }],
      "tolerance": { "value": 0.01, "unit": "in" },
      "file_formats": ["SVG", "DXF"],
      "requires": { "badge": "Laser Cutter" },
      "status": { "state": "usable", "as_of": "2027-01-15" },
      "checked": "2027-01-15",
      "confirmed_by": "Shop lead"
    }
  ],
  "needs": [{ "name": "Larger laser cutter", "capability": "laser_cutting" }]
}
```

- Only `id`, `name` and `capability` are required for a tool. Leave out what you do
  not know.
- Give the largest part the tool really takes, and the accuracy a trained member can
  expect. Not the figures from the brochure.
- `materials` is what the tool can work, not what your store sells. Put stock in
  `cost_note`.
- `materials_prohibited` matters most. List anything that is a hazard.
- `needs` is equipment you are looking for. It shows in `get_host`.
- List every tool. Once we read your file, a tool that is not in it is gone.
- Then add the address as `endpoints.tools` on your record.

A malformed field is dropped, not guessed at. Redirects are refused.

MakeHaven publishes from its Drupal site with the `asset_status` module, at
`/makerspace-tools.json`. A space with no website it can change can send us the file
for `data/tools/`.

## Fabrication partners

For what no makerspace nearby can do. One record in `data/fabricators/`, with the
same tool profile format. They never appear in the directory of spaces. `agreed`
says whether the business has said yes to being listed; if not, answers say so.

## Finding out what to buy

Each search writes one log line, `tool_search`, with the process, material and how
many machines fitted. No search text, part sizes, or address of who asked. In Cloud
Logging, filter on `jsonPayload.message="tool_search"` and `jsonPayload.fits=0`.
Treat it as evidence, not votes: an assistant may check the same part ten times.

## Run, test, deploy

```bash
npm run validate      # data/tools and data/fabricators included
npm run test:tools    # matching rules, and the server through a real MCP client
npm run deploy:mcp    # the function
npm run deploy:site   # the page, the JSON files and the /tools/mcp address
```

Deploy the function first: the site's `/tools/mcp` address points at it. After a change
in `data/`, deploy both.

Plain files, for anything that does not speak MCP: `/data/v1/hosts.json`,
`/data/v1/tools/<host>.json`, `/data/v1/vocabularies.json`.
