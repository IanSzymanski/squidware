> The brief the round 5 reviewer worked from, as sent (paths under `<scratchpad>` were the session's working folder). It
> reuses the round 4 brief's persona, scale and report format and replaces "What changed" with the new claims.

# Round 5 review brief: Squidware MCP drill-writing tools

You are an independent reviewer and an expert drum corps visual designer: you have written and judged drill and visual
programs at the level of the Blue Devils, Bluecoats, Boston Crusaders and Santa Clara Vanguard, and for top high school
bands and indoor percussion. Review the Squidware MCP drill-writing tools and the drill written with them, then score.

## Scale
1 = unusable. 10 = could not be any better. 8.5 = on par with an expert drum corps visual designer writing an extremely
effective drill and visual production, comparable to the best visual designs in the world (the groups above). Score the
tooling as an instrument for an agent writing drill: how good is the drill and visual production it lets an agent make,
and how well do its feedback, checks and renders get it there. Calibrate against round 4 (6.4/10; round 3 6.2, round 2
5.5) and say plainly what changed your score. Round 4's report is docs/mcp-review/round-4.md; read its weaknesses and
"changes that would raise the score most" first, since this round answers them.

## Where things are
- Repository: /home/user/squidware (HEAD d22e67f). Do not modify it. Write anything you make under
  <scratchpad>/review5/.
- Server: `node scripts/squidware-mcp.mjs` (stdio MCP, version 0.5.0). Client: `scripts/mcp-client.mjs` (`new McpClient({
  cwd: '/home/user/squidware' })`, `await c.initialize()`, `await c.call(tool, args, { allowError: true })` returns
  `{ text, data, images, isError }`).
- Docs: docs/mcp.md; resources squidware://guide and squidware://glossary.
- Test shows (built only through MCP tool calls): scripts/mcp-shows/{fault-lines,glass-city,pulse,gridiron-classic}.mjs.
  Built outputs, rebuilt for this round: node_modules/.cache/mcp-shows/<show>/ (.squid, report.md, contact-sheet.png,
  set and move renders). Open the .squid with project_open rather than rebuilding (a rebuild takes 30 s to 3 min).
- Your round 4 segment, The Keeper: docs/mcp-review/the-keeper/ (build.mjs is your last round 4 build, unchanged;
  build-advised.mjs is the same segment rebuilt this round by following the tools' advice, each change marked
  `Advice:`; README.md explains). Both write to node_modules/.cache/mcp-review/the-keeper unless KEEPER_OUT is set: set
  KEEPER_OUT to a folder under <scratchpad>/review5/.

## What changed since round 4 (verify each; do not take it on trust)
1. Voiced, crossing-aware transitions.
   - `form_place`/`form_preview` `assign: "voiced"`: each section in one run along the shape (or mirrored halves with
     `order: "center-out"`), bass drums in voice order, ranks holding whole sections; the section order, direction and
     starting point are chosen by the fewest close passes against everyone moving. The result's `voicing` names the choice,
     the next best, and, when sections free to mix would pass clearly fewer people (they stand split now), what keeping
     them together costs.
   - `assign: "battery"` is now voiced with drumline patterns (basses together in voice order, snares, tenors, cymbals at
     the ends; layered on blocks), in mirrored halves on forms centred on the 50.
   - `sequence: true` on `form_place`/`form_preview`, and `move_schedule {pattern: "sequence"}`: sections that still pass
     close leave in turn ("Tenors leave first; Bass drums hold 4"), within stride limits, with close passes before and
     after and the move_schedule calls written.
   - `repair_suggest`: new strategies `sequence` and `revoice`; structural advice names crossing groups; a pair a hair
     inside the passing distance (0.96 yd where 1 yd is needed) now gets a fix instead of "no local fix helps".
   - Test cases named in the plan: The Keeper Sets 6 to 8, Fault Lines Sets 13 to 19.
2. Refusals with a way through.
   - `feature_stage` searches staggered entrances, other assignments and small offsets, applies the closest option that
     adds nothing ("applied the closest option that adds nothing: ..."), or refuses with checked `options[]`, each with
     its call, and names the cause in the picture it comes from.
   - `form_place {fit: true}` slides at most about 3 yd; when that is not enough it leaves the form and offers the counts
     the move needs and a halfway picture (`fit: "halfway"`: one shared fraction of the way, as far as strides and spacing
     allow). `set_add {after, arriveAt}` inside a move splits it.
   - The Keeper is ship-clean (0 dangers, 0 step-size findings, 0 lint warnings) with the drum feature in place, reached by
     following the tools' messages: build-advised.mjs, `REPAIR=3`.
3. Phrase-level tools: `staggered_development` (a picture developed over a phrase section by section, form by form or
   member by member, in an order including `clear`, each within its stride limit; `sets: true` writes a set at each
   arrival) and `guard_phrase` (written phrases per guard section over a range of sets: tosses, spins, flag work, silk
   changes; featured sections get busier phrases).
4. The four shows restaged (all pass the gate: 0 dangers, 0 step-size findings, 0 lint warnings, no visual_cue cue lost;
   no new documented exceptions). `show_critique`, round 4 → now:
   - Fault Lines (DCI corps, 165, 20 sets): 12 → 10 of 20 symmetric; guard featured 5 → 11 (ten front flags break off
     the crust as a plate in front of the impact, Set 8, and play as spray in front of the eddies, Sets 14 to 18; the
     flags leave the ellipse after Set 7); battery in front of the winds 1 → 2 (it climbs through the rift in front of
     the ridge, Set 3, and the sunk plates, Set 4), off the 50 in Sets 6, 7, 9, 10, 14, 16 and 17; biggest picture Set 20
     at 68% depth; 232 cue lines (wind work and a guard phrase in every set).
   - Glass City (high school band, 72, 18 sets): 16 → 9 of 18 symmetric; guard featured 1 → 7; battery in front 0 → 2
     (Sets 6 and 16); biggest picture Set 18 at 67% depth; 92 cue lines.
   - Gridiron Classic (college show band, 220, 16 sets): 14 → 11 of 16 symmetric (a true pinwheel in Set 4, a fight wedge
     leaning toward Side 1 in Set 12, a gate turn from the Side 1 end in Set 14); guard featured 2 → 7 (all flags front
     and centre for the swing's first chorus, Set 6; eight break out ahead of the drive, the gate and STATE, Sets 13 to 16);
     battery in front 1 → 4 (it climbs into the split and stays ahead through the swing company front, Sets 4 to 7);
     79 cue lines; the one documented exception is unchanged.
   - Pulse (indoor percussion, 32, 14 sets): 5 of 14 symmetric as before; body work on every move (23 cue lines, was 18).
5. Checks.
   - `analysis_run` words strides in step sizes on the longest step, as `drill_lint` does ("step 5.96 to 5, over the
     6 to 5 allowed (0.833 yd per count; on 3-count steps)"); `drill_lint` says "allows steps up to 6 to 5 (6 or more steps
     per 5 yards)" and warns on any step over the limit, as `analysis_run` counts it (this found a real 0.5% overstride in
     the tether demo, fixed in the drill).
   - Riding: the guard riding a ring counts in full (its longer limit already allows for equipment work): 12 flags riding a
     circle one interval a set for 128 counts are now parked under the high-school profile.
   - Guard features are also judged per placed guard form (union and mirror parts together): half the flags front and
     centre while the rest frame reads as a feature; a ring split into parts stays a frame. Your rifles in Sets 4 and 5
     already read as featured.
   - `show_critique` reads dots placed as points or letters by geometry, section by section (line, arc, ring, two lines at
     an angle, zig-zag, curve, block, scatter): Pulse reads five kinds instead of three. Stillness is judged at the floor's
     size.
6. Renders: a press box GIF of 165 performers over 129 frames at the default width went from 14.1 s to 2.0 s on this
   machine, and the files are about 3.7 times smaller (the empty field is cached per camera, the score read once per
   animation, and frames after the first write only what changed).
7. Surface: results carry `Notice:` lines (and `data.notices`) when a value changed meaning in an update (told once per
   connection: `keep-order`, `battery`, `fit: true`) and when a call gives parameters the tool ignores for the options
   chosen (another op's or pattern's fields, `counts` with `spread`, `sectionOrder` on an assignment that ignores it).

Known gaps, so you do not spend effort rediscovering them: the symmetry share counts dense multi-rank forms as mirrored
even a couple of yards off the 50; Gridiron's battery travels forward and back but stays on the 50; small point forms such
as Pulse's heart read as a scatter.

## What to do (budget your effort: the account has usage limits; keep tool output you read short)
1. Re-check round 4's weaknesses with exact calls: voicing and crossings (The Keeper Sets 6 to 8), refusals that offer a
   way through (feature_stage on the Set 7 drum feature, fit on the Set 6 bay), the stride units, riding, guard-frame,
   render speed, keep-order's meaning change.
2. Review the four shows as a designer as they stand now (contact sheets, a few zoomed press box views, one or two GIFs,
   the visual score). Name specific sets. Judge the drill, not the metrics.
3. Rebuild The Keeper with the new tools: start from build.mjs or build-advised.mjs, then push it toward world class with
   voiced/battery, sequence, feature_stage, fit options, staggered_development and guard_phrase where they fit. At most
   about six iterations. Save renders and the .squid in review5/.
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
