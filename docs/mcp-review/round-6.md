> Round 6 review (7.1 / 10) on commit f14bb2a, from [brief-round-6.md](brief-round-6.md). The reviewer's report is reproduced as returned. Paths under `scratchpad/` were the session's working folder; the reviewer's final build of its segment is [the-keeper/build-r6.mjs](the-keeper/build-r6.mjs) and its contact sheet is [images/the-keeper-r6-review.png](images/the-keeper-r6-review.png).

**Round 6 review: Squidware MCP drill tools (HEAD f14bb2a, server 0.5.0)**

**Score: 7.1 / 10** (round 5: 6.8, round 4: 6.4)

| Area | R5 | R6 |
|---|---|---|
| Tool expressiveness | 7.0 | 7.2 |
| Feedback and analysis | 8.2 | 8.5 |
| Fault Lines | 6.0 | 6.4 |
| Glass City | 5.8 | 5.9 |
| Gridiron Classic | 6.2 | 6.4 |
| Pulse | 6.2 | 6.2 |
| Ergonomics and documentation | 6.5 | 6.8 |

**What changed my score**

Up:
- The tools no longer keep a result that is worse. Every sequence, stagger and development I tried was refused, with the numbers, when it added passes.
- The prop split works.
- Nudge repairs closed The Keeper's last 1 to 3%, so it ships clean with no hand edits for the first time.

Held back:
- Developments still cannot stage a real build in a tight move.
- Guard phrases now have a four-bar shape, but every section moves in unison and the phrases ignore hierarchy.
- Only the Fault Lines ending improved as design.

**Verdicts on the changes**

1. **Prop splits: resolved.** In a fresh project with one prop, `set_add {after: 1, arriveAt: {count: 16}}` returns "Added Set 2 inside the move…". The prop stands at x 55, halfway between its two poses, and TP1's facing at the cut reads "front angled to Side 2". `staggered_development {sets: true, borrow: 8}` with a prop also works: "Set 3 now arrives 8 counts earlier".
2. **Never worse: resolved.**
   - `form_place {sequence: true}` on the Keeper Set 12 battery kept only "(close passes 21 → 7)".
   - `move_schedule {pattern: "sequence", members: "all"}` returns "No sequence … clears close passes … nothing changed".
   - A named order that is worse returns "would make the move into Set 2 worse (close passes 8 → 10 (danger 4 → 3)…); nothing changed".
   - The round 5 Set 2 development is now refused: "close passes 4 → 6, danger 0 → 1".
   - Gap: `borrow` checks only strides in the move it shortens (friction 2).
3. **Center-out voicing: resolved.** A line voiced center-out gives "TD3 TD4 SD1–4 CY1 BD1–BD5 CY2 CY3 SD5–8 TD1 TD2", with the bass line whole at the centre. The straddle note misfires (friction 6).
4. **Small-margin repairs: resolved.**
   - Strides: "AS1's dot comes 0.51 yd closer along the travel (2 → 1)", then on a second call "MP7's dot comes 0.26 yd closer (1 → 0)".
   - Near misses: "G2's dot moves 0.6 yd to the right of travel (… 4 danger → … 2 danger)".
   - Limit: one nudge per call.
5. **Surface: resolved.**
   - `move_transform`: "It replaced the dots 30 of them had in Set 4 … use dots_shift."
   - Last-set fit: "the form as asked lands in a set added after this one (14 counts; the music must allow it)". The note that "the show runs 14 counts longer" is in the data only, not the summary text.
   - Stride wording on a curved path: "peak step 4.8 to 5, over the 8 to 5 allowed (0.625 yd per count); Trumpets · sideways inferred from travel".
   - Set 1 voicing: "in the order the sections stand (Set 1 has no move into it)". Counts elsewhere are labelled "as planned".
