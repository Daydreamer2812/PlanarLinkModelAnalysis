# Changelog

## Main — singularity-aware kinematic continuation

- Require an explicit choice between two locally verified outgoing tangents at each simple branch intersection; do not silently continue, and keep rates/loads unavailable near the event.
- Opt-in verified simple-branch continuation for single independent R/P range kinematics; strict default and strict force/dynamic solver unchanged.
- Tangent predictor, determinant sign bracket and second-order tangent compatibility; no dropped constraints. Position-only samples and branch events identify missing rates in results and CSV/CLI.
- Distinguish physical rank loss from missing motion drivers.

## Main — unified Prismatic / Slider

- Replace separate Prismatic and Slider commands with one P tool. Draw the rail with two canvas clicks or enter exact XY; create a carriage or select/mate an existing link in the same task.
- Default new carriage to the midpoint and an existing attachment to the nearest point inside the rail. Retain explicit distance, moving guide, signed datum and keep-pose mode. Preview before one atomic commit.
- Route keyboard, search, context menus, tree selection and editing through the unified tool; preserve the existing P schema, travel enforcement and existing joint identities.

## Main — object-first plot configuration

- Replace quantity-first controls with a searchable object/signal browser. Click X or + Y on any compatible result channel. Select bodies and markers, joints, measurements, motion, physics/environment and created loads/elements directly; assigned channels never change with inspection.
- Default to Time and an empty Y list for a new plot. Reset X, remove Y curves, preview live, and retain same-unit overlays, distinct-unit panels, derived channels, persistent instruments, merge and shared CSV/SVG rendering.
- Choose Plot signals (X / Y) from object context actions; wide windows use a side-by-side preview, narrow windows scroll without clipping.

## Main — coordinate-first slider and prismatic mate

- Define rail start/end by exact initial-world XY coordinates, preview length/direction and signed travel, then mate a selected existing body marker or local point, or create a new carriage. Guide body can be Ground or a moving link.
- Keep an already aligned pose or explicitly translate only the selected carriage to a finite rail position. Create as one atomic, undoable P joint operation; no new solver constraint type or model schema.
- Edit existing rail endpoint coordinates while preserving joint identity, carriage attachment, relative angle and signed minimum; reject incompatible active prescribed travel and cam lift ranges. At this release, the original anchor-picking workflow remained available.

## Main — flexible XY plots and per-link labels

- Configure independent horizontal and vertical result channels with explicit target and local point, including time, input, frame and computed scalar outputs. Overlay compatible units and use separate panels for incompatible units. Preserve physical frame order for reversing or nonmonotonic X.
- Merge saved plot series in the workspace, reuse graph definitions and keep CSV/SVG export tied to the displayed data.
- Hide or show an individual link name from Properties or its context menu independently of global Labels. Save the optional display preference in model JSON; geometry, constraints and solved values are unchanged.

## Main — conditional multi-axis coordination

- Wait until an absolute time, another active sequence stage finishes, or its signed programmed coordinate reaches a target from either/specified direction. Resolve causal reciprocal dependencies; report unavailable, unreachable and deadlocked waits before Run.
- Visualize resolved wait intervals on the shared timeline and keep zero-time waits in authored stage order. Recompute dependent times after editing and in parameter studies. Guard dependent driver deletion/replacement and remap references and rotary directions when copying/mirroring.
- Add a ready-to-run conditional PR transfer JSON template and illustrated tutorial. Waits schedule prescribed commands, not physical sensor feedback or passive-state events.

## Main — coordinated motion sequences

- Compose absolute-time, rest-to-rest R/P motion stages: target by duration, target by average rate, signed average rate for time, and dwell. Coordinate multiple independent drivers on the shared simulation clock; early-finishing axes hold their final position.
- Inspect a coordinated timeline, fit Stop time to the longest sequence, and validate full prismatic excursions, including later stages. Existing normalized motion laws remain backward compatible.
- Preserve complete stage data in JSON, reflected/copied assemblies and design studies; distinguish planned transitions from feedback control.

## Main — results workspace and precision geometry

