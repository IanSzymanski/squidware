// Reference text served as MCP resources and instructions: conventions, glossary and the drill-writing loop.
export const INSTRUCTIONS = `Squidware MCP: author marching drill with the app's own codec, geometry and analysis.
Coordinates: yards, x from the Side 1 goal line (0) to Side 2 (100); y from the back sideline (0) toward the audience (53.33 on a football field). Points may also be drill text: "S1 4 outside 40, 8 behind FH", "50, front hash", "S2 2 in 35, on BH". Steps are 8-to-5 (0.625 yd); lengths accept "2 steps" or yards.
Angles: 0° toward Side 2, 90° toward the front sideline. Sets are numbered from 1 (the opening picture). "all" means everyone except a fixed front ensemble; "everyone" includes them.
Start with rules_set {profile} (dci-world-class, high-school, college-band, indoor): every check then judges each move at its own tempo and pulse by section and direction. Loop per set: set_add (counts or arriveAt a measure/mark) → form_place / move_transform / group_motion / move_schedule → render_set (image) and analysis_run → repair_suggest/repair_apply → drill_lint at milestones → project_save. The visual layer: facings_set (horns to the box, toward a soloist, along travel; sets marching directions), visual_cue (horns up/down/swing, kneel, lunge, lean, contract, jump, turn, tosses, spins, drops, silk and equipment changes, flags up, second, plié; ripple across members), equipment_set (flags, rifles, sabres, colours; from a set on), visual_score (the cue sheet), feature_stage (clear the lane in front of a feature), props_add/props_place, and dot_sheets for performer coordinate sheets. Read squidware://guide for the full workflow and design checklist.`;

