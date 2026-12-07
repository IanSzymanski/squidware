# MCP drill-writing tools: independent review

An independent reviewer agent, briefed as an expert drum corps visual designer, scored the Squidware MCP tools
six times: 5.0, 5.5, 6.2, 6.4, 6.8 and 7.1 out of 10. The target is 8.5, "on par with an expert drum corps visual designer
writing an extremely effective drill and visual production". The checks and feedback are the strongest part (8.5 in round
6). The weakest is still the drill the tools let an agent write: the test shows score 5.9 to 6.4 and "remain
design-limited: symmetric winds, an unused backfield, few contrasts and thin wind visuals".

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
| [6](round-6.md) | 7.1 | 7.2 | 8.5 | 6.4 | 5.9 | 6.4 | 6.2 | 6.8 |

The reports are reproduced as the reviewer returned them. [brief-round-4.md](brief-round-4.md),
[brief-round-5.md](brief-round-5.md) and [brief-round-6.md](brief-round-6.md) are the briefs for the last three rounds:
persona, scale, the claims to verify and the report format.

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

**For round 6** (6.8 → 7.1), working down round 5's list:
- splits in shows with props: `set_add {after, arriveAt}` and `staggered_development {sets: true}` carry the props'
  staging and sample the facings at the cut;
- nothing that makes things worse is kept: `sequence`, `move_schedule {pattern: "sequence"}` and `staggered_development`
  compare with the move as it stands and refuse, with the numbers, anything that adds dangers or close passes;
- the bass line kept whole under `voiced` center-out, and a note when it straddles two rows of a block;
- `nudge` repairs for strides 1 to 3% over and passes a hair inside the distance, and no repair may add a lint warning;
- surface fixes: `move_transform` says when it replaced placed dots, last-set fit options, stride wording on curved paths,
  Set 1 voicing;
- `guard_phrase` composes four-bar phrases to the music and the wind hits, and `staggered_development {borrow}` takes
  counts from the move before;
- Fault Lines' ending restaged (tilted arc, summit wedge, the wedge turned on its point; winds asymmetric in Sets 9 and
  17; sabres off the back sideline), and Gridiron's drumline off the 50 in Sets 9, 12 and 13.

## State at round 6 (f14bb2a)

All 1,194 unit tests pass (`pnpm test`). All four test shows pass the ship gate: 0 dangers, 0 step-size findings, no lint
warnings beyond documented exceptions, and every cue a `visual_cue` call wrote still on the cue sheet. Gridiron Classic
still has its one exception: its woodwinds hold the centre files from the swing through the fight song.

| Show | Ensemble | Sets | `show_critique` at round 6 (round 4 → 5 → 6) |
|---|---|---|---|
| Fault Lines | DCI corps, 165 | 20 | symmetric 12 → 10 → 9 of 20; guard featured 5 → 11 → 11; battery in front of the winds 1 → 2 → 2; 317 cue lines |
| Glass City | high school band, 72 | 18 | symmetric 16 → 9 → 9 of 18; guard featured 1 → 7 → 7; battery in front 0 → 2 → 2; 101 cue lines |
| Gridiron Classic | college show band, 220 | 16 | symmetric 14 → 11 → 11 of 16; guard featured 2 → 7 → 7; battery in front 1 → 4 → 4; 123 cue lines |
| Pulse | indoor percussion, 32 | 14 | 5 of 14 symmetric; 23 cue lines |

Contact sheets of the four shows are in [images/](images/): `<show>.png` as built for round 7 and `<show>-r4.png` as built
for round 4. The reviewer's segment, The Keeper, is in [the-keeper/](the-keeper/): its round 4 build (`build.mjs`), the
round 5 rebuild by following the tools' messages (`build-advised.mjs`), and the reviewer's own round 5 and round 6 builds
(`build-r5.mjs` and `build-r6.mjs`, contact sheets `images/the-keeper-r5-review.png` and
`images/the-keeper-r6-review.png`).

## Remaining shortcomings after round 6, most important first

1. **Developments cannot build in a tight move.** A member-by-member build is refused ("No room to develop in turn ...
   16.7 of 32 counts"), and a forced section build collapses into arrivals a quarter count apart. `borrow` checks only
   strides in the move it shortens.
2. **Guard phrases in unison.** Every section tosses on the same counts, framing sections toss over a feature, the toss
   does not grow at the climax, a six-bar move ends on a two-bar fragment, and some content is implausible at speed.
3. **Drill quality.** Symmetric winds, an unused backfield, few contrasts and thin wind visuals; the Fault Lines flag
   ring frames most sets and Set 20 repeats Set 19; Glass City's battery sits at the 50 in 16 of 18 sets.
4. **Brittle redesign.** Cues block `sets: true` and `borrow`, sets renumber, and an edit's cost to the next moves goes
   unseen.
5. **Wording.** "nearly the whole move" for 16.7 of 32 counts, advice to borrow from a move that does not exist, and bass
   straddle notes on scatters.

What an 8.5 needs, from round 6: shows that "read at the top of DCI or BOA visual" (asymmetric development carrying
several ideas, transitions staged as events, a guard with counterpoint, a battery that travels, body and horn work in
every wind phrase), reached in a few iterations with "developments that find a workable order and gap, phrase tools at a
designer's level, and edits that report their downstream cost along with a way through".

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
  builds are `build-advised.mjs` (`REPAIR=3`) and `build-r5.mjs`, the round 6 build `build-r6.mjs` (`REPAIR=4`).
