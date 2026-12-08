> Round 8 review (7.7 / 10) on commit 7cf2f25, from [brief-round-8.md](brief-round-8.md). The reviewer's report is reproduced as returned. Paths under `scratchpad/` were the session's working folder; the reviewer's final build of its segment is [the-keeper/build-r8.mjs](the-keeper/build-r8.mjs) followed by [the-keeper/finish-r8.mjs](the-keeper/finish-r8.mjs) (kept next to the repository's `lib.mjs`, so they run from there unchanged), and its contact sheet is [images/the-keeper-r8-review.png](images/the-keeper-r8-review.png).

**Round 8 review: Squidware MCP drill tools (7cf2f25, server 0.5.0)**

**Score: 7.7 / 10** (round 7: 7.4, round 6: 7.1)

| Area | R7 | R8 |
|---|---|---|
| Tool expressiveness | 7.5 | 7.9 |
| Feedback and analysis | 8.6 | 8.8 |
| Fault Lines | 6.8 | 6.9 |
| Glass City | 6.2 | 6.5 |
| Gridiron Classic | 6.6 | 6.8 |
| Pulse | 6.2 | 6.3 |
| Ergonomics and documentation | 7.0 | 7.2 |

**What changed my score**

Up:
- Round 7's biggest gap was transitions as events in tight moves. It is mostly closed. Every build I tried in The Keeper now lands through a way through the tools have checked.
- Dot trades make member builds clean.
- My segment now ships with 0 dangers, 0 step-size findings and 0 lint warnings, and it has four builds.
- Every held move is now physically possible.

Held back:
- Builds and phrases do not share timing. I had to write the hits on each landing by hand.
- At 168 to 184, builds a count apart read as ripples, not as sections arriving.
- The lint repair mode only handles close passes.
- The soloist role applies to the whole show.
- The test shows' pictures are unchanged.

**Verdicts**

1. **Builds that land: mostly resolved.**
   - The Set 2 member grow, called as asked, is still refused ("lint close passes 0 → 2, even with members trading dots"). Both ways through it offers pass when called:
     - `by: "section"`;
     - `size: 5`: "88 members land 5 at a time in 18 arrivals 1 count(s) apart, from count 15 to 32, side2 to side1. Lint close passes 0 → 0".
   - The Set 12 section build with `borrow: 3` is refused (dangers 0 → 9). It offers `gap: 1`, checked: ten sections land from 15 to 24, close passes 2 → 2.
   - `gap: 1` also passes without a borrow. `borrow: 2` names the beat: "on beat 3 of m54". `borrow: 4` (which keeps the downbeat) fails, so the refusal correctly offers no downbeat borrow.
   - `by: "form"` returns "no build to see".
   - One section returns "Only one section travels (Trumpets)", with `by: "member"` checked.
   - Fault: one "checked and refused" verdict is wrong (friction 1).
2. **Lint-targeted repairs: partly resolved.**
   - It works on a close pass I created by moving the battery a step forward (a check run, not kept). `repair_suggest {set: 12, lint: "close-pass"}` returned "AS1 travels counts 7–24 (was 6–23) (AS1/SD2 0.9 → 1.03 yd; lint close passes 1 → 0)" in 0.7 s.
   - The structural advice no longer loops: "...placing it again with assign: "voiced" and sequence: true would not change this move: add a set halfway ... or restage".
   - The round 7 final's last pass (G12/TP8, 0.76 yd) is not cleared: "No change tried here clears 1 close pass(es)", and no room is named.
   - `lint` accepts only "close-pass", so I cleared guard-spacing and phasing warnings by hand.
