> Round 5 review (6.8 / 10) on commit 5183f6d, from [brief-round-5.md](brief-round-5.md). The reviewer's report is reproduced as returned. Paths under `scratchpad/` were the session's working folder; the reviewer's final build of its segment is [the-keeper/build-r5.mjs](the-keeper/build-r5.mjs) and its contact sheet is [images/the-keeper-r5-review.png](images/the-keeper-r5-review.png).

**Round 5 review: Squidware MCP drill tools (HEAD 5183f6d, server 0.5.0)**

**Score: 6.8 / 10** (round 4: 6.4)

| Area | R4 | R5 |
|---|---|---|
| Tool expressiveness | 6.6 | 7.0 |
| Feedback and analysis | 7.8 | 8.2 |
| Fault Lines | 5.7 | 6.0 |
| Glass City | 5.2 | 5.8 |
| Gridiron Classic | 5.7 | 6.2 |
| Pulse | 6.0 | 6.2 |
| Ergonomics and documentation | 6.0 | 6.5 |

**What changed my score**

Three things raised it:
- Refusals now lead somewhere. `feature_stage` and `fit` name the cause and give checked options with their calls. Following them, The Keeper ships clean with the drum feature in place.
- `battery` keeps the bass line together.
- `analysis_run` and `drill_lint` now agree on strides, in the same units.

Four things held it back:
- `sequence` can keep a stagger that its own report shows is worse.
- The "add a set halfway" route the tools recommend fails in any show with a prop.
- The phrase tools produce formulaic output.
- The shows are better but still regional to good in design.

**Verdicts on the seven changes**

1. **Voicing: largely resolved, with bugs.**
   - On a line at the 50, `battery` gives "TD×4 SD×8 BD1–BD5 CY×3". With center-out it gives "CY TD TD SD×4 BD1–BD5 SD×4 TD TD CY CY". Basses stay together in voice order both times.
   - The cost of keeping sections together is stated honestly: "they stand split now, so keeping each section in one run costs crossings here".
   - Bug: `assign: "voiced", order: "center-out"` on the same line gives "CY BD1 BD2 BD3 … BD4 BD5 CY CY", which splits the bass line 15 yd apart.
   - A 4×5 battery block still puts BD1–2 and BD3–5 in different rows.
   - Sequencing works inside repair: Set 8 went from 1 danger to 0 findings.
2. **Refusals: resolved, except the split route.** The `feature_stage` options, the cause and the "closest option that adds nothing" all work. `fit` stops at about 3 yd and `fit: "halfway"` works. But `set_add {after, arriveAt}` and `staggered_development {sets: true}` fail whenever the show has a prop (friction 1).
3. **Phrase tools: partly resolved.** Both tools run and report clearly, but in practice they are shallow (friction 3 and 4).
4. **Shows: resolved as stated.** I re-ran the gates on Glass City and Pulse: 0 dangers and 0 lint warnings. The `show_critique` numbers match the brief.
5. **Checks: resolved.**
   - Stride wording in the Keeper: "TP8: 11.3 yards in 28 counts; step 4.1 to 5, over the 5.5 to 5 allowed (0.303 yd per count on 3-count steps)".
   - The two tools agree: 31 findings in `analysis_run` against 6 section warnings in `drill_lint`.
   - Riding: 12 flags turning 30° a set for 128 counts now get "Flags ride the same shape in the same place … equipment work or not."
   - Guard frame: no false "never featured" on the rifles.
   - One stray engine message remains (friction 8).
6. **Renders: resolved.** A Fault Lines press box GIF (129 frames, 165 performers) took 2.07 s and is 1.04 MB.
7. **Surface: resolved for the cases I tried.** The keep-order, battery and fit notices appear once per connection. Ignored parameters are reported, for example "pattern "late" does not read "hits"; ignored". One gap remains (friction 6).

**The four shows, as a designer**

- **Fault Lines.** The flag plate in front of the impact (Set 8) and the spray (Sets 14 to 18) are real gains, as is the battery climbing the rift (Sets 2 to 4). But the winds are mirrored in nearly every set; the asymmetry is mostly the battery block sitting off the 50. The sabres stay on the back sideline, and the back half of the flag ellipse persists. Sets 18, 19 and 20 are three similar long lines, and the critique finds "0 strong contrast(s)".
- **Glass City.** The off-centre Sets 10 to 12 read well, and the guard is in front more often. The drill is still small and sparse. In Set 16 the battery is barely ahead of the winds.
- **Gridiron Classic.** The strongest for its genre: the pinwheel (Set 4), all flags front for the swing chorus (Set 6), the gate turn (Set 14) and STATE. The battery never leaves the 50.
- **Pulse.** Varied and readable.
- **All four.** The visual scores are dense now (232 lines in Fault Lines), but the guard lines are generated four-count cells, and the winds get about one cue per set.

**What I built**

Starting from build-advised.mjs I ran seven builds (the seventh a two-number tweak), then made two hand nudges. The changes:
- a section-by-section development into Set 2;
- `guard_phrase` over Sets 2 to 12, and wind body cues on five more moves;
- the Set 11 tower pushed 3 yd toward the lighthouse;
- Set 12 widened to a 60 yd two-rank front, with the flags split around the keeper on the rock and the battery recentred.

