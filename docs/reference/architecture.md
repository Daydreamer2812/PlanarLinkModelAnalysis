# Source architecture and extension guide

[Documentation home](../README.md) · [Model format](model-format.md) · [Solver methods](solvers.md) · [Channel reference](channels.md)

PlanarLinkModelAnalysis VU1.0 is a zero-runtime-dependency, browser-based planar simulation framework. It currently uses **classic scripts with explicit ordering**, not a compiled package, public JavaScript SDK, ES module library, Node service or REST API. The stable user-facing interchange boundary is the assembly JSON. Internal function names and frame object shapes below describe the 1.0 implementation; they are not a promised stable API.

## Execution model

```text
User action / imported assembly JSON
          |
          v
 Validation -> normalization -> active model snapshot
          |
          +--> Object tree / Properties / task manager ----> viewport
          |
         Run (snapshot; model editor locked)
          |
          +--> mode resolution ("auto" or explicit mode)
          |
          +--> prescribed continuation -> differentiated motion / equilibrium
          |                       OR
          +--> free or mixed forward dynamics -> adaptive integration
          |
          v
 Result frames + physics frames + validity/diagnostic metadata
          |
          +--> synchronized playback / trace / measure / SVG scene
          +--> independent chart and digital instruments / force analysis
          +--> CSV, SVG, frozen comparison, design-study reporting
```

The shared calculation iterator is used by the worker and the cooperative local-file fallback. The browser worker is same-origin and receives a model snapshot via structured cloning. It reports progress, error or result records. The editor's active run owns a job identity; obsolete results are not published after cancellation. For file URLs, the workbench falls back to cooperative main-thread iteration instead of requiring a server. No runtime backend or CDN dependency is used by the workbench.

## Repository map

| Area | Runtime module(s) | Role |
| --- | --- | --- |
| Entry point | `index.html`, `styles.css`, `assets/*.css` | Static framework shell, controls, responsive CAD-style workspace, panel-specific style sheets |
| Compatibility | `src/compat.js` | Runtime compatibility helpers |
| Geometry and constraints | `src/kinematics.js` | Assembly checks, presets, layout, analytic joint and transmission residuals/Jacobians, rank, continuation and motion profiles |
| Force models | `src/dynamics.js`, `src/contact.js` | SI force laws, load profiles, PD, ideal reactions, explicit compliant contact, differentiated prescribed motion and equilibrium |
| Free/mixed solver | `src/forward.js` | Analytic inverse mass blocks, constraint acceleration, projection, adaptive RK4 and force records |
| Diagnostics | `src/diagnostics.js` | Scaled Jacobian spectrum, failure/coverage metrics, cached frame diagnostics |
| Calculation | `src/solver-run.js`, `src/solver-worker.js`, `src/run-workspace.js` | Shared step iterator, worker transport, progress/cancel/publication |
| State and editor | `src/app.js`, `src/editor.js`, `src/interaction.js`, `src/smart-selection.js` | Active model, transaction/history, target picks and gestures, context commands |
| Rendering and navigation | `src/scene.js`, `src/workspace.js`, `src/manager-dock.js` | Schematic SVG, model browser/gallery, one left Objects/Properties/Tasks manager |
| Settings | `src/analysis-ui.js`, `src/engineering-tools.js`, `src/force-workspace.js`, `src/motion-workspace.js`, `src/load-workspace.js`, `src/specialized-tools.js` | Mode, property, motion, load, specialized passive/active transmission and force-result tasks |
| Results | `src/plots.js`, `src/results-workspace.js`, `src/canvas-plots.js`, `src/trace.js`, `src/measurements.js` | Channels, unit grouping, scientific plots, saved instruments, trajectories, sampled envelopes and local-point measurement definitions |
| Studies | `src/study.js`, `src/study-ui.js`, `src/run-comparison.js` | Immutable one-factor case sweeps, worksheet, frozen comparison and preflight |
| Exchange | `src/json-workspace.js`, `src/cad-exchange.js`, `src/clearance.js`, `src/body-assets.js` | JSON import and AI instructions, DXF exchange (2D), sampled clearance, visual-only body asset editing |
| Discovery | `src/examples/machines.js`, `src/examples/dynamics.js`, `src/examples/robots.js`, `src/examples/catalog.js`, `src/demo-guide.js`, `src/command-layout.js`, `src/notices.js` | Guided demonstration factories, contextual result suggestions, command search and diagnostic messages |
| Bootstrap | `src/main.js` | Bind all workspaces, normalize/load initial assembly, initialize editor, render |

The authoritative script order is in the HTML entry point. Modules can define functions in a shared scope and reference definitions initialized later; preserve dependency ordering. The worker imports a smaller physics subset in its own script order.

## Core contracts

### Model boundary

- `gCheck(model)` verifies structure, identity, geometry, joint references and driver records.
- `gPhysicsCheck(model)` verifies physics options, SI inputs, contacts and force-law parameter bounds.
- `gNormalize(model)` populates defaults/marker references and maintains lifecycle-dependent definitions; it mutates the supplied object. Use a deep copy when normalization must not modify a user's current assembly.
- `gLayout(model)` returns active body order, ID-to-coordinate index and initial scaled coordinate array. Suppressed moving bodies are absent from the active layout.
- `gConstraints(model,layout,q,inputs)` returns residual, Jacobian and row metadata. A caller may omit driver input targets to form the physical constraint matrix.
- `gRunCalculation(model)` is a generator yielding calculation checkpoints and returning a result record containing resolved mode, result and physics.
- `gConsumeSteps(iterator,report)` is the synchronous internal iterator consumer used by numerical verification. It is not an asynchronous UI integration interface.

