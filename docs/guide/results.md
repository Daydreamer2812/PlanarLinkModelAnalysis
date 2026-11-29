# Results, instruments and engineering measurements

[Documentation home](../README.md) · [Quick start](quickstart.md) · [Motion and loads](motion-and-loads.md) · User guide

## Results are tied to one solved model

After Run the status identifies valid versus requested configurations, solver messages and the active analysis. Scrub the timeline to inspect a frame. Play, Pause, Once, Loop, Ping-pong and speed change only playback. Use **Run tools → Reset playback** to return to the first frame without restoring edited geometry.

If a run is incomplete, results represent the successful prefix, not the requested full range. Do not infer an extremum outside valid frames. A model edit can invalidate solved values even though instrument definitions remain. Recalculate before exporting. Cancelled runs do not fabricate missing results.

## Tutorial: create a position and velocity plot

1. Load and run Offset slider-crank (or another fully solved model). Select the Slider or the joint to inspect.
2. **Results → New plot…** opens a plot setup. Choose a quantity and target. Targets are tracked by stable entity IDs. Choose X axis as Time (s), Input position, Frame, or a compatible scalar result when needed. For a periodic or reversing input prefer Time.
3. Use **+ Series** to compare quantities. A response-versus-response plot is helpful for mechanism transmission curves. Use compatible units; force and moment are not interchangeable and should not be added.
4. Choose **Create plot** to save an instrument in the Plots workspace. Use **+ Plot** in the workspace or **Results → New plot…** to create more (up to eight). The default Grid uses responsive columns and scrolls vertically; instruments do not cover each other.
   - **Grid · all plots:** inspect several results, scroll to additional cards, or use the Instrument selector to jump to a card.
   - **Focus · one plot:** choose the instrument and expand it for detailed inspection. Click the card focus action again to return to the grid.
   - **Floating windows:** optionally return to separate movable windows; **Results → Plots workspace** restores the managed grid.
   - Use the Instrument selector and **Rename** to give a saved graph/digital meter a meaningful title.
   - **Hide:** temporarily hide the workspace without deleting saved instruments. Reopen from Results. Delete instrument removes the definition; use it only when you want to remove that graph/meter from the model.
   - Drag the workspace title or resize its corner to preserve drawing space; use Fill drawing area for analysis. These actions do not change geometry.

![Managed grid, single-plot focus, and optional floating view](../assets/results-workspace.svg)
5. Click a plot to seek a valid solved frame. Observe the marker and frame in the other charts. Export CSV to analyse data in MATLAB, Python or a spreadsheet, and SVG to obtain a vector graphic. The graph settings may persist in the model, but computed samples must be separately exported.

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
- Click a body, marker or free ground point. Inspect anchors in the Measurements tree to verify both attachments. Select the measurement and click **New plot** to graph its value. Hide/Show does not delete the definition.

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
