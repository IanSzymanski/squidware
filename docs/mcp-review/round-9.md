> Round 9 review (7.8 / 10) on commit 68a8731, from [brief-round-9.md](brief-round-9.md). The reviewer's report is reproduced as returned. Paths under `scratchpad/` were the session's working folder; the reviewer's final build of its segment is [the-keeper/build-r9.mjs](the-keeper/build-r9.mjs) followed by [the-keeper/finish-r9.mjs](the-keeper/finish-r9.mjs) (kept next to the repository's `lib.mjs`, so they run from there unchanged), and its contact sheet is [images/the-keeper-r9-review.png](images/the-keeper-r9-review.png).

**Round 9 review: Squidware MCP drill tools (68a8731, server 0.6.0)**

**Score: 7.8 / 10**

| Area | Score |
|---|---|
| Tool expressiveness | 7.9 |
| Feedback and analysis | 8.8 |
| Fault Lines | 6.8 |
| Glass City | 6.3 |
| Gridiron Classic | 6.7 |
| Pulse | 6.3 |
| Ergonomics and documentation | 7.4 |

**What decided the score**

I scored what I saw, as the owner asked. Round 8 gave 7.7.

What raised it: The Keeper now ends at 0 dangers, 0 step-size findings and 0 lint warnings with no hand fixes. The phrase tools put the hits on the builds' landings, and the Set 12 build lands in pairs you can read from the box.

What held it down:
- The pictures are still stock and mostly symmetric.
- Two shows don't contain the landing hits the brief describes.
- When I restaged boldly, the repair tools could not clear the lint the restaging caused.

**Verdicts on the changes**

1. **Hits on landings: resolved in the tools, not in the shows.**
   - The Keeper with `HITS=0`: `wind_phrase` reports "Set 2: 17 landings from 15 to 31". It pops each group a count before its landing ("14–15 horns-up 20° · TU7-TU8"). Groups that land late hold to the arrival, and early ones lift again at 24–32.
   - At the Set 12 climax the pairs stack at 45°: Euphoniums and Tubas 15–24, Trumpets 17–24, Trombones and Clarinets 21–24.
   - `guard_phrase`: with all the flags 8 counts early into Set 12, `data.landings` is `[{unit: "Flags", at: 16, how: "accent"}]` and the flag-up lands on 16. With only G9-G16 early, there is no hit.
   - Glass City as shipped keeps its hand-written lifts. Set 2 has "12–16 horns-up 20° ripple 0.1 center-out" for all the brass and Set 17 "12–16 horns-up 30°". Set 10's woodwinds have only "8–30 lean ripple 0.5". `wind_phrase` skipped those units ("every unit already has most of its work"), yet `report.md` says "Set 10: 21 landings from 11 to 31".
   - Fault Lines Set 18 is the same: one "12–16 horns-up 30°" for all the brass, so the Trombones and Baritones land at 10 with no hit.
   - With `replace: true` the tool writes the per-landing lifts correctly (TS1 at 10–11 through AS6 at 30–32).
2. **Builds that read at tempo: resolved.**
   - Set 12 with no gap returns gap 1 and "0.34 s apart: from the box the sections landing read as one ripple. Half a second or more apart (each checked): size: 2".
   - With `borrow: 3`: "gap 1, the widest that passes: at 2, the widest the strides allow, dangers 0 → 9".
   - The leave summary names count and order: "88 members leave 6 at a time in 15 departures 1 count(s) apart, from count 0 to 14, center out".
   - The Set 2 member grow (`order: "side2-to-side1"`) is refused in 10.6 s and lists `order: "clear"`, `by: "section"` and `size: 5`. Called as listed, each returned exactly its listed numbers (lint close passes 0 → 0).