6. **Phrase tools: partly resolved.**
   - `guard_phrase` now states the equipment, works it, throws and lands over four bars, with named moves ("slices", "flat spins", "flag swings across the body"). A featured section lands on a double rippled from the centre.
   - But all sections toss on the same counts, and framing sections toss over another section's feature.
   - The toss does not grow at the climax unless you pass `style: "impact"`, and a 6-bar move ends on a 2-bar fragment.
   - `borrow` works and is checked. Member-by-member builds still fail (friction 1).
7. **Shows: resolved as stated.** All four gates pass, and the cue counts (317, 123, 101) match.

**The four shows, as a designer**

- **Fault Lines.** The ending is better:
  - the tilted arc in Set 18, the summit V in Set 19 with the battery inside its arms, and the jagged fault in Set 17;
  - the sabres finally leave the back sideline in Sets 15 and 16.

  But Set 20 is the same V turned a few degrees and reads almost identically from the press box. The flag ring still frames most sets, the backfield is never used, and the critique still finds "0 strong contrast(s)". Only 16 of the 317 cue lines touch the winds or battery.
- **Gridiron Classic.** Still the most idiomatic of the four. The drumline's moves are real but small: the critique still finds it within 4 yd of the 50 in 14 of 16 sets. Sets 9 to 13 carry two cues each.
- **Glass City.** The staging is unchanged: small, sparse and centred, with the battery at the 50 in 16 of 18 sets. In Set 8 the guard has only a flag-up.
- **Pulse.** Unchanged and readable.

**What I built**

Six builds, starting from build-r5.mjs. Run on HEAD, that script gives 6 findings and 2 lint warnings: its Set 2 development is now refused, and two Set 12 strides are 1 and 3% over.

- **v1.** In Set 2, the member-by-member grow was refused. By form it develops ("Beam front in at 17, Beam back land at 32"). I removed the hand guard cues so `guard_phrase` writes the guard. Nudges cleaned Set 12.
- **v2.** I tilted the Set 10 bowl 10°. It cascaded: Set 12 went to "29 finding(s), 4 danger". Reverted.
- **v3 to v5.** I tried a finale build into Set 12:
  - the member zipper returned "No room";
  - the sectional builds were refused for 2 close passes;
  - forced, the build collapsed into quarter-count arrivals and broke the Set 11 battery fix. Dropped.
- **v6.** Guard counterpoint with custom phrases. Rifles and sabres lean and kneel under the Set 9 flag feature. The final hit is layered: a rifle quad rippled from the centre, a sabre triple and a flag double.

The final build has 0 dangers, 0 step-size findings, 0 lint warnings and 4 spacing warnings in move 2. It has 251 cues (236 of them guard). The staging is round 5's: the critique still names Set 7 as the biggest picture. The build is reproducible with `KEEPER_OUT=<dir> REPAIR=4 node <script>`.

Files:
- scratchpad/review6/mine/build-r6.mjs
- scratchpad/review6/mine/final/keeper-r6.squid
- scratchpad/review6/mine/final/r6-contact.png
- scratchpad/review6/mine/final/r6-box-12.png
- scratchpad/review6/mine/final/r6-move-12-box-strip.png
- scratchpad/review6/mine/final/r6-move-12-box.gif
- Logs of builds v1 to v6: scratchpad/review6/mine/
- Show press box views: scratchpad/review6/shows/
- Probe scripts: scratchpad/review6/probe/

**Friction (exact calls and messages)**

