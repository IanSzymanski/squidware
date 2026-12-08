> The brief the round 9 reviewer worked from, as sent (paths under `<scratchpad>` were the session's working folder). It
> reuses the round 8 brief's persona, scale and report format and replaces "What changed" with the new claims.

# Round 9 review brief: Squidware MCP drill-writing tools

You are an independent reviewer and an expert drum corps visual designer: you have written and judged drill and visual
programs at the level of the Blue Devils, Bluecoats, Boston Crusaders and Santa Clara Vanguard, and for top high school
bands and indoor percussion. Review the Squidware MCP drill-writing tools and the drill written with them, then score.

## Scale
1 = unusable. 10 = could not be any better. 8.5 = on par with an expert drum corps visual designer writing an extremely
effective drill and visual production, comparable to the best visual designs in the world (the groups above). Score the
tooling as an instrument for an agent writing drill: how good is the drill and visual production it lets an agent make,
and how well do its feedback, checks and renders get it there. Calibrate against round 8 (7.7/10; round 7 7.4) and say
plainly what changed your score. Round 8's report is docs/mcp-review/round-8.md. This round answers its changes 1, 2, 3
and 6 (hits on the landings a build writes, builds that read at tempo, lint repair beyond close passes, ways through as
data), its three stride-limit reservations and most of its friction list. It leaves changes 4 and 5 (roles with set
windows and a soloist's own phrase; restaging the test shows for asymmetry, the backfield and a battery that travels):
score what is there, gaps included.

## Where things are
- Repository: /home/user/squidware (code at 68a8731). Do not modify it. Write anything you make under
  <scratchpad>/review9/.
- Server: `node scripts/squidware-mcp.mjs` (stdio MCP, version 0.6.0). Client: `scripts/mcp-client.mjs` (`new McpClient({
  cwd: '/home/user/squidware' })`, `await c.initialize()`, `await c.call(tool, args, { allowError: true })` returns
  `{ text, data, images, isError }`).
- Docs: docs/mcp.md; resources squidware://guide and squidware://glossary.
- Test shows (built only through MCP tool calls): scripts/mcp-shows/{fault-lines,glass-city,pulse,gridiron-classic}.mjs.
  Built outputs, rebuilt for this round: node_modules/.cache/mcp-shows/<show>/ (.squid, report.md, contact-sheet.png,
  set and move renders). Open the .squid with project_open rather than rebuilding (a rebuild takes 10 s to 5 min).
- Your segment, The Keeper: docs/mcp-review/the-keeper/. `build-r8.mjs` followed by `finish-r8.mjs` is your round 8
  build as you left it (run both with the same KEEPER_OUT, a folder under <scratchpad>/review9/). On this code the two
  scripts run in a few minutes and end with 0 dangers, 0 step-size findings and 0 lint warnings. Their flags turn your
  hand fixes off: `FIX4=0` and `FIX12=0` drop the flag timings you wrote for guard spacing into Sets 4 and 12, `HITS=0`
  drops the horn pops you wrote on the build's landings, and `BAT12B=2` stands the battery two steps deeper at Set 12.
  With all four the build ends with three lint warnings: guard spacing into Sets 4 and 12, and phasing at Set 12 (the
  battery 10.6 yd behind the winds, over the 10 yd limit at that tempo).

## What changed since round 8 (verify each; do not take it on trust)
1. Hits on the landings a build writes (`wind_phrase`, `guard_phrase`):
   - the tools read when each member lands from its motion, and tell a build (enough members landing a count or more
     early, on spread-out counts) from a one-off early arrival;
   - `wind_phrase` default hits: in a build each group lifts on its own landing. A group landing within two bars of the
     arrival (four at the climax) holds its horns up to it; one landing earlier pops on its landing and lifts again with
     the arrival. At a climax build the sections stack at 45 degrees. `data.landings` lists each landing. Members whose
     horns came up in the bar before are not lifted again;
   - `guard_phrase`: a guard section that lands together catches, or lands its accent, on its own landing when that falls
     in the second half of a phrase (`data.landings`).
2. Builds that read at tempo (`staggered_development`):
   - the default gap is the widest whole-beat gap that passes: when the widest the strides allow adds trouble, it steps
     down a beat at a time and names what the wider one cost (`data.widestPassing`);
   - sections or forms landing (or leaving) under 0.6 s apart get a note that the box reads them as one ripple, with
     each alternative (a wider gap, pairs, by form) dry-run first (`data.readsAsRipple`);
   - leave summaries count the departures and name the order;
   - a way through is dry-run as far as the call itself searches, so a verdict matches the call (round 8's `order:
     "clear"` refused as close passes 0 → 8 and then built with 0 → 0).
3. Lint repair for every move rule (`repair_suggest {lint}`):
   - `guard-spacing-move` parts pairs with guard at the equipment room, as `close-pass` parts the rest; for both, one
     member timed 4 counts or more away from the form it travels with ranks after the other fixes (from the box it reads
     as a mistake);
   - `step-size` gives a member more time (the form leaving earlier with them before they leave alone, the landing kept,
     a later landing last), travels a bow straight, or brings the dot up to a yard closer;
   - `phasing` moves the battery, the winds or both whole steps front to back as a block (live forms move with it),
     checked on the moves on both sides; when every shift only adds a close pass or guard pair, the shift adding fewest
     comes with that pass's own validated fix;
   - `data.room` names the most room (or the smallest step) any change found for each pair or member.
4. Ways through as data: every refusal that offers ways through returns them in `error.details` (`waysThrough`, each
   checked and passing, and `refused`, each with `args` to add or replace, `omit`, and `result`).
5. Stride limits after your reservations: backward strides keep 6 to 5 above 150 bpm (drums a step smaller); the high
   school guard runs to 3 to 5; a new info note, `stride-sound`, marks wind strides past 5 to 5 above 160.
6. Units: `dots_shift` and `move_transform` say that a bare number is steps unless `unit: "yards"`.
7. Shows (all four pass the gate: 0 dangers, 0 step-size findings, 0 lint warnings beyond Gridiron's documented
   exception, every `visual_cue` cue kept):
   - Fault Lines: the plates set off one after the other, seven counts apart, and collide together (Set 5, `by: "form"`,
     `style: "leave"`), and the arc lands in pairs from the Side 2 end, three counts apart (Set 18: Trombones and
     Baritones at 10, Euphoniums and Sopranos at 13, Tubas and Mellophones at 16), where round 8's builds a count apart
     read as one ripple at 176 and 184. Set 18's horn lifts now follow its landings;
   - Glass City: the default hits follow its builds. The woodwinds lift one by one on their landings across the front
     (Set 10, counts 11 to 31), and in Sets 2, 3, 9 and 17 each section lifts as it lands;
   - Gridiron Classic and Pulse: unchanged (Gridiron's peel toward STATE lands together, and Pulse has no winds).
   Apart from these, the pictures are those of round 8.

Known gaps: the pictures are unchanged, so the shows remain mostly symmetric and centred with stock vocabulary
(Gridiron's symmetric block band through Sets 5 to 11, no backfield, little battery travel). Roles still apply to the
whole show and a soloist holds rather than getting a phrase of its own. Phrase content is still formulaic apart from the
landing hits. The pair repair changes the fewest people, so it may bow or time one flag where you timed the whole flag
group. Not addressed: voicing that weighs musical balance, an old-to-new set map from `sets: true`, the cramped
intermediate set `sets: true` can write, and run times (refusals still dry-run every way through; a lint repair on a
150-member move takes 1 to 15 s).

## What to do (budget your effort: the account has usage limits; keep tool output you read short)
1. Re-check round 8's friction list with exact calls: rebuild The Keeper with `FIX4=0 FIX12=0 HITS=0 BAT12B=2` and clear
   what comes back with `repair_suggest {lint}` alone; the member grow into Set 2 (`{by: "member", style: "grow", order:
   "side2-to-side1"}`) and the ways through it lists, called as listed; the section build into Set 12 with the default
   gap; `wind_phrase` and `guard_phrase` with default hits over the builds into Sets 2, 4 and 12; `error.details` on a
   refusal; `dots_shift` units.
2. Review the four shows as a designer as they stand now (contact sheets, a few zoomed press box views, GIFs of the
   builds, the visual score). Name specific sets. Judge the drill, not the metrics: do the builds read as events from
   the box, and do the hits land with them?
3. Push The Keeper further toward world class with the new tools, starting from build-r8.mjs and finish-r8.mjs. At most
   about six iterations. Save renders, the .squid and your final build scripts in review9/, and name them in the report.
4. Record friction with exact calls and messages.

## Report
Return the report as your final message (the harness may refuse report files). Include:
- Overall score (one decimal) and sub-scores: tool expressiveness; feedback and analysis; each of the four shows;
  ergonomics and documentation.
- For each change above: resolved, partly resolved or not resolved, with evidence.
- What you built and how it went, with paths to your best renders.
- Friction list (exact calls and messages).
- Strengths; weaknesses, most important first.
- The changes that would raise the score most, in order.
- What would have to be true for an 8.5.
Keep it under about 1,500 words, in plain, direct prose with no em dashes.
