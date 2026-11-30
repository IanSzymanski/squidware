> Round 4 review (6.4 / 10), the final round, on commit 702c1f6. Commit adb353e fixed the bugs it lists under friction; see README.md. The reviewer's report is reproduced as returned. Paths under `scratchpad/` were the reviewer's working files and are not in the repository.

**Round 4 review: Squidware MCP drill tools (HEAD 702c1f6)**

**Score: 6.4 / 10** (round 3: 6.2)

| Area | Score |
| --- | --- |
| Tool expressiveness | 6.6 |
| Feedback and analysis | 7.8 |
| Fault Lines | 5.7 |
| Glass City | 5.2 |
| Gridiron Classic | 5.7 |
| Pulse | 6.0 |
| Ergonomics and documentation | 6.0 |

**What changed my score.** Three things went up:
- The round 3 blocker is fixed: notes edits no longer erase the visual score, and the gate checks it.
- `repair_suggest` dropped from about 53 s to 0.4 to 4 s, with no regressions.
- Strides are now judged correctly in 7/8 and across meter changes.

The score stays near 6 for these reasons:
- The four shows are lightly restaged versions of round 3.
- `assign: "battery"` splits the bass line in the most common case, a form centred on the 50.
- `feature_stage` now checks the lane it opens, but not the feature it places.
- With the new tools I could not get a restaged drum feature clean in seven builds.

**Verdicts on the changes**

1. **Visual score: resolved.** `set_update {set: 9, notes: "..."}` returned "Its visual score (3 cue line(s)) was kept", and `visual_score` showed 26 lines before and after. One gap: notes that contain their own "Visual score:" block replace the cues with no mention. The summary said only "Updated Set 9 “Keeper”." while the sheet went from 26 to 23 lines, and a hand-written "-" line is not read as a cue.

2. **feature_stage: partly resolved.**
   - The lane is now checked. A refusal gives exact numbers ("step-size findings 0 → 6; lint warnings 1 → 3"), and lanes that would push people off the field are refused ("would push R1, R2, R3, R4, R5, R6 off the field").
   - The feature's own placement is neither checked nor undone. With Flags on a line near the Side 1 goal line in Set 8, the reply was "Did not open the lane", but the flags stayed on the line and the moves went from 0 to 164 dangers. With the whole guard front and centre in Set 11, the reply was "Nobody stands in front of the feature", and the placement added 36 dangers.
   - In my build it accepted a drum arc reported as "dangers 19 → 19".
   - The curtain also moves people outside the lane: R1 to R6 stood at x 8 to 17 and the lane spanned 32 to 68.
   - It accepts `rankSections` but not `pins` or `image`.

3. **Assignment: partly resolved.**
   - `keep-order` does remove crossings: drum arc dangers went from 2 to 0. But it ignores sections, so the back rank came out "TD1 BD1 BD2 TD2 BD3 TD3 BD4 TD4 BD5 SD2", which is musically unusable.
   - `battery` is correct only off-centre: "BD1-5, SD×8, TD×4, CY×3". On a line at the 50 it gave "BD1 BD2 BD3 SD SD SD SD TD TD CY CY CY TD TD SD SD SD SD BD4 BD5", with the bass line split 24 yd apart. An arc given by centre and angles put the snares on both sides of the basses. On a block, the basses straddle two rows.
   - Neither mode looks at where people come from. Block to voiced arc in 6/8 produced 16 dangers.
   - `keep-order` changed meaning silently: my round 3 Set 12 calls now produce a different assignment.

4. **Strides: resolved.**
   - 7/8 is "judged on the longest step, 3 counts".
   - A 6/8 into 4/4 move is judged "at count 1 of the move (it changes pulse or tempo, so each count is judged on its own...)", while `analysis_run` reported 0 step-size findings.
   - My round 3 Set 6 now correctly fails, with 52 findings.
   - Gaps: at the margin the two tools disagree. `analysis_run` reported 23 step-size warnings and `drill_lint` "7 note(s) (0 warning(s))". The engine also mixes units: "19.8 steps per 5 yards... (minimum 21 steps per 5 yd)" alongside a step size of "6.6 to 5".

5. **Repairs: speed resolved, effectiveness partly.**
   - On keeper-prerepair.squid: Set 4 took 4.3 s, Set 5 2.8 s, Set 7 2.7 s. Lint tallies by rule were unchanged after applying the best fix.
   - On Set 7 the top suggestion removed no danger: "9 finding(s), 3 danger → 7 finding(s), 3 danger".
   - In my build the result was repeatedly "no local fix helps", followed by advice to "Place it again with assign: "keep-order"". That advice was given for a block already placed with `keep-order`.

6. **Lint: partly resolved.**
   - Pit clearance is correct. Rifles on the front sideline at the Side 1 10 were not flagged; people in front of the pit were.
   - A test with 12 flags riding a circle one interval per set for 128 counts was not flagged as section-static, yet wind blocks nudged 4 steps over the same 128 counts were.
   - guard-frame said the guard "is never featured" although the rifles were front and centre in Sets 4 and 5.

7. **Smaller fixes: resolved.**
   - The box view draws the rock, the lighthouse and the pit instruments.
   - Strips use whole counts (0, 6, 11, 17, 22, 28), the same for chart and box views.
   - `spread: 6` over 88 players gives ripple 0.07. Passing both `spread` and `ripple` silently uses the ripple.

8. **Shows: resolved as stated.** All gates pass, and `show_critique` reproduces the numbers in the brief.

