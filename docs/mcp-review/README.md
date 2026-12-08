# MCP drill-writing tools: independent review

An independent reviewer agent, briefed as an expert drum corps visual designer, scored the Squidware MCP tools
eight times: 5.0, 5.5, 6.2, 6.4, 6.8, 7.1, 7.4 and 7.7 out of 10. The target is 8.5, "on par with an expert drum corps
visual designer writing an extremely effective drill and visual production"; round 8 was the last round of this cycle,
and the score stopped at 7.7. The checks and feedback are the strongest part (8.8 in round 8). The weakest is still the
drill the tools let an agent write: the test shows score 6.3 to 6.9, their "pictures are symmetric and stock", and the
phrase tools put the hits on set arrivals rather than on the landings a build writes.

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
| [7](round-7.md) | 7.4 | 7.5 | 8.6 | 6.8 | 6.2 | 6.6 | 6.2 | 7.0 |
| [8](round-8.md) | 7.7 | 7.9 | 8.8 | 6.9 | 6.5 | 6.8 | 6.3 | 7.2 |

The reports are reproduced as the reviewer returned them. [brief-round-4.md](brief-round-4.md),
[brief-round-5.md](brief-round-5.md), [brief-round-6.md](brief-round-6.md), [brief-round-7.md](brief-round-7.md) and
[brief-round-8.md](brief-round-8.md) are the briefs for the last five rounds: persona, scale, the claims to verify and
the report format.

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

**For round 7** (7.1 → 7.4), working down round 6's list:
- developments in tight moves: `staggered_development` lands single members in small groups a beat apart with long trips
  after their turn, refuses gaps under a beat with the ways through and their numbers (size, by form, the smallest
  borrow, how much nearer the picture must be, `style: "leave"`), and keeps a development unless it adds a danger or a
  lint warning; `borrow` is linted in the move it shortens;
- cues keep their counts when `borrow`, `sets: true` or `set_add` split a move;
- `guard_phrase` in parts: a featured section leads and the framing sections support it, otherwise the tosses run in
  canon; toss air time fitted to the tempo, 4+2 phrasing for six-bar moves, a layered climax;
- `wind_phrase`: horn and body work for the winds in parts (the melody to the box, the accompaniment answering, held moves
  only where a section stands still, no body work under a guard double);
- every edit that moves dots reports its cost to the move out of the set, with the fixes, and `repair_suggest` combines
  validated fixes for different members;
- the shows restaged for contrast: Fault Lines' flag ring torn up after Set 2, a collapse into the backfield and a surge
  to the collision (Sets 4 and 5), the rubble opening behind a battery that drops back (Set 7) and twin peaks for the
  release; the battery off the 50 in more sets of Glass City (within 4 yd in 16 → 13 of 18) and Gridiron (14 → 10 of 16);
  winds and guard phrased in every set (406, 223 and 271 cue lines).

**For round 8** (7.4 → 7.7), the first three of round 7's list, with the drill rather than the choreography as the focus:
- builds that land: `staggered_development` lets members of a section trade dots so the ones landing first are not
  walked through (each spot keeps its turn and its drill to the end of the show), retimes each spot for its new holder,
  holds a member whose spot someone must still pass, dry-runs every way through before it offers it, names the beat
  `borrow` leaves the set before on, and refuses a build whose groups would all land on one count;
- `repair_suggest {lint: "close-pass"}` searches timing windows, bows, nudges and group windows against the lint
  thresholds and combines the fixes, and the structural advice says when it has already been followed;
- phrases that can be performed: no kneel, lunge, jump or drop for a guard member who travels (and no held move in
  `wind_phrase` for a member still travelling), the others a toss size under the lead at the climax, and a soloist that
  never tosses with its section;
- stride limits in the high school and DCI profiles at the project owner's word: winds forward and the guard up to 4 to
  5 at any tempo (wind slides 4.5 to 5, backward 5 to 5), drums a step smaller;
- a build that lands in each show: the plates setting off in turn into the collision and the thrust arc landing from
  the Side 2 end (Fault Lines Sets 5 and 18), the woodwinds landing one by one across the front (Glass City Set 10), the
  sections peeling off toward STATE (Gridiron Set 15) and the ECG leads unrolling from the front (Pulse Set 4).

**After round 8** (7.7: hits on set arrivals rather than on the landings a build writes, builds a count apart that read
as ripples at fast tempos, lint repair for close passes only):
- stride limits after the reviewer's reservations: backward strides keep 6 to 5 above 150 bpm, a high school guard runs
  to 3 to 5, and an info note (`stride-sound`) marks wind strides past 5 to 5 above 160;
- hits on each group's landing: in a build `wind_phrase` lifts each group on its own landing (held to the arrival when it
  lands within two bars, a pop and a second lift when earlier) and `guard_phrase` puts a section's catch or accent on
  its landing;
- builds that read at tempo: the widest gap that passes by default, a note when sections land under 0.6 s apart with
  the readable alternatives checked, leave summaries by counts and order, and dry runs that search as far as the call;
- lint repair for guard spacing, step size and phasing as well as close passes, with the most room found for each pair
  or member (`data.room`); a phasing shift that adds a pass comes with that pass's fix, and one member timed 4 counts or
  more away from the form it travels with ranks after the other fixes;
- ways through as data (`error.details.waysThrough` and `refused`), and bare numbers documented as steps in `dots_shift`
  and `move_transform`;
