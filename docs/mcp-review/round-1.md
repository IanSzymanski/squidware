> Round 1 review (5.0 / 10), on the first complete version of the MCP tools and test shows. The reviewer's report is reproduced as returned. Paths under `scratchpad/` were the reviewer's working files and are not in the repository.

# Squidware MCP review, round 1

## Overall score: 5.0 / 10

The engine underneath is solid. Coordinates are written in drill language ("S1 2 outside 40, 6 in front of BH"), the shape library and transitions are broad, every edit reports step sizes and close calls straight away, analysis comes back as data, renders are deterministic (including mid-move pictures) and lint has editable profiles. A careful agent can use it to reach clean, performable drill. But the four test shows sit around 3.5–4.5 on a scale where 8.5 means Blue Devils or Bluecoats:
- the pictures are generic geometry;
- sections are interleaved wherever min-travel happened to put them;
- guard sections stand still for most of each show;
- the battery is often 20–25 yd behind the brass at fast tempos;
- dozens of flagged problems ship unfixed, including danger-level collisions and step sizes no high school or high-step band can march.

Two things cap the score. The tool has no notion of the visual production (facings, horn angles, body, equipment, props), and it cannot express section-aware staging without hand-computed geometry. On top of that, the repair loop and the lint let weak drill through.

## Sub-scores
- **Tool expressiveness: 6.0.** The form, transition, timing and selector vocabulary is broad. It lacks section control per rank, symmetric section order on whole shapes, pivots defined relative to a form, an outside-in ripple, and transforms that combine (rotate plus translate) or keep intervals. There is no visual layer: facing, horn angle, equipment, choreography cues, props.
- **Feedback and analysis: 6.5.** Immediate per-move feedback, data-rich findings, `analysis_explain` position tracks, validated repairs, and lint with rationales and documented exceptions. Against that:
  - repairs that make things worse are still labelled "best";
  - repairs are local tweaks and can't fix crossings that run through a whole move;
  - lint has false positives and misses the biggest design flaws;
  - the analysis stride rule and the lint thresholds are two separate sources of truth.
- **Output drill quality:**
  - **Fault Lines (DCI 165): 4.5.** A coherent tectonic concept with some strong sets: Set 2 battery filling the rift, Set 8 two-rank impact arc with the battery right behind, Set 11 islands with the soprano soloist forward, Set 19 collision wedge. Where it fails:
    - rifles stand at the front corners from Set 2 to Set 22 (about 380 counts);
    - trombones are scattered across 50 yd in the Set 8 impact and Set 21 front, with all sections interleaved;
    - in Sets 16–18 the battery is about 25 yd behind the front of the brass at 6/8;
    - the "Slip" (Sets 17–18) is 24 counts of a line sliding 5 yd along itself, which reads as static;
    - 50 analysis findings and 23 step-size lint notes are left in.
  - **Glass City (HS 72): 3.5.** Readable towers, panes and spire, and the flute/clarinet ballad feature is correctly brought forward. Where it fails:
    - two danger collisions remain in the move into Set 9 (FL1/AS3 and FL4/AS4 at 0.094 yd) even after its repair pass;
    - steps are beyond high school ability: sousaphones 6.5-to-5 backward at 176 (Set 16), trombones 4.5-to-5 sideways at 192 (Set 19), guard 3.9-to-5 at 192;
    - the guard is one line at the front for Sets 1–5;
    - Sets 11–13 are the same arc for 48 counts;
    - the closing "guard towers" are pairs of dots, and the company front interleaves flutes with sousaphones.
  - **Pulse (indoor percussion 32): 4.5.** The cleanest show (one finding), with idiomatic follow-the-leader on a wave in 7/8 and an orbit in 6/8. But it is generic geometry with no theatrical layer, which is what WGI scores. Snares at 3.7-to-5 forward at 113 steps/min (Set 7) are flagged and left. Basses are parked in a back corner for Sets 6–8, and the pit is 13 identical evenly spaced dots.
  - **Gridiron Classic (college 220): 3.5.** The traditional vocabulary is right: block band, split, pinwheel, company fronts, concert arc, rings. But:
    - 54 findings and 60 lint warnings are left with no repair pass, including woodwinds at 4.3–5-to-5 at 160 into the final front, which can't be done in high step;
    - the guard is parked in edge lines all show;
    - the drums are more than 20 yd behind the winds in Set 13;
    - sections are interleaved in the fronts;
    - there are no script, letter or logo forms, which define the style.
