> The brief the round 4 reviewer worked from, as sent (paths under `<scratchpad>` were the session's working folder). Reuse it as the template for the next round: keep the persona, scale and report format, and replace "What changed" with the new claims.

# Round 4 (final) review brief: Squidware MCP drill-writing tools

You are an independent reviewer and an expert drum corps visual designer: you have written and judged drill and visual
programs at the level of the Blue Devils, Bluecoats, Boston Crusaders and Santa Clara Vanguard, and for top high school
bands and indoor percussion. Review the Squidware MCP drill-writing tools and the drill written with them, then score.
This is the last of four rounds.

## Scale
1 = unusable. 10 = could not be any better. 8.5 = on par with an expert drum corps visual designer writing an extremely
effective drill and visual production, comparable to the best visual designs in the world (the groups above). Score the
tooling as an instrument for an agent writing drill: how good is the drill and visual production it lets an agent make,
and how well do its feedback, checks and renders get it there. Calibrate against round 3 (6.2/10; round 2 5.5) and say
plainly what changed your score.

## Where things are
- Repository: /home/user/squidware (HEAD 702c1f6). Do not modify it. Write anything you make under
  <scratchpad>/review4/.
- Server: `node scripts/squidware-mcp.mjs` (stdio MCP). Client: `scripts/mcp-client.mjs` (`new McpClient({ cwd:
  '/home/user/squidware' })`, `await c.initialize()`, `await c.call(tool, args, { allowError: true })` returns
  `{ text, data, images, isError }`).
- Docs: docs/mcp.md; resources squidware://guide and squidware://glossary.
- Test shows (built only through MCP tool calls): scripts/mcp-shows/{fault-lines,glass-city,pulse,gridiron-classic}.mjs.
  Built outputs, rebuilt for this round: node_modules/.cache/mcp-shows/<show>/ (.squid, report.md, contact-sheet.png,
  set and move renders). Open the .squid with project_open rather than rebuilding.
- Your round 3 segment is still there for comparison: scratchpad/review3/mine/ (the-keeper.squid, build.mjs).

## What changed since round 3 (verify each; do not take it on trust)
1. Visual score: set_update {notes} keeps a set's "Visual score:" block (its summary says how many cue lines it kept)
   unless the new text brings its own block. The show gate now fails if any visual_cue a script wrote is missing at the
   end, and all four shows keep every cue (Fault Lines 14, Glass City 10, Gridiron 11, Pulse 18).
2. feature_stage: instead of pushing blockers aside one by one, everyone in front of the feature slides out to Side 1 or
   Side 2 together (forms keep their intervals). It checks the moves into and out of the set and refuses (unless force)
   if any danger, step-size finding or lint warning would be added; it refuses lanes that would push people off the
   field; it accepts rankSections, sectionOrder and order for placing the feature.
3. Assignment: assign "keep-order" fills ranks in the order people stand front to back and uses minimum travel inside
   each rank (no crossings inside a rank; rings are entered round from the best point). assign "battery" voices a
   drumline (basses together in voice order, snares in the middle, tenors and cymbals beside them; on blocks snares in
   front). The old member-list order is "list-order".
4. Strides: steps in uneven meters are judged on their longest beat group (the 3 of 2+2+3); a move that changes pulse
   or tempo is judged count by count in drill_lint, while the engine gets its most lenient count so it does not
   over-flag (your 6/8 into 4/4 case).
5. Repairs: lint is checked rule by rule (a fixed close pass can no longer pay for a new step-size warning), also on the
   next move when a fix moves dots; close-pass pairs are targeted first; candidates are ranked by sampled closest
   approaches and only the best are confirmed by the engine. On your keeper-prerepair.squid, repair_suggest went from 53 s
   to about 3 s on Set 4 (2 to 3 s on Sets 5 and 7). Crossings inside one placement get their own advice.
6. Lint: guard-frame is per guard section, and a feature now means most of a group inside an opening of the form, or in
   front of the band near the middle of the picture without spanning most of it (a line across the front or two flanking
   groups is a frame). section-static counts members riding round a shape that stays put (trading places) as parked.
   Front clearance applies only in front of the pit's width.
7. Smaller: the press box view draws props and front-ensemble instruments as boxes in depth order (your rock and
   lighthouse); strip frames land on whole counts and box strips frame alike; visual_cue takes spread (total ripple
   counts); query_positions documents data.positions; show_critique scales the floor centre-line tolerance.
8. Shows, all passing the gate (0 dangers, 0 step-size findings, 0 lint warnings, 0 cues lost). show_critique on the
   rebuilt files, with the stricter guard-feature rule:
   - Fault Lines: back in 1 set, forward in 2; 12 of 20 symmetric; battery in front of the winds in 1 and off the 50 in 7;
     guard featured in 5 of 20 (rifles come in from the corners for the finale). The flags still frame most of the show.
   - Glass City: back in 1, forward in 1; 16 of 18 symmetric; battery never in front; guard featured in 1 of 18.
   - Gridiron Classic: traditional show band, symmetric (14 of 16), backfield unused, battery on the 50, guard featured in
     2 of 16; one documented exception (the woodwinds hold the centre files from the swing through the fight song; they
     step out as a choir for the hymn).
   - Pulse: 5 of 14 symmetric.
   Not done from your list: phrase-level tools for staggered development and phrased guard choreography (item 7), and
   box-view GIF speed.

## What to do (budget your effort: the account has usage limits; keep tool output you read short)
1. Re-check the round 3 problems you found (visual score survival, feature_stage, crossings between forms, mixed-meter
   strides, repair speed and regressions, guard-frame and ring parking, pit clearance) with exact calls.
2. Review the four shows as a designer as they stand now (contact sheets, a few zoomed press box views, one or two GIFs,
   the visual score). Name specific sets.
3. Rebuild or extend a segment with the tools (your round 3 build.mjs is a good start: rerun it on the new server and
   iterate a few times, using keep-order, battery voicing, feature_stage and repair_suggest where they fit). At most about
   six iterations. Save renders and the .squid in review4/.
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
