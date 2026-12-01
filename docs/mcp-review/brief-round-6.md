> The brief the round 6 reviewer worked from, as sent (paths under `<scratchpad>` were the session's working folder). It
> reuses the round 5 brief's persona, scale and report format and replaces "What changed" with the new claims.

# Round 6 review brief: Squidware MCP drill-writing tools

You are an independent reviewer and an expert drum corps visual designer: you have written and judged drill and visual
programs at the level of the Blue Devils, Bluecoats, Boston Crusaders and Santa Clara Vanguard, and for top high school
bands and indoor percussion. Review the Squidware MCP drill-writing tools and the drill written with them, then score.

## Scale
1 = unusable. 10 = could not be any better. 8.5 = on par with an expert drum corps visual designer writing an extremely
effective drill and visual production, comparable to the best visual designs in the world (the groups above). Score the
tooling as an instrument for an agent writing drill: how good is the drill and visual production it lets an agent make,
and how well do its feedback, checks and renders get it there. Calibrate against round 5 (6.8/10; round 4 6.4) and say
plainly what changed your score. Round 5's report is docs/mcp-review/round-5.md; this round answers its weaknesses and
"changes that would raise the score most".

## Where things are
- Repository: /home/user/squidware (HEAD f2f84eb). Do not modify it. Write anything you make under
  <scratchpad>/review6/.
- Server: `node scripts/squidware-mcp.mjs` (stdio MCP, version 0.5.0). Client: `scripts/mcp-client.mjs` (`new McpClient({
  cwd: '/home/user/squidware' })`, `await c.initialize()`, `await c.call(tool, args, { allowError: true })` returns
  `{ text, data, images, isError }`).
- Docs: docs/mcp.md; resources squidware://guide and squidware://glossary.
- Test shows (built only through MCP tool calls): scripts/mcp-shows/{fault-lines,glass-city,pulse,gridiron-classic}.mjs.
  Built outputs, rebuilt for this round: node_modules/.cache/mcp-shows/<show>/ (.squid, report.md, contact-sheet.png,
  set and move renders). Open the .squid with project_open rather than rebuilding (a rebuild takes 30 s to 3 min).
- Your segment, The Keeper: docs/mcp-review/the-keeper/. `build-r5.mjs` is your round 5 build (v7) as you left it;
  `build-advised.mjs` is the advised rebuild; `build.mjs` your round 4 build. They write to
  node_modules/.cache/mcp-review/the-keeper unless KEEPER_OUT is set: set KEEPER_OUT to a folder under
  <scratchpad>/review6/.

## What changed since round 5 (verify each; do not take it on trust)
1. Splits in shows with props: `set_add {after, arriveAt}` and `staggered_development {sets: true}` carry the props'
   staging (split as the app's own split does) and sample the facings at the cut. Your repro (a fresh project with one
   `props_add`) now splits.
2. Nothing that makes things worse is kept: `form_place {sequence: true}` keeps a stagger only if it adds neither dangers
   nor close passes, by its own count and by `drill_lint` on the move as written; `move_schedule {pattern: "sequence"}`
   compares with the timing the members have now (an order it picks is not written when worse; a named order that is
   worse is refused with the numbers); `staggered_development` refuses a development that adds dangers or close passes
   against everyone travelling together, with what to try, unless `force: true`.
3. Voicing: `voiced` with `order: "center-out"` (or outside-in) keeps the bass line whole at the centre of the mirrored
   halves; on a block the voicing says when the bass line straddles two rows ("5 on rows of 4") and how to keep it whole.
4. Repairs close the last few percent: a `nudge` strategy brings a destination in along the travel (half a yard at most)
   for a step 1 to 3% over, releases a held start a count or two sooner, or moves one destination of a near-miss pair
   0.3 to 0.6 yd sideways. A repair may not add any lint warning, cramped dots at the set included.
5. Surface: `move_transform` says when it replaced dots already placed in the set and points to `dots_shift`; fit options
   on the last set say the show runs longer and the halfway form lands in a set added after it; stride findings on curved
   paths are worded in step sizes and say "inferred from travel" where the rule does; a Set 1 voicing no longer counts
   passes "in the move", and the voicing's count is labelled as planned.
6. Phrase tools:
   - `guard_phrase` composes four-bar phrases to the music instead of one-bar cells: bar 1 states the equipment with a
     body gesture across the bar line, bar 2 works it with a named move ("figure-eights", "flat spins", "salute") or, on a
     feature, drops it with body work while it is down and a written pick-up, bar 3 throws to catch on the downbeat of
     bar 4 or on a wind hit inside the phrase (the end of a horns-up or horn swing in that move), bar 4 lands with an
     accent. A section split across placed forms that play different parts is phrased form by form.
   - `staggered_development {borrow: N}` takes N counts from the move before (that set arrives earlier; the show keeps
     its length), so a build that had no room can develop in turn.
7. Shows (all four pass the gate: 0 dangers, 0 step-size findings, 0 lint warnings, every visual_cue cue kept; no new
   exceptions):
   - Fault Lines: the ending no longer is three similar lines. The collision arc tilts so its Side 2 end leads (Set 18),
     the climax is a summit wedge driving at the audience with the battery inside its arms (Set 19), and the release turns
     the wedge on its point (Set 20). The winds go asymmetric themselves in the shockwave (Set 9) and the jagged fault
     (Set 17); the sabres rise off the back sideline as a block behind the molten core (Sets 15 and 16). 9 of 20 sets
     symmetric; 317 cue lines.
   - Gridiron Classic: the drumline leaves the 50, driving the Side 1 arm of the shout wedge (Set 9) and sliding toward
     Side 2 under the fight wedge and the drive (Sets 12 and 13). 123 cue lines.
   - Glass City and Pulse: rebuilt with the new guard phrases (101 and 23 cue lines); staging unchanged.

Known gaps: the symmetry share still counts dense multi-rank forms as mirrored a couple of yards off the 50; Glass City's
battery in Set 16 is only just ahead of the winds (the moves either side cannot carry it further); repairs do not nudge
members on curved transform paths.

## What to do (budget your effort: the account has usage limits; keep tool output you read short)
1. Re-check round 5's friction list with exact calls (the prop split, sequencing that adds passes, the center-out bass
   line, small-margin repairs, move_transform over placed forms, last-set fit options, the stride wording, the Set 1
   voicing).
2. Review the four shows as a designer as they stand now (contact sheets, a few zoomed press box views, one or two GIFs,
   the visual score). Name specific sets. Judge the drill, not the metrics.
3. Rebuild The Keeper with the new tools, starting from your build-r5.mjs: push it further toward world class with
   guard_phrase, staggered_development (with borrow and sets), the repairs and feature_stage. At most about six
   iterations. Save renders and the .squid in review6/.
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
