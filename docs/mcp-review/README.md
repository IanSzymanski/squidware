# MCP drill-writing tools: independent review

An independent reviewer agent, briefed as an expert drum corps visual designer, scored the Squidware MCP tools four
times: 5.0, 5.5, 6.2 and 6.4 out of 10. The target was 8.5, "on par with an expert drum corps visual designer writing an
extremely effective drill and visual production". It was not reached. The checks and feedback are the strongest part
(7.8 in round 4). The weakest is the drill the tools let an agent write: the test shows score 5.2 to 6.0, "competent
regional-level drill, not world class".

Each score rates the tools as an instrument for an agent writing drill: how good a drill and visual production they let
an agent make, and how well their feedback, checks and renders get it there. In each round the reviewer re-checked the
previous round's problems with exact calls, reviewed the four test shows as a designer, and built a segment of its own
with the tools.

## Scores

| Round | Overall | Tool expressiveness | Feedback and analysis | Fault Lines | Glass City | Gridiron Classic | Pulse | Ergonomics and docs |
|---|---|---|---|---|---|---|---|---|
| [1](round-1.md) | 5.0 | 6.0 | 6.5 | 4.5 | 3.5 | 3.5 | 4.5 | 6.5 |
| [2](round-2.md) | 5.5 | 6.5 | 7.0 | 4.5 | 5.0 | 5.5 | 4.0 | 6.5 |
| [3](round-3.md) | 6.2 | 6.5 | 7.5 | 5.5 | 5.0 | 5.5 | 6.0 | 5.5 |
| [4](round-4.md) | 6.4 | 6.6 | 7.8 | 5.7 | 5.2 | 5.7 | 6.0 | 6.0 |

The reports are reproduced as the reviewer returned them. [brief-round-4.md](brief-round-4.md) is the brief for the last
round: persona, scale, the claims to verify and the report format.

## What changed between rounds

**After round 1** (5.0: no visual production at all, section-aware staging needed hand geometry, danger findings shipped
unfixed):
- the visual layer: facings, flag-up, second and plié cues, equipment and silk colours, props, the front ensemble layout,
  dot sheets and the press box view;
- section-aware forms: section-ranks with `rankSections`, centre-out symmetric order, pivots relative to a form, composed
  transforms;
- step-size fitting on placement, staging lint, `rules_set` from a profile, `show_critique`;
- a ship gate (0 dangers, 0 step-size findings, 0 lint warnings beyond documented exceptions) and four redesigned shows
  that pass it.

**After round 2** (5.5: generic symmetric drill, no horn, body or equipment work, two sources of truth for strides):
- one stride model: `rules_set {profile}` makes analysis, fit, repairs, lint and critique judge each move at its own tempo,
  per marching step in compound meters, by section and direction;
- staging lint: close-pass, section-static, guard-frame, battery-parked, bass-order and bass-split, repeated-picture, front
  clearance from the pit;
- visual vocabulary: horn, body and guard work with ripples, equipment by set, the `visual_score` cue sheet, cues on dot
  sheets and in the press box view;
- `feature_stage`, critique proposals that name sets and positions, regroup and section-reassign repairs, bass drums kept
  in voice order, and the round 2 friction fixes.

**After round 3** (6.2: `set_update` erased the visual score, `feature_stage` could wreck a picture and report success,
repairs took 50 to 68 s and could add warnings):
- `set_update` keeps the visual score, and the gate fails if any cue a script wrote is missing;
- `feature_stage` slides blockers out together and refuses changes that add dangers, step-size findings or lint warnings;
- `assign: "keep-order"` and the `battery` voicing preset;
- 7/8 judged on its longest beat group, and moves that change pulse judged count by count;
- repairs checked rule by rule and on the next move, close passes targeted first, about 53 s down to about 3 s;
- guard-frame per guard section, members riding round a shape counted as parked, pit clearance limited to the pit's
  width, props in the press box view.

**After round 4** (6.4), commit adb353e fixed the bugs on its friction list:
- `assign: "battery"` keeps each drum section in one run on forms centred on the 50, and section-runs with a section order
  runs the direction that suits where people stand;
- `feature_stage` stages the feature's own placement on a copy, checks it with the lane, refuses as a whole, moves only
  the blockers and the people they would run into, and takes `pins` and `image`;
- `form_place {fit}` slides a form at most about 3 yd; otherwise it leaves the form where asked and says how many counts
  the move needs;
- `drill_lint` warns on any step more than 2% over the limit, as `analysis_run` counts it;
- `set_update` says when notes bring their own visual score, `visual_cue` refuses ripple with spread, and `render_set`
  takes `paths` as a boolean.