export const GUIDE = `# Writing drill with Squidware MCP

## Conventions
- Field: x = 0 at the Side 1 goal line, 100 at Side 2; y = 0 at the back sideline, 53.33 at the front sideline (audience). College hashes are 20 yd from each sideline; high school hashes 17.78 yd.
- Read a result's "Notice:" (and data.notices): a value that changed meaning in an update, or a parameter the tool ignored for the options you chose.
- Steps are 8 to 5: 1 step = 0.625 yd. Step size reads "6 to 5" = 6 steps per 5 yards (0.83 yd per count). Bigger numbers are smaller steps.
- Lengths: bare numbers are yards in shapes and points, but move_transform translate and dots_shift count steps unless you pass unit: "yards". Text works everywhere: "4 steps", "2.5 yd", "30 ft". On an indoor floor give points in feet as {x, y, unit: "ft"}.
- Counts are the meter's denominator beats (6/8 counts eighth notes). Tempo is counts per minute.
- Sets are numbered from 1. Set 1 is the opening picture; every later set has an incoming move whose counts and tempo belong to it.
- Selectors: labels (S1), ranges (S1-S12), section names (Sopranos), groups, role:soloist, "all" (marching members; a fixed front ensemble is left out), "everyone", lists, and {include, exclude}.

## The loop
0. rules_set {profile} once: analysis_run, form_place fit, repair_suggest, drill_lint and show_critique then share one stride model (the profile's tempo bands at each move's own tempo, per marching step in compound meters, by section and by direction: declared, from authored facing, else inferred from travel). It is saved with the file.
1. project_create with a cast preset (or cast_create), then timing_import the music (sections, MusicXML, MIDI, Squidwriter or a beat list). music_cues lists rehearsal marks, meter and tempo changes and fermatas with counts and measures: plan sets on phrases.
2. For each set: set_add with counts or arriveAt {measure} / {mark}. The new set holds the previous picture.
3. Shape it: form_place with one placement per group (line, arc, circle, block, box, wedge, curve, wave, spiral, scatter, cluster, union). Choose the assignment: voiced for most section work (each section together in one run, or in mirrored halves on a picture symmetric about the 50; ranks hold whole sections, the sections in front taking the front rank unless rankSections says; bass drums in voice order; the order, direction and starting point chosen so the move has the fewest close passes against everyone moving, and the report names the voicing and the next best), section-ranks for impacts and chorales with a fixed order (rankSections: high brass in the front rank, low brass behind, symmetric about the centre), section-runs (contiguous runs; order center-out for symmetric runs), section-layers or section-columns for blocks, min-travel (default; no crossings inside the group, but sections end up mixed), keep-order (ranks filled in the order people stand front to back, no crossings inside a rank: use it when ranks would otherwise swap depth between forms; sections may share a rank), battery (voiced with a drumline pattern: basses together in voice order, snares in the middle, tenors beside them and cymbals at either end, on whichever side passes fewest people; snares in front on blocks and ranked forms), section-runs with a sectionOrder (sections in runs, in the direction that suits where they stand), by-label. Blocks that only move are better moved with move_transform than placed again: transforms keep every dot's owner. fit: true pulls a form in a short way until the steps are legal; when it cannot, fitOptions gives the calls that would work (more counts, the counts borrowed from the next move, or a halfway picture with fit: "halfway" so the form lands one set later). set_add with after and arriveAt inside a move splits it without moving later sets. Or transform the previous picture: move_transform (rotate on arcs, spiral, translate, expand, mirror). Or move along a route: route_create + group_motion (conveyor, follow the leader, counter-march); phases carry from move to move.
4. Develop it over the phrase: staggered_development makes sections (or forms, or members from the centre out in small groups) arrive in turn a beat or more apart, in the order that passes fewest people (long trips land last), with a set at each arrival if you want them in the drill book (borrow counts from the move before when it needs room; cues keep their counts); when there is no room it says how much: size, borrow N, or a picture so many yards nearer; guard_phrase writes guard work over every set in a range as four-bar phrases in parts: a featured section leads while the frame holds and moves under it, otherwise the others answer a bar ahead, tosses sized to the tempo and layered at the climax. Time it: move_schedule (late, early, ripple, cascade, canon, stabs, window, hold, sequence); path_curve to bend travel. When sections must pass through each other, sequence them: form_place {sequence: true} or move_schedule {pattern: "sequence"} picks who leaves first and who holds or arrives early ("Tenors leave first; Bass drums hold 4") within stride limits, or give sections and counts yourself. repair_suggest tries the same (sequence, revoice) on crossings it finds.
5. Look at it: render_set (image, incoming paths and ghost dots; view: "box" shows it from the press box, where legibility, depth and balance are judged), render_move (png-strip or gif), render_contact_sheet for the whole show.
6. Check it: form_place already reports the move's largest steps and close calls. analysis_run gives the app's findings as data; analysis_explain details one; repair_suggest proposes validated fixes; repair_apply applies one. drill_lint checks performability and style against a profile (dci-world-class, high-school, indoor, college-band).
7. Write the visual layer: facings_set (face: front/box/side 1, toward a point or performers, away, or travel: incoming/outgoing). Facings held through a move set its marching directions, so backward and slide strides are judged correctly. equipment_set gives the guard flags, rifles or sabres and colours (with set: a silk or equipment change from that set on). visual_cue adds horn work (horns-up/down/level, horn-swing toward the box or a side), body work (kneel, lunge, lean, lean-back, contract, jump, turn, second, plié) and guard work (flag-up, toss flat/single/double/triple/quad, spin, drop, silk, equipment) inside a move, with ripple to stagger it across members; visual_score lists the cue sheet. render_set / render_move with view "box" (zoom 2–4 to come closer) draw horns, bodies, silks and equipment in the air. feature_stage clears the lane in front of a featured group; when its own placement would make the moves worse it tries the voiced assignments, a staggered entrance and small offsets, applies the closest clean option and names it, or returns the closest options with their calls and the cause (sections mixed in the rows they come from: voice that form first). props_add and props_place stage platforms, panels or instruments.
8. Hand it out: dot_sheets writes per-performer coordinate sheets (markdown, CSV or JSON); render_contact_sheet and render_move document the show.
9. history_undo / project_diff / project_patch for review and exact edits; project_save writes the .squid file.

## Design checklist (what experienced designers look for)
- Phrase the drill: land sets on phrase starts, hits and rehearsal marks; let ballads breathe with longer moves, and give fast passages achievable steps.
- Staging follows the music: featured sections forward with a clear lane (feature_stage); brass between the hashes or in front of the front hash for impacts; battery close to the brass for timing but moving with the visual, off the 50 and inside forms, forward for its features (battery-parked); front ensemble fixed on the front sideline with clear space in front of it; guard featured in front or inside the form for its passages, not only framing the band (guard-frame).
- Use the whole field: an asymmetric picture between symmetric impacts, a backfield set before a push forward, several ideas at once (a winds form, a guard feature and a battery feature in one picture). show_critique proposes concrete changes.
- Percussion: keep bass drums in voice order along their line and together (bass-order, bass-split).
- Passing: winds no closer than 0.75 yd and drums or equipment no closer than 1 yd in a pass (close-pass).
- Intervals: 2-step for brass lines and arcs, 3–4 steps for spread forms, guard with equipment 2+ yards apart. Keep intervals even along a form.
- Transitions: minimum travel keeps sections from crossing; use ripples, follow-the-leader and curved paths for visual interest; avoid big backward steps at fast tempos.
- Development and contrast: evolve shapes from set to set (a curve unwinds into a line; a block rotates into a wedge), contrast tight clusters with expansive forms, save the biggest picture (company front, giant arc) for the climax.
- Keep sections in blocks or runs for sound: interleaved sections blur balance and the picture (drill_lint interleaved-sections).
- Keep the battery close to the winds front to back as the tempo rises (about 11–13 yd above 160; drill_lint phasing).
- Re-stage every section every phrase or two, the guard included; nobody parks for half a show (section-static).
- Develop pictures: do not carry one shape for three sets by sliding or resizing it (repeated-picture). show_critique measures density contrast, depth, symmetry and where the biggest picture lands.
- Write the visual layer: facings at impacts, guard equipment and flag colours, flag and body cues; check it from the press box (render_set view: "box").
- Check every set: no collisions, steps within the profile, nobody hidden in front of a soloist, sections not split when featured.
`;

