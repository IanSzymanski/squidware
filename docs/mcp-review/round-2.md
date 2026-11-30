> Round 2 review (5.5 / 10). The reviewer's report is reproduced as returned. Paths under `scratchpad/` were the reviewer's working files and are not in the repository.

## Squidware MCP review 2: the server and the drill it produced

**Overall: 5.5 / 10.** The server is a capable, drill-literate drafting and checking tool. The drill it produces (the four test shows, and my own segment) is clean, sectional and performable. But it is generic: symmetric, centred at mid-field, one idea per picture. That is far from the 8.5 standard.

### Sub-scores
| Area | Score |
|---|---|
| Tool expressiveness | 6.5 |
| Feedback and analysis | 7.0 |
| Fault Lines | 4.5 |
| Glass City | 5.0 |
| Pulse | 4.0 |
| Gridiron Classic | 5.5 |
| Ergonomics and documentation | 6.5 |

### The seven earlier points
1. **Partly resolved.** Sections now stay in ranks and columns (cohesion 0.6–0.93), the battery stays within about 12.5 yd at fast tempos, and all four shows have 0 dangers.
   - The geometry is still generic: 18 of 20 Fault Lines sets and 18 of 18 Glass City sets are mirror-symmetric.
   - Guard sections are still effectively parked.
   - Passes under 1 yd still ship, e.g. Gridiron SD8/TD4 at 0.559 yd.
2. **Partly resolved.** Facings, equipment, flag colours, props, pit layout and dot sheets now exist.
   - The only cues are flag-up, second and plié: no horn angles or swings, no body work, no equipment work.
   - Equipment and colours are show-wide; `equipment_set` rejects a `set` parameter.
   - The press box view draws no silks or cues.
3. **Mostly resolved.** `rankSections`, center-out symmetric order and form-relative pivots all work.
   - I still needed hand trigonometry for "a line from a point at an angle".
   - Several section-assignment bugs remain (friction items 4–6).
4. **Partly resolved.** Repairs are validated, ranked by dangers removed, and honest ("restage this move").
   - Structural options are text only, and sometimes wrong (friction 13).
   - Repairs are not checked against lint: one of mine created a lint warning.
5. **Partly resolved.** The section-static, repeated-picture, soloist-hidden and featured-split rules now exist, but they can be beaten:
   - **Section-static** counts any move over 0.5 yd as re-staging. Fault Lines' sabres alternate a 40–60 and a 42–58 line at the back sideline for 20 sets, the rifles sit at the front corners for 20 sets, and the battery is a block at the 50 for 18 sets. Glass City's battery is a 10-yd line at the 50 in all 18 sets. None of these is flagged.
   - **Repeated-picture** compares performer by performer, so a conveyor rotation hides a picture that persists.
   - **Stride rules:** `rules_set {profile}` seeds one tempo at the time it is called. All four shows called it first, so their analysis rules are seeded at the opening tempo (72, 96, 72 and 112). Analysis, `fit`, repair, lint and critique each judge tempo differently.
6. **Mostly resolved.**
   - Fixed: the `groups_set` example works; `project_diff {history}` works for drill changes; `set_add` with both counts and arriveAt errors; rotate without degrees errors.
   - Still silent: no-op schedules, misspelled shape keys, and `project_diff` ignoring selection-group changes.
7. **Show-specific points:**
   - **Fault Lines**
     - Rifles: still parked at the front corners in all 20 sets (not resolved).
     - Trombones: now split 4+4 at the arc ends rather than scattered (partly).
     - Battery at 6/8: now at most 12.5 yd behind (resolved).
     - "Slip": still a 6-yd shear of the same four circles, sets 14–16 (not resolved).
   - **Glass City**
     - Dangers and step sizes: 0 dangers, steps a high school band can march (resolved).
     - Guard: now always split 4+4 on the flanks (partly).
     - Pairs of dots: still in sets 6, 10 and 16 (partly).
     - Front: the facade is sectional (resolved).
     - New problem: the battery is parked as a line at the 50 all show.
   - **Pulse**
     - Snare strides: fixed (resolved).
     - Bass drums: they move, but in voice order 4-5-3-1-2 all show, and at the hit they split 2+3 about 17 yd apart on a 28-yd floor. Lint warns only when the basses are declared featured (partly).
     - Pit: laid out, but as one generic row (partly).
     - Geometry: still generic (not resolved).
   - **Gridiron**
     - Findings: 7 passing warnings remain (partly).
     - Drums: now close to the winds (resolved).
     - Fronts: sectional (resolved).
     - Letters: STATE spelled in block letters (resolved).
     - Guard: flank blocks all show (partly).

