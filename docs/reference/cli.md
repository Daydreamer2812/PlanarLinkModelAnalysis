# Headless command-line analysis

PlanarLinkModelAnalysis's browser-independent runner uses exactly the same model parser, normalization, constraint equations, dynamics integrator, and stepped calculation pipeline as the workbench. It is suitable for scripted experiments and post-processing without a browser or server. You need **Node.js 18 or newer** and a copy of the complete source tree; the single-file browser edition does not contain the CLI. No npm packages or build step are needed.

## Command synopsis

Run from the source directory, or provide an absolute path to `tools/run-model.cjs`:

```bash
node tools/run-model.cjs --list
node tools/run-model.cjs --example ID [--out FILE.json] [--csv FILE.csv]
node tools/run-model.cjs --model FILE.json [--out FILE.json] [--csv FILE.csv]
node tools/run-model.cjs --help
```

| Option | Purpose |
| --- | --- |
| `--list` | List the 114 curated gallery IDs, names, and categories as tab-separated rows. |
| `--example ID` | Run a named gallery preset, e.g. `slider`, `machine-shaper`, `dyn-msd-damped`. Unknown IDs are rejected, not treated as blank models. |
| `--model FILE.json` | Read an exported assembly JSON using the same schema and validation as the UI. Exactly one of `--model` or `--example` is required. |
| `--out FILE.json` | Save the analysis result envelope to a new file. Without this option, the JSON goes to standard output. |
| `--csv FILE.csv` | Also create a long-form body time-series CSV in SI units. |
| `--help` | Print command help. |

Output parent directories must exist. Existing files, including the supplied model file, are never overwritten; choose a new path. The CLI logs the summary to standard error so standard output can be piped as JSON. Imported text is parsed as JSON data, never executed as JavaScript. The workbench's 2 MB model-text limit remains in effect.

## Run a reproducible dynamics example

```bash
node tools/run-model.cjs --example dyn-msd-damped --out damped-result.json --csv damped-body.csv
```