How it went:
- **v1.** The member-by-member build was refused, and Set 12 "needs about 29 counts".
- **v2 to v5.** My Set 11 offset made with `move_transform` wiped out the tower; that was my misuse, but the tool did not flag it. A sabre feature at the front would have crossed the whole band, and `feature_stage` correctly refused it. Sequencing made Set 12 worse twice.
- **v6** (using `dots_shift` for the offset). 0 dangers, 6 marginal strides.
- **v7.** Two strides 1 to 3% over that repair could not fix. I nudged two dots, which created a 0.95 yd pass, then moved the battery back 0.6 yd.

The final build has 0 dangers, 0 step-size findings and 0 lint warnings. 3 of 12 sets are symmetric (was 4), the guard is featured in 9, and the visual score has 148 lines (was 25). The critique still names Set 7, not the Set 12 climax, as the biggest picture.

Files:
- scratchpad/review5/mine/keeper-r5.squid
- scratchpad/review5/mine/r5-contact.png
- scratchpad/review5/mine/r5-box-11.png
- scratchpad/review5/mine/r5-box-12.png
- scratchpad/review5/mine/r5-move-12-box-strip.png (rendered before the last nudges)
- scratchpad/review5/mine/r5-move-11-box.gif
- Build scripts and logs (v1 to v7) are in scratchpad/review5/mine
- Show box views are in scratchpad/review5/shows
- Probe scripts are in scratchpad/review5/probe

**Friction (exact calls and messages)**

1. `set_add {after: 1, arriveAt: {count: 16}}` on a fresh project with one `props_add` returns "Split the move into Set 2 at count 16 was not applied: sets[1].staging must be an object." It fails the same way on every Keeper move. `staggered_development {sets: true}` gives the same error, and both work without a prop.
2. `form_place {sequence: true}` (Set 12 battery) kept "(close passes 79 → 89)". `move_schedule {pattern: "sequence", members: "all"}` kept "(close passes 117 → 120, 41 danger)".
3. `staggered_development {by: "member", style: "grow"}` on a 32-count move returned "No room to develop in turn: the slowest groups need nearly the whole move (16.7 of 32 counts)". By section, the arrivals came one count apart at the very end, the result was "Close passes 4 … → 6 developed (1 danger)", and it was kept.
4. `guard_phrase` writes four-count cells, for example Flags in Set 3: "drop, contract, spin, toss single …, flag-up". The drops have no pickup.
5. `repair_suggest {set: 12}`:
   - for strides 1 to 3% over: "0 validated suggestion(s) … no local fix helps."
   - for AS1/SD2 at 0.95 yd: also no fix, plus advice to re-place both forms with `voiced` and `sequence`.
6. `move_transform {set: 11, op: "translate"}` after `form_place` in the same set replied only "translate of 128 performer(s) into Set 11 “Storm”." It had silently replaced the placed forms.
7. On the last set, `fitOptions` still offer "lengthen the move" and a halfway picture that "lands in the next set".
8. A stride finding in a fresh project: "peak stride bounded 1.031–1.032 yd/count. Limit 0.714286 yd/count … sideways declared", while its rule field said "inferred from travel".
9. A Set 1 placement reports a voicing "in the move" ("19 close pass(es) (6 danger)") although no move leads into Set 1. One result also gave "86 close call(s)" next to "76 close pass(es)".

**Strengths**
- Refusals and options are now excellent.
- The voicing reports are honest and quantified.
- Repairs are fast and now include sequencing.
- The stride model is consistent across tools, and riding is flagged.
- Renders are fast and legible.
- The critique is candid and specific.

**Weaknesses, most important first**
1. The advised split route breaks in shows with props.
2. `sequence` and staggered development can keep results their own reports show are worse.
3. The phrase tools are mechanical: guard work is not phrased to the music, and developments collapse into ripples.
4. The shows remain wind-symmetric, with parked sabres and flat endings.
5. Small margins (1 to 5%, 0.95 yd) get no local fix.
6. `voiced` with center-out splits the bass line.

**Changes that would raise the score most, in order**
1. Fix the prop "staging" bug.
2. Never keep a sequence or development that adds close passes or dangers.
3. Keep bass drums whole under `voiced` center-out.
4. Make the phrase tools musical:
   - guard phrases built to the musical phrase, the hits and the picture;
   - developments that can borrow counts from the previous move, so a build can happen member by member.
5. Restage the shows so the winds are asymmetric (not just the battery), the sabres and flags are released from their parking spots, the climax is the biggest and most forward picture, and the final sets differ from one another.
6. Give small margins a local fix, for example by moving the partner who has slack, or nudging a destination by under 0.5 yd.
7. Warn when `move_transform` overwrites dots placed earlier in the same set, and make `fitOptions` aware of the last set.

**What would have to be true for an 8.5**

The test shows would need to place near the top on visual with DCI or BOA judges:
- asymmetric development carrying several ideas at once;
- transitions that read as visual events;
- the guard as a primary voice with real choreography;
- a battery that is integrated and travels;
- body and equipment work fitted to every phrase.

An agent would need to reach that in a few iterations. That requires tools that never make things worse, advised routes that work in every show, repairs that close the last few percent, and phrase tools that write at a designer's level.
