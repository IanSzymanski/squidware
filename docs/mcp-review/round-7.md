> Round 7 review (7.4 / 10) on commit fac38e6, from [brief-round-7.md](brief-round-7.md). The reviewer's report is reproduced as returned. Paths under `scratchpad/` were the session's working folder; the reviewer's final build of its segment is [the-keeper/build-r7.mjs](the-keeper/build-r7.mjs) followed by [the-keeper/finish-r7.mjs](the-keeper/finish-r7.mjs) (its three finishing scripts, `probe/p10.mjs` to `p12.mjs`, chained with their paths pointed at `KEEPER_OUT`), and its contact sheet is [images/the-keeper-r7-review.png](images/the-keeper-r7-review.png).

**Round 7 review: Squidware MCP drill tools (HEAD 0a35fa9, server 0.5.0)**

**Score: 7.4 / 10** (round 6: 7.1, round 5: 6.8)

| Area | R6 | R7 |
|---|---|---|
| Tool expressiveness | 7.2 | 7.5 |
| Feedback and analysis | 8.5 | 8.6 |
| Fault Lines | 6.4 | 6.8 |
| Glass City | 5.9 | 6.2 |
| Gridiron Classic | 6.4 | 6.6 |
| Pulse | 6.2 | 6.2 |
| Ergonomics and documentation | 6.8 | 7.0 |

**What changed my score**

Up:
- Two calls (`wind_phrase`, then `guard_phrase`) now write a layered cue sheet for a whole segment: 332 cues for mine, in parts, with tosses in canon.
- Edits report what they cost the next move.
- Nudges combine into one suggestion.
- The shows have more contrast, and the battery moves more.

Held back:
- In tight moves, builds still fail the never-worse check unless forced.
- The phrase content is formulaic and sometimes impossible.
- The shows are still mostly symmetric and use stock pictures.
- My segment ships with one close pass the repairs cannot clear.

**Verdicts on the changes**

1. **Developments: partly resolved.**
   - What works: a gap under a beat is refused and the ways through are listed (size, by form, borrow, a nearer picture in yards, ripple). `borrow` is now linted in the move it shortens ("Snares marching backward take up to 9.9 to 5"). Close passes inside the interval are reported but not refused ("pairs passing inside their interval 2 → 5").
   - What doesn't: every member build in The Keeper is refused for crossings. Set 2 gives "dangers 0 → 2; lint close passes 0 → 7", and Set 12 gives "dangers 0 → 8".
   - The ways through are not checked before they are offered (friction 2).
2. **Cues keep their counts: resolved.**
   - `sets: true` kept all 332 cues and listed the 6 it moved.
   - Caveat: cues that straddle a new boundary move whole, by up to 3 counts, so a toss no longer catches on its hit.
3. **`guard_phrase` in parts: mostly resolved.**
   - Parts are labelled lead, support and answer, and tosses run in canon (sabres bar 1, rifles bar 2, flags bar 3).
   - In 7/8, cues start on the 2+2+3 beat groups (counts 0, 4, 7, 14, 18).
   - A six-bar move is phrased 4+2, and work already written is phrased around ("Phrased around work already written in 1 section-set(s)").
   - Gridiron Set 6 now throws a triple over 6 counts.
   - Faults are friction 5 to 7.
4. **`wind_phrase`: resolved as described.**
   - Melody, accompaniment and tacet parts work. The climax gets the 45° lift rippled from the centre, and body moves stay off the guard's doubles ("Kept 29 body move(s) ... off the counts the guard’s doubles ... are in the air").
   - I did not exercise the backward-facing note.
5. **Downstream: resolved.**
   - `dots_shift {set: 11, members: battery, side1: 4}` returns "Downstream: The move out of Set 11 (into Set 12) got worse: lint close passes 0 → 8, dangers 0 → 7 ... Fix it there: repair_suggest {set: 12}, ...", with the numbers in `data.downstream`.
   - Combined nudges: "AS1's dot comes 0.51 yd closer ...; MP7's dot comes 0.26 yd closer (2 finding(s) → 0)".
   - Tilting the finished Set 10 by 10° reports nothing, correctly: Set 11 is fixed. Round 6's cascade came from re-deriving Sets 11 and 12, which no edit-time report can see.
