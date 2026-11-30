> Round 3 review (6.2 / 10). The reviewer paused for about three hours at an account usage limit; the shows were reworked during the pause and the brief was corrected before it resumed. The reviewer's report is reproduced as returned. Paths under `scratchpad/` were the reviewer's working files and are not in the repository.

# Round 3 review: Squidware MCP drill-writing tools

## Scores
**Overall: 6.2 / 10** (round 2: 5.5).

- Tool expressiveness: 6.5
- Feedback and analysis: 7.5
- Fault Lines: 5.5
- Glass City: 5.0
- Pulse: 6.0
- Gridiron Classic: 5.5
- Ergonomics and documentation: 5.5

**What raised the score:**
- The stride model now judges each move at its own tempo, per step in compound meters.
- Lint and analysis are precise and actionable. They found every real problem I created and told me how many counts would fit.
- The press box view makes legibility judgeable.

**What held it down:**
- The visual score is silently erased by an ordinary edit, so all four shows shipped without most of theirs.
- feature_stage can wreck a picture and report success.
- Repairs are slow and can add a warning.
- The drill these tools produce is safe and readable but not yet top-tier.

## Claims

**1. One stride model: resolved, with one gap.**
- Findings read "Snares · forward from authored facing" and "123 steps/min (288 counts/min, 2.33 counts per step)".
- Reopening my file gave the same 30 findings and 0 dangers, so the profile is saved with it.
- Gap: a move that spans a meter change is judged at one pulse. My 32-count move from 6/8 into 4/4 at 60 got "Limit 0.238095 yd/count" for all 32 counts, and the lint's "about 37 counts would fit" was wrong for it.
- 7/8 is averaged (2.33 counts per step) rather than counted 2+2+3.

**2. Lint on staging: partly resolved.**
- close-pass, section-static and bass-split caught real problems in my build: parked mellophones and clarinets, and bass drums split across a wedge.
- False negative: Fault Lines' 24 flags ride one ellipse in all 20 sets with no warning, because members travelling along the ring are exempt.
- Too lenient: guard-frame fires only if no guard section is ever featured. "Featured" means any guard standing in front of the band. My kneeling flag line at the Side 2 front during the drum break counted, giving "guard featured in 11 of 12".
- False positive: front clearance applies across the whole field width. It flagged rifles at the Side 1 10, where there is no pit.

**3. Visual layer: partly resolved.**
- What works: the vocabulary, the cue sheet, cues on dot sheets (34 cue mentions across 3 performers) and press box drawing (white silks up in my Set 9 zoom).
- The defect: `set_update {notes}` silently deletes every cue in that set. I reproduced it: the score showed 1 cue, then after set_update it read "No visual cues yet."
- Every show script writes notes after its cues, so the rebuilt files keep only the 3D flag-up and plié cues:

  | Show | visual_cue calls | Cues surviving |
  | --- | --- | --- |
  | Fault Lines | 14 | 2 |
  | Glass City | 10 | 2 |
  | Pulse | 18 | 1 |
  | Gridiron Classic | 11 | 3 |

- My own build lost 23 cues the same way until I reordered the calls.
- Ripple is per performer only, with no total spread.
- The box view draws the pit as plain capsules and does not draw my rock prop.

**4. Composition: partly resolved.**
- show_critique proposals name sets and positions, and are fair. It correctly said my widest picture (Set 7) was not the declared climax (Set 12).
- Percussion awareness is fixed: Pulse is no longer told about brass. But "within 4 yd of the centre line in 14 of 14 sets" is not scaled to a 28 yd floor.
- feature_stage has no `rankSections`, so `assign: "section-ranks"` always errors there.
- It moves people without checking the move or the form, and reports both of these as success:
  - On "battery" it moved R1 8.2 yd straight through R4, a 0.02 yd pass.
  - On "Guard" (sabres inside the form) it moved 50 winds up to 8.4 yd and broke the form apart.

**5. Repairs: partly resolved.**
- regroup and section-reassign appear and help: "Flag arc (14) leave 2 count(s) late", "Re-assign all 3 Cymbals...".
- Counter-example: R6.1 "TD3 arrives 4 count(s) early" added "step-size: Tenors marching sideways take up to 5.6-to-5".
- Speed: 50 to 68 s per repair_suggest on 152 performers. Three rounds took about 165 s to take one move from 13 findings to 2.
- The structural advice misreads parts of one placement as separate placements: "Drum wedge 2 × Drum wedge 4 ... Each placement assigns its own members".

**6. Round 2 friction fixes: resolved where tested.**
- Line from a point at an angle and length; one-part and mirrored unions; ring section-runs.
- `angel` rejected with "did you mean angle?".
- No-op schedule error: "late changes nobody...".
- Conveyor speed "8 to 5"; singular names.
- project_diff reports visual score note changes.
- Not tested: section-columns side1-to-side2, conveyor capacity.

**7. Test shows: partly resolved.**
- The gates pass and show_critique matches the corrected numbers.
- The "written visual score" is mostly gone (claim 3).
- The Fault Lines flags frame all 20 sets.
- Glass City and Gridiron keep the battery behind the band at the 50 almost throughout.

**8. Voice order and front clearance: resolved.** Bass drums keep voice order by default, and front clearance is measured from the pit's back row (4.9 yd).

**9. Fixes during the pause: resolved.**
- Floors use their centre line; Pulse gets no wind proposals.
- Text forms are read as shapes, and Gridiron is no longer told to add text.
- `set` is accepted by analysis_run and drill_lint.
- Custom sections get TP, TB, EU, TU and SB prefixes.
- Type errors say "Write it as \"30 ft\"".