- Fault Lines' builds respaced to read at tempo: the plates set off seven counts apart (Set 5, by form) and the arc lands
  in pairs three counts apart (Set 18).

## State at round 8 (7cf2f25)

All 1,204 unit tests pass (`pnpm test`). All four test shows pass the ship gate: 0 dangers, 0 step-size findings, no lint
warnings beyond documented exceptions, and every cue a `visual_cue` call wrote still on the cue sheet. Gridiron Classic
still has its one exception: its woodwinds hold the centre files from the swing through the fight song.

| Show | Ensemble | Sets | `show_critique` at round 8 (round 5 → 6 → 7 → 8) |
|---|---|---|---|
| Fault Lines | DCI corps, 165 | 20 | symmetric 10 → 9 → 9 → 9 of 20; guard featured 11 → 11 → 11 → 11; battery in front of the winds 2 → 2 → 2 → 2; 1 strong contrast; the backfield used; 406 cue lines |
| Glass City | high school band, 72 | 18 | symmetric 9 → 9 → 9 → 9 of 18; guard featured 7 → 7 → 7 → 7; battery in front 2 → 2 → 1 → 1; battery within 4 yd of the 50 in 13 of 18; 3 strong contrasts; 227 cue lines |
| Gridiron Classic | college show band, 220 | 16 | symmetric 11 → 11 → 11 → 11 of 16; guard featured 7 → 7 → 7 → 7; battery in front 4 → 4 → 4 → 4; battery within 4 yd of the 50 in 10 of 16; 2 strong contrasts (into Sets 8 and 15); the backfield never used; 270 cue lines |
| Pulse | indoor percussion, 32 | 14 | 5 of 14 symmetric; 1 strong contrast; 23 cue lines |

Contact sheets of the four shows are in [images/](images/): `<show>.png` as built for round 8 and `<show>-r4.png` as built
for round 4. The reviewer's segment, The Keeper, is in [the-keeper/](the-keeper/): its round 4 build (`build.mjs`), the
round 5 rebuild by following the tools' messages (`build-advised.mjs`), and the reviewer's own round 5 to 8 builds
(`build-r5.mjs`, `build-r6.mjs`, then `build-r7.mjs` and `build-r8.mjs`, each followed by its `finish-r7.mjs` or
`finish-r8.mjs`; contact sheets `images/the-keeper-r5-review.png` to `images/the-keeper-r8-review.png`). The round 8
build ships with 0 dangers, 0 step-size findings and 0 lint warnings, four builds that land and 402 cue lines.

## Remaining shortcomings after round 8, most important first

1. **Phrases ignore the build's timing.** Hits come from set arrivals, not from the landings a build writes. In The
   Keeper's Set 12 the sections land outside-in from count 15 to 24, but `wind_phrase` writes one "16–24 horns-up 45°
   ripple 0.02 center-out" for all 88 winds; the reviewer wrote a horn pop on each landing by hand. Phrase content is
   otherwise still formulaic.
2. **Builds that read as ripples.** At 168 to 184 a build a count apart reads as a quick ripple, not sections setting
   off (Fault Lines Sets 5 and 18). The default gap is the widest the strides allow, not the widest that passes or reads
   at tempo, so the first call often fails (The Keeper's Set 12 passes only at `gap: 1`). One "Checked and refused"
   verdict contradicts the call: the Set 2 member grow refuses `order: "clear"` (close passes 0 → 8), which then passes
   when called (0 → 0).
3. **Drill quality.** The pictures are symmetric and stock: Fault Lines' Sets 14 to 16 are four circles and nearly
   everything mirrors; Glass City's Set 6 is two symmetric blocks; Gridiron is a symmetric block band through Sets 5 to
   11 and never uses the backfield; The Keeper ends with three arches in a row (Sets 9 to 11).
4. **Lint repair covers close passes only.** `repair_suggest {lint: "guard-spacing-move"}` is refused, so guard
   spacing, phasing and step-size warnings are cleared by hand.
5. **Soloists.** The role applies to the whole show, and a soloist holds through its section's tosses even where it
   stands in the line, leaving a hole; it gets no phrase of its own.
6. **Ergonomics.** Ways through come as prose only (no structured arguments), `dots_shift` documents yards but takes
   steps, `leave` summaries list members instead of counts, and refusals take 3 to 7 s because every way through is
   dry-run.

The reviewer agrees with the 4 to 5 forward limit, with three reservations: a note past 5 to 5 above about 160 bpm,
backward kept at 6 to 5 above about 150, and 3 to 5 for a high school guard that runs.

What an 8.5 needs, from round 8: shows that read "like top DCI and BOA programs" (asymmetric, layered pictures; builds
and peels that land as events on musical hits; guard and winds choreographed to the score, with featured soloists; a
battery that travels in the picture), reached in a few iterations with "repairs that close every lint rule and phrase
tools that are tied to the move's timing".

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
  builds are `build-advised.mjs` (`REPAIR=3`) and `build-r5.mjs`, the round 6 build `build-r6.mjs` (`REPAIR=4`), and the
  round 7 build `build-r7.mjs` (`REPAIR=4`) followed by `finish-r7.mjs`, and the round 8 build `build-r8.mjs` followed by
  `finish-r8.mjs`, each pair with the same `KEEPER_OUT`.