6. **Wording: resolved.**
   - The straddle note names its cause ("the 12 snares and tenors ahead of them end mid-row").
   - Set 1 no longer gets a false straddle note.
   - The basses stand behind the snares.
   - `visual_score` gives the full show in 14 lines and Set 12 alone in 35.
7. **Shows: resolved as stated.**
   - All four gates pass.
   - Fault Lines has 1 strong contrast, 406 cues, and its battery within 4 yd of the 50 in 13 of 20 sets.
   - Glass City has 3 strong contrasts and 223 cues.
   - Gridiron has 271 cues and never uses the backfield.

**The shows, as a designer**

- **Fault Lines.** The restage helps:
  - the flag ring tears in Set 2;
  - the plates sink behind the back hash in Set 4 and read well from the box;
  - the rubble in Set 13 has real texture.

  But Set 5 "Collide" still leaves a gap at the 50, Sets 14 to 16 are four stock circles, Set 20's twin peaks read as a broad W, and almost every picture mirrors.
- **Glass City.** The battery's moves are real, but the band stays tiny and centred. Set 6 reads as two symmetric blocks from the box.
- **Gridiron.** Still the most idiomatic: the Set 12 stair-step with the drumline behind the Side 1 arm is a good college-band picture. Sets 5 to 11 remain a symmetric block band, and the wind cues are 38 sweeps, 17 leans, 17 horns-up and 2 lunges.
- **Pulse.** Unchanged.

**What I built (The Keeper)**

v0 is round 6's script run on HEAD: still clean (0/0/0).

- **v1.** A new ending: lamp, hurricane spiral, then landfall. It gave 2 strong contrasts and put the biggest picture on the climax, but had 121 dangers. `fitOptions` said the storm needs 44 counts and the landfall 47. Dropped.
- **v2.** Round 6's Sets 10 and 11 with a wider, more forward company front (62 yd, front hash). A battery arc crossing the winds caused 7 dangers.
- **v3.** I moved the Set 11 battery 1.5 yd so the storm could lend counts. `{by: "form", order: "outside-in", borrow: 3}` was then accepted ("Landfall front in at 25, Landfall back land at 27").
- **v4.** A deeper Set 9 reflector gave a strong contrast ("into Set 9 opens ×2.2"). A forced section build (10 sections a count apart) left 2 lint warnings the repairs could not clear.
- **v5 and v6.** Battery variants, plus `sets: true` on Set 2. v6 was worse.
- **Final.** The v5 setup, a search over battery shifts, two repairs, and both ranks re-voiced with `sequence: true`. "Euphoniums, Trombones, Mellophones, Trumpets ... 1 close pass(es) ...; the next best of 24 voicings: 82 close pass(es) (44 danger)".

The final build has 0 dangers, 0 step-size findings and 1 lint close pass (one pair). The cue sheet has 332 cues, phrased in parts, with the keeper's solo kept. The biggest picture falls on the climax. The voicing optimises for traffic, so the trumpets end at the Side 2 end, not the centre.

Files (all under `scratchpad/review7/`):
- `build-r7.mjs`. Run it as `KEEPER_OUT=<dir> REPAIR=4 BAT12X=5 BAT12B=2 node build-r7.mjs`, then `probe/p10.mjs`, `probe/p11.mjs` and `probe/p12.mjs`.
- `final/keeper-r7-best.squid`
- `final/best-contact.png`
- `final/best-box-12-zoom.png`
- `final/best-move-12-strip.png`
- `final/best-move-12.gif`
- Logs: `v1/run.log` to `v6/run.log`
- Show views: `shows/`

**Friction (exact calls and messages)**

1. **Member builds.** `staggered_development {set: 2, by: "member", style: "grow", order: "side2-to-side1"}` returns "Developing 88 group(s) in turn ... (dangers 0 → 2; lint close passes 0 → 7)". `order: "clear"` gives "0 → 9"; by section gives "dangers 0 → 1" or "0 → 5". Only by form passes.
2. **Ways through that fail.** On the round 6 Set 12, `{by: "section"}` offers: `by: "form"` (4 larger groups); `borrow: 2` (if the storm can march in 22); and "the slowest (Alto saxes 23.8 ...)" next to "the slowest trips, Trombones 11.6 yd". Following them:
   - `by: "form"` returns "No room to develop 4 forms in turn".
   - `borrow: 2` returns "Cymbals marching backward take up to 9.5 to 5".
   - `size: 5` returns "lint close passes 0 → 1".