**The four shows, as a designer**
- **Fault Lines.** The flags ride one big ellipse around the band in most sets, and the sabres sit on the back sideline in nearly every set. The battery is a block behind the 50, and the moves into six sets are nearly still. The best part is Sets 10 to 12 (islands, archipelago). The ending is two near-identical lines (Sets 19 and 20). There are 14 coarse cues in 185 s.
- **Glass City.** Clean and coherent, with Set 1 and Set 18 as bookends, but 16 of 18 sets are symmetric. The guard flanks the band at the 20s, the battery is never in front, and the only guard feature is Set 8 (Glint).
- **Gridiron Classic.** Idiomatic for a college show band: the pinwheel (Set 4), the dome with kneeling flags (Set 10), the new woodwind choir step-out (Set 11), and the STATE letters (Sets 15 and 16). The battery is on the 50 in all 16 sets.
- **Pulse.** Still the most varied (5 of 14 symmetric), but `show_critique` counts only three form types.
- **All four.** The visual score is sparse: 10 to 18 cues per show.

**What I built**
I reran my round 3 "The Keeper" (152 performers) on the new server.
- First run: the new 7/8 rule gave 54 step-size findings.
- Builds 1 and 2: `list-order` plus `fit` brought it back to clean lint.
- Builds 3 to 7: I restaged the drum feature with `feature_stage` and voicing, and turned the flags into a lamp beam (a wedge inside the tower in Set 11, with G1 alone as the "lamp" in front of its point).
- Progress by build: 26 dangers, then 21, 7, 1, 2. Four more repair rounds did not help.
- Final state: 2 dangers (bass and tenor crossings in Sets 7 and 8), 2 lint warnings, and 7 marginal stride findings. It is not ship-clean.
- `show_critique`: guard featured in 8 of 12 sets and framing in 0 (up from round 3); battery in front of the winds in 5. It also flagged "Nothing comes forward for impact" and the biggest picture landing at 55% of the show.
- `fit` moved the Side 2 bay 7.9 yd and "still over" the stride limit, which broke the bay picture in Sets 6 and 7.
- Best renders:
  - scratchpad/review4/mine/final-box-11.png
  - scratchpad/review4/mine/final-contact.png
  - scratchpad/review4/mine/final-box-7.png
  - scratchpad/review4/mine/final-move-11-box-strip.png
  - scratchpad/review4/mine/final-move-07.gif
- Show file: scratchpad/review4/mine/the-keeper-r4.squid
- Build scripts and logs: build-v0.mjs to build-v7.mjs and run-v*.txt in the same folder. Probes are in review4/probe/.

**Friction (exact calls and messages)**
1. `feature_stage` Set 8 Flags line → "Did not open the lane..."; the feature stayed placed with 164 dangers.
2. `feature_stage` Set 11 guard arc → "Nobody stands in front of the feature" with 36 new dangers.
3. `feature_stage {image: true}` → "image is not a known parameter"; `{pins: ...}` → "pins is not a known parameter".
4. `assign: "battery"` on a line at the 50 splits the basses 3 and 2.
5. `repair_suggest` Set 8 → "Place it again with assign: "keep-order"" for a block already placed with `keep-order`.
6. `form_place {fit: true}` → "centred on the group's current position (moved 7.9 yd) and still over high-school at this move's tempo".
7. Set 6: `analysis_run` "23 step-size" against `drill_lint` "0 warning(s)".
8. `set_update` notes containing a "Visual score:" block drop cues silently.
9. `visual_cue {spread: 3, ripple: 0.2}` uses the ripple without a warning.
10. `render_set {paths: true}` → "paths must be string, got boolean".
11. `repair_suggest` for stride findings offers only "add counts, split the move..., or bring the destination closer (form_place fit)".

**Strengths**
- The visual score is durable and gated.
- Repairs are fast and do not regress.
- The stride model is right, and its messages say how many counts would fit and how much travel to cut.
- Refusals give exact before and after numbers.
- Lint now reads closer to a judge (pit width, per-section guard check, a parked battery).
- The box view is legible.
- The critique is candid.

**Weaknesses, most important first**
1. The test drill is still regional-level: symmetric, guard as frame, battery parked, thin visual score.
2. No assignment keeps sections voiced and also avoids crossings. `battery` is wrong on symmetric forms, and repairs stall on the crossings that result.
3. `feature_stage` does not check or undo its own placement.
4. `fit` silently moves shapes far and still fails.
5. `analysis_run` and `drill_lint` disagree on stride severity, and the engine message mixes counts and steps.
6. Ring-riding and guard-frame thresholds are lenient, and the guard-frame message can be wrong.
7. No phrase-level tools.

**Changes that would raise the score most, in order**
1. Transitions that respect voicing: voiced assignment that picks the orientation matching where people stand, plus automatic section sequencing ("tenors first, basses hold 4"). Fix `battery` on symmetric forms.
2. `feature_stage` validates and undoes its own placement, and takes `pins` and `image`.
3. Restage the test shows to a higher bar: asymmetric development, a travelling battery in front, the guard as a primary voice in a third of the sets, a full visual score, and a climax that comes forward.
4. `fit` stops short and proposes counts or an intermediate set instead of moving the shape far.
5. One severity model for strides across both tools, with consistent units.
6. Phrase-level development and guard phrasing tools, and stricter ring checks.
7. Surface consistency: warn when an enum changes meaning, and on conflicting parameters.

**What an 8.5 would require**
- A test show that DCI or BOA judges would place near the top on visual: asymmetric development with several ideas at once, transitions that read as visual events, the guard as a primary voice, a battery that is integrated and travels, and body and equipment work on every phrase.
- An agent can reach that in a few iterations, because assignment respects voicing and plans the transition, repairs resolve structural crossings, the checks agree, and the box-view renders show the production convincingly.
