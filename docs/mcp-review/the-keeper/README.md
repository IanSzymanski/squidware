# The Keeper: the reviewer's segment

In rounds 3 and 4 the reviewer wrote this 12-set segment with the MCP tools. It is a Bands of America-style band of 152:
36 woodwinds, 52 brass, 20 battery, a front ensemble of 18 in two rows, and a guard of 26. A lighthouse and a rock stand
as props. Over 280 counts it runs through 4/4 at 66 and 144, a section in 7/8, a 6/8 drum feature, a ballad at 60 with a
fermata, and a close from 168 to 176. It is the hardest case the tools have been tested on, and the best test of
shortcomings 2 and 3 in [../README.md](../README.md).

`build.mjs` is the reviewer's last build (v7), unchanged. `lib.mjs` was rewritten to run from the repository and write to
`node_modules/.cache/mcp-review/the-keeper` (set `KEEPER_OUT` to change that).

```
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
