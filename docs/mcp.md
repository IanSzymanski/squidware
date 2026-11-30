# Writing drill with an agent: the Squidware MCP server

`squidware-mcp` is a [Model Context Protocol](https://modelcontextprotocol.io) server that lets an AI agent write, check, repair and render drill with the same codec, geometry, timing and analysis the desktop app uses. It runs headless over stdio on Windows, macOS and Linux with Node 22 or later, and it needs no Electron.

Every edit is validated against the full `.squid` codec before it is applied, records a named undo step, and reports in drill terms: intervals in steps, step sizes as "6 to 5", positions as yard lines and hashes.

## Run it

From a clone with dependencies installed (`pnpm install`):

```sh
node scripts/squidware-mcp.mjs            # serves MCP on stdin/stdout
node scripts/mcp-client.mjs list          # list the tools
```

The launcher bundles `src/mcp` on first run (and again whenever the sources change) into `node_modules/.cache/squidware-mcp/`.

Client configuration (Claude Code `.mcp.json`, Claude Desktop `claude_desktop_config.json`, or any MCP client):

```json
{
  "mcpServers": {
    "squidware": { "command": "node", "args": ["/path/to/squidware/scripts/squidware-mcp.mjs"] }
  }
}
```

Relative file paths in tool arguments resolve from the server's working directory (set `SQUIDWARE_CWD` to change it).

Without an MCP client, `scripts/mcp-client.mjs` drives the server from a shell or a script: `run script.json --images out/` runs a list of `{tool, args, as}` steps, where `"$name.session"` refers to an earlier result. The test shows in `scripts/mcp-shows/` use the same client from JavaScript.

## Conventions

| Topic | Convention |
| --- | --- |
| Coordinates | Yards. `x` runs from the Side 1 goal line (0) to Side 2 (100); `y` from the back sideline (0) toward the audience (53.33). College hashes are 20 yd from each sideline, high school hashes 17.78 yd. |
| Points | `{x, y}` in yards, `{x, y, unit: "ft"}` on indoor floors, or drill text: `"S1 4 outside 40, 8 behind FH"`, `"50, front hash"`, `"S2 2 in 35, on BH"`, `"center"`. |
| Lengths | Numbers are yards unless the parameter says steps (`move_transform` translate and `dots_shift` count steps unless `unit: "yards"`); text may carry a unit: `"2 steps"`, `"2.5 yd"`, `"10 ft"`. One 8-to-5 step is 0.625 yd. On an indoor floor, points can be given in feet: `{x, y, unit: "ft"}`. |
| Angles | Degrees. 0° points toward Side 2, 90° toward the front sideline; or `"front"`, `"back"`, `"side 1"`, `"side 2"`. |
| Step size | "6 to 5" means 6 steps per 5 yards (0.83 yd per step). Compound meters step on the beat group (6/8 steps every 3 counts). |
| Sets | Numbered from 1; Set 1 is the opening picture. Each later set owns its incoming move (counts, tempo, paths, group movement). `arriveAt: {mark: "B", measure: 5}` is the fifth bar of B. |
| Counts | The meter's denominator beats (6/8 counts eighth notes). Tempo is counts per minute. Odd meters state their grouping: `"7/8:3+2+2"` or `"7/8 (2+2+3)"`. |

### Choosing performers

Every `members` argument takes a selector: a label (`S1`), a range (`S1-S12`), a section name (`Sopranos`), a selection group, a role (`role:soloist`), a section kind (`brass`, `woodwinds`, `winds`, `battery`, `guard`, `pit`), `all` (everyone except fixed members such as a front ensemble) or `everyone`. Lists combine; `{include, exclude}` subtracts. Filters read the set the move starts from: `brass@side1`, `Flutes@front`, `form:Impact arc` (members of a live formation), `route:Fault` (who stands on a route). `&` intersects: `brass & route:Fault`.

## Tools

**Project and history** — `project_create` (title, field, cast preset or sections), `project_open`, `project_save` (least schema version, refuses to overwrite without `overwrite: true`), `project_validate` (`{path, message}` errors), `project_summary`, `project_patch` (atomic JSON-patch with an inverse), `project_diff` (against another session, a file or history; markdown for PRs), `history_list`, `history_undo`, `history_redo`, `session_list`, `session_close`.

**Cast** — `cast_create` (sections carry their equipment from their names: flags, rifles, sabres and instruments) with presets `dci-world-class-165`, `dci-open-class-80`, `high-school-band-72`, `small-band-40`, `college-band-220`, `indoor-percussion-32`, `winter-guard-24`, or custom sections (`fixed: true` keeps a front ensemble on the sideline); `cast_roles` (soloists, captains; fixed members); `groups_set`; `cast_list`.

**Music and timing** — `timing_import` from sections described in words (`{label, measures, meter, tempo, endTempo, tempoUnit, fermata, movement}` and `{pause}`), MusicXML, MIDI, Squidwriter exports or a beat list. The music lives in the session and is applied as the drill grows. `music_cues` lists rehearsal marks, meter and tempo changes and fermatas with counts and measures; `count_info` converts count ↔ measure ↔ seconds; `anchors_fit` adds recording anchors only where the tempo map misses a set arrival.

**Sets** — `set_add` (counts, or `arriveAt` a measure, rehearsal mark or count; the new set holds the previous picture), `set_update` (name, notes, counts with paths rescaled, tempo, easing), `set_delete`.

**Forms** — `form_place` puts one or more groups on shapes in a set: `line`, `company-front`, `arc` (from/to with a bulge, or centre and angles), `circle`, `ellipse`, `block` (files, ranks, stagger), `box`, `diamond`, `triangle`, `wedge`, `polygon`, `curve` (smooth through points), `wave`, `spiral`, `scatter` (seeded, minimum spacing), `cluster`, `route` (dots along a shared route), `text` (block letters that read from the stands, e.g. `{type: "text", text: "STATE", center: "50, 2 in front of FH", height: 19}`), `points` and `union` of several shapes. `ranks` and `rankInterval` stack parallel ranks behind lines, arcs, curves and wedges. `mirror: true` describes the Side 1 half and mirrors it across the 50. Assignments: `min-travel` (default; joint minimum squared travel, so no two members of the group meet on straight paths), `section-ranks` (`rankSections` names the sections of each rank, front first; rank sizes follow the sections, and sections sit symmetrically about the centre unless `order` says otherwise; on shapes without ranks, such as blocks, scatters and clusters, the ranks are depth bands), `section-runs` (contiguous runs ordered by where sections stand, or `order: "center-out" | "outside-in"` for symmetric runs), `section-layers` (front to back; by rank on ranked shapes), `section-columns` (Side 1 to Side 2, or from the sidelines toward the 50 on any shape symmetric about the 50), `keep-order`, `by-label`, plus `pins`. Unlisted sections are ordered by where they stand, which keeps travel short. `fit: true` (or `"6 to 5"`) slides a shape toward the group only as far as the stride limit needs. Mirrored halves that end on the 50 are pulled back half an interval so the centre pair straddles it. Results are live formations the app can edit, and the report gives the spacing along the form and between ranks in steps, any pair under the spacing rule, and the incoming move's largest steps and close calls. `form_preview` reports without writing; `dots_set` and `dots_shift` place individual dots.

**Transitions** — `move_transform` (rotate on circular arcs, spiral, translate in steps, scale or expand, mirror across the 50 or front to back; `op: "combined"` with `ops` composes several and travels them on one smooth path; `preserveIntervals` keeps rank spacing while a form grows or shrinks; pivots may be a point, a performer, the centroid or a point of a live form such as `{form: "Impact", at: "inner-end"}`; live formations travel along when the whole form moves); `move_schedule` (late, early, window, ripple, cascade, canon, stabs, hold, clear, with `spread` for whole-group staggers and orders such as `from-center`, `to-center`, `longest-first`); `path_curve` (bulge or pass near a point); `directions_set` (forward, backward, sideways for the stride rules); `route_create` and `group_motion` (conveyor, follow the leader, counter-march; phases carry forward from the previous move, entry connectors when members are not on the route, capacity and route-length checks, passing counts).

**Design critique** — `show_critique` measures every picture of the winds and battery (footprint, width and depth, how far forward they stand, symmetry across the 50, whether sections stand in blocks, motion per count, battery-to-winds depth, guard distance) and comments on the arc: density contrasts, depth, symmetry, stillness, where the biggest picture falls against the climax, and vocabulary; `image: true` charts it.

**Analysis and repair** — `analysis_run` returns the app's findings as data (performers, sections, show count, count in the move, measure, measured distance or step size, the rule that applied) plus each move's largest steps by section and closest approach; `analysis_explain` samples the pair around the flagged count; `analysis_budget` times each move; `rules_set` sets spacing and stride rules by section and direction (strides accept "6 to 5"); `repair_suggest` proposes validated fixes (stagger, detour, swap, reassign, clear-lane, wave, extend, combined) ranked by dangers removed, with findings before and after and a diff, and says when no local fix helps and what to restage instead (separately placed groups crossing, too many step-size findings, dangers that remain); `repair_apply` applies one. `rules_set {profile}` seeds the stride rules from a lint profile so analysis and lint agree. One stride model judges every check: `rules_set {profile}` names a lint profile, and from then on `analysis_run`, `form_place` `fit`, `repair_suggest`, `drill_lint` and `show_critique` all judge each move at its own tempo, by section and by direction (declared, from authored facing, else inferred from travel); the choice is saved with the file. Steps in uneven meters are judged on their longest beat group (the 3 of 2+2+3), and a move that changes pulse or tempo is judged count by count in `drill_lint` (the engine gets its most lenient count, so it never over-flags). Repairs add `regroup` (a whole crossing form leaves late or arrives early) and `section-reassign` (a whole section re-assigned to its own dots); they target the lint's close passes first, and a repair is offered only if no lint rule gets worse, rule by rule, in its move or (when it moves dots) the next one. Candidates are ranked by sampled closest approaches and only the best are confirmed by the full analysis, so a 150-member move repairs in a few seconds. `feature_stage` places the feature (optional shape, assignment, pins) and opens the picture in front of it like a curtain (the blockers slide out to either side, with anyone they would run into, so forms keep their intervals); placement and lane are checked together and kept only if the moves into and out of the set gain no danger, step-size finding or lint warning (`force` keeps them anyway). `form_place` `fit` slides a form toward the group by at most a short way when sliding cannot bring every step within the limit, and otherwise leaves it where asked and says how many counts the move needs.

**Visual production** — `facings_set` (per set or a range: a field angle or front/back/side 1/side 2, the press box, toward or away from a point, performers or the group's centre, or along the incoming or outgoing travel; facings held through a move set that move's marching directions, so backward and slide strides are judged by the right rules), `visual_cue` (flags up, second position or plié inside a move, with ease in and out), `equipment_set` (flags, practice rifles, sabres or instruments, flag and costume colours, per performer or as a section default), `props_add` and `props_place` (platforms, panels or front-ensemble instruments with a pose in every set, timed travel inside a move), `pit_layout` (one instrument per front-ensemble player along the front sideline, players behind their instruments facing the audience; `rows: 2` for narrow floors), `dot_sheets` (per-performer coordinate sheets in 8-to-5 steps with measure, counts and facing, as markdown, CSV or JSON). Renders draw facings as a tick on each dot and props as footprints. The visual score: `visual_cue` also takes horn work (`horns-up`, `horns-down`, `horns-level`, `horn-swing` toward the box or a side), body work (`kneel`, `lunge`, `lean`, `lean-back`, `contract`, `jump`, `turn`) and guard work (`toss` flat to quad, `spin`, `drop`, `silk`, `equipment`, or a `note`), each with an optional `ripple` across members in a chosen order; `equipment_set {set}` changes silks or equipment from a set on; `visual_score` lists the cue sheet, dot sheets carry each performer's cues, and the press box view draws horns, bodies, silks and equipment in the air (`zoom` 2–4 comes closer). The cues live in each set's notes under "Visual score:", so the app shows and saves them. `feature_stage` clears the lane in front of a featured group.

**Style lint** — `drill_lint` flags drill that is valid but hard to perform or reads poorly: step size against tempo, section and direction; cramped dots; uneven intervals; guard equipment room; front-sideline clearance; field edges; hidden soloists; split featured sections; impact sets with winds deep in the backfield; wind sections mixed together at impacts; the battery too far in front of or behind the winds for the tempo (phasing); sections parked too long; the same picture only moved or resized across sets; repeated pictures; arrivals off the downbeat. Step-size notes say how many counts would fit. Profiles are editable JSON in `src/mcp/profiles/` (`dci-world-class`, `high-school`, `indoor`, `college-band`) or your own file via `profilePath`; `exceptions` document intentional choices. `examples/tether-lint-exceptions.json` documents the demo's. Round 3 rules: `close-pass` (winds closer than 0.75 yd, drums or equipment closer than 1 yd in a pass), `section-static` judged on the same shape in the same place as well as no travel (scaled to the floor and the section), `guard-frame` (the guard, or every guard section, never featured in front of the band or inside it), `battery-parked` (the battery at the 50 and never in front of the winds), `bass-order` and `bass-split`, and `repeated-picture` that also catches a picture flowing through itself. Front clearance is measured from the front ensemble's back row.

**Spatial queries** — `query_positions` (any count, with drill coordinates), `query_nearest`, `query_spacing` (at a set or during a move), `query_clearance` (rectangle, ellipse, polygon, corridor or the strip in front of the pit), `query_free_space` (occupancy map and the largest open areas).

**Render** — `render_set` (PNG chart: field markings, section colours, labels, live-form outlines, facing ticks, incoming paths with ghost dots, or any mid-move count; `view: "box"` draws the picture in perspective from the press box, as the audience and judges read it), `render_contact_sheet` (many sets in one PNG), `render_move` (`png-strip`, looping `gif`, or `mp4` when ffmpeg is on PATH; also from the press box). Rendering is deterministic: the same project gives the same bytes.

**Recordings and packages** — `audio_attach`, `audio_detect_beats` (WAV natively, other formats through ffmpeg; can import the beats as the music timeline), `audio_check_alignment` (drift per set against detected beats), `package_build` (`.squidpack` with the recording bundled or referenced, verified by decoding).

Resources: `squidware://guide` (workflow and design checklist), `squidware://glossary`, `squidware://format`, `squidware://limits`, `squidware://presets`, `squidware://profiles/<name>`. Prompts: `write-show`, `review-show`.

## A short session

```json
[
  {"tool": "project_create", "args": {"title": "Demo", "preset": "high-school-band-72"}, "as": "p"},
  {"tool": "timing_import", "args": {"session": "$p.session", "source": {"kind": "sections", "sections": [
    {"label": "Opener", "measures": 16, "meter": "4/4", "tempo": 168}, {"label": "Hit", "measures": 8, "tempo": 168, "fermata": 2}]}}},
  {"tool": "set_add", "args": {"session": "$p.session", "arriveAt": {"mark": "Hit"}}},
  {"tool": "form_place", "args": {"session": "$p.session", "set": 2, "image": true, "placements": [
    {"members": "winds", "shape": {"type": "arc", "from": "S1 on the 25, 4 behind FH", "to": "S2 on the 25, 4 behind FH", "bulge": "10 steps", "ranks": 2}},
    {"members": "battery", "shape": {"type": "arc", "center": "50, 6 in front of BH", "radius": "5 steps", "startAngle": 200, "endAngle": 340}}]}},
  {"tool": "analysis_run", "args": {"session": "$p.session"}},
  {"tool": "project_save", "args": {"session": "$p.session", "path": "demo.squid"}}
]
```

## Test shows

`scripts/mcp-shows/` holds four productions written only through the MCP tools, each with its music described as sections, its review renders, analysis and lint. Each keeps one section layering from picture to picture, so sections never pass through each other, and each carries the visual layer (facings, equipment and flag colours, flag and body cues, a laid-out front ensemble):

| Show | Ensemble | Music and design |
| --- | --- | --- |
| `fault-lines.mjs` | DCI World Class corps (165) on a college field | 4/4 at 72 and 176, 7/8, a ballad at 60 with fermatas, 6/8, 5/4, 4/4 at 184. Pangaea scatter inside a crust of flags with the battery as the molten core behind, a rift the battery pours forward through, plates that sink into the backfield with the battery in front of them and surge out to collide, the battery off the centre line through the 7/8 tremor while the rifles feature front and centre, a sabre feature in the channel between the islands while the flags become the sea, silk changes per movement, tremor stabs, a two-rank impact arc and shockwave, islands with a soprano soloist, four eddies (the front two on conveyors), a strike-slip shear, a jagged fault, a collision arc and a company front with the rifles brought in from the corners to the front for the finale. Brass keep mellophones and sopranos in front and low brass behind throughout. |
| `glass-city.mjs` | High school band (72) on a high school field | Opener at 96 and 168, ballad at 66 featuring flutes and clarinets, closer at 176 with an accelerando to 192. The city opens deep in the backfield and surges forward when the lights come on; the ballad and the traffic passage run off-centre; the final set drives forward with the guard in front. A guard feature front and centre on the Glint fermata and in front of the band in the ballad and the night skyline, a battery that keeps its basses together and travels (behind a facet, back Side 1 in the ballad, with the traffic, inside the intersection), silver and orange silks per movement. Towers, panes, diamonds, facets, city blocks, a facade, the woodwind reflection, a glowing ring with a brass halo, traffic lanes, an intersection, gridlock and the night skyline; every move fits high school step limits. |
| `pulse.mjs` | Indoor percussion (32) on an 84 × 50 ft floor | A heart monitor in feet, upstage of a two-row front ensemble: a small deep heart with the bass line alone downstage, three ECG leads on a diagonal, a snare feature Side 2 of centre in 7/8, one jagged trace, a flatline facing the monitor, the shock in 6/8, a bass feature in voice order, the bloom, an engine and a blunt arrowhead; sections keep their depth layer so moves never cross, with body and stick cues. |
| `gridiron-classic.mjs` | College show band (220) | Fanfare, 2/4 march at 144, swing at 152 with a saxophone break, alma mater at 76, fight song at 160. Block band, step-off, split, pinwheel, a drum break out front, company front, wedge, dome with the flags kneeling in front in white silks and the drumline pinwheeling into a column, hymn line and a STATE letter finale with tosses and horns up; sections stay in mirrored columns from the sidelines in, symmetric on purpose, and drum blocks that only move are translated so no drummer is reassigned. |

Run one with `node scripts/mcp-shows/fault-lines.mjs`; outputs (the `.squid`, contact sheet, chosen sets and moves, `report.md`) land in `node_modules/.cache/mcp-shows/<name>/` (set `SHOW_OUT` to change it). `VERBOSE=1` prints every tool call; `VERBOSE=2` adds close-call details; `STOP_AT=n` builds only up to Set n, for designing set by set. Each run ends with a ship gate: no danger findings, no step-size findings, no lint warnings beyond documented exceptions, and every `visual_cue` the script wrote still on the cue sheet (the process exits with an error otherwise; `GATE=0` reports without failing). Repairs are applied only when they lower the dangers, the close passes or the findings.

## Notes and limits

- Full-show analysis of a large production takes a while (about 20 s for the 165-member, 67-set Tether demo); analyse the moves you changed while writing and the whole show at milestones.
- The imported music is kept in the session, not the file: the tempo map, meters, marks and anchors stored in the `.squid` only cover counts the drill has reached. Import again after reopening a partial show.
- Roles and fixed members are saved as selection groups named `Role: …` and `Fixed: front ensemble`.
- Connecting to the running desktop app (live sessions and screenshots, issue #200) is not part of this server yet; agents work on files.
