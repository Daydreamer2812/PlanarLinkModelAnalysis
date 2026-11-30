# Results, instruments and engineering measurements

[Documentation home](../README.md) · [Quick start](quickstart.md) · [Motion and loads](motion-and-loads.md) · User guide

## Results are tied to one solved model

After Run the status identifies valid versus requested configurations, solver messages and the active analysis. Scrub the timeline to inspect a frame. Play, Pause, Once, Loop, Ping-pong and speed change only playback. Use **Run tools → Reset playback** to return to the first frame without restoring edited geometry.

If a run is incomplete, results represent the successful prefix, not the requested full range. Do not infer an extremum outside valid frames. A model edit can invalidate solved values even though instrument definitions remain. Recalculate before exporting. Cancelled runs do not fabricate missing results.

## Tutorial: configure a custom XY plot

![Independent X and Y selection with separate unit panels](../assets/plot-builder.svg)

1. Load and run Offset slider-crank (or another fully solved model).
2. Open **Results → New plot…**. X defaults to Time and Y is empty. Click any active object in the model tree or canvas, or choose it from the **Object** dropdown. The signal list follows the selected object. Alternatively, use its context menu **Plot signals (X / Y)…**.
3. For example, select the crank joint, then click **X** next to *Relative joint position*. Select the slider body and click **+ Y** next to *X position*. Select another body/measurement/load or **Simulation / environment**, then click X or + Y beside any compatible scalar signal. Use the search box to find signals by name or unit. For body point quantities choose origin, a marker or the tracked point. X stays fixed while switching sources; the model probe and simulation settings are not changed. Click Time to reset the horizontal axis, × to remove an individual Y curve, or Clear to start again. A spatial *Point trajectory* is a separate equal-scale X/Y path (Y only), not a scalar.
4. Same-unit curves are overlaid in one panel; incompatible units automatically have separate panels sharing the horizontal coordinate. Open **Appearance & calculated signals** to choose line, markers, or both, set an optional title or combine two scalar Y signals. Custom XY curves retain the original simulation frame sequence; an input that reverses is not sorted numerically. Click near a plotted sample to seek its frame.
5. **Create plot** saves an instrument. Use **+ Plot** in the workspace or **Results → New plot…** to make another (up to eight instruments; up to 12 series each). Choose **Merge plots**, check at least two source instruments, then select the desired **Common X axis**. A shared scalar X is selected automatically; differing X definitions require an explicit choice. Choose time, input, frame, a source’s custom X, or a scalar Y signal from the selected charts. Duplicate bound channels are included only once. Keep originals (default) or choose Merge & replace selected to replace them in a single reversible edit. Use **Edit copy** on a saved instrument to reuse its configuration.
6. The workspace offers:
   - **Grid · all plots:** responsive columns and a vertical scrollbar; use the Instrument selector to jump to a chart.
   - **Focus · one plot:** inspect one result in detail.
   - **Floating windows:** optional independent windows; return via **Results → Plots workspace**.
   - **Rename** and **Hide:** set a descriptive title or temporarily hide charts, without deleting any definitions.
7. Export **CSV** and **SVG** from the exact graph. CSV rows retain frame, time, input, custom X and selected Y values with units; missing/unidentified values stay blank. Save the assembly JSON to preserve settings (numerical samples are recalculated on Run).

![Managed grid, single-plot focus, and optional floating view](../assets/results-workspace.svg)

**Examples:** crank angle → slider position (kinematic transmission); slider displacement → driver effort (load curve); position X → velocity X (phase diagram); relative angle → torque (joint effort curve). Choose a physics mode that actually provides the requested Y quantities. A kinematic-only run cannot identify physical forces.

| Channel group | Uses | Units |
| --- | --- | --- |
| Body/probe motion | World X,Y, orientation, velocity, acceleration, path | mm, deg and displayed rate units |
| Relative joint coordinate | Signed R rotation or P displacement and rates | deg/mm; rates as labelled |
| Load and drive | Applied point force, torque, prescribed actuation, resistance, spring/cable | N and N·m separately |
| Reaction / transmitted wrench | Pin resultant, world components, guide-normal/axial load, couple | N or N·m |
| Controller | Reference, error, velocity error, unclipped/delivered effort, saturation | mm or deg, N or N·m, status |
| Energy and power | Kinetic, potential, total energy, mechanical powers | J, W |
| Numerical diagnostics | Scaled residual, rank, singular values, condition estimates | diagnostic scalings; not physical force |