3. **Lint repair: mostly resolved.**
   - On the build with `FIX4=0 FIX12=0 HITS=0 BAT12B=2`, `repair_suggest {lint}` alone cleared all three warnings in three applies:
     - guard spacing into Set 4: "G7 arrives 1 count early" (6.2 s);
     - guard spacing into Set 12: "G12 bows 0.75 yd to the left of travel" (13.6 s);
     - phasing at Set 12: "The battery moves 1 step forward as a block (10.6 → 10 yd)" (3.3 s), with the refused shifts listed.
   - `data.room` names the best found: "best 4.45 yd: G7 arrives 8 counts early".
   - Faults: friction 1 and 3.
4. **Ways through as data: resolved.** `error.details` carries `waysThrough` (args, omit, result) and `refused`. My build follows them without a regex.
5. **Stride limits: resolved.** Tested at 176:
   - forward 4.5 to 5 gives an info `stride-sound` note;
   - backward 5.5 to 5 warns ("allows steps up to 6 to 5");
   - the guard at 2.8 to 5 warns (3 to 5 allowed).

   Forward 4 to 5 stays legal. That matches the repository's memory note on stride limits.
6. **Units: resolved.** The schema says "Steps (8 to 5) for a bare number, or yards with unit: "yards"", and the result reads "Shifted 7 performer(s) 2 steps."
7. **Shows: partly resolved.** The gates pass. Fault Lines Set 5 is as described: "Plates 1, Plates 2 leave 7 count(s) apart ... and land together". The hit claims for Glass City and Fault Lines Set 18 fail, as above.

Of round 8's friction list, items 1, 2, 3, 5, 7 and 8 are resolved and item 4 is mostly resolved. Item 6 (soloist role windows) and item 9 (run times) remain.

**The shows as a designer**

- **Fault Lines.** The Set 5 departures, 7 counts apart, read from the box as one plate starting and the other answering: a real event. In Set 18 the pairs land about 1 s apart and read as three arrivals, but every horn comes up at 12, so the music does not mark them. Sets 14 to 16 are still four circles, and the show mirrors throughout.
- **Glass City.** Set 10's woodwind wave is the best build in the four shows, but it is phrased with a lean ripple, not per-landing lifts. Sets 6 to 8 are symmetric blocks and lines.
- **Gridiron Classic.** A correct show-band idiom, but stock: the block band through Sets 5 to 11, no backfield, little battery travel.
- **Pulse.** Sets 4 to 8 use the floor asymmetrically and well. The ending is symmetric, and in the box view the pit still hides the front of the drill.

**What I built (The Keeper)**

- **v0.** The build with the four flags above: 3 warnings, as the brief says. Cleared by lint repair alone, as described in verdict 3.
- **v1** (`build-r9.mjs`). The hand fixes are off by default:
  - a loop runs `repair_suggest {lint}` for every rule;
  - ways through are read from `error.details`;
  - Set 12 builds with `size: 2` (pairs 2 counts apart, about 0.7 s).

  Result: 0/0/0, 422 cues, a 175 s build.
- **v2** (`ENDING=lamp`: a block lamp, then an off-centre spiral storm). This had the best pictures and broke up the three arches of Sets 9 to 11, but it ended with 11 warnings. The repair loop stalled on 12 close passes into Set 10 (MP7/SD8 0.12 yd) and on step sizes at 60 bpm.
- **v3 and v4** (the Set 10 arch turned 10° each way). v3's Set 11 peel was refused ("None of the usual ways through passes here"). v3 ended with 2 warnings: a close pass that "widens to 0.89 yd at best, short of 1", and a static guard-spacing warning. v4 ended with 5.
- **v5 (final).** v1 with the landfall front tilted, its Side 1 end 6 yd nearer the audience. Result: 0/0/0, 422 cues, mirror-symmetric sets down from 3 to 2, a 106 s build. From the box the front now recedes toward the lighthouse, and the pairs close from the ends with their horns coming up as they land.

Everything is in /tmp/claude-0/-home-user-squidware/0d4bae08-15ae-567a-afda-2a53e202187e/scratchpad/review9/final/:
- scripts: build-r9.mjs, finish-r9.mjs, lib.mjs (run both with the same `KEEPER_OUT`);
- the drill: keeper-r9-best.squid;
- renders: r9-contact.png, r9-box-12.png, r9-mid12-c21.png, r9-move-12.gif, r9-move-2.gif, r9-move-4.gif.