Expected summary (for VU1.0's bundled parameters):

```text
forward: 501/501 valid frames (complete); 501 emitted, 501 valid prefix.
```

The mass–spring–damper example has a mass of 1.5 kg, stiffness 45 N/m, damping 2.2 N·s/m, equilibrium origin `x=0.2 m`, and initial displacement 0.055 m from equilibrium. In the body CSV, select body `B1` and plot `x_m - 0.2` against `time_s`; this is the oscillator's displacement in metres, not the absolute body-origin position. Use `vx_m_s` for the velocity. The same result envelope contains the connector record and energy/power diagnostics. Export `model` from the result envelope to a separate assembly JSON file to replay the example, or use an assembly saved in the web app.

Example for a model created in the graphical workbench:

```bash
node tools/run-model.cjs --model my-assembly.json --out my-run.json --csv my-bodies.csv
```

If you change parameters or create your own cases, save a distinct assembly file and invoke one CLI process per case. The CLI does not silently run a parameter sweep or choose another assembly branch. It uses the model's configured duration, sample count, drivers, physical elements, and explicit or automatic mode.

## JSON result envelope

The `linkodyne.analysis/1` envelope is the retained legacy format identifier, kept stable for downstream consumers after the project rename. This is a result export, **not** itself an import-ready assembly; use its nested `model` property for import.

| Top-level key | Meaning |
| --- | --- |
| `schema`, `version` | Result format identifier `linkodyne.analysis/1` and software version `1.0.0`. |
| `source` | The chosen gallery `example` ID or the supplied `modelFile` basename. |
| `units` | Unit conventions for model, body series, inputs, dimensionless closure, and detailed physics. |
| `mode` | Resolved mode: `kinematics`, `quasistatic`, `inverse`, or `forward`. |
| `model` | Validated, normalized assembly in its original model units (mm, deg, SI physical parameters). |
| `coverage` | Complete/incomplete status, requested/emitted/valid/prefix frame counts, geometry and analysis messages, maximum scaled closure residual (null if none available). |
| `bodyIds` | Ordered active body IDs, including ground `G`. Suppressed bodies are excluded. |
| `frames` | Array of emitted samples (including any unsuccessful sample the solver actually returned). Frame number is one-based; failure does not fabricate the missing tail. |

Each sample has:

- `frame`, `time_s`, `geometryOk`, `analysisOk`, and `valid` (`geometryOk && analysisOk`). `solutionStatus` and `positionOnly` distinguish verified positional samples at/near a branch crossing from regular samples. A position-only frame may be valid for kinematics, but its unavailable rates and loads are null. Time is the solver sample's physical time, not necessarily equally spaced for a prescribed geometric sweep with a non-linear time law. If unavailable, it is `null`.
- `closureResidualScaled`, `physicalDOF`, `remainingDOF`, `pivotRatio`, `iterations` are solver diagnostics. The closure residual is scaled and dimensionless (100 mm length scale); the pivot ratio is a rank/conditioning indicator, not an exact singular value or force ratio.
- `inputs` maps active prescribed joint IDs to `{value, unit}` (`deg` for revolute, `mm` for prismatic). This is the **prescribed target**, not necessarily the measured motion of a free or feedback-controlled joint. Unprescribed joints need not appear.
- `body` maps active IDs to portable, explicitly unit-suffixed body fields. `x_m`, `y_m`, `theta_rad` are assembled world coordinates of the body origin. `vx_m_s`, `vy_m_s`, `omega_rad_s`, `ax_m_s2`, `ay_m_s2`, `alpha_rad_s2` are origin derivatives and angular rates. `com_x_m`, `com_y_m`, `com_vx_m_s`, `com_vy_m_s`, `com_ax_m_s2`, `com_ay_m_s2` are centre-of-mass quantities. `mass_kg`, `inertia_kg_m2` give the normalized inertial properties (ground has no finite mass/inertia). `applied_fx_N`, `applied_fy_N`, `applied_torque_Nm` give known applied resultant and moment about the origin, not constraint reaction. `inertia_fx_N`, `inertia_fy_N`, `inertia_torque_Nm` give the calculated inertia resultant and moment when the mode computes them. For unavailable fields, the value is `null`; for unsuccessful physics samples, the portable body record preserves only an available assembled pose, not unsupported rates or wrenches.
- `physics` preserves the native solver's detailed record (or `null` if unavailable), including `ok`, `reason`, `mode`, `body`, `joint`, `driver`, `load`, `gear`, `connector`, contact-specific records, energy and power. Inspect `analysisOk` and the relevant `unique` flags first. Constraint forces/moments and known efforts are distinct. Native body geometry/rates are SI; forces in N, moments in N·m, energies in J, powers in W. Joint efforts use N for P and N·m for R; relative joint speeds use m/s or rad/s. There are documented mixed-unit feature fields, for example `controllerTarget` and `controllerError` (mm or deg), `controllerTargetSpeed` (m/s or rad/s), and `camClosureMm` (mm). Native feature-specific records may omit inapplicable fields. See the [result channel reference](channels.md) for interpretation and [solver reference](solvers.md) for diagnostics. This raw object is an internal diagnostic payload, not a promise that every native implementation field is a stable API.

Nonfinite values are serialized as JSON `null` rather than fabricated zeros. A reaction reported as non-unique or missing must not be interpreted as zero. Kinematics can have fully valid positions and rates while all dynamic forces remain unavailable. Illustrative normalized mass and inertia defaults must be replaced with measured/derived mass properties for physical predictions.

## CSV body time series

The long-format CSV has one row per emitted frame per active body (including ground), with these columns:

```text
frame,time_s,geometry_ok,analysis_ok,body_id,x_m,y_m,theta_rad,
vx_m_s,vy_m_s,omega_rad_s,ax_m_s2,ay_m_s2,alpha_rad_s2,
com_x_m,com_y_m,com_vx_m_s,com_vy_m_s,com_ax_m_s2,com_ay_m_s2,
mass_kg,inertia_kg_m2,applied_fx_N,applied_fy_N,applied_torque_Nm,
inertia_fx_N,inertia_fy_N,inertia_torque_Nm,solution_status,position_only
```

The displayed wrapping above is for readability; the actual header appears on one line. Empty cells represent unavailable values, not zeros. Angles are radians. Filter `geometry_ok=true`, `analysis_ok=true`, and the desired `body_id`; exclude `position_only=true` for rates and loads. Coverage includes `positionOnlyFrames` and `singularEvents`; a required decision is reported in `coverage.branchRequest`. Rerun with `--branch-choice EVENT_ID:smooth` or `EVENT_ID:switch`, using the event ID from that report (comma-separated for multiple events). Without a choice the solver exits 2 at the valid prefix; complete kinematics may include position-only samples. A closed initial pose on a failed solve is not evidence of a valid continuation branch. Reaction forces and detailed controller/connector results are in result JSON, not this body CSV. The browser provides channel-specific plot CSV and SVG exports as well.

For a MATLAB post-processing example:

```matlab
T = readtable('damped-body.csv');
idx = string(T.body_id) == "B1" & string(T.geometry_ok) == "true" & string(T.analysis_ok) == "true";
plot(T.time_s(idx), T.x_m(idx) - 0.2);
grid on; xlabel('Time (s)'); ylabel('Displacement (m)');
```

MATLAB may infer Boolean columns differently by release; if necessary, inspect `T.Properties.VariableNames` and the inferred data types, then convert the validity fields explicitly. No MATLAB, Python, or external package is required by the CLI itself.

## Failure and coverage

| Exit code | Interpretation |
| --- | --- |
| `0` | Complete solve (all requested geometry and analysis frames valid), or successful `--list`/`--help`. |
| `1` | Bad argument, unreadable or invalid model, output-path error, or unexpected engine exception. No successful result is claimed. |
| `2` | Incomplete solve. The CLI still writes the emitted result and optional CSV; inspect `coverage`, all frame flags, and solver messages before using it. |

Try the intentional singularity/travel-limit example:

```bash
node tools/run-model.cjs --example toggle --out toggle-result.json
```

VU1.0 typically emits 135 valid frames of the 161 requested, then stops before the infeasible configuration. It exits **2**. `coverage.validPrefixFrames` counts uninterrupted valid samples starting at frame 1; `coverage.validFrames` counts all valid samples (which can differ if the geometry solve succeeds but an intervening physics sample is invalid). Do not extrapolate the remaining motion or replace missing values with zeros. Complete status does not imply collision-free or mechanically safe motion between discrete output poses.

If a model fails, follow [troubleshooting](../guide/troubleshooting.md): check model shape, driver independence, initial closure, load and inertia units, step size, and contact stiffness. A failed CLI invocation or incomplete result is not a certified physical conclusion.

### Archived examples

The 105 historical Brown parameter IDs (see [archive](brown-catalog.md)) remain valid with `--example`, but only representative cases are listed by `--list`. The prior `asset-demo` and `double-pendulum` IDs are also retained. Existing assembly JSON and the legacy result schema are unaffected.