- **Ergonomics and documentation: 6.5.** `docs/mcp.md` and the guide are clear, and selector and drill-text errors are excellent. Two documentation examples don't match their schemas, some argument mistakes are silently ignored, and a few report fields are confusing (details in the friction list).

## What I built hands-on
**Scenario:** "Undertow". A custom 100-member Open Class corps: 50 brass, 16 battery, a fixed 10-member pit, 16 flags and 8 rifles. Music: ballad in 4/4 at 66 with a mellophone solo, B section, a 4-bar build accelerating 66 to 76, a 2-bar impact with a 3 s fermata, then a surge and hit at 152. 128 counts, 9 sets, all written through the MCP server:

| Set | Name | Picture |
| --- | --- | --- |
| 1 | Currents | M1 solo front centre; brass in two mirrored curves on routes, in section runs |
| 2 | Flow | Follow-the-leader along both curves |
| 3 | Chorale | Two-rank arc open to the audience, high brass in front and low brass behind, symmetric; flags extend the arc's arms |
| 4 | Inhale | The arc inverts and contracts (declared backward) |
| 5 | Compress | High-brass block in front of a low-brass block, battery behind |
| 6 | Impact | Two-rank arc bowing toward the audience from 30 to 30 at the front hash: mellophones centre front, tubas centre back, battery directly behind, flags in a V frame, rifles at the corners |
| 7 | Release | Push 4 steps, arrive early, hold the fermata |
| 8 | Rip | At 152, the halves gate-turn into a chevron aimed at the audience |
| 9 | Break | The chevron surges forward and expands |

**How it went:** six full build iterations plus two probe scripts.

| Build | Findings | Danger | Lint |
| --- | --- | --- | --- |
| 2 (first full pass) | 292 | 81 | 20 warnings |
| 3 | 172 | 54 | |
| 4 | 108, then 90 after repairs | 50, then 26 | |
| 5 | 86, then 76 after repairs | 18, then 13 | |
| 6 (final) | 52 before repairs, 38 after | 0 | 1 warning, 8 documented exceptions |

Most of the gain came from redesign the feedback pointed me to, not from automatic repair:
- keeping high brass in front and low brass behind through Sets 3 to 6;
- pivoting the gate turn on the back-rank ends;
- giving the guard positions they could actually reach.

Repairs added detours in Set 3 (25 to 17), the "wave" stagger in Set 5 (23 to 19) and a fix in Set 6 (4 to 2). The 38 that remain are warnings, mostly flag runs measured against the brass stride rule. The result is clean and performable, but not elite: Set 9 is just a scaled Set 8, the rifles barely move, and there are no facings, body or equipment because the tool can't express them.

**Files:**
- Final contact sheet: scratchpad/review1/u6-contact.png
- Sets: scratchpad/review1/u6-set3.png, scratchpad/review1/u6-set5.png, scratchpad/review1/u6-set6.png, scratchpad/review1/u6-set8.png, scratchpad/review1/u6-set9.png
- Moves: scratchpad/review1/u6-move5.png (strip), scratchpad/review1/u6-move6.gif, and mid-move at count 72: scratchpad/review1/u6-count72.png
- First pass, for comparison: scratchpad/review1/u2-contact.png
- Project and data: scratchpad/review1/u6.squid, scratchpad/review1/u6-analysis.json, scratchpad/review1/u6-lint.json
- Final script: scratchpad/review1/build6.mjs; probes: scratchpad/review1/probe2.mjs

### Friction points (exact calls and errors)
1. **Unbalanced halves in Set 1.** `brass@side1` in Set 1 reads the arbitrary staging block, so the halves came out 25/24 with mixed sections. `form_place` with a route shape then failed: "placements[1].shape: 25 members at 2.5 steps need 37.5 yd from 1.25 yd; Current 1 is 38.33 yd long." The message was precise; I worked around it with explicit groups.
2. **`groups_set` example is wrong.** Its description's own example form, `{groups: {"Half 1": "S1-S8, …"}}`, fails with "groups must be array, got object". It needs `[{name, members}]`.
3. **`set_add` silently drops one argument.**
   - `arriveAt: {mark: 'Ballad', measure: 5}` returned "That arrival (count 0) is not after Set 1's arrival": the mark silently won over the measure.
   - `counts: 8` together with `arriveAt: {measure: 32}` silently used arriveAt (4 counts) with no warning.