Logs for each run are in review9/broken, v1, v2, v3, v4 and v5.

**Friction (exact calls and messages)**

1. **The step-size repair judges every member against 4 to 5.** In a test show at 176, TP1 marches 13.8 yd backward in 16 counts.
   - `drill_lint` says "...take up to 5.8 to 5 ... this profile allows steps up to 6 to 5".
   - `repair_suggest {set: 3, lint: "step-size"}` says "No change tried here fixes ... (TP1 5.8 to 5, limit 4)", and `data.room` has `need: 4`.
   - A 0.5 yd pull would fix it. Guard G1 at 2.8 to 5 is also judged against "limit 4" (the guard is allowed 3 to 5).
2. **Phrase summaries claim hits that were never written** (Glass City and Fault Lines, above).
3. **Static lint rules have no repair.** `repair_suggest {set: 11, lint: "guard-spacing"}` and `{lint: "cramped"}` return "lint must be one of "close-pass", "guard-spacing-move", "step-size", "phasing"".
4. **A pop has no written return.** TU7-TU8 get "14–15 horns-up", then "24–32 horns-up", with no horns-down between.
5. **Half a section landing early gets no hit** (G9-G16, above).
6. **An internal error message leaks out.** `set_update {set: 12, counts: 16}` with imported music returns "tempoMap region 6 end count must be a whole number from 1 to 272".
7. **Suggestion ids repeat across calls.** "R11.1" was the G12 bow and then the battery shift.
8. **The first-listed way through is hardly a grow.** `order: "clear"` is listed first for the Set 2 grow. Called, it says "29 of them land after their turn, at most 17 count(s) late", and the listing does not say so.
9. **`stride-sound` is noisy.** It writes one note per section, 9 for a single move.
10. **Run times.** A refusal takes 10.6 s, a lint repair 3 to 16 s, a Keeper build 106 to 394 s.

**Strengths**

- An agent can take a segment to a clean gate with the tools alone.
- Builds land as events, and the climax hits stack on the landings.
- Refusals and repairs are checked, numeric and candid, including what was refused and the most room found.
- The stride rules match how bands march.

**Weaknesses, most important first**

1. The pictures are stock and mostly symmetric. The tools don't help restage: every bold change I tried left lint the repairs could not clear.
2. The test shows do not demonstrate the new hits, and hand-written cues block the default hits without saying so.
3. The step-size repair uses the wrong limit, and the static rules have no repair.
4. Roles apply to the whole show, soloists get no phrase of their own, and phrase content is formulaic (pops have no return).
5. Run times.

**Changes that would raise the score most, in order**

1. **Restaging support.** When a new picture adds many close passes, propose whole-picture fixes (re-voicing, sequencing, an intermediate set), checked like the builds. Add repairs for static guard spacing and cramped.
2. **Honest, complete phrases.** Report the landings a phrase skipped and why, offer to replace hand lifts that contradict a build, write a pop's return, and give a sub-section's landing its own hit.
3. **Fix the step-size repair** to use the limit of the rule that applied.
4. **Roles with set windows, and a soloist's own phrase.**
5. **Restage the test shows** for asymmetry, the backfield and a battery that travels, using the default hits.
6. **Speed.**

**What would have to be true for an 8.5**

- The shows would read like top DCI and BOA programs:
  - asymmetric, layered pictures;
  - builds and peels that land on musical hits;
  - guard and winds choreographed to the score, with featured soloists;
  - a battery that travels within the picture.
- An agent would reach that in a few iterations, including bold restagings. That needs repairs that clean up a new picture's traffic, not just a few pairs.

**Possible memory note:** the coordinator relayed the owner's instruction to score on merit, with earlier rounds as a reference rather than an anchor. The stride-limit fact above came from the existing memory note.