- Manage saved plot and digital instruments in a bounded adaptive grid, one-instrument focus view or optional floating windows. Scroll, jump, hide and reopen without deleting definitions. Preserve existing frame mapping and exports.
- Draft or edit straight links using one-shot horizontal/vertical, absolute-angle, parallel/perpendicular and relative-angle construction geometry; specify an exact/equal/proportional span, and hold endpoint A or B when editing.
- Compact responsive toolbars and a categorized, keyboard-navigable command finder with keyword/alias matching. Escape closes the finder directly; focused plot and window controls own their arrow keys without double-stepping the solution.
- Check coarse/near-limit passive slider excursions at bounded intermediate configurations while preserving the output grid; not a continuous certificate or impact model.

## Main — smart dimensions and bounded prismatic travel

- Smart Dimension selects links and P joints for direct numerical editing; optional canvas dimension annotations.
- Link drafting supports horizontal, vertical, fixed angle, parallel, perpendicular, fixed length and equal length restrictions. They define construction geometry without locking motion in world coordinates.
- Every prismatic joint has a finite signed travel limit and a rail drawn exactly over its stroke. Prescribed motion, constrained dragging and forward integration reject configurations outside the interval. Legacy JSON migrates on load; older example ranges are preserved. The limit is a validity boundary, not an impact model.

## Main — frame-synchronized mechanical motion glyphs

- Moving belt index dots driven by signed shaft angle; indexed rotating pulley and gear spokes; actual cam follower lift gauge.
- Fixed-count spring windings, span-driven piston travel, prismatic joint element branches and signed deformation readouts.
- Deterministic on play, pause, seek and reverse; no timer-based animation or changes to constraint/force laws. Hardware envelopes remain schematic.

## Main — mechanical schematic symbols

- Distinct axial/torsion springs, dashpots, parallel spring–damper, loaded/slack cable, friction and travel-stop glyphs.
- Closed open/crossed belt paths using pulley tangent points and wrap arcs; schematic toothed gear and cam/follower icons linked to actual joints.
- Shared viewport and gallery rendering, selectable geometry, signed ratios and cam lift labels; renderer-generated documentation legend.
- Solver equations, model schema and preset geometry are unchanged.

## Main — robotics library and engineering taxonomy

- Expanded the curated gallery from 85 to 114 entries with 29 planar robot assemblies; all 4,379 new default samples completed inverse dynamics.
- Organized entries into 11 exclusive families and independent collection filters; historical preset IDs remain intact.
- Separated factories and canonical gallery registry under `src/examples/`; documented robot workflows and added a reproducible catalog/illustration builder.
- Delta-type and Orthoglide-type stages are planar analogues; SCARA is a planar 3R chain, not a spatial robot.

## Main — curated library and simulation settings

- Standardized product naming as PlanarLinkModelAnalysis (PLMA), with legacy JSON/result schema compatibility.
- Removed repetitive parameter cases from the default gallery while retaining their original CLI IDs. Added 16 original mechanism assemblies.
- Added editable Stop time and Simulation settings (output samples or requested mean interval, analysis mode, Apply & Run). Existing adaptive integration and constraint solvers are unchanged.

## VU1.0 / v1.0.0 — first framework release

Linkodyne is the continuation of MechanismWorkbench V22; the model format and numerical baseline are retained.

### Added
- Linkodyne project identity, MIT license, structured documentation portal, guides and technical reference.
- Portable, self-contained HTML distribution, offline documentation bundle, reproducible build tools and headless solver adapter.
- Versioned release and public repository topics.

### Included capabilities from the development baseline
- Single resizable Objects / Properties / Tasks manager; context-aware drafting, snap/pick, Undo/Redo, suppress/delete and loop playback.
- Kinematics, quasi-static, prescribed inverse dynamics, free and mixed forward dynamics; rank and constraint diagnostics.
- 49 examples (14 machine demonstrations, 11 dynamics/control examples); springs, resistance, travel limits, compliant contact, ideal gear/belt/cam and bounded PD.
- Scientific plot instruments, trajectories, distance/angle metrics, frozen comparisons, parameter studies and CSV/SVG exports.

### Compatibility
Existing valid MechanismWorkbench model JSON remains supported. The browser uses native static assets, and the portable distribution uses the same solver. Internal APIs are not guaranteed stable.

### Known limitations
Planar rigid bodies, explicit compliant circular proxies only; no hard impact or general 3D/collision engine, flexible bodies, arbitrary control scripts or continuous workspace guarantee. Example and regression results are numerical verification, not experimental validation.

For earlier development history, see commits preceding this release.