3. **Borrow consequences go unsaid.** After an accepted `borrow: 3`, `drill_lint` reports "Set 11 arrives on beat 2 of m54". The development itself said only "arrives 3 counts earlier".
4. **Cues and new sets.** Splitting moves cues:
   - "toss double (G1-G16) → ... at 15–21 (3 count(s) earlier)";
   - "horn-swing (TP1-TP16, MP1-MP10) → ... at 0–15 (clipped to the move)".

   The intermediate set written by `sets: true` fails lint: "cramped set 2: TB3/TB5, TB7/TB8".
5. **Kneels while travelling.** `guard_phrase` writes held moves during travel. In Set 8 the sabres kneel at 15–24 while SB1 walks from x 63.7 to 60.3. The Set 12 flags kneel at 12–14 while G2 moves. `wind_phrase` checks for this; `guard_phrase` does not.
6. **Climax layering.** On the last set, Flags "18–24 toss double ripple", Rifles "20–24 toss double" and Sabres "20–24 toss double". The description promises the others "a size smaller".
7. **Soloist.** G1's single in Set 9 lands on the same counts as "G2-G16 toss single ripple 0.07 center-out". The soloist role is not featured.
8. **Repairs stall.**
   - Set 12 offers "6 validated suggestion(s) ... (4 → 2)", but none clears the lint warning.
   - Then "no local fix helps ... place both in one form_place call with assign: "voiced" and sequence: true".
   - After doing exactly that, the same advice comes back for "Battery × Landfall back (1)".
9. **Small things.**
   - `move_transform {translate, side1: 0, back: 0}` returns "op translate needs forward, back, side1 or side2".
   - Translate distances are in steps, and the call does not say so.
   - `sets: true` renumbering broke my offsets: `project_summary` gave no easy set count.
   - Builds take 1 to 4.5 minutes; one `repair_suggest` takes 11 s.

**Strengths**
- The phrase tools give a complete, layered, music-aware visual program fast.
- The never-worse checks hold everywhere, with numbers.
- Downstream reports and combined nudges work.
- Voicing makes a sectional company front possible and states the cost of the alternative.
- `fitOptions` and the critique point an agent in the right direction (contrast, the biggest picture, the battery).

**Weaknesses, most important first**
1. Transitions as events are still mostly out of reach in tight moves. Only two-group form developments pass, and the advice is not pre-validated.
2. Phrase content is formulaic (a horns-up into nearly every arrival, sweeps by rote) and sometimes impossible (kneels while moving). The hierarchy ignores soloists.
3. The shows remain symmetric and centred, with stock vocabulary.
4. Repairs stall on the last close pass, and the structural advice loops.
5. Ergonomics: renumbering, unstated units, run times.

**Changes that would raise the score most, in order**
1. Developments that re-assign dots to match the arrival order, so member and section builds stop crossing. Validate each way through before offering it, and name the largest borrow that passes, with its downbeat cost.
2. Phrase realism:
   - check holds in `guard_phrase`;
   - feature soloists;
   - honour the size-smaller layering;
   - derive hits from the music, not from set arrivals;
   - widen the wind vocabulary (horn pops, counterpoint between sections, body choreography).
3. A repair mode that clears a named lint warning (staggers, bows and re-voices combined) and knows when its structural advice has already been followed.
4. Voicing options that weigh musical balance (melody to the centre), with the traffic cost shown.
5. Restage the shows for asymmetry, the backfield and a battery that travels.
6. Return an old-to-new set map from `sets: true`, and state units in every result.

**What would have to be true for an 8.5**

The shows would need to read like top DCI or BOA visual programs:
- asymmetric, layered pictures;
- builds, peels and zippers that land;
- a guard and winds choreographed to specific musical events, not formulas;
- a battery that travels as part of the picture.

An agent should get there in a few iterations. That needs developments that solve assignment and timing together, phrase tools that check physical feasibility and musical hierarchy, and repairs that converge to zero warnings.