4. **`section-layers` ignores ranks.** On a 2-rank arc it bands by y, not by rank, so sopranos landed at the ends of both ranks. To get high brass in front and low brass behind, with symmetric sections, I had to hand-compute mirrored half-arcs (for example `center {50,87}, radius 60, startAngle 245.4, endAngle 269, mirror: true` plus `section-columns`) as separate placements per rank. My first attempt, three separate rank arcs, converged to 0.5 yd (M2/S1).
5. **Scaling squeezes ranks.** `move_transform op:'spiral', factor:0.6` on a 2-rank arc cut the rank interval to 1.2 steps, giving lint "cramped". There is no option to preserve intervals when scaling.
6. **No outside-in ripple.** `move_schedule order:'to-center'` fails: "order must be one of given, by-label, side1-to-side2, side2-to-side1, front-to-back, back-to-front, from-center".
7. **`rotate` without `degrees` silently succeeds** as a 0° no-op and records an undo step.
8. **`project_diff` doesn't match its documentation.** `project_diff {history:1}` fails: "against is required; history is not a known parameter", although the docs say it compares against history.
9. **Repairs that make things worse are offered as "best".**
   - Set 6, build 5: "best: M4 holds 2 count(s), then goes (29 → 30)", and every suggestion was 30–31.
   - Build 4: "best: S13 arrives 1 count early (7 → 7)".
   - The shipped test harness (`scripts/mcp-shows/common.mjs` pattern in fault-lines and glass-city) applies `suggestions[0]` blindly.
10. **Lint false positives.**
    - `features:[{sets:[1,2], members:'role:soloist'}]` (or `'M1'`) raises "Mellophones stand in 3 groups more than 14 yd apart while the music features them": one soloist is treated as the whole section.
    - `soloist-hidden` fires in Sets 8–9, outside the declared feature window.
11. **Lint misses the biggest flaws** (checked in `src/mcp/tools/lint.ts`).
    - `long-hold` fires only when *nobody* moves during a move, so a section standing still for 20 sets is never flagged.
    - `repeated-picture` uses 0.6 yd mean displacement, so a 2-step translate of the same arc counts as a new picture (Glass City Sets 11–13).
12. **Two sources of truth for stride.** The `rules_set` default (5-to-5) flags guard runs, for example F1/F2 at 3.9-to-5 at 66, while the DCI lint profile allows guard 2.5-to-5.
13. **Confusing interval report.** The `form_place` summary said "Chorale arc (50, 2 steps)" while the shape text said "at 3.42 steps intervals": the reported interval is the distance to the rank partner, not the spacing along the form.
14. **Pit clearance query counts the pit.** `query_clearance {type:'front-sideline'}` reports "10 inside the front 3 yd strip", which is the pit itself.
15. **Gate-turn pivots need a lookup.** I had to find the inner-end performer with `query_nearest`; there is no "inner end of form X" pivot. My first pivot on the front-rank ends swung the back-rank tubas together (T5/T6 at 0.02 yd). Analysis caught it, which is good.
16. **Unexplained follow entry.** `group_motion mode:'follow'` on members placed exactly on the route still reported a "5-count entry" (re-spacing connectors) and didn't say why.
17. **Accelerando not shown.** Set headers show "16 counts @ 66" for the move that accelerates 66 to 76.
18. **Findings capped at 200.** The list is capped by default (`limit`) and ordered by move, so later moves dropped off the list; the per-move summary still covers them.
19. **Odd-meter grouping.** I found no documented way to state beat grouping in odd meters (2+2+3 versus 3+2+2).

## Top strengths
- Coordinates and lengths in drill language, with excellent errors: an unknown selector lists every section, group and filter, and a typo in drill text gets the correct syntax back.
- Broad vocabulary of shapes and moves:
  - shapes: arcs (bulge or centre and angles), ranks with stagger, `mirror`, scatter with seed and spacing, unions, routes;
  - assignment strategies including `section-columns` with mirror, plus pins;
  - transitions: gate turns about a performer, spirals, ripple, cascade, canon and stabs, follow-the-leader, conveyor and countermarch with phases carried between moves.
- Music handling works: tempo ramps, fermatas, mixed meters, `arriveAt` by mark or measure, and `count_info`.
- An immediate feedback loop: every `form_place` and `move_transform` reports largest steps by section and close calls. Analysis findings carry count, measure, distance and the rule applied; `analysis_explain` gives a sampled track of both performers. `form_preview` catches over-dense forms ("TOO TIGHT … 0.38 yd").
- Renders are deterministic and genuinely useful for review: contact sheet with paths, a set with ghost dots, any mid-move count, strips and GIFs.
- Lint profiles are editable JSON with documented exceptions; undo history and validation are solid.