export const GLOSSARY = `# Drill terms ↔ Squidware fields
| Drill term | Squidware |
| --- | --- |
| Set (picture), set number | project.sets[i] (Set i+1); positions map performer → {x, y} yards |
| Move, counts, tempo | project.moves[i-1] into set i: counts, tempo (counts/min), transition (linear/ease) |
| Opening tempo | openingTiming.tempo |
| Side 1 / Side 2 | x < 50 / x > 50 (chart left/right) |
| Front / back sideline, hashes | y = 53.33 / 0; hashes at 20 and 33.33 yd (college) or 17.78 and 35.56 (high school) |
| Inside / outside a yard line | toward / away from the 50 |
| Step size "6 to 5" | 6 steps per 5 yards = 0.833 yd per count; analysis stride is yd/count |
| Interval | distance between neighbours in a form (2 steps = 1.25 yd) |
| Form (line, arc, block, curve, scatter) | sets[i].liveFormations (kind + options, bezier, scatter, slots, assignment constraints) |
| Path, curved travel, hold, early/late | moves[i].paths[performer].segments (line, cubic, hold with counts) |
| Follow the leader, conveyor, counter-march | moves[i].groupMotions on sharedRoutes (phase, speed, interval, delay, cues) |
| Marching direction (forward/backward/slide) | moves[i].marchingDirections |
| Spacing / stride rules | analysisRules (defaults, sections, directions); with a stride profile ("Stride profile: …" group) judged per move from the profile's tempo bands |
| Visual cue sheet (horns, body, tosses, silk changes) | each set's notes under "Visual score:" (one • line per cue); flags up, second and plié also in choreography |
| Rehearsal marks, meter changes | score.marks, score.changes, meter |
| Tempo changes, ramps, fermatas | tempoMap.regions (start/end tempo), tempoMap.holds (seconds) |
| Recording alignment | audioAnchors (count → seconds), audioOffsetSeconds |
| Front ensemble / pit | a fixed section (cast_create fixed: true; saved as the "Fixed: front ensemble" group) |
`;