## The four shows
- **Fault Lines** has the strongest concept and real wind development: rift, plates, islands, eddies, fault. The guard is under-used: flags in a ring for all 20 sets, rifles parked at the 10s for long stretches, sabres on the back sideline.
- **Glass City** is clean high school drill but symmetric (16 of 18 sets). Its guard features once and otherwise sits in the corners.
- **Pulse** makes the best use of a floor: diagonals, asymmetry and depth. Its vocabulary is small.
- **Gridiron** is idiomatic show band (block band, pinwheel, STATE), deliberately static for the battery.

## What I built
"The Keeper" is a Bands of America-style band of 152 on a high school field:
- **Cast:** 36 woodwinds, 52 brass, 20 battery, an 18-player pit in two rows, and 26 guard.
- **Props:** a lighthouse and a rock.
- **Music:** 12 sets, 280 counts. 4/4 at 66 and 144, 7/8 (2+2+3), a 6/8 drum feature at dotted quarter 112, a ballad at 60 with a 4 s fermata, and 168 rising to 176.

The concept runs in eight stages:
1. A fog bank sits deep at Side 1.
2. A beam sweeps from the lighthouse.
3. The beam becomes a swell.
4. The band parts and the battery drives through the lane.
5. The drum feature plays in the bay.
6. The band becomes the lamp's reflector, with the battery at its focus and the keeper on the rock in its mouth.
7. The storm breaks the reflector open.
8. A company front closes the show.

**Final state:**
- 0 dangers, 0 step-size findings, 0 lint warnings, with one documented exception (mellophones hold the inner end of the bay, Sets 5 to 8).
- 30 spacing warnings, and 25 lines on the cue sheet.
- Critique: 4 of 12 sets symmetric, battery in front in 4, backfield used in 2.

**How it went:** about 20 full builds of roughly 280 calls each, over about three hours. The lint drove nearly every fix. The biggest time sinks were:
- Rank topology: if two ranks swap depth between forms, they cross.
- Compound-meter limits: 4 bars of 6/8 allow about 6 yd of battery travel.
- Battery reshuffles between block and arc: there is no order-preserving assignment. I solved it with rigid move_transform rotations.

The result is competent regional-level drill, not world class.

**Best renders and files** (all under `scratchpad/review3/mine/`; the scratchpad is temporary, so copy anything worth keeping):
- `the-keeper.squid` and `build.mjs`
- `final-contact.png`
- `final-box-9-zoom.png` and `final-box-12-hit.png`
- `final-move-12-box.gif` and `final-move-07-chart.gif`
- `final-move-09-box-strip.png`
- `final-visual-score.txt`, `final-critique.txt`, `final-dot-sheets-sample.md.txt`
- Show renders are in `scratchpad/review3/shows/<show>/`.

## Friction (exact calls and messages)
1. `set_update {set: 2, notes}` after a `visual_cue` → `visual_score`: "No visual cues yet." No warning.
2. `visual_cue` with ripple 0.1 over 88 players → "...the last one starts at count 36.7, leaving 0 count(s) for each". The message is clear, but there is no total-spread option.
3. `feature_stage` with `assign: "section-ranks"` → "section-ranks needs rankSections", which the tool does not accept.
4. `feature_stage {members: "Guard"}` → "moved 50 (TP11 7 yd to Side 2; EU6 5.9 yd...)", leaving 158 dangers in that move.
5. A mixed 6/8 and 4/4 move is judged at 112 steps/min for all 32 counts.
6. repair_suggest takes 52 to 68 s per call.
7. R6.1 added a step-size warning.
8. A wedge with an 18° spread gave "TOO TIGHT: EU8/TU8 0.19 yd" at the apex. That was a good catch.
9. "G1 is in two placements of the same call." Clear, but it needs `{include, exclude}`.
10. A box-view GIF of 165 performers took 27.4 s.
11. 7/8 strips sample fractional counts ("ct 2.55/28 · m25.3.545"), and box-view strips frame the first and last frames differently.
12. query_positions returns `data.positions`, which no tool description mentions.

## Strengths
- The analysis and lint loop: numeric, located, and it says what would fit.
- A musically correct stride model.
- Expressive selectors (`winds@side1`, `brass@side2`, `include`/`exclude`) and combined transforms.
- A legible press box view.
- An honest critique.
- Fast, deterministic form_place (about 200 ms for 152 performers).

## Weaknesses, most important first
1. The visual score is fragile, and the shipped shows lack theirs.
2. The drill these tools make is safe but generic: geometric primitives, guard work as tags, battery as a block.
3. feature_stage is unsafe.
4. No order-preserving assignment, so sections cross between forms.
5. Repairs are slow and can regress.
6. Lint misses guard framing and parked rings, and over-applies pit clearance.
7. Moves that span a meter change are judged at one pulse.

## Changes that would raise the score most
1. Store cues as structured data, or make set_update merge notes and warn before deleting cues. Gate on cue survival, and rebuild the shows.
2. Make feature_stage check the move, keep forms intact, accept assignment parameters and report new findings.
3. Add an order-preserving assignment and battery voicing presets.
4. Judge each count at its own pulse in the stride model, and step 7/8 by group.
5. Guarantee repairs never add lint warnings, and make them 5 to 10 times faster.
6. Check guard-frame per section, catch rings in section-static, and limit pit clearance to the pit's width.
7. Add phrase-level tools for staggered, flowing development and phrased guard choreography.

## What would have to be true for an 8.5
- An agent reaches judge-ready drill in a modest number of iterations. That means asymmetric development across phrases, and several ideas at once in most sets (winds form, guard feature, battery moving with the visual).
- Transitions are visual events, not just safe paths.
- The guard is a primary voice with phrased equipment work.
- The complete visual score survives saving and renders convincingly.
- The checks are complete, never regress, and repair in seconds.
- At least one test show could go in front of DCI or Bands of America judges unchanged.