## State at adb353e

All 1,175 unit tests pass (`pnpm test`). All four test shows pass the ship gate: 0 dangers, 0 step-size findings, no lint
warnings beyond documented exceptions, and no visual cue lost. Gridiron Classic has the only exception: its woodwinds hold
the centre files from the swing through the fight song.

| Show | Ensemble | Sets | `show_critique` at round 4 |
|---|---|---|---|
| Fault Lines | DCI corps, 165 | 20 | 12 of 20 symmetric; guard featured in 5; battery in front of the winds in 1 |
| Glass City | high school band, 72 | 18 | 16 of 18 symmetric; guard featured in 1; battery never in front |
| Gridiron Classic | college show band, 220 | 16 | 14 of 16 symmetric; battery on the 50 in every set; guard featured in 2 |
| Pulse | indoor percussion, 32 | 14 | 5 of 14 symmetric |

Contact sheets of the four shows as built at adb353e are in [images/](images/), with the reviewer's final contact sheet of
its own segment at 702c1f6 (`the-keeper-702c1f6.png`). The segment itself, The Keeper, is in [the-keeper/](the-keeper/). Rerun on adb353e it ends worse than the reviewer left it (4 dangers and 11 lint warnings,
against 2 and 2), because the tools now refuse what they used to accept. Its README explains.

## Remaining shortcomings, most important first

1. **Drill quality.** The test shows are regional-level. Most sets are symmetric, and the guard frames the band: it is
   featured in only 5 of 20, 1 of 18 and 2 of 16 sets. The battery is parked behind the 50, and the visual score is
   sparse at 10 to 18 cues per show. The Fault Lines flags ride one ellipse for most of the show, and no show has a climax
   that comes forward. This is what holds the score near 6.
2. **Transitions.** No assignment keeps sections voiced and also avoids crossings. keep-order is crossing-free inside a
   rank but lets sections share one ("TD1 BD1 BD2 TD2 BD3"), and going from section-layers to section-runs transposes. Nothing
   sequences sections automatically ("tenors first, basses hold 4"). Repairs are local, and on crossings between
   placements they stall at "no local fix helps".
3. **The tools refuse without offering a way through.** `feature_stage` refuses The Keeper's Set 7 drum feature ("dangers
   0 → 3") with generic advice, and `fit` leaves its Set 6 bay where asked ("needs about 38 counts"). Both answers are
   right, but neither proposes a schedule, an assignment, a nearby position or an intermediate set that works.
4. **No phrase-level tools.** Nothing stages development across sections over a phrase or writes guard phrasing: equipment
   and body work as phrases, not single cues.
5. **Checks.** The engine's stride message mixes units ("19.8 steps per 5 yards ... (minimum 21 steps per 5 yd)" beside
   "6.6 to 5"). Lint says a profile "allows 5.5-to-5 or smaller" when it means steps no larger than 5.5-to-5. Riding is
   judged leniently: 12 flags riding a circle one interval a set for 128 counts passed. guard-frame missed rifles front
   and centre in the reviewer's Sets 4 and 5.
6. **Renders.** A press box GIF of 165 performers takes about 27 s.
7. **Surface.** An enum that changes meaning between versions, as keep-order did, gives no warning.

What an 8.5 needs, from round 4: "A test show that DCI or BOA judges would place near the top on visual: asymmetric
development with several ideas at once, transitions that read as visual events, the guard as a primary voice, a battery
that is integrated and travels, and body and equipment work on every phrase. An agent can reach that in a few iterations,
because assignment respects voicing and plans the transition, repairs resolve structural crossings, the checks agree,
and the box-view renders show the production convincingly."

[next-steps-prompt.md](next-steps-prompt.md) is a prompt for a new session that starts on this list.

## Running things

- Tests: `pnpm test` (vitest over `src`).
- Server: `node scripts/squidware-mcp.mjs`, a stdio MCP server that bundles `src/mcp` on start (`--build-only` only
  builds it). Client: `scripts/mcp-client.mjs`. Reference: [docs/mcp.md](../mcp.md).
- A test show: `node scripts/mcp-shows/fault-lines.mjs` (also `glass-city`, `gridiron-classic`, `pulse`). Each builds
  through MCP calls only and writes `node_modules/.cache/mcp-shows/<show>/`: the .squid file, report.md, the contact
  sheet and renders. `STOP_AT=n` stops after Set n, `NO_REPAIR=1` skips repairs, `GATE=0` reports without failing, and
  `VERBOSE=1` logs each call.
- The reviewer's segment: `node docs/mcp-review/the-keeper/build.mjs` (`REPAIR=n` adds n repair rounds).