### What I built and how it went
"Clockwork": a DCI Open Class corps of 80, 10 sets, 152 counts. The music runs 4/4 at 76, then 7/8 (2+2+3), 5/4 at 168, 4/4 at 176 with a fermata, and 184.
- **Concept:** a clock face (the battery is the hub), the hands, then two gears with the battery as the escapement anchor and rod. The gears tick on the 2+2 of each 7/8 bar while the anchor rocks. Then teeth, twin mainsprings with a drum "key", the strike arc, a hammer vee and a recoil U. The flags close the clock face at "midnight" and the rifles return as the pendulum.
- **Iterations:**

  | Version | Findings | Dangers | Lint warnings |
  |---|---|---|---|
  | v3 | 311 | 138 | 40 |
  | v4 | 234 | 97 | 27 |
  | v5 | 113 | 30 | 24 |
  | v6 | 39 | 9 | 7 |
  | v8 | 38 | 0 | 3 |
  | v9 (final) | 31 (passes of 0.5–0.9 yd) | 0 | 1 (created by a repair) |

- **What fixed it:** restructuring by hand so section orders carry through every move, rerouting the rifles outside the brass, and a new ending.
- **What the tools did well:** the form reports and lint pinpointed impossible moves ("About 38 counts would fit"). `repair_suggest` was candid on bad drafts and cleared the last 7 dangers on a sound one. The press box view showed that a front-to-back snare file nearly vanishes from the box.
- **Self-assessment:** about 6 on your scale. It is legible and thematic but safe; the critique says 9 of 10 sets symmetric, backfield never used, four shape kinds. The Set 5 teeth read weakly.

Best renders, all in `scratchpad/review2/v9/`:
- contact sheet: `scratchpad/review2/v9/contact.png`
- sets: `scratchpad/review2/v9/set-03.png`, `scratchpad/review2/v9/set-07.png`, `scratchpad/review2/v9/set-10.png`
- press box: `scratchpad/review2/v9/box-03.png`, `scratchpad/review2/v9/box-07.png`, `scratchpad/review2/v9/box-10.png`
- moves: `scratchpad/review2/v9/move-into-04.png`, `scratchpad/review2/v9/move-into-07.gif`, `scratchpad/review2/v9/move-into-10-box.png`
- show file: `scratchpad/review2/v9/clockwork.squid`
- critique and dot sheets: `scratchpad/review2/v9/critique.png`, `scratchpad/review2/v9/dot-sheets.md`
- build script: `scratchpad/review2/clockwork.mjs`

Press box views of the test shows are in `scratchpad/review2/shows/`. The repository is unmodified.