1. `staggered_development {set: 2, by: "member", style: "grow"}` returns "No room to develop in turn: the slowest groups need nearly the whole move (16.7 of 32 counts)", whatever the order. That is the same message as round 5, and 16.7 of 32 is not "nearly the whole move". It advises `borrow`, but on this move that gives "borrow takes counts from the move into Set 1, and Set 1 has no move into it."
2. `{set: 12, by: "section", order: "outside-in", borrow: 3, force: true}` returns "Euphoniums in at 24.75, Tubas in at 25, Flutes in at 25.25…". That is a ripple a quarter count apart, reported as a development. The shortened Set 11 move then failed lint (close-pass SD6/TD1 at 0.56 yd), and repair found "no local fix helps". Without `force`, the build is refused for "close passes 0 → 2; lint close passes 0 → 0", passes that lint does not flag.
3. Order of operations: `sets: true` returns "…already has 26 visual cue(s) timed in it: develop first and write the cues after". `borrow` is refused the same way. `sets: true` also renumbers every later set.
4. `guard_phrase {set: 2, through: 12}` returns "Left 3 section-set(s) that already had work". One soloist toss and two silk changes kept it from phrasing the Flags in Sets 2, 8 and 9, and Set 9 is the flag feature.
5. Implausible or flat phrase content:
   - Set 12 with `style: "impact"`: "4–8 drop, 4.5–7 jump, 7–8 pick up the rifle" at 174 bpm.
   - The 7/8 gestures start at count 3.5, between the 2+2+3 beats.
   - Gridiron Set 6: "4–6 toss double" (two counts at 152).
   - Without `style`, the final hit gets a toss single.
6. Voicing notes:
   - A Set 1 scatter returns "Bass drums straddle 3 rows (5 on rows of 3)".
   - A 4×5 block returns "straddle 2 rows (5 on rows of 5)" without naming the cause: the 12 drums ahead end mid-row.
   - On a tie, the voiced 4×5 block put the basses in front.
7. Nudges come one per call, with no combined nudge.
8. No downstream view: re-placing Set 10 turned Set 12 to 29 findings, and nothing reported it when the edit was made.
9. Documentation: `guard_phrase`'s description does not mention the four-bar phrases. The `visual_score` text stops at 82 lines (the data holds all 251).

**Strengths**
- The never-worse checks hold everywhere I tried, each with numbers and next steps.
- Repairs now finish the job.
- Voicing is honest, and the bass line stays whole.
- The advised split route works in shows with props.
- Custom guard phrases make layering easy.
- The press box strips caption the cues in each frame ("horns-up (88) · double toss (26)").

**Weaknesses, most important first**
1. Developments cannot build in tight moves: member grow is refused, and forced section builds collapse into ripples.
2. Guard phrases are in unison and blind to hierarchy and climax.
3. The shows remain design-limited: symmetric winds, an unused backfield, few contrasts and thin wind visuals.
4. Redesign is brittle: cues block `sets` and `borrow`, sets renumber, and cascades go unseen.
5. Minor wording misfires.

**Changes that would raise the score most, in order**
1. Make developments real:
   - pick the order that fits the travel (long travellers land last);
   - develop in small groups;
   - refuse gaps under a count, with an alternative;
   - suggest bringing the picture closer by a stated amount;
   - have `borrow` check passes in the move it shortens.
2. Re-time existing cues when `sets` or `borrow` split a move, instead of refusing.
3. Guard hierarchy and counterpoint:
   - the featured section tosses while framing sections hold or do body work;
   - stagger the tosses across sections;
   - scale toss size to the moment;
   - phrase 4+2 for six-bar moves, keep odd-meter gestures on the beat groups, and drop impossible combinations.
4. Report the downstream effect of an edit on the next one or two moves.
5. Restage the shows for contrast:
   - use the backfield;
   - develop the winds asymmetrically;
   - retire the Fault Lines flag ring and make Sets 19 and 20 distinct;
   - let the battery travel in Glass City;
   - add a winds phrase tool.
6. Fix the wording issues in friction 1 and 6.

**What would have to be true for an 8.5**

The shows would need to read at the top of DCI or BOA visual:
- asymmetric development that carries several ideas at once;
- transitions staged as events (builds, peels, zippers);
- a guard with counterpoint and choreography sized to the music;
- a battery that travels as part of the picture;
- body and horn work in every wind phrase.

An agent would need to get there in a few iterations. That needs developments that find a workable order and gap, phrase tools at a designer's level, and edits that report their downstream cost along with a way through.