Do not call solver internals with a raw model containing broken references. Validate, copy/normalize and check explicit constraints before performing a numerical experiment.

### Result boundary

A run contains a layout, emitted configuration frames and completion status. Result frames contain scaled generalized coordinates, closure and rank metadata, driver coordinate data and (when available) physical time. Forward results also include rates and a physics object. Prescribed motion physics frames include body rates and, if equilibrium was requested, associated force, effort, transmission, energy and power records. Invalid or unidentifiable force components use nonfinite/null representations internally; user-facing CSV must leave missing values empty.

`gAdvChannels` is the internal registry of quantity key, label, unit and target kind. `gAdvBoundSpec` creates a channel for a specific target; `gAdvResolvedSpec` rejects suppressed/missing targets, and `gAdvData` binds channel records to solved frames. A chart's scalar values and XY path come from this common result data. Do not independently recompute physical results in the view or silently coerce missing data to zero.

Model edits invalidate old solved results; playback and selection should never alter topology or rerun analysis. A model instrument is a definition of a query, not a stored output array. Frozen comparison is different: it captures a sampled run so a later edit will not change that baseline.

## Local development

From repository root:

```bash
python -m http.server 8080
```

Open http://localhost:8080/ in a modern desktop browser. This is static HTTP serving, not installation or a production backend. It allows worker loading; direct index.html opening exercises the local-file fallback. No package install or build step is required for running source. Prefer testing both routes, because browsers restrict external worker creation under file URLs.

## Extending the framework

### Add an example

1. Construct a valid model in the existing preset factory (or an appropriate grouped factory). Use meaningful object IDs and exact initially closed geometry in mm/deg, with real or explicitly illustrative SI properties.
2. Register one gallery entry with a distinct key, short name and explanatory description in its factory metadata; map the ID to exactly one engineering family in `src/examples/catalog.js`. Rebuild docs with `node tools/build_catalog.cjs` then `python tools/build_docs.py`. Give users a clear analysis path and recommended output channels. Keep previews generated from the same actual model, not separate artwork.
3. If the example illustrates a physical feature, include tests or analytic references for the expected motion, closure, energy/effort, result coverage and named recommended channels.
4. Check example import/save roundtrip and ensure default graph definitions reference valid targets (available after Run). Add it to the [example catalog](examples.md).

### Add a force or transmission feature

Treat model schema, validation, activation/suppression, serialization, solver, channel output and editor as one contract. Extend the shared force law for prescribed and forward calculations consistently when supported. Keep every SI conversion and sign convention explicit. Physical constraints (which remove DOF) must remain distinct from force elements (which do not). Include analytic derivatives if a constraint is added, and test rank, redundancy, rotating references and singular cases. Provide unavailable semantics for unsupported solver modes rather than producing a plausible zero.

### Add a channel

Add an entry to the registry with engineering unit and correct target kind. Implement sample extraction from actual pose or physics records. Check array length and finite/undefined cases, selected object type, suppressed/deleted references, negative signs and export equivalence. Verify chart unit separation and numeric/digital readouts; if a quantity relies on a derivative, state analytic or sample-differentiated provenance. Save/restore and comparison must preserve the original channel ID and local point.

### Add a command/panel

Reuse selection and model-history transactions. Draft inputs should not mutate a model before Apply, and Cancel must discard them. Integrate task-manager activation/close, focus, optional Float/Dock and model replacement semantics. Check keyboard, narrow layout, actual mouse interaction, pan/zoom and absence of native text selection. Keep the viewport unavailable only for intentional modal tasks; results should remain independently positionable.

## Quality gates

A contributor should independently verify:
- Model import and save, stable IDs, local-to-world anchor consistency, empty/invalid inputs, and limits.
- Constraint Jacobian versus finite differences; rank and branch continuation of classical analytical mechanisms.
- SI balance using independent Newton/Euler or constrained reference equations; positive masses, offset COM, independent/mixed drivers, redundant reactions, dissipative power, contact limits and controller saturation.
- Results channels and exported values against emitted frames; missing samples remain missing.
- Model transaction semantics: cancel, undo/redo, suppression, dependent deletion, re-import, playback and task-draft preservation.
- Browser smoke test (local file, served source, deployment). Do not label a missing browser check as a pass.

Use the [verification evidence](solvers.md#numerical-evidence-from-the-release-baseline) and [examples](examples.md) as representative models, not proof of all possible configurations.

## Scope and versioning

Version 1.0 is a framework release of the existing validated planar workspace. The JSON conventions and documented user workflows are the compatibility focus. Internal globals, DOM IDs, generator record shapes and specialized panel internals may change; an external scripting/plugin ABI is not yet defined. The framework does not expose arbitrary code execution or remote simulation services. Contributions adding a new physical capability need explicit validation and documented limitations rather than claims of parity with all CAE solvers.