3. **Performable phrases: feasibility resolved; content unchanged.**
   - I checked every kneel, lunge and jump in Sets 2, 4, 8, 9, 11 and 12 with `query_positions` at the cue's first and last count. Nobody moves.
   - The Set 8 sabres now "contract" over 15–24, and the Set 12 flags no longer kneel.
   - Climax (v0): Flags "20–27 toss triple", rifles and sabres "23–27 toss double".
   - The soloist works only in part. G1 never tosses with the section, but it "holds while the section tosses" in Sets 2, 4, 8, 9 and 12, including where it stands in the flag line, which leaves a hole. When I wrote G1 its own double in Set 9, the section swung under it and tossed after it, which is right.
4. **Stride limits: done as described.** My view is below.
5. **Shows: as stated.** All four gates pass and the builds are in the files.

**The shows, as a designer**

- **Glass City.** Set 10 is the best new build. At 66 the woodwinds land one per count across the front over 22 counts, and from the box it reads as a wave. Set 6 is still two symmetric blocks.
- **Gridiron.** In Set 15 the event is STATE forming, not the peel, though the trades cut pairs passing inside their interval from 36 to 16. Sets 5 to 11 are still the symmetric block band.
- **Fault Lines.** Set 18 lands from 11 to 16 at 184, and Set 5's departures are a count apart at 176. Both read as quick ripples, not sections setting off. Sets 14 to 16 are still four circles, and nearly everything mirrors.
- **Pulse.** In Set 4 the leads land two counts apart, the clearest stagger of the four shows. But the box view hides it behind the pit.

**What I built (The Keeper)**

- **v0.** The round 7 scripts as left, run on this code in 3 min 37 s: 0 dangers and 2 warnings (close pass G12/TP8, guard spacing).
- **v1.**
  - Set 2: the member grow with `size: 5`. The beam visibly grows out of the lamp.
  - Set 4: the swell rolls in from Side 1 (4 at a time, counts 11 to 32).
  - Set 12: voiced from the start, built outside-in with `gap: 1`.
  - G1 gets its own solo in Set 9.
  - Result: 0 close passes, but 3 warnings (guard spacing in Sets 4 and 12, phasing in Set 12).
- **v2.**
  - Flags leave 4 counts early in Set 4, and the Side 2 flags arrive 8 counts early in Set 12. Moving all the flags 8 early instead added a guard step-size warning.
  - The battery moves a step forward.
  - Set 11 gets a centre-out peel: the reflector cracks from its top.
  - Gate: 0/0/0.
- **v3 (final).**
  - Horn pops on each group's landing in Sets 2, 4 and 12, written from `data.groups`.
  - Soloist role off, so G1 tosses with its section until its feature.
  - Result: 0/0/0 and 402 cues. The repairs kept all four builds.

Files:
- Scripts (run `KEEPER_OUT=<dir> node build-r8.mjs`, then `finish-r8.mjs` with the same `KEEPER_OUT`):
  - scratchpad/review8/build-r8.mjs
  - scratchpad/review8/finish-r8.mjs
  - scratchpad/review8/lib.mjs
- Final drill: scratchpad/review8/final/keeper-r8-best.squid
- Best renders:
  - scratchpad/review8/final/r8-contact.png
  - scratchpad/review8/final/r8-move-12-zoom-strip.png
  - scratchpad/review8/final/r8-move-2.gif
  - scratchpad/review8/final/r8-move-11.gif
  - scratchpad/review8/final/r8-move-12.gif
  - scratchpad/review8/final/r8-box-12.png
- Logs for each version: scratchpad/review8/v0/build.log through scratchpad/review8/v3/build.log.

The scripts import `lib.mjs` by absolute path. To keep them in the repository, copy them next to the-keeper/lib.mjs and restore the relative import.

**Friction (exact calls and messages)**