### Friction (exact calls and errors)
1. **Line from point, angle and length:** a union part `{type:'line', from, angle:215, length:4}` → "placements[3].shape.parts[0].center is required for a line." I computed the clock hands by hand.
2. **Union with one mirrored part:** `{type:'union', mirror:true, counts:[20,20], parts:[circle]}` → "a union needs at least two parts." Putting `mirror` on a single shape works.
3. **`section-runs` + `order:"center-out"` on a circle** splits the first section: trumpets end up at both 6 and 12 o'clock (y ≈ 35–36 and 18) for any startAngle.
4. **Mirrored spiral + `order:"runs"`:** the runs cross both halves, so the Side 1 horn is all trumpets and mellophones and Side 2 all low brass. center-out was needed.
5. **`section-columns` on a symmetric block** always mirrors from the sidelines in. To get Side 1→2 order I had to place the block off-centre (x = 50.4) or split it into separate placements.
6. **Conveyor capacity bug:** `group_motion {mode:'conveyor', route:'Gear 1', members:'brass@side1'}`, with 20 members standing evenly on the 40.85-yd route → "20 members at 2.04 yd need 40.8 yd; Gear 1 is 40.8 yd around." The workaround `interval: 2.0` adds 2-count entry connectors.
7. **Schedule on group motion:** `move_schedule stabs` on conveyor members → "T1, T2, … (+32) use group movement in this move; edit the group (group_motion cues)". The message is clear, but the `move_schedule` docs don't mention it.
8. **Silent schedule no-ops:** after the conveyor failed, stabs reported "stabs timing on 0 performer(s)". `move_schedule {set:10, members:'brass', pattern:'ripple', spread:4}` on members who don't travel → "ripple timing on 0 performer(s)". Neither warns.
9. **Units trap:** in 7/8, counts are eighths, so `speed: 0.625` gave 3.4-to-5 steps. The report said "16.25 yd for the leader", ignoring the stop cues.
10. **Stride rules seeded once:** `rules_set {profile}` called after `timing_import`, as the guide's loop suggests → "at 76 counts/min", which allows brass 3-to-5 at 184. Called after the build → "at 184", too strict for the 76 intro. `fit:true` used these rules: "the move needs about 9 counts" where lint said 19–23.
11. **Per-set colour:** `equipment_set {members:'Flags', flagColor, set:7}` → "set is not a known parameter".
12. **Cue vocabulary:** `visual_cue {cue:'toss' | 'horns-up'}` → "cue must be one of flag-up, second, plie".
13. **Wrong repair advice:** "Hour hand × Minute hand (11) cross because they were placed separately: place them in one form_place call". They were already in one call.
14. **Repair broke lint:** the repair "F6 arrives 6 count(s) early" created the lint warning "Flags take up to 2.5-to-5 at 144".
15. **Lax shape schema:** shape keys `radious` and `intervall` are silently ignored.
16. **Diff blind to groups:** `project_diff {history:1}` after `groups_set` → "No changes."
17. **Naming bug:** names come out as "Mellophon 1", "Bariton 1" and "Rifl 1" in `cast_list` and dot sheets (dci-open-class-80 preset).
18. **`show_critique` gaps:** battery gap and cohesion are undefined for indoor percussion. It flags battery distance in Fault Lines sets 7 and 13–15 that lint passes, because the two read compound-meter tempo differently.
19. **Speed:** `repair_suggest` takes 10–18 s per move at 80 members and 25–50 s at 165.

### Strengths
1. Rich, drill-aware geometry and assignment (text, spirals, polygons, rank and column assignment, pins, mirror, fit), transforms on arcs with form pivots, and conveyor and follow-the-leader with cues.
2. Feedback is in drill terms with actionable numbers: "6 to 5", yard-line coordinates, the largest step per section, "about N counts would fit". Repair advice is honest, and the press box view, critique and dot sheets are useful.
3. Iteration is fast at 80 members (about a minute per rebuild), and it is deterministic, with undo, diff and validation.

### Weaknesses (most important first)
1. **Design ceiling:** symmetric one-idea pictures, the backfield never used, no layered counterpoint, and the guard used as a frame.
2. **Thin visual-production layer.**
3. **Inconsistent rules:** analysis, lint, critique, `fit` and repair each judge stride and tempo differently.
4. **Gameable lint, and a ship gate that ignores passes under 1 yd** (e.g. a snare and tenor passing at 0.56 yd).
5. **Assignment bugs, silent no-ops, and the compound-meter units trap.**
6. **Little percussion-domain knowledge:** bass voice order, pit design, a critique for percussion-only shows.

### Changes that would raise the score most
1. One tempo-banded stride model, judged per move by section and direction (compound meters on the beat group), shared by analysis, `fit`, repair validation, lint and critique.
2. Lint on staging rather than motion: shape and region change per section; flag guard confined to flanks or corners and a battery always at the 50; treat passes under about 0.75 yd (drums and equipment under 1 yd) as gate errors.
3. A real visual layer: horn angles and swings, body phrases, guard equipment vocabulary (tosses, spins, equipment and silk changes per set), and all of it shown in the press box view and GIFs.
4. Composition helpers: asymmetric and layered placement, feature staging with clear lanes, and critique that proposes concrete alternatives.
5. Fix the assignment and conveyor bugs; reject unknown shape keys and no-op schedules.
6. Percussion domain: keep bass voice order, warn on bass splits by default, better pit options, a percussion critique.
7. Structural repairs you can actually apply, validated against lint.

### What would have to be true for an 8.5
An agent working through these tools would have to produce drill a top DCI judge would rank with the best:
- several ideas at once, with asymmetry and depth used deliberately;
- a guard that features, phrased to the score;
- a battery staged for both sound and feature;
- transitions that are effects in themselves;
- a fully authored and rendered visual layer;
- checks that agree with each other and can't be gamed.

The test shows would have to look like that too. For example, Fault Lines would need a featured guard and a battery that moves through the form, instead of a centred company front inside a parked frame.
