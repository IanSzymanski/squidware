> The brief the round 7 reviewer worked from, as sent (paths under `<scratchpad>` were the session's working folder). It
> reuses the round 6 brief's persona, scale and report format and replaces "What changed" with the new claims.

# Round 7 review brief: Squidware MCP drill-writing tools

You are an independent reviewer and an expert drum corps visual designer: you have written and judged drill and visual
programs at the level of the Blue Devils, Bluecoats, Boston Crusaders and Santa Clara Vanguard, and for top high school
bands and indoor percussion. Review the Squidware MCP drill-writing tools and the drill written with them, then score.

## Scale
1 = unusable. 10 = could not be any better. 8.5 = on par with an expert drum corps visual designer writing an extremely
effective drill and visual production, comparable to the best visual designs in the world (the groups above). Score the
tooling as an instrument for an agent writing drill: how good is the drill and visual production it lets an agent make,
and how well do its feedback, checks and renders get it there. Calibrate against round 6 (7.1/10; round 5 6.8) and say
plainly what changed your score. Round 6's report is docs/mcp-review/round-6.md; this round answers its weaknesses and
"changes that would raise the score most".

## Where things are
- Repository: /home/user/squidware (HEAD 0a35fa9). Do not modify it. Write anything you make under
  <scratchpad>/review7/.
- Server: `node scripts/squidware-mcp.mjs` (stdio MCP, version 0.5.0). Client: `scripts/mcp-client.mjs` (`new McpClient({
  cwd: '/home/user/squidware' })`, `await c.initialize()`, `await c.call(tool, args, { allowError: true })` returns
  `{ text, data, images, isError }`).
- Docs: docs/mcp.md; resources squidware://guide and squidware://glossary.
- Test shows (built only through MCP tool calls): scripts/mcp-shows/{fault-lines,glass-city,pulse,gridiron-classic}.mjs.
  Built outputs, rebuilt for this round: node_modules/.cache/mcp-shows/<show>/ (.squid, report.md, contact-sheet.png,
  set and move renders). Open the .squid with project_open rather than rebuilding (a rebuild takes 10 s to 5 min).
- Your segment, The Keeper: docs/mcp-review/the-keeper/. `build-r6.mjs` is your round 6 build (v6) as you left it
  (`REPAIR=4`); `build-r5.mjs`, `build-advised.mjs` and `build.mjs` are older. They write to
  node_modules/.cache/mcp-review/the-keeper unless KEEPER_OUT is set: set KEEPER_OUT to a folder under
  <scratchpad>/review7/.

## What changed since round 6 (verify each; do not take it on trust)
1. Developments in tight moves (`staggered_development`):
   - `by: "member"` lands single members in small groups a beat apart when one at a time will not fit, keeping the order
     asked for except that members with long trips land after their turn;
   - a gap under a beat is refused (a ripple is written only when asked for) with the ways through: group size, `by:
     "form"`, the smallest `borrow` that works, how many yards nearer the picture would have to stand, or `style: "leave"`;
   - a development is kept unless it adds a danger or a `drill_lint` close-pass or step-size warning; passing inside the
     interval without a lint warning is reported, not refused;
   - `borrow` is checked by `drill_lint` in the move it shortens.
2. Cues keep their counts: `borrow`, `sets: true` and `set_add` inside a move carry the visual cues to the counts they had
   in the show instead of refusing; a cue that would straddle a new boundary moves whole and is listed.
3. `guard_phrase` in parts: each section gets a part in each set. A featured section leads; sections framing it hold
   their equipment and do body work while it throws, land the accent on its catch and never toss over it. With no
   feature the flags lead and the others throw ahead of them a bar apart, so tosses run in canon, never on the same
   counts. Each toss gets its air time at the tempo (a double too short becomes a single); cues start on the beats (the
   beat groups of 7/8); a six-bar move is phrased 4+2; a feature's drop takes two bars where the tempo allows;
   `climax` (or the show's last set) gets a layered arrival. Work already written is phrased around instead of
   blocking the section.
4. `wind_phrase` (new): horn and body work for the winds in parts. The melody (a section staged in front, else the high
   brass) plays to the box, horns sliding toward it on lateral travel and lifting into each hit; the accompaniment
   sweeps and sways in answer; sections at rest put horns down and move. Held moves (lunge, kneel, jump) go only where
   a section stands still. Body moves and sweeps stay off the counts a guard double or bigger is in the air. At the
   climax every playing wind lifts in one ripple from the centre. Units travelling backward while facing their travel
   get a note naming `facings_set {face: "box"}`.
5. Downstream cost: every call that moves dots in a set says when the move out of that set got worse (lint close
   passes, step-size warnings or dangers), with the members and the fixes ("Downstream: The move out of Set 10 (into
   Set 11) got worse: ... Fix it there: repair_suggest {set: 11}, ..."), and "place Set 11 next" when that set still
   stands where the edited one did; the numbers are in `data.downstream`. `repair_suggest` combines validated fixes for
   different members into one suggestion (two nudges in one call).
6. Wording: the straddle note reads only blocks whose rows the sections fill in turn and names the cause; between equal
   voicings of a layered block the bass drums stand behind the snares and tenors; `visual_score` text lists every line up
   to 120 and past that one line per set counting its cues by kind (every line in `data.cues`).
7. Shows (all four pass the gate: 0 dangers, 0 step-size findings, 0 lint warnings, every `visual_cue` cue kept; no new
   exceptions). Fault Lines, Glass City and Gridiron now write the winds with `wind_phrase` and the guard with
   `guard_phrase` over every set, naming the climax.
   - Fault Lines, restaged for contrast. The flag ring of Set 1 tears with the plates in Set 2 and becomes scree and
     strata (Set 3), a thin horizon across the front that buckles into the collision (Sets 4 and 5), four shards (Set 6)
     and magma flows in red silks (Set 13), so the ring is gone after Set 2. The plates sink behind the back hash in
     Set 4 and surge ten yards forward to collide at the 50 in Set 5; the battery presses up behind them in Set 6 and
     drops back off the centre as the rubble opens to about twice the footprint (critique: "into Set 7 opens ×1.9").
     The release splits the summit into twin peaks (Set 20) instead of turning the wedge. 406 cue lines (317 at round
     6); the critique has no proposals left.
   - Glass City: the battery leaves the 50 (within 4 yd in 13 of 18 sets; 16 at round 6): behind the Side 1 pane and
     beside the Side 1 diamond (Sets 3 and 4), behind the Side 2 block with the city off-balance toward it (Set 6), and
     with the woodwinds on Side 2 in the traffic (Set 14). Three strong contrasts (into Sets 6, 7 and 16). 223 cue lines
     (101).
   - Gridiron Classic: the drumline is off the 50 from the shout through the fight song: nine yards to Side 1 behind
     the shout wedge's arm (Set 9), a column six yards off on Side 1 for the dome and the hymn (Sets 10 and 11), behind
     the fight wedge's Side 1 arm (Set 12), then across to the Side 2 45 under the drive and the gate (Sets 13 and 14);
     within 4 yd in 10 of 16 sets (14). 271 cue lines (123).
   - Pulse: rebuilt and unchanged (indoor percussion: no winds or guard to phrase).

Known gaps: Fault Lines has one strong contrast and its battery is in front of the winds in 2 of 20 sets. Glass
City's critique still proposes breaking the symmetric run in Sets 5 to 8, and its battery is in front of the winds in
one set. Gridiron keeps the traditional symmetric block band through Sets 5 to 11 and never uses the backfield, and its
drumline moves are 4.5 to 9 yards. The phrase tools write the cue sheet; they do not change the drill. Repairs do not
nudge members on curved transform paths, and the symmetry share still counts dense multi-rank forms as mirrored a
couple of yards off the 50.

## What to do (budget your effort: the account has usage limits; keep tool output you read short)
1. Re-check round 6's friction list with exact calls: the member grow into The Keeper's Set 2 and the section build into
   Set 12; cues and `sets: true` or `borrow`; `guard_phrase` over work already written; the phrase content you flagged
   (174 bpm impact, 7/8 gestures, a double in two counts at 152); the voicing notes; one nudge per call; the cascade from
   re-placing Set 10; the `visual_score` text cap.
2. Review the four shows as a designer as they stand now (contact sheets, a few zoomed press box views, one or two GIFs,
   the visual score). Name specific sets. Judge the drill, not the metrics.
3. Rebuild The Keeper with the new tools, starting from your build-r6.mjs: push it further toward world class with
   staggered_development in its tight moves, guard_phrase in parts, wind_phrase, the downstream reports and the
   repairs. At most about six iterations. Save renders and the .squid in review7/.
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