1. **A "checked" verdict contradicts the call.** The refusal of `{set: 2, by: "member", style: "grow", order: "side2-to-side1"}` lists `order: "clear"` as "Checked and refused ... (lint close passes 0 → 8, even with members trading dots)". Called on the same state, `{by: "member", style: "grow", order: "clear"}` is accepted with "Lint close passes 0 → 0". It also says "29 of them land after their turn, at most 17 count(s) late", so it is hardly a grow.
2. **The default gap fails first.** The default is the widest gap the strides allow, not the widest that passes. `{set: 12, by: "section", order: "outside-in", borrow: 3}` takes a 2-count gap and is refused. Gap 1 passes, with or without the borrow.
3. **Ways through are prose only.** `data` is just `{error: {message}}`, so I had to parse them with a regex.
4. **Lint repair is close-pass only.** `repair_suggest {set: 12, lint: "guard-spacing-move"}` returns "lint must be one of "close-pass"". The same happens for phasing.
5. **Phrases ignore the build's timing.**
   - In Set 12 the sections land outside-in from 15 to 24, but `wind_phrase` writes "16–24 horns-up 45° ripple 0.02 center-out" for all 88 winds.
   - In Set 2 the beam grows from Side 2, but the horn lifts ripple "ends-in" at 24–32.
   - After I wrote the horn pops, it still added "16–24 horns-up" for euphoniums and tubas whose horns were already up.
6. **The soloist role has no set window.** `cast_roles {G1: "soloist"}` applies to the whole show.
7. **Units.** `dots_shift` documents `forward` as "Yards", but bare numbers are steps ("Shifted 20 performer(s) 1 steps").
8. **Leave summaries.** A `leave` build lists labels ("MP7, MP9, MP5 ... leave 1 count(s) apart, 6 at a time"), not counts and order.
9. **Run times.** Refusals take 3 to 7 s, because every way through is dry-run. A Keeper build and finish take about 4 minutes.

**Stride limits**

I agree the old fast-tempo caps were wrong: 8 to 5 above 185 flagged ordinary 6 to 5 runs. A hard forward limit of 4 to 5 matches what strong groups march. The repository's memory note on stride limits records the owner's same view; my opinion here is my own. Three reservations:
- One band at every tempo loses information. Keep 4 to 5 legal, but add an info note above 5 to 5 past about 160, where sound suffers.
- Backward 5 to 5 at any tempo goes beyond the owner's note, which is about marching forward. I would keep backward at 6 to 5 above about 150.
- The high school guard limit of 4 to 5 is tight for a section that runs (it flagged G2). 3 to 5 is fairer.

Drums a step smaller is right.

**Strengths**

- Builds land in tight moves, and trades keep each spot's drill.
- Refusals offer ways through that have been checked, with numbers.
- The never-worse checks hold through builds, repairs and phrases.
- Held moves are feasible everywhere I checked.
- The structural advice knows what it has already tried.

**Weaknesses, most important first**

1. Hits come from set arrivals, not from the landings a build writes.
2. Builds a count apart at fast tempos read as ripples, and the default gap does not aim for readability.
3. The pictures are symmetric and stock. The Keeper also ends with three arches in a row (Sets 9 to 11).
4. Lint repair covers close passes only.
5. The soloist role is show-wide, and soloists get no choreography of their own.

**Changes that would raise the score most, in order**

1. `wind_phrase` and `guard_phrase` should read a move's arrival order and put each group's hit on its landing, rippled in the build's order.
2. Choose the widest gap that passes. Warn when a gap will read as a ripple at tempo, and offer readable alternatives. Make the dry-run verdicts match the calls an agent would make.
3. Extend lint repair to guard spacing, phasing and step size, and name the most room found for each pair.
4. Give roles set windows, and give a soloist its own phrase.
5. Restage the test shows for asymmetry, the backfield and a battery that travels.
6. Return ways through as structured arguments.

**What would have to be true for an 8.5**

- The shows would need to read like top DCI and BOA programs:
  - asymmetric, layered pictures;
  - builds and peels that land as events on musical hits;
  - guard and winds choreographed to the score, with featured soloists;
  - a battery that travels in the picture.
- An agent should reach that in a few iterations. That needs repairs that close every lint rule and phrase tools that are tied to the move's timing.
