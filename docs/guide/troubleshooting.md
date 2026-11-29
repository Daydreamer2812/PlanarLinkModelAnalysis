# Troubleshooting, keyboard and verification

[Documentation home](../README.md) · [Quick start](quickstart.md) · User guide

## Diagnose the problem before modifying the model

| Symptom | Possible cause | Practical action |
| --- | --- | --- |
| Blank page from disk or missing styles | ZIP not extracted, missing relative assets, obsolete browser | Extract the complete source release; open index.html in a current desktop browser, or run a local static server. |
| Solver does not use a background worker | Direct file URL or unsupported worker launch | The same stepped solver falls back to cooperative batches. Use a local HTTP server for normal source-tree worker behavior. |
| Joint cannot be created | Same target body twice or incorrect selection | Pick eligible distinct bodies, verify IDs, use Exact coordinates / target or the ambiguity picker. |
| P joint slides the wrong way | Axis oriented opposite to the intended sign or interpreted globally for a moving guide | Check guide A, slider B, local A-axis and signed initial coordinate. Reorient/redefine only if needed; adjust input sign consistently. |
| Mechanism appears frozen | No independent prescribed input or no physical forcing; solver failed; playback paused | Review analysis mode, physical DOF and driver/force definitions. Inspect timeline and status. |
| Motion does not match applied force | Fully prescribed motion | This is inverse dynamics: motion is imposed, force changes required effort. Remove/suppress the driver and configure a valid forward problem for force-driven motion. |
| Initial pose moves after Assemble | Imported anchors had a gap or incompatible orientation | Inspect local anchors, ground datum, guide axis and branch. Assemble closes feasible constraints; it does not silently change anchor definitions. |
| Driver count differs from DOF | Missing, dependent or redundant motion constraints | Run Check model; prescribe the needed independent coordinates for kinematics/inverse dynamics, or deliberately leave free coordinates for forward dynamics. |
| Solver stops near a straightened toggle | Rank loss, singularity or branch inconsistency | Inspect diagnostics and final valid frame, reduce travel or revise design/input. Do not assume continuation through a singularity. |
| Forward integration stops | Invalid inertia, extreme penalty stiffness, incompatible initial conditions, undefined element geometry, rank loss | Check model and Messages; correct physical data, simplify elements and verify response/penetration convergence. Increasing output samples alone is not a cure. |
| Joint reactions are blank | Kinematic mode, no loaded results, invalid/inactive target or non-unique reactions | Check loaded mode and identifiability; never treat an undefined reaction as zero. |
| Plot goes empty after an edit | Previous samples invalidated or target removed/suppressed | Run again, verify selected target and channel, reconfigure if necessary. |
| Motion repeats visually but model would not return to initial state | Loop/Ping-pong only replay saved samples | Inspect physical-time data and terminal state; looping is not a periodic-boundary condition. |
| Draft panel cannot apply | Model changed during the draft | Reopen the task against the current model. Switch tasks rather than replace the model to preserve a valid draft. |
| Pin pressure is much larger than expected | Units, loaded length, force convention, small diameter or actual high load | Check N and mm, load directions and nominal formula. Use CAD/FEA/manufacturer data for material and safety assessment. |

## Interpreting failures and diagnostics

The solver retains the successfully computed prefix and reports incomplete runs. Examine the **valid frame count** before calculating stroke, maxima or design metrics. Use **Results → Diagnostics** for scaled residuals, physical and augmented constraint rank, singular-value ratio and condition indicator. A low scaled ratio is a numerical warning for the local sampled model; by itself it cannot identify physical force transmission or guarantee that an unsampled region is regular.

1. Open **Messages** in the status bar. Read the latest error/warning and its original detailed message.
2. Open **Results → Solver log** and **Simulation status**; record the first stop/final valid sample.
3. Save the exact JSON model before changing settings. Compare initial closure and driver starts via **Run tools → Check model…**.
4. Test a smaller travel range, physically sensible masses/loads and the intended initial branch. Vary sampling/parameters in controlled experiments. A model near a singularity may require a different geometry or input strategy rather than a smaller step.
5. Run a known template. If it also fails, report the browser, source version, downloaded package type, model and exact diagnostic text.
6. Use **Results → Verify solver** for built-in numerical checks. A passing built-in test does not certify a user's mechanism, all browser interactions or hardware safety.

## Keyboard and mouse reference

Shortcuts apply in the workspace, not while typing in active numeric/text fields. Esc cancels the current tool or closes an applicable overlay. The toolbar and context menus provide equivalent actions.

| Input | Action |
| --- | --- |
| V / left click | Select, inspect; click the tree for stable target selection. |
| Shift/Ctrl + click | Extend or toggle selection; Shift-drag blank viewport for box selection. |
| Tab | Cycle overlapping eligible entities when using selection. |
| D | Drag assembled mechanism subject to constraints. |
| M | Reposition initial layout without solving constraints. |
| L, G, T | Link, ground marker, body marker. |
| U, O, K | Rectangle, circle, draw profile. |
| R, P, W | Revolute, prismatic, fixed joint. |
| Enter / Backspace | Finish profile / remove previous draft vertex. |
| Esc | Cancel command. |
| Wheel | Zoom at pointer. |
| Blank drag / middle drag / Space + drag | Pan drawing, subject to active tools and modifiers. |
| F | Fit view. |
| F2 | Rename selected object. |
| Delete | Delete selection (dependent definitions may require confirmation). |
| Ctrl+Z | Undo model edit. |
| Ctrl+Y / Ctrl+Shift+Z | Redo. |
| Ctrl+C / Ctrl+V / Ctrl+D | Copy / paste / duplicate selected subassembly. |
| Ctrl+K | Find a command. |
| Left / Right arrow | Previous / next solved frame. |
| Window-title or resize-handle arrow keys | Move / resize a floating window; Shift for smaller increments. |
| Sidebar divider drag / arrow keys | Resize the task manager; double-click resets width. |

The same left-click selection highlights an entity in the viewport and tree. A hidden/suppressed object or filter may require restoring visibility/type. Control-point and force-point picking use a target filter and do not infer the intended object if identical geometries overlap.

## Recovery and preserving work

- Use Save regularly. The JSON describes the assembly and supported instrument definitions, not frozen comparisons and full computed arrays.
- **File → Save / recover workspace…** provides local workspace recovery and revert to a loaded/saved definition where available. Revert is separate from **Run tools → Reset playback**, which only seeks the displayed solution. Keep an external JSON copy if browser storage may be cleared.
- Export numerical CSV and SVG before changing geometry. Use **Run comparison → JSON** for session-local frozen result curves and their source model definitions.
- Browser-local preferences/drafts are not automatically transferred between different websites, origins, browsers or the standalone file. Export/import JSON instead.
- Suppress is reversible and retains definitions; Delete removes definitions and supported dependent entities. Model Undo/Redo can restore edits. A replaced model can close old tasks; save the preceding model first.

## Scope of physical interpretation

The framework uses rigid planar bodies, ideal constraints, explicit applied loads, compliant elements and bounded effort feedback. It does not model 3D spatial dynamics, deformable bodies, arbitrary solid-surface collision, exact rigid impacts, static friction, contact tooth stress, arbitrary programmable control or motor electrical dynamics. Display decorations and guide extents are not material envelopes or physical limits. Forces and nominal pin loads aid analysis but are not approved structural capacities.

For experiments, cross-check analytic equations (or an independent numerical solver), model units and physical inputs. Use measured data to validate a real machine. Share a minimal illustrative reproducer rather than private research dimensions if reporting an issue publicly.
