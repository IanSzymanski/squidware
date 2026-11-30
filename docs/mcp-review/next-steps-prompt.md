# Prompt: continue the MCP drill tools from 6.4 toward 8.5

Paste everything below the line into a new session on IanSzymanski/squidware.

---

Continue the Squidware MCP server for agentic drill writing (`src/mcp`). Four review rounds by an independent agent,
briefed as an expert drum corps visual designer, scored it 5.0, 5.5, 6.2 and 6.4 out of 10 against a target of 8.5: "on
par with an expert drum corps visual designer writing an extremely effective drill and visual production, comparable to
the best visual designs in the world". Your job is to close that gap.

**Start here.** The work is on branch `claude/exciting-sagan-164ey2`, open as draft PR #231 into main. If that PR has
merged, start from main. If not, build on the branch: `git fetch origin claude/exciting-sagan-164ey2`, then branch from
`FETCH_HEAD`. Read `docs/mcp-review/README.md` first, then `docs/mcp-review/round-4.md` (the latest review, with exact
calls) and `docs/mcp.md`.

**The diagnosis.** The checks are good (feedback and analysis 7.8). The score is held near 6 by the drill an agent can
make with the tools, and by how little the tools help it get there. They refuse bad results correctly and say why, but
they rarely offer a working alternative. The clearest case is the reviewer's own 152-member segment,
`docs/mcp-review/the-keeper/`. Rerun on the latest code it ends with 4 dangers and 11 lint warnings, against the
reviewer's 2 and 2. `feature_stage` now refuses its Set 7 drum feature ("dangers 0 → 3"), and `form_place {fit}` now
leaves its Set 6 bay where asked ("needs about 38 counts"). Both answers are right, and neither leads anywhere.

**Work in this order.** Commit after each item, with tests in `src/mcp/mcp.test.ts`, every test green and every show
passing its gate.

1. **Transitions that keep voicing and avoid crossings** (`src/mcp/tools/forms.ts`, `analysis.ts`, `motion.ts`).
   - Add an assignment that keeps each section together and in voice order and picks the orientation and section order
     along the shape from where people stand, so the move has the fewest crossings. Today keep-order is crossing-free
     inside a rank but lets sections share one ("TD1 BD1 BD2 TD2 BD3"), section-layers into section-runs transposes, and
     `battery` voices the line but ignores where the drums come from.
   - Offer section sequencing ("tenors first, basses hold 4") as a repair and as a `form_place` option, using
     `move_schedule`.
   - When placements' paths cross ("Battery × Cymbals (7): these groups' paths cross"), make `repair_suggest` try the
     remedies it names (joint placement, swapped members, a late or early start) and return checked suggestions instead
     of "no local fix helps".
   - Test cases: The Keeper Sets 6 to 8, and Fault Lines Sets 13 to 19.
2. **Refusals that come with a way through.** When the feature's own placement would add dangers, `feature_stage` should
   try a staggered entrance, the other assignments and small offsets, then return the best checked option with its
   numbers, or apply it if it adds nothing. When `fit` cannot reach a form, it should offer the counts the move needs and
   a halfway set as concrete calls. Done means The Keeper is ship-clean with the drum feature in place, reached by
   following the tools' advice.
3. **Phrase-level tools.**
   - Staggered development: one call that develops a picture across sections over a phrase (sections arriving in turn,
     a form growing from the centre out, a ripple of forms) and writes the sets and schedules.
   - Guard phrasing: equipment and body phrases (tosses, spins, drops, silk changes, body work) laid over counts with
     ripples, so every guard section carries a written phrase in every set.
   - Name them in drill-writing terms, and document them in `docs/mcp.md` and `src/mcp/guide.ts`.
4. **Restage the four test shows to a higher bar** (`scripts/mcp-shows/*.mjs`).
   - The reviewer's targets: asymmetric development with several ideas at once, transitions that read as visual events,
     the guard featured rather than framing in at least a third of the sets, a battery that travels and plays in front
     in several sets, body and equipment work on every phrase, and a climax that comes forward.
   - Today: 12 of 20, 16 of 18 and 14 of 16 sets are symmetric; the guard is featured in 5, 1 and 2 sets; the shows have
     10 to 18 cues each; and the Fault Lines flags ride one ellipse.
   - Track it with `show_critique`, and look at the contact sheets, press box views and GIFs as a designer would. Add no
     new documented exceptions.
5. **Checks that agree and read clearly** (`src/mcp/strides.ts`, `tools/lint.ts`, `tools/critique.ts`).
   - Give stride messages one set of units: the engine says "19.8 steps per 5 yards ... (minimum 21 steps per 5 yd)" next
     to "6.6 to 5", and lint says a profile "allows 5.5-to-5 or smaller" when it means steps no larger than 5.5-to-5.
   - Flag riding: 12 flags riding a circle one interval a set for 128 counts passed.
   - guard-frame missed rifles front and centre in the reviewer's Sets 4 and 5.
   - `show_critique` reads only three form types in Pulse.
   - Tighten a rule only where a designer would agree. Fix the drill rather than loosen a check to pass the gate.
6. **Render speed.** A press box GIF of 165 performers takes about 27 s; make it several times faster.
7. **Surface.** Warn when an enum value changes meaning (keep-order did) and when parameters conflict.

**Commands.**
- Run `pnpm install` if `node_modules` is missing. Tests: `pnpm test` (1,175 pass at adb353e).
- Server: `node scripts/squidware-mcp.mjs`, a stdio MCP server that bundles `src/mcp` on start.
- Client: `scripts/mcp-client.mjs`. Use `new McpClient({ cwd })`, `await c.initialize()`, then
  `await c.call(tool, args, { allowError: true })`, which returns `{ text, data, images, isError }`.
- Shows: `node scripts/mcp-shows/<show>.mjs` writes `node_modules/.cache/mcp-shows/<show>/`. Use `STOP_AT=n` to build
  set by set, `NO_REPAIR=1` while iterating, `GATE=0` to report without failing, and `VERBOSE=1` to log each call. A
  full build takes minutes.
- The reviewer's segment: `REPAIR=2 node docs/mcp-review/the-keeper/build.mjs`.

**Measuring.**
- When items 1 to 4 are in, run review round 5. Start an independent reviewer subagent with a brief modelled on
  `docs/mcp-review/brief-round-4.md`: the same persona, scale and report format, calibrated against round 4's 6.4.
- List what changed since round 4 and ask the reviewer to verify each claim with exact calls, review the shows as a
  designer, and rebuild The Keeper with the new tools.
- Ask for the report as its final message, because subagents may not be allowed to write report files. A round takes
  hours and can hit account usage limits. If it stops, resume it and tell it what changed during the pause.
- Save the report as `docs/mcp-review/round-5.md` and add the round to the score table in the README.
- Fix what it finds and repeat, for at most two more rounds. If the score plateaus, report what holds it back.

The bar, in the round 4 reviewer's words: "A test show that DCI or BOA judges would place near the top on visual ... An
agent can reach that in a few iterations, because assignment respects voicing and plans the transition, repairs resolve
structural crossings, the checks agree, and the box-view renders show the production convincingly."
