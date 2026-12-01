# MCP drill-writing tools: independent review

An independent reviewer agent, briefed as an expert drum corps visual designer, scored the Squidware MCP tools five
times: 5.0, 5.5, 6.2, 6.4 and 6.8 out of 10. The target is 8.5, "on par with an expert drum corps visual designer writing
an extremely effective drill and visual production". The checks and feedback are the strongest part (8.2 in round 5).
The weakest is still the drill the tools let an agent write: the test shows score 5.8 to 6.2, better, but "regional to
good in design".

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
| [5](round-5.md) | 6.8 | 7.0 | 8.2 | 6.0 | 5.8 | 6.2 | 6.2 | 6.5 |

The reports are reproduced as the reviewer returned them. [brief-round-4.md](brief-round-4.md) and
[brief-round-5.md](brief-round-5.md) are the briefs for the last two rounds: persona, scale, the claims to verify and the
report format.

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

**For round 5** (6.4 → 6.8), working down round 4's list:
- voiced, crossing-aware transitions: `assign: "voiced"` (sections in runs, the order and direction that pass fewest
  people, the cost of keeping split sections together), `battery` rebuilt on it, `sequence: true` and
  `move_schedule {pattern: "sequence"}`, and `sequence` and `revoice` repairs;
- refusals with a way through: `feature_stage` searches entrances, assignments and offsets and applies the closest option
  that adds nothing, `fit` offers counts and a halfway picture, `set_add {after, arriveAt}` splits a move; The Keeper
  ships clean by following the messages ([the-keeper/build-advised.mjs](the-keeper/build-advised.mjs));
- phrase-level tools: `staggered_development` and `guard_phrase`;
- the four shows restaged (guard featured in 11, 7 and 7 sets instead of 5, 1 and 2; battery in front in 2, 2 and 4;
  cues on every phrase);
- checks that agree: strides in one unit in both tools, lint strict at any overstride, riding counted for the guard,
  guard features judged per placed form, point forms read by geometry;
- press box GIFs about 7 times faster; notices when a value changed meaning or a parameter is ignored.

## State at round 5 (5183f6d)

All 1,188 unit tests pass (`pnpm test`). All four test shows pass the ship gate: 0 dangers, 0 step-size findings, no lint
warnings beyond documented exceptions, and every cue a `visual_cue` call wrote still on the cue sheet. Gridiron Classic
still has its one exception: its woodwinds hold the centre files from the swing through the fight song.

| Show | Ensemble | Sets | `show_critique`, round 4 → round 5 |
|---|---|---|---|
| Fault Lines | DCI corps, 165 | 20 | symmetric 12 → 10 of 20; guard featured 5 → 11; battery in front of the winds 1 → 2 |
| Glass City | high school band, 72 | 18 | symmetric 16 → 9 of 18; guard featured 1 → 7; battery in front 0 → 2 |
| Gridiron Classic | college show band, 220 | 16 | symmetric 14 → 11 of 16; guard featured 2 → 7; battery in front 1 → 4 |
| Pulse | indoor percussion, 32 | 14 | 5 of 14 symmetric; cues on every move |

Contact sheets of the four shows are in [images/](images/): `<show>.png` as built for round 5 and `<show>-r4.png` as built
for round 4. The reviewer's segment, The Keeper, is in [the-keeper/](the-keeper/): its round 4 build (`build.mjs`), the
round 5 rebuild by following the tools' messages (`build-advised.mjs`), and the reviewer's own round 5 build
(`build-r5.mjs`, contact sheet `images/the-keeper-r5-review.png`).

## Remaining shortcomings after round 5, most important first

1. **The advised split route breaks with props.** `set_add {after, arriveAt}` and `staggered_development {sets: true}`
   fail in any show with a prop ("sets[1].staging must be an object").
2. **Tools that can make things worse.** `sequence: true` kept "close passes 79 → 89"; `staggered_development` kept a
   development that added a danger.
3. **Mechanical phrase tools.** Guard phrases are generated four-count cells, not phrased to the music, the hits and the
   picture; developments collapse into ripples at the end of a move.
4. **Drill quality.** The winds stay mirrored in most sets (the asymmetry is mostly the battery off the 50), the sabres sit
   on the back sideline, and the endings are flat (Fault Lines Sets 18 to 20 are three similar lines).
5. **The last few percent.** Strides 1 to 3% over and passes at 0.95 yd get "no local fix helps".
6. **Voicing.** `voiced` with `order: "center-out"` splits the bass line in two; a 4-file block splits the basses over
   two rows.
7. **Surface.** `move_transform` silently replaces forms placed earlier in the same set, and `fit` offers "lengthen the
   move" and a halfway picture on the last set.

What an 8.5 needs, from round 5: test shows that DCI or BOA judges would place near the top on visual, reached by an agent
in a few iterations, with "tools that never make things worse, advised routes that work in every show, repairs that close
the last few percent, and phrase tools that write at a designer's level".

[next-steps-prompt.md](next-steps-prompt.md) is the prompt that started the round 5 work.

## Running things

- Tests: `pnpm test` (vitest over `src`).
- Server: `node scripts/squidware-mcp.mjs`, a stdio MCP server that bundles `src/mcp` on start (`--build-only` only
  builds it). Client: `scripts/mcp-client.mjs`. Reference: [docs/mcp.md](../mcp.md).
- A test show: `node scripts/mcp-shows/fault-lines.mjs` (also `glass-city`, `gridiron-classic`, `pulse`). Each builds
  through MCP calls only and writes `node_modules/.cache/mcp-shows/<show>/`: the .squid file, report.md, the contact
  sheet and renders. `STOP_AT=n` stops after Set n, `NO_REPAIR=1` skips repairs, `GATE=0` reports without failing, and
  `VERBOSE=1` logs each call.
- The reviewer's segment: `node docs/mcp-review/the-keeper/build.mjs` (`REPAIR=n` adds n repair rounds); the round 5
  builds are `build-advised.mjs` (`REPAIR=3`) and `build-r5.mjs`.