Read the unit displayed beside the actual quantity rather than interpreting all velocities as SI or all angles as radians. Some channels require a loaded dynamic solve. Unavailable, undefined or non-identifiable values remain blank/gapped rather than being converted to zero.

A **digital meter** shows a channel at the current frame. For a derived scalar quantity use the supported +, −, × or ÷ operators with valid inputs; addition/subtraction require matching physical units, and division by zero is undefined. Derived quantities are measurements, not solver constraints.

## Trace a point and estimate swept workspace

1. Select **Inspect → Trace point**, or use the relevant quick action. Pick an attachment on a body or marker using snapping/exact placement as appropriate.
2. Run the model. The traced path comprises the point's world coordinates at valid emitted samples. The point remains fixed in *body-local* coordinates; motion moves the marker with the rigid body.
3. Open **Inspect → Manage traces…** (dockable task). Add/remove points, show/hide paths, display Hull or export CSV. Up to 12 persistent traces are supported.
4. To select a path despite overlapping geometry, select Pick → Traces then click it, or use the Traces tree group. Rename or inspect its local attachment; enable visibility as needed.

**Map range** separately samples one or two active prescribed-driver ranges using 17 values per driver (17 or 289 combinations). It starts from the assembled branch and omits unaccepted configurations, with counts reported; this is an independent kinematic map, not the dynamic time response. The independent driver count must match the physical DOF. A convex hull of sampled points is only a visual envelope: it may contain unreachable interior points and cannot certify continuous reachability, safe clearance or complete branch coverage.

## Distance and included angle

- **Measure → Distance:** pick two points. The measurement reports Euclidean separation in mm at the displayed frame.
- **Measure → Angle:** pick A, vertex V, then B; the angle between VA and VB is the unsigned included angle from 0° to 180°. A zero-length ray is undefined.
- Click a body, marker or free ground point. Inspect anchors in the Measurements tree to verify both attachments. Select the measurement and click **New graph** for an immediate time plot, or **Plot X/Y…** to assign it to either axis. Hide/Show does not delete the definition.

These instruments do not constrain the geometry. The distance is not necessarily a slider's signed axial coordinate; the included angle is not necessarily a signed joint coordinate.

## Force analysis

Open **Force analysis** and use **Set up** to apply loads or inspect target properties. After a loaded solve choose **Evaluate results**. Select a joint/body from the **Result target** list, use the highlighted target or toggle **Follow canvas / tree selection**. The table lists Current, Peak |·| and a plot action. A peak is the signed value at the emitted sample of greatest absolute magnitude; clicking the value seeks to that frame. Export the result series for an independent maximum check.

Joint force and reaction channels have a definite convention: force/couple on body B at its B anchor. World XY or local/guide components depend on the selected channel. The ideal constraint reaction is distinct from applied joint effort and required prescribed actuation. A transmitted wrench combines applicable identified terms; a redundant constraint may prevent unique reaction identification. Kinematic-only motion has no physically determined forces.

### Nominal pin checks

**Inspect → Joint load report…** presents sampled resultant force, nominal average projected bearing pressure and direct shear estimates after a loaded solve. Enter optional joint pin dimensions d (diameter in mm), L (loaded length in mm) and n=1 or 2 shear planes. For planar radial resultant F in N:

$$
p_\mathrm{avg}=\frac{F}{dL},\qquad
\tau_\mathrm{avg}=\frac{4F}{n\pi d^2}
$$

Both are N/mm² (MPa). This ignores bending, stress concentration, fatigue, wear, material nonlinearities and out-of-plane forces. These numbers are nominal screening indicators, not FEA or an approved bearing rating. Always check input mass, gravity, joint sign, engagement length and unit consistency.

## Solver diagnostics and reproducibility

Use **Results → Diagnostics**, **Solver log**, **Solution table**, and **Simulation status**. Track physical rank, driven rank, valid-frame coverage, closure residual, and the minimum sampled scaled SVD ratio. A low value indicates local coordinate-scaled conditioning, not automatically a known mechanical advantage or proof of singularity avoidance. The rightmost emitted frame may stop before a failed configuration. See [Troubleshooting](troubleshooting.md).

A reproducible result bundle includes:

1. Exact source/release version and chosen example or saved assembly JSON.
2. Physical units, coordinate/sign definitions and analysis mode.
3. Initial conditions, prescribed laws, parameters, duration and sample count.
4. Output CSV with quantity, target, horizontal axis and unit; SVG only for illustration.
5. Solver status, valid coverage, diagnostic tolerances/residuals and reference calculation where available.

For comparing runs go to [Parameter studies](studies.md).
