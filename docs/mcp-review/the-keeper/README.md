# The Keeper: the reviewer's segment

In rounds 3 and 4 the reviewer wrote this 12-set segment with the MCP tools. It is a Bands of America-style band of 152:
36 woodwinds, 52 brass, 20 battery, a front ensemble of 18 in two rows, and a guard of 26. A lighthouse and a rock stand
as props. Over 280 counts it runs through 4/4 at 66 and 144, a section in 7/8, a 6/8 drum feature, a ballad at 60 with a
fermata, and a close from 168 to 176. It is the hardest case the tools have been tested on, and the best test of
shortcomings 2 and 3 in [../README.md](../README.md).

`build-r8.mjs` followed by `finish-r8.mjs` is the reviewer's round 8 build (four builds that land, a horn pop on each
landing, G1's own solo; 0 dangers, 0 step-size findings, 0 lint warnings, 402 cue lines), and `build-r7.mjs` followed
by `finish-r7.mjs` its round 7 build; run each pair with the same `KEEPER_OUT`.
`build.mjs` is the reviewer's last round 4 build (v7), unchanged; `build-r6.mjs` is its round 6 build (v6, guard counterpoint and a layered final hit); `build-r5.mjs` is its round 5 build (v7 of that round,
from `build-advised.mjs`: a staggered development into Set 2, guard phrases over Sets 2 to 12, a wider Set 12). `build-advised.mjs` is the same segment rebuilt in round 5 by
following the tools' advice; each change is marked `Advice:` with the message that called for it. `lib.mjs` was rewritten
to run from the repository and write to `node_modules/.cache/mcp-review/the-keeper` (set `KEEPER_OUT` to change that).

```
REPAIR=3 node docs/mcp-review/the-keeper/build-advised.mjs   # the round 5 rebuild: ship-clean
node docs/mcp-review/the-keeper/build.mjs            # build, save, contact sheet, analysis and lint
REPAIR=2 node docs/mcp-review/the-keeper/build.mjs   # plus two rounds of repair_suggest / repair_apply
STOP_AT=7 node docs/mcp-review/the-keeper/build.mjs  # stop after Set 7
```

A run takes about 20 to 40 s.

| Code | Repairs | Dangers | Step-size findings (`analysis_run`) | Lint warnings |
|---|---|---|---|---|
| 702c1f6, the reviewer's final run | 2 rounds | 2 | 7 | 2 |
| adb353e | none | 5 | 31 | 11 |
| adb353e | 2 rounds | 4 | 31 | 11 |
| round 5, `build-advised.mjs` | 3 rounds | 0 | 0 | 0 |

The script is the same; the tools now refuse what they used to accept.

- `form_place {fit: true}` no longer slides the Set 6 bay 7.9 yd toward the band. It leaves the bay where asked and says
  "Here it needs about 38 counts: lengthen the move, add a set halfway (set_add arriveAt), or choose a nearer or smaller
  shape". The 7/8 move into Set 6 now has 27 step-size findings (4 dangers) and four step-size lint warnings.
- `feature_stage` now checks the feature's own placement and refuses the Set 7 drum arc: "Nothing changed: placing the
  feature would make the moves worse (dangers 0 → 3; lint warnings 0 → 1)". The script does not handle the refusal, so
  the battery stays in its Set 6 block, and the cymbals placed next land on it: 7 pairs cramped and 7 close passes in
  Sets 7 and 8.
- `repair_suggest` finds no local fix for Sets 6 to 8. It names the structural options instead ("Battery × Cymbals (7):
  these groups' paths cross ...").

Both refusals are correct, and neither offers a way through. An agent following the tools' advice should be able to make
this segment ship-clean with the drum feature in place, in a few iterations.

## Round 5: rebuilt by following the tools' advice

`build-advised.mjs` reaches 0 dangers, 0 step-size findings and 0 lint warnings with the drum feature in place. Every
change answers a message from the tools:

1. `form_place {fit}` on the Set 6 bay: "left where asked ... needs about 38 counts; what would work: lengthen the move to
   38 counts | a halfway picture: each member as far toward their dot as their stride allows; the form lands in the next
   set". Set 6 lands on the Drums downbeat, so the bay forms over two sets: `fit: "halfway"` in Set 6 (everyone 47% of the
   way, where the picture still keeps its spacing), and the bay as drawn in Set 7.
2. `feature_stage` on the Set 7 drum arc, first run: "Nothing changed ... In Set 6 “Rip” Snares and Tenors, Tenors and
   Bass drums stand mixed in the same rows, so a voiced feature makes one cross the other: voice the form they come from
   first (... assign: "battery" or "voiced", and on a block enough files that sections stop sharing rows)". The battery
   block is placed with `assign: "battery"` on six files from Set 1 on.
3. `feature_stage` again: "The feature as given would make the moves worse (dangers 0 → 3; lint warnings 0 → 2 (close-pass
   into Set 7, cramped in Set 7 (MP6/TD4))); applied the closest option that adds nothing: assign voiced, a staggered
   entrance, the shape 1.5 yd toward the front".
4. `analysis_run`: five step-size findings, all sabres at the margin; the advice "bring the destination closer (form_place
   fit)" puts `fit: true` on every sabre line.
5. `repair_suggest` on Set 11: "place it again with assign: "voiced" ... and sequence: true" for the battery block.

The script's own repair loop (`REPAIR=3`) applies the sequences and staggers `repair_suggest` ranks first.
