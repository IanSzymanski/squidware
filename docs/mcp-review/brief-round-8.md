> The brief the round 8 reviewer worked from, as sent (paths under `<scratchpad>` were the session's working folder). It
> reuses the round 7 brief's persona, scale and report format and replaces "What changed" with the new claims.

# Round 8 review brief: Squidware MCP drill-writing tools

You are an independent reviewer and an expert drum corps visual designer: you have written and judged drill and visual
programs at the level of the Blue Devils, Bluecoats, Boston Crusaders and Santa Clara Vanguard, and for top high school
bands and indoor percussion. Review the Squidware MCP drill-writing tools and the drill written with them, then score.

## Scale
1 = unusable. 10 = could not be any better. 8.5 = on par with an expert drum corps visual designer writing an extremely
effective drill and visual production, comparable to the best visual designs in the world (the groups above). Score the
tooling as an instrument for an agent writing drill: how good is the drill and visual production it lets an agent make,
and how well do its feedback, checks and renders get it there. Calibrate against round 7 (7.4/10; round 6 7.1) and say
plainly what changed your score. Round 7's report is docs/mcp-review/round-7.md. This round answers the first three of
its "changes that would raise the score most" (builds that land, phrase realism limited to what can be performed,
repairs that clear a named warning) and leaves the rest; score what is there, gaps included.

## Where things are
- Repository: /home/user/squidware (code at 7cf2f25). Do not modify it. Write anything you make under
  <scratchpad>/review8/.
- Server: `node scripts/squidware-mcp.mjs` (stdio MCP, version 0.5.0). Client: `scripts/mcp-client.mjs` (`new McpClient({
  cwd: '/home/user/squidware' })`, `await c.initialize()`, `await c.call(tool, args, { allowError: true })` returns
  `{ text, data, images, isError }`).
- Docs: docs/mcp.md; resources squidware://guide and squidware://glossary.
- Test shows (built only through MCP tool calls): scripts/mcp-shows/{fault-lines,glass-city,pulse,gridiron-classic}.mjs.
  Built outputs, rebuilt for this round: node_modules/.cache/mcp-shows/<show>/ (.squid, report.md, contact-sheet.png,
  set and move renders). Open the .squid with project_open rather than rebuilding (a rebuild takes 10 s to 5 min).
- Your segment, The Keeper: docs/mcp-review/the-keeper/. `build-r7.mjs` followed by `finish-r7.mjs` is your round 7
  build as you left it (`REPAIR=4` is the default; run both with the same KEEPER_OUT); `build-r6.mjs` and older are
  earlier rounds. They write to node_modules/.cache/mcp-review/the-keeper unless KEEPER_OUT is set: set KEEPER_OUT to a
  folder under <scratchpad>/review8/. On this code the two scripts run in about 3 minutes and end with 0 dangers and 2
  lint warnings into Set 12 (round 7: 1). The form build into Set 12 that round 7 accepted is now refused as no build
  (both forms would land at count 27), so the script falls back to its forced section build; the refusal of the section
  build offers `gap: 1`, checked, which lands the ten sections a count apart with close passes 2 → 2.

## What changed since round 7 (verify each; do not take it on trust)
1. Builds that land (`staggered_development`):
   - members of a section trade dots so the ones landing first are not walked through by the ones still travelling.
     Each spot keeps its turn in the order asked for, its facing, its slot in the form and its drill to the end of the
     show (dots, facings, forms, paths, cues); only who fills it changes. Winds and guard only, never role holders,
     pinned members or anyone holding or on a drawn path in the move out; a trade is kept only if the move out gets no
     worse; `reassign: false` keeps every dot. Each spot is retimed for its new holder. Where the order still lands someone
     on a spot another must walk through, that member waits for the other to pass, so the order bends only where it
     must;
   - every way through offered in a refusal is dry-run first: "Ways through (each checked)" lists those that pass with
     their numbers, "Checked and refused" the ones that fail and why (order, by, size, style, gap, reassign, crossing
     sections, borrow);
   - `borrow` names the beat the set before then arrives on, and offers a borrow that keeps the downbeat if one passes;
   - a build with one group says so and offers `by: "member"`, checked. A build whose groups would all land (or leave)
     on one count is refused as "no build to see", with checked ways through, and says so when forced.
2. Repairs aimed at a lint warning (`repair_suggest`):
   - `lint: "close-pass"` (optionally `pairs`) searches, for each pair, timing windows, bows within a window, dot nudges
     and group windows against the lint thresholds, then combines the accepted fixes;
   - the default mode offers these fixes when a move has six or fewer close passes, and the close-pass warning reports
     its full count (`data.count`);
   - the structural advice records what it checked, and when re-placing with `assign: "voiced"` and `sequence: true`
     would not change the move it says so and points to a set halfway or a restage instead;
   - when nothing clears a pair, it names the most room any change found, and only when that change widens the pair.
3. Phrases that can be performed (feasibility only; no new choreography or vocabulary this round):
   - `guard_phrase` writes kneels, lunges, jumps and drops only for members standing still over their counts; a member
     who travels contracts, leans, turns or spins instead (`data.travelling`), and a drop needs the whole unit still;
   - at the climax (or `style: "impact"`) the other sections throw a size under the lead's actual arrival toss
     (`data.climax`);
   - a soloist (a `cast_roles` role naming a solo) never tosses with its section: it holds through the section's
     tosses, the section holds while the soloist's own toss is up, and `replace` keeps the solo (`data.soloists`);
   - `wind_phrase` no longer gives a held move to a member still travelling in a section that mostly holds.
4. Stride limits in the high school and DCI profiles, after the project owner's note that strides up to 4 to 5 are
   doable at faster tempos: winds forward up to 4 to 5 at any tempo, slides 4.5 to 5, backward 5 to 5; drums a step
   smaller (5 to 5 forward, 6 to 5 backward); the guard 4 to 5. The old fast-tempo limits (8 to 5 for high school, 6 to
   5 for DCI) flagged strides that can be marched. The college band profile keeps its 8 to 5 high step and indoor its
   tarp limits. Say whether you agree with these limits.
5. Shows (all four pass the gate: 0 dangers, 0 step-size findings, 0 lint warnings beyond Gridiron's documented
   exception, every `visual_cue` cue kept), each with a build that lands:
   - Fault Lines: the plates set off section by section into the collision (Set 5, `style: "leave"`), and the thrust
     arc lands from the Side 2 end (Set 18: Trombones at count 11 through Mellophones at 16; pairs passing inside their
     interval 0 → 2);
   - Glass City: the woodwinds land one by one across the front in the reflection wave (Set 10, `by: "member"`, Side 1
     to Side 2);
   - Gridiron Classic: the sections peel off toward STATE a count apart and the word lands whole on the tag (Set 15,
     `style: "leave"`): 20 members trade dots, and pairs passing inside their interval drop from 36 to 16;
   - Pulse: the ECG leads unroll from the front (Set 4: bass drums land at 10, snares 12, cymbals 14, tenors 16).
   Apart from these builds and the new stride limits, the pictures are those of round 7.

Known gaps: the pictures are otherwise unchanged, so the shows remain mostly symmetric and centred with stock
vocabulary (Gridiron's symmetric block band through Sets 5 to 11, no backfield). Phrase content is unchanged apart from
feasibility: still formulaic, with hits taken from set arrivals rather than the music, and a soloist now holds rather
than getting choreography of its own. Builds tried in the shows and refused by the tools, so not used: Gridiron's
Set 6 company front (dangers 0 → 8), Set 3 split (no room) and Set 8 wedge (dangers 0 → 6); Fault Lines' Set 13
rupture as a grow (dangers 1 → 2); Pulse's Set 11 bloom (dangers 0 → 2). The repair search makes `repair_suggest`
slower on moves with close passes. Not addressed: voicing that weighs musical balance, an old-to-new set map from
`sets: true`, translate units, run times, and the cramped intermediate set `sets: true` can write.

## What to do (budget your effort: the account has usage limits; keep tool output you read short)
1. Re-check round 7's friction list with exact calls: the member grow into The Keeper's Set 2 (`{by: "member", style:
   "grow", order: "side2-to-side1"}`) and the section build into Set 12, following each way through they offer;
   `borrow` and the beat it names; `guard_phrase` over Set 8 (the sabres) and Set 12 (the flags), the climax sizes and
   G1's solo in Set 9; `repair_suggest {lint: "close-pass"}` on your last close pass into Set 12, and the structural
   advice after you follow it.
2. Review the four shows as a designer as they stand now (contact sheets, a few zoomed press box views, GIFs of the new
   builds, the visual score). Name specific sets. Judge the drill, not the metrics: do the builds read as events from
   the box?
3. Rebuild The Keeper with the new tools, starting from build-r7.mjs and finish-r7.mjs: push it further toward world
   class with builds in its tight moves, the repair mode and the phrase fixes. At most about six iterations. Save
   renders, the .squid and your final build scripts in review8/, and name them in the report.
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