## Top weaknesses (most important first)
1. The drill it produced is not designed for sound or staging. Min-travel interleaves sections in impacts and fronts. Whole guard sections are parked. The battery sits far from the brass at fast tempos. Nothing in the tool steers an agent away from this.
2. There is no visual-production layer (facings, horn angles, body, guard equipment, tosses, props, colour), so nothing made with it can approach a world-class "visual production".
3. Section-aware geometry needs hand trigonometry: no per-rank sections, no symmetric order on whole shapes, no form-relative pivots.
4. Unsafe output can pass the quality gate. The test shows ship with danger collisions and step sizes impossible for their ensemble level; repairs can make things worse yet are labelled best; repairs can't address crossings that run through a whole move.
5. Lint blind spots and false positives (section stasis, repeated pictures, soloist window, feature split), and stride rules split between `rules_set` and lint profiles.
6. Documentation and schema mismatches and silent no-ops (`groups_set`, `project_diff`, `set_add` precedence, `rotate` without degrees).

## Changes that would raise the score most (priority order)
1. **Section-aware forms.**
   - Add `assign:'section-ranks'` with `rankSections: [["Sopranos","Mellophones"],["Baritones","Euphoniums","Tubas"]]`, and make `section-layers` band by rank when `ranks > 1`.
   - Add `symmetric: true` / `order:'outside-in'|'inside-out'` for whole symmetric shapes, so no half-geometry is needed.
   - Add a "min-travel within section runs" assignment so impacts keep sections in blocks.
2. **A ship gate in `scripts/mcp-shows/common.mjs`, then redesign the flagged moves.**
   - Fail the build on any danger finding or lint warning above the profile, and apply a repair only if it reduces findings.
   - Glass City: redesign Set 8→9 and 13→19 with more counts, an intermediate set, or shorter travel (8-to-5 or smaller at 168 and above; no backward step larger than 8-to-5).
   - Gridiron Classic: Sets 12→15 at 8-to-5 or smaller for high step, and add a script/letter form.
   - Fault Lines: re-stage rifles and sabres every phrase; keep the battery within about 12 yd of the brass in the 6/8 and 7/8 passages; block sections in Sets 8 and 21; make "Slip" a real shear.
3. **Repair engine.**
   - Never label a regression "best"; return "no local fix" plus structural options:
     - `split-move`: insert an intermediate set;
     - `section-reassign`: re-place keeping the layering;
     - `merge-placements`: one joint min-travel group when crossings come from separate placements.
   - Rank suggestions by danger removed.
4. **Lint coverage.**
   - Static time per section or role (`hold.maxStaticCounts` per section).
   - Shape similarity after normalising position and scale, instead of mean displacement.
   - Soloist-hidden only inside feature windows, and feature split only for the listed members.
   - Battery-to-wind front-to-back distance against tempo (phasing).
   - An index of section interleaving in impact sets.
   - Seed `rules_set` from the chosen profile, for example `rules_set {profile:'dci-world-class'}`, so analysis and lint agree on guard strides.
5. **Visual layer.**
   - `facing_set` / horn angle per performer and count range.
   - Guard equipment and toss cues, and choreography cue markers.
   - Props with footprints.
   - Pit layout presets with instrument footprints.
   - Renders that show facing ticks and equipment.
6. **Transition expressiveness.**
   - `order:'to-center'|'by-distance'` for ripple and cascade.
   - Combined ops in one move (`ops:[rotate, translate]`).
   - `preserveIntervals` for scale, expand and spiral.
   - `pivot:{form:'Impact front', at:'inner-end'}`.
7. **Ergonomics fixes.**
   - Accept or document the `groups_set` map form.
   - `project_diff against:{history:n}`.
   - Error when `counts` and `arriveAt` are both given; require `degrees` for rotate.
   - Warn when `@side`/`@front` filters read the Set 1 staging block.
   - Report the spacing along the form separately from the rank interval.
   - Show 66→76 in set headers.
   - Exclude fixed members from the pit-strip clearance query.
   - Explain follow-mode entry connectors.
   - State beat grouping for odd meters.

## What would have to be true for an 8.5
- Every test show passes a strict gate for its ensemble level: no danger, no step-size warnings, no section idle more than about two phrases, battery within phasing distance at tempo.
- Sound balance and featured sections are designed deliberately and verified by a staging check: blocks per rank, symmetric runs, features forward and centred.
- The production carries facings, horn angles, body and equipment cues that are rendered and checked.
- Each show has a clear development arc (contrasts in density and shape, use of depth, a planned climax) that a critic tool measures and a human designer confirms against reference shows.
- The tool makes that the easy path rather than something achieved by hand-computed geometry.
