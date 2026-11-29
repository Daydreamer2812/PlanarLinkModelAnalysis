# MechanismWorkbench

**An interactive planar multibody simulation workbench for mechanism design, motion analysis and engineering research.**

[Launch the online workbench](https://daydreamer2812.github.io/MechanismWorkbench/) · [Getting started](#getting-started) · [JSON import & AI prompt](#json-import-and-ai-prompt) · [Numerical methods](#numerical-methods) · [Verification](#verification)

`v22` · Browser-based · HTML / CSS / JavaScript · No installation or backend required

---

MechanismWorkbench provides a single engineering workspace for building rigid-body assemblies, defining joints and motion inputs, applying loads, solving constrained motion, and examining the resulting trajectories, forces and torques. It is intended for rapid mechanism prototyping, robotics research and teaching, with explicit control of model parameters and numerical results.

## Capabilities

| Modeling | Simulation | Post-processing |
| :--- | :--- | :--- |
| Rigid links, custom polygon profiles, blocks, ground and markers | Kinematics | Canvas trajectories, sampled workspace maps and orientation |
| Revolute (R), prismatic (P) and fixed (F) joints | Inverse dynamics | Linear and angular rates |
| Multiple independent motion drivers | Free and mixed forward dynamics | Actuator effort and joint reactions |
| Mass, center of mass and inertia | Quasi-static equilibrium | Transmission derivatives and diagnostics |
| Point forces, couples and gravity | Joint resistance and damping | Energy and power |
| Suppress / restore with dependency handling | Constraint SVD, rank and closure checks | Independent canvas plot windows, multi-series plots, CSV and SVG export |
| One-factor design studies | Independent case solves and failure reporting | Sortable comparison worksheet and study CSV |

The workspace includes a searchable model tree, property inspector, geometric snapping, constrained dragging, undo/redo, model reset and a searchable example library. Assemblies can be saved and reopened as JSON. Select a body or joint in the drawing or model browser with the left mouse button. Each model-browser row has a dedicated command menu; the same context is available without right-clicking. Collapsible groups keep larger assemblies navigable. Selection uses a single accent across the browser and drawing, distinct from temporary hover feedback and load annotations. Choose Mineral, Blueprint, or Graphite from the viewport toolbar; the preference is stored locally.

## Research workflow

The workbench extends the same assembly definition from geometry to numerical design evaluation:

- **Mixed motion:** prescribe independently actuated coordinates and integrate remaining passive coordinates under the applied loads. The same simulation returns required actuation effort and passive-joint reactions.
- **Numerical assessment:** distinguish mechanism mobility, redundant constraints and rank loss using the physical and augmented constraint Jacobian spectra. Jump directly to the weakest emitted frame; plot or export singular-value ratios and condition numbers.
- **Design study:** vary one parameter across independent model copies, compare sampled motion, constraint quality, drive effort and reaction force, then export the worksheet or apply a selected complete case as one undoable edit.

Related open-source projects include [PMKS+](https://github.com/PMKS-Web/PMKS) (interactive linkage, kinematics and force analysis), [Pyslvs](https://github.com/KmolYuan/Pyslvs-UI) (linkage synthesis), [Linkage Design](https://github.com/jackhale98/linkage_design) (geometric modelling and static/kinetostatic analysis), and [mecEdit](https://github.com/jauhl/mecEdit) (planar mechanisms using mec2). MechanismWorkbench prioritizes a unified constrained-dynamics and reproducible parameter-study workflow. The projects have different scopes; no head-to-head accuracy or speed superiority is claimed.

## V22 — Docked task manager and dynamics laboratory

- **Single left manager:** Objects, Properties and Tasks occupy the same sidebar. Motion, Load, mechanical elements, Force analysis, trace management, compliant Contact, controller and spring/damper editors, and compact result tools open in Tasks by default. Switch to Objects to pick a target without closing the current task, and resume an existing task using the task selector. Close returns to another open task or to the model tree.
- **Window layout:** drag the sidebar divider (or use arrow keys), double-click to reset width, or collapse it. Float docked result or setup windows when useful; use their Dock button to return them to Tasks. Graph windows, pinned instruments and curve comparison continue to use the canvas. Wide file/import, custom outline, report and design-study dialogs retain their dedicated workspace.
- **Simplified inputs:** Motion and Load are direct; Force, Torque, Joint effort and Resistance share the Load selector. Dynamics groups controllers, spring-damper elements, limits and contact; joint stiffness, rest position and viscous damping are configured together; controller tracking/feedforward fields are in an advanced disclosure; less-used initial conditions and advanced settings are available under Advanced settings.
- **Learning library:** 49 examples, including 11 new dynamics and control cases. The Dynamics & control gallery category includes free, damped, forced and PD-controlled 1-DOF oscillators; coupled free, forced and controlled 2-DOF masses; free, damped and controlled pendulums; and a passive double pendulum. Each has illustrative SI parameters, meaningful initial conditions and suggested result channels.
- **Verification:** 5,811/5,811 emitted frames for the new examples, with maximum scaled constraint closure below 1e-10; independent analytical and SI-RK4 references checked translational and angular states. These are numerical demonstrations, not manufacturer or experimental data.

## V21 — Motion, loads and contextual selection

- **Playback:** choose Once, Loop or Ping-pong in the timeline and playback speed from 0.25× to 4×. Loop and Ping-pong replay completed sampled results without recalculating. Incomplete or failed runs cannot loop. Scrubbing, pausing and replaying do not modify the model or start a new analysis.
- **Motion setup:** a dedicated movable window for prescribed revolute/prismatic motion, with a target picker, clear signed units, start/end, motion profiles, sinusoidal or keyframe programs, duration and samples, evaluated coordinate preview, and scoped plotting. Apply commits an undoable model edit; Cancel discards the draft.
- **Load setup:** a separate movable window for point force, body torque, joint effort and resistance. Choose a body or joint, pick the application point on the canvas, use magnitude and direction, select world/local coordinates and optionally set a load profile. Apply commits the draft; Cancel leaves the model unchanged.
- **Input symbols:** dashed blue open arrows show positive prescribed joint-coordinate direction; solid red-brown arrows show applied force/torque with engineering units; violet symbols identify passive elements; green vectors show computed results when enabled. The motion arrow indicates the coordinate convention, not necessarily instantaneous velocity.
- **Contextual selection:** single-click a tree row or glyph to select and highlight, then use the selection action bar or double-click to configure. The Nearby menu and Tab resolve overlaps. While picking a motion or load target, the eligible joint/body filter takes priority. Force analysis can optionally follow the selected object, or remain locked to its explicit target.
- **Analysis boundary:** these are interface and playback changes, not new motion integration or collision algorithms. Cyclic display is not a claim that a mechanism dynamically returns to the same state after one cycle.

## V20 — Machine engineering workspaces

- **Elements:** dedicated movable Gear, Belt, Cam and Cable panels. Select a joint from the canvas or tree, edit the existing element or create a new one, preview its relationship, and add scoped plots. Transmissions have their own model-tree group. The existing Contact panel remains available.
- **Force analysis:** a separate movable workspace for loads, gravity, actuation, contact, reactions, power and nominal pin checks; select a target to review sampled loads with units and jump to a peak. Unavailable or non-identifiable reactions are not reported as zero.
- **Machine library:** 38 gallery entries (including an empty assembly), with 14 new guided machine demonstrations. Select Examples → Machine demos, open one, then use **Demo guide** for the recommended analysis workflow and individual canvas plots. All examples use illustrative planar geometry and parameters, not manufacturer data.
- **Transmission models:** rotary gear and belt couplings constrain signed angular coordinates. External gears and crossed belts reverse direction; internal gears and open belts preserve direction. Pulley radii optionally determine the ratio and display the tangent geometry; the ideal constraint does not solve belt tension, slip, backlash or tooth contact. A cam couples a revolute relative angle to a prismatic relative coordinate using a continuous periodic cycloidal rise–dwell–return–dwell law. Its signed follower displacement, slope, curvature, force and input/output power can be plotted. This is a bilateral prescribed geometric transmission, not a unilateral physical cam-surface collision or lift-off model. Gear and cam reactions are unavailable when not uniquely identifiable.
- **Guided workflow:** choose a real-machine example; review the model in the tree, Run, open its associated component panel or Force analysis, and display independent results directly on the canvas. Change a parameter and rerun; use Design Study or Run comparison for reproducible comparisons.

| Machine demonstration | Engineering features |
| :--- | :--- |
| Metal-cutting shaper | Quick return, tool path, force and power |
| V-twin engine | Two piston branches, motion, pin loads |
| Beam engine pump | Rocker, slider, reaction forces |
| Toggle press | Mechanical advantage and singularity awareness |
| Servo feed table | PD tracking and force saturation |
| Forklift mast | Prismatic motion, load force and guide reactions |
| Geared conveyor | Ideal gears, belt coupling and power |
| Crossed belt drive | Reversed rotation, pulley radii and power |
| Cam-operated valve | Cycloidal lift, dwell, spring load and follower force |
| Pick-and-place arm | Independent drivers, trace and reach |
| Jib crane | Compliant tension-only cable and gravity |
| Quarter-car suspension | Spring, damping and relative response |
| Industrial impact buffer | Compliant contact and travel limit |
| Roller friction test | Circular contact, regularized friction and dissipation |

The [Working Model 2D feature reference](https://www.design-simulation.com/WM2DWeb/features.php) is a useful benchmark. V20 provides interactive planar assembly, prescribed/free/mixed motion, force/torque instruments, charts and parameter studies. It does not yet provide general curved slot constraints, automatic arbitrary-profile collision and rigid impacts, static friction/contact networks, ideal routed pulley ropes, actual cam/tooth contact, arbitrary runtime formulas and control, dedicated electromechanical motors, flexible bodies, or full commercial CAD/automation interoperability. No product parity, performance or accuracy superiority is claimed.

## V19 — Streamlined commands, link assets and diagnostic messages

- **Compact workspace:** File groups assembly import, JSON authoring, DXF exchange and local recovery; Save, Examples, Undo/Redo and Find remain direct. Run, Assemble and Results remain primary. Run tools groups model check, Design Study and playback reset. Loads & motion groups prescribed motion, effort, servo, passive elements and analysis inputs. Inspect groups point probes, traces and engineering reports. The settings dialog has three task-oriented sections rather than eleven competing tabs.
- **Link appearance:** select a moving body → Appearance (quick action/properties/context action), or Geometry → Bodies → Appearance & link asset. Pick a restrained palette or custom hex color, choose a shape preset or sketch a local polygon. The asset is defined in body-local millimetres; joints and markers remain in their original positions. Save persists it in model JSON; Apply keeps an unchanged solved run available. Standard model-wide Undo/Redo restores edits and invalidates the cached solve, so rerun if needed.
- **Geometry boundary:** `body.appearance = {color:"#6D8497", outline:[[x,y], ...]}` is optional display metadata (3–60 simple local vertices). The displayed asset affects rendering, picking and visual Fit, not mass, centroid, inertia, constraints, contact, physical clearance or DXF. A physical polygon still uses `kind:"profile"` and `outline` on the body. Only one simple closed polygon is supported; round templates are tessellated, with no holes or exact arcs. Do not infer structural or collision verification from a display outline.
- **Messages:** the status line and Messages history use consistent severity, categorized diagnostic identifiers and plain action-oriented summaries. Details preserve the original solver/validation message; copy or save the diagnostic history. Cancel and incomplete runs are distinguished from success and errors.
- **Example:** Styled slider-crank uses the same physical mechanism as Offset slider-crank, with editable local assets and color overrides. It has no new physical dimensions or loads.

## V18 — Feedback actuation, pair contact and comparative studies

- **Position servo:** Loads & motion → Position servo configures a force/torque-limited PD controller on a revolute or prismatic joint, with constant or sinusoidal position reference. Gain units are SI; target units are degrees/mm. Actual coordinate is solved from the dynamics. Signed feedforward plus feedback is clamped to ±maximum effort. It is not an ideal prescribed motion constraint. Plot reference, error, velocity error, unclipped command, applied effort, saturation and power. If the same joint also has prescribed motion, that motion remains ideal; the reported additional drive effort acts separately. Design Study supports servo tuning parameters and reports sampled peak tracking error, delivered effort and clipped-sample fraction separately from prescribed-drive metrics.
- **Two-body circle contact:** Loads & motion → Contact supports explicit circular proxies on two bodies (including a fixed second body), as well as V17 disk/fixed-plane. Both bodies receive equal and opposite contact forces at one common world point. The normal points from B toward A, the tangent is +90° CCW; plotted X/Y forces act on A. Penalty stiffness, damping and regularized sliding friction determine response. Finite penetration is expected; proxies are not automatic shape collision or a rigid impulse model.
- **Tension-only cable:** Loads & motion → Spring / cable now supports compliant axial cable/tether elements between two body-local points. The element is slack at/below rest length and cannot push; stiffness and damping act when stretched. Plot tensile force, extension, slack state and energy/power. Not an ideal inextensible rope, pulley routing or bending model.
- **Run comparison:** Results → Run comparison, or Compare on an instrument, captures the selected channel and horizontal axis from a completed or partial solve. Change a parameter, Run, then capture another curve. Up to eight session-local frozen series retain their own samples and exact assembly definitions. Same quantity, units and axis are required; no resampling/interpolation/extrapolation across runs. CSV is long-form; SVG overlays curves; JSON includes the source model, channel and raw samples. Save the comparison before closing the page.
- **Model check:** Run tools → Check model shows physical and driven ranks, mobility, residuals, start-coordinate differences, mass properties, duration, gravity and warnings before solving. Click a body or joint to inspect it; use Assemble or Analysis setup. This is a read-only initial configuration audit, not a full-motion or collision certificate.
- **Three new examples:** Position servo, Disk pair compliant collision, Cable-limited slider. All use illustrative dimensions/laws and are included in the JSON dialog.

## V17 — Joint loads, programmed actuation and compliant contact

- **Joint load report:** after a loaded solve, choose Inspect → Joint load report for sampled peak resultant force, signed maximum-absolute couple, nominal pin pressure and nominal direct shear. Click a peak to seek that exact solved frame. CSV includes the frame/time and valid sample count.
- **Joint instruments:** select a joint → Joint loads, choose global or body-B local force components, resultant, direction, moment or P-guide transverse/axial loading. Prescribed actuator effort and ideal constraint reaction remain distinct. Rotating guide axes follow body A; reported joint force/couple acts **on B at the B anchor**. Total includes identified prescribed/applied joint actions, spring, resistance, stops and ideal rotary gear couples; a gear does not model tooth forces. Ambiguous reactions remain undefined.
- **Nominal pin checks:** enter the optional R-joint pin diameter d (mm), effective loaded engagement L (mm) and number of direct shear planes n (1 or 2). The plotted average projected pressure is F/(dL) MPa and average direct pin shear is 4F/(nπd²) MPa, where F is the radial planar resultant in N. These omit bending, torsion, stress concentration, lubrication, fatigue, axial/out-of-plane loading and actual material/bearing capacity; they are not FEA or safety certification.
- **Motion editor:** each driver may retain legacy start/end motion, select its own monotone law, use a sinusoidal coordinate or define 2–200 numeric keyframes. A live preview shows min/max coordinate. Programmed runs have uniformly spaced physical-time samples, analytic velocities and accelerations, and branch continuation at internal critical times. Keyframes use C² quintic ease, zero velocity/acceleration at each knot. Other legacy drivers share the run duration, but may follow different programs. No user code is evaluated.
- **Circle–plane contact:** define a circular proxy on a moving body and an infinite fixed plane. Unilateral spring–damper normal force permits finite penetration; regularized sliding friction is optional. The solver applies both resultant force and the moment at the contact point and reports normal/tangential force, gap/penetration, slip, energy and dissipation. This is an explicit compliant contact element, not arbitrary profile collision, a hard impulse, static friction or enforced rolling.
- **Body instruments and study:** COM linear and angular momentum, net dynamic force and moment, plus geometry-aware pin and contact parameters and sampled peak joint loading in design studies. Dynamic net loads are unavailable in kinematic and quasi-static modes.
- **Examples:** Reciprocating linkage · pin loads and Compliant disk-plane rebound demonstrate the new workflows. Synthetic dimensions are not design recommendations.

The joint force and moment tools cover the measurement workflow documented in the [Working Model 2D feature reference](https://www.design-simulation.com/WM2DWeb/features.php), while the pin checks and parameter study provide a reproducible engineering workflow. No commercial-solver parity or structural verification is asserted.

## V16 — Interactive engineering workspace

- **Build and connect:** compact tool groups, contextual object actions, multi-selection, box selection, copy/paste, duplicate and reflect subassemblies. Internal joints, drivers and supported attached loads are remapped; external connections are not silently copied. Edit link span directly. Drawing rectangles creates exact polygon geometry; circles use a disclosed 48-vertex polygon approximation. Shared anchors can be joined quickly with an explicit pin action.
- **Run and review:** Run calculates and starts playback; Run/Pause reuses the cached solution only for an unchanged model. Frame stepping and playback Reset leave the assembly intact. Revert is intentionally separate. The command finder is available with Ctrl+K.
- **Measure:** select a body, joint, trace or measurement and choose a channel from Measure. Persistent graphs and digital readouts use stable target IDs; select a scalar channel as X for a response-versus-response plot. Invalidated results show no stale data. Combine two scalar channels using +, −, × or ÷ (compatible units for addition/subtraction; zero denominator is unavailable). Export measured series as CSV/SVG.
- **Engineering:** configure prescribed coordinates, initial velocities, springs, axial spring-dampers, time-dependent loads, compliant travel limits, ideal gear couplings, vector overlays and on-canvas parameter sliders. Sliders commit an undoable parameter update and optionally recalculate; they are not closed-loop runtime controls. Local draft recovery does not upload your model.
- **CAD exchange:** import ASCII DXF closed polylines and straight link segments using explicit units. Optional circle polygonization is clearly identified. Export actual profile outlines and schematic pin axes in an R2000 DXF at the initial or displayed pose. Unsupported entity types are reported rather than silently interpreted. Nested contours are independent profiles, not holes.
- **Clearance:** scan actual profile polygons at the available solver frames for intersection, containment, touching and boundary separation; exclude directly joined pairs if desired. No collision forces are generated. Schematic links and blocks are not physical profile geometry.

### Elastic components, stops and load profiles

All lengths and anchor coordinates saved in mm; rotations saved in deg. Internal length and angular velocities, loads and stiffness use SI. `body.vx0`, `vy0` are requested global COM velocities (m/s); `omega0` is requested spin (rad/s). A projected initial velocity can differ from the request because of joint closure. `physics.springs` uses `{joint, stiffness, rest}` (N/m or N·m/rad, absolute signed mm or deg). `physics.connectors` uses `{id,name,A,B,ax,ay,bx,by,stiffness,damping,rest}` (local attachment coordinates mm, rest mm, N/m and N·s/m). `physics.stops` uses `{joint,min,max,stiffness,damping}` (absolute signed bounds, SI stiffness/damping). `physics.gears` uses `{id,name,jointA,jointB,ratio,phase}`: the ideal unwrapped relative joint coordinates obey θB = ratio × θA + phase (deg). Both joints must be revolute. This does not model tooth geometry/contact, backlash or center distance. Compliant stops use nonadhesive unilateral force; they allow finite penetration and are not rigid impacts. Zero-length axial connectors with undefined direction are rejected if active force is required.

A point load or joint effort may define a scalar `profile` (`constant`, `ramp`, `harmonic`). Ramp interpolates `startScale` to `endScale` during the analysis; harmonic uses `bias + amplitude*sin(2*pi*frequency*time + phase)` with frequency Hz and phase deg. The multiplier scales the complete reference wrench/effort. Prescribed motion offers linear, quintic smooth, cycloidal and half-cosine time laws. Spring and stop potential energies are included in total potential; dissipation is included in resistance power. Do not treat compliant-stop penetration as validated hardware deformation.

## Getting started

### Run online

Open [MechanismWorkbench on GitHub Pages](https://daydreamer2812.github.io/MechanismWorkbench/) in a desktop browser. No account, dependency installation or server setup is necessary.

### Run locally

```bash
git clone https://github.com/Daydreamer2812/MechanismWorkbench.git
cd MechanismWorkbench
```

Open `index.html` directly, or use a local HTTP server:

```bash
python -m http.server 8080
```

Then visit [http://localhost:8080](http://localhost:8080). The application uses local static assets and does not require a build step, package manager or external runtime service.

### First simulation

1. Open **Examples** and select **Offset slider-crank**.
2. Inspect the bodies and joints in the model browser. Click an object to select it, then use its **⋯** action menu or quick actions. Double-click to inspect its properties.
3. Open **Motion settings** in the model browser to configure prescribed motion. Click the analysis-mode indicator to configure the analysis and loads.
4. Click **Assemble** to solve the initial constraints, then **Run** to calculate the motion. Run shows a calculation dialog without resizing the drawing or opening a results window. Use the transport controls to scrub or play the solution.
5. Open **Results → Current plot setup**. Choose a body or use **Probe** to select a measurement point, then use **Setup** to configure the channels and axes.
6. Use **+ Series** to compare measurements. Click **Create plot** to keep an independent chart on the canvas; open New plot again and create another chart to compare different quantities. Export SVG or CSV from each chart.
7. Open **Results → Diagnostics** for Jacobian spectra and run coverage, **Results → Solution table** for tabular values, or **Run tools → Design study** to compare independent parameter variants.

### JSON import and AI prompt

The **File → JSON workspace** command opens a local import workspace. It does not call an AI service or upload assemblies.

1. Choose a template and click **Use template**, then **Download JSON** or **Copy JSON**. Thirty templates (including 14 machine demonstrations) include slider-driven and crank-driven examples, styled slider-crank, four-bar, serial arm, force-driven and mixed dynamics, springs, stops, gears, joint loads, disk-plane and disk-pair contact, servo, cable and an empty assembly. The slider-driven template includes a trace and distance/angle instruments. Machine templates preserve the same model definitions as the gallery.
2. Switch to **AI prompt**, copy the supplied modeling instructions, and give an external AI your mechanism description, dimensioned drawing, input and output requirements.
3. Paste the returned JSON object (or a single fenced JSON block) into **Model JSON**. Click **Validate**. The validator checks the format and references, initial closure and prescribed coordinates, local rank-based mobility and driver count. Warnings do not prevent importing a schema-valid model; correct them before interpreting results. It is not a full motion verification.
4. Click **Import assembly**, then **Assemble** and **Run**. Inspect solver diagnostics and plot the required quantities. File-based **Open** and **Save** remain available. **Use current model** copies the current assembly JSON into this workspace without modifying the model.

#### Assembly data contract

| Key | Contents |
| :--- | :--- |
| `name` | Model title |
| `bodies` | Ground `G` and moving rigid bodies: `id,name,x,y,a,kind,markers`; optional mass kg, local COM mm, centroidal inertia kg·m², initial COM velocity m/s and spin rad/s, physical profile outline, optional visual-only appearance |
| `joints` | `id,name,type,A,B,ax,ay,bx,by,axis,rel`; `R`, `P`, `F`; optional `am,bm` local marker IDs and visual guide span |
| `drive`, `drives` | Primary `{joint,start,end,steps}`, additional independent `{joint,start,end}`; absolute joint coordinates, shared samples and duration |
| `physics` | Mode, seconds, linear, quintic smooth, cycloidal or half-cosine law, gravity m/s², body loads, signed joint efforts, resistance, springs, axial connectors and compliant joint stops |
| `probe`, `probeLocal`, `probeMarker` | Tracked body and optional local point or marker |
| `traces` | Body-local points `{id,name,body,local,visible,envelope}` |
| `measurements`, `measureSerial` | Distance (2 points), angle (A, vertex V, B); points `{body,local}`, stable MS ID, visibility |

The body origin `x,y` is in world mm; `a` is its world rotation in degrees, positive CCW. A body's markers, joint anchors, outline, force application points and measurement points are body-local mm. For a world point \(p\), its local coordinates are \(R(-a)(p-[x,y]^T)\). For ground `G` at zero pose, local and world coordinates coincide.

A minimal importable horizontal slider example (illustrative dimensions):

```json
{
  "name": "Horizontal slider",
  "bodies": [
    {"id":"G","name":"Ground","x":0,"y":0,"a":0},
    {"id":"B1","name":"Slider","x":50,"y":0,"a":0,
     "kind":"block","markers":[{"id":"M1","x":0,"y":0}]}
  ],
  "joints": [
    {"id":"J1","name":"Guide","type":"P","A":"G","B":"B1",
     "ax":0,"ay":0,"bx":0,"by":0,"axis":0,"rel":0}
  ],
  "drive":{"joint":"J1","start":50,"end":150,"steps":101},
  "drives":[],
  "physics":{"mode":"kinematics","duration":2,"law":"smooth",
             "gravity":[0,0],"loads":[],"efforts":[],"resistances":[]},
  "probe":"B1",
  "traces":[{"id":"TR1","name":"Slider path","body":"B1","local":[0,0],
             "visible":true,"envelope":false}],
  "measurements":[{"id":"MS1","name":"Distance","type":"distance","visible":true,
                   "points":[{"body":"G","local":[0,0]},
                             {"body":"B1","local":[0,0]}]}],
  "measureSerial":1
}
```

This is an absolute guide-coordinate command from 50 to 150 mm (100 mm travel), not a command from 0 to 100 mm. For a revolute drive, start/end are signed relative body angles in degrees. With no prescribed input, use an empty joint ID, positive mass/inertia and physical loads for forward analysis. Do not put arbitrary equations or code into JSON. Instruments created in the UI are saved with the assembly. Use the full **AI prompt** in the app for the fields, limits and geometry checks.

### Create a prismatic joint manually

1. Choose **Prismatic** (P). Select the guide datum **A** first: a point on a fixed or moving guide body. On empty canvas this is a ground point.
2. Select **B**, a point on the sliding body, different from A's body. An overlap menu resolves ambiguous targets; alternatively use **Exact coordinates / target** to select the body and enter the world coordinates.
3. In Properties choose the positive direction **+X**, **+Y**, **−X**, **−Y**, enter a custom global angle, or choose **Use A → B**. For an arbitrary direction, enable **Pick direction on canvas** and click a direction from A. The dashed arrow previews positive travel; the panel reports initial signed coordinate, local A-axis and any off-axis gap.
4. Click **Create prismatic joint** (the direction click itself never creates the joint). **Back** reselects the slider and Esc cancels. Assemble closes an off-axis gap without changing the selected body-local anchors.
5. Select the joint and assign **Motion** if it is an input; the initial driver coordinate is calculated from its geometry. Configure start/end and Run.

The P constraint allows only translation along the positive/negative guide direction and fixes relative orientation. A is the guide frame and B is the moving relative slider. The JSON field `axis` is the direction **relative to body A's local +X** (global angle minus A's initial angle), and `rel` is the locked angle `B.a - A.a`. A and B anchor points can be separated along the axis. For fixed ground, +X is 0°, +Y is 90°, −X is 180°, −Y is −90°. Visual guide extents do not act as hard travel limits.

### Canvas result windows

- Run and playback are independent of analysis windows. No bottom dock or automatic plot opening reduces the drawing area.
- **Run** calculates in a background worker and shows an English calculation dialog with actual sample counts, current solver stage, elapsed time and Cancel. Opening the HTML directly from disk uses the same solver in cooperative calculation batches. The previous results remain available after cancellation.
- The timeline reserves its space even before a solution is available. Running retains the current camera and zoom; use **Fit** when you want to frame the entire solved range.
- The **Results** menu opens Motion plot, Solution table, Diagnostics, Simulation status, Solver log and Theory independently. **Traces** also opens as a floating tool.
- Drag any window by its title bar; drag its lower-right corner to resize. Minimize, maximize/restore or close each window independently. Windows remain within the drawing area. The viewport scale does not change when opening or moving a window.
- Pin up to eight independent plots. Each preserves its selected measurement, axes and style; all use the current solved frames and synchronized playback cursor. Click a chart to seek a valid frame. Instrument definitions survive reruns, ordinary edits, save/reopen and undo. No stale sample values are drawn after an edit invalidates the solution; a removed reference remains unavailable.
- Plot setup stays collapsed until needed. Every chart adapts its layout to the available window width and height. The model tree and transport remain accessible.

To construct a new mechanism, start with **New**, place bodies and ground markers, define joints, configure driving motion or applied effort, then assemble and run. Save the model as JSON before replacing it.

### Object management

- Click a body, joint, load or trace on the canvas or in the Model Browser. The selected object is highlighted on both surfaces; a trace cursor wins over overlapping body geometry, and repeated click or Tab cycles nearby objects.
- Press **F2** or use the Rename toolbar command or row menu; edit the name in Properties. Stable IDs remain separate from editable names. New joints are named from their type and connected bodies; load and motion names identify their target.
- Press **Delete**, use the toolbar trash icon, the row trash icon, or the selected object's Delete button. Deleting a body or joint confirms its dependent entities; attached drivers, loads and traces are removed when their referenced objects are deleted. Ground and the model root cannot be deleted. Ctrl+Z restores the edit; geometry/physics deletion invalidates the previous solve.
- **Suppress** retains the object in the model, excluding it from analysis. **Hide** on a trace only controls display; it does not modify the mechanism or invalidate the solution.

### Custom rigid bodies

1. Click **Profile** (K), then click successive vertices on the XY plane. Grid snapping and exact coordinates are available.
2. Click the first vertex or press Enter to close and create a body. Backspace or Ctrl+Z removes the last draft vertex; Esc cancels. A finished profile is one undoable edit.
3. Use **Revolute**, **Prismatic** or **Fixed** to connect the profile to another body or ground. Select existing markers, profile vertices, edge midpoints or points on the body; hold Ctrl to pick freely.
4. Set body mass, center of mass and centroidal inertia as needed. The initial profile mass is an illustrative 1 kg and the inertia is computed for a uniform thin lamina. The profile is a rigid body, not a finite-element mesh. The current polygon tool supports simple closed convex or concave outlines up to 60 vertices (no holes, splines or material contact).

### Canvas trace and workspace overlays

- **Trace point** adds a persistent body-local measuring point, without changing the solver or opening another plot. Run the simulation to display its world-space path. Add up to 12 points; their definitions are stored in JSON and support undo/redo. The Traces branch contains stable TR IDs and automatic names based on each attached body and local marker. Old JSON traces without IDs are upgraded on load.
- Click a trace marker or a visible path (or select **Traces** in the Pick filter), then inspect its properties or use the tree/quick actions to rename it, modify local coordinates, plot the point, delete it or show/hide its path. Open the floating **Traces** window to show/hide paths, enable a **Hull**, remove a point, add the current probe or export samples as CSV. A path includes valid emitted configurations only; gaps are not connected.
- **Map range** independently samples one or two active prescribed driver ranges, 17 values per driver (17 or 289 combinations), using the assembled model as a continuation seed. This is a separate kinematic computation, not a time simulation, and requires the number of independent drivers to match the mechanism DOF. Invalid, ill-conditioned or excessively discontinuous configurations are omitted; valid sample count is reported. Mapping can be canceled. Maps are regenerated after model changes.
- A convex hull of sampled world coordinates is a visual envelope only. It can cover unreachable interior points; a curve or grid does not establish full continuous reachability, collision clearance or branch completeness. Simulation trace and range-map rows have distinct CSV sample kinds and coordinates in mm.

### Distance and angle instruments

- Choose **Measure ▾ → Distance** and select two points, or **Angle** and select ray point A, vertex V, then ray point B. Click a moving body/marker to attach a local point or blank canvas for a fixed ground point. Overlapping attachments can be chosen explicitly.
- Measurements are non-constraining, stored in model JSON, selectable on canvas and in the **Measurements** tree group. Rename, hide/show or delete them independently. Values update as playback moves.
- Distance is the Euclidean world-space separation in mm. Angle is the unsigned included A–V–B angle (0–180°); zero-length rays produce undefined samples, not zeros.
- Use **New plot** from a measurement to create its own chart immediately. **Results → New plot…** configures other channels; **Create plot** keeps each configuration independently on canvas, with Time/Input/Frame axis, synchronized cursor and CSV/SVG export. **Results → Tile plots** arranges the open charts. Invalid or suppressed targets remain unavailable.

## Analysis modes

| Mode | Inputs and assumptions | Primary outputs |
| :--- | :--- | :--- |
| **Kinematics** | Geometry, constraints, prescribed independent motion | Position, velocity, acceleration and transmission derivatives |
| **Inverse dynamics** | Prescribed motion, mass properties and loads | Required actuation effort, joint reactions, energy and power |
| **Forward dynamics** | Initial assembled configuration, positive mass/inertia, applied loads; zero or fewer independent prescribed drivers than assembly DOF | Free or mixed time response, reaction loads and prescribed actuator efforts |
| **Quasi-static** | Prescribed configuration sequence and loads; inertia neglected | Equilibrium effort and reactions at each valid configuration |

**Auto** selects an analysis based on active nonzero loads and prescribed motion:

- No applied load, gravity or resistance → Kinematics.
- Active load with fully prescribed independent motion → Inverse dynamics.
- Active load with free coordinates (including partially prescribed motion) → Forward dynamics.

The appropriate mode can also be selected manually. A prescribed driver determines the motion in inverse dynamics; applying additional force does not change that trajectory. In forward dynamics, applied forces determine the response of the free coordinates. Any independent prescribed motions are enforced at position, velocity and acceleration level. A fully prescribed model belongs in inverse dynamics, rather than forward integration.

### Loads and resistance

Select a link and click **+ Force**, use its model-browser action menu, or use the **Force** command and click directly on the drawing. With Snap enabled, the preview and placement share the same body-local attachment; endpoints, midpoint and the centerline of a narrow collinear link are preferred. Hold Ctrl to pick freely. Blank space and drafting labels cannot create a load. The selected load exposes magnitude and direction, with quick axis-direction buttons; exact local coordinates, Cartesian force components and coordinate frame remain available under **Advanced**. Click an existing force or moment glyph to reopen that load's editor. Resistance and signed joint effort can be added from a selected R/P joint.


- Body-point forces specified in global or body-local coordinates.
- Body couples and signed relative joint force / torque.
- Gravity, body mass, center of mass and centroidal moment of inertia.
- Revolute and prismatic joint resistance: kinetic Coulomb and linear viscous terms.

| Joint | Coulomb effort | Viscous coefficient |
| :--- | :--- | :--- |
| Revolute | N·m | N·m·s/rad |
| Prismatic | N | N·s/m |

Suppressing a body temporarily disables its incident joints, dependent drivers and loads. An individually suppressed entity retains its definition and can be restored; suppression is stored in the assembly and supports undo/redo.

### Design studies

Click **Study** in the simulation toolbar. Select a model parameter, enter a start/end range and choose the number of cases and samples per case. The available parameters are generated from the active model: motion start/end/travel, local body geometry scale, mass and inertia, duration and gravity, load magnitude, joint effort and resistance coefficients.

The study uses an immutable assembly snapshot and independently solves each variant from the original initial pose as a branch seed. Local geometry scales its profile outline, body markers, joint anchors, COM, point loads, local probe and trace points; it does **not** rescale mass or inertia. Cases may be infeasible on the original branch. Use explicit fixed analysis mode when comparing different load magnitudes; otherwise Auto may choose different analysis types across cases.

Up to 31 cases and 401 output samples per case are supported. Cancel stops between cases. A selectable metric trend shows complete samples and distinguishes partial results; the result table (Overview, Motion, Loads, Numerical and All metrics) reports complete/partial/failed/invalid status, sample count, closure, minimum sampled singular-value ratios, point stroke, path length, separate rotary and linear actuation peaks, joint reaction-force peaks and elapsed compute time. Undefined or non-identifiable values are left blank. Apply a complete case to change only its investigated parameter; original motion settings and sample count remain intact, and the edit can be undone. CSV exports include parameter units and solver messages.

## Example library

Seventeen assembled mechanisms and one empty assembly are included.

| Category | Examples |
| :--- | :--- |
| Closed-loop linkages | Four-bar rocker, Grashof crank-rocker, parallelogram, toggle |
| Motion conversion | Offset slider-crank, Scotch yoke, elliptic trammel, crank and slotted lever (quick return), ideal rotary gear pair |
| Open-chain systems | RR robotic arm, simple pendulum, double pendulum |
| Force-driven systems | Gravity-driven pendulum, force-driven damped slider, moving-support pendulum, spring-damper oscillator, compliant travel stops |

All example dimensions, mass properties and loads are illustrative. Try the **gravity-driven pendulum** or **force-driven damped slider** to explore forward dynamics without a prescribed motion driver. The **moving-support pendulum** demonstrates mixed dynamics: a prescribed carriage translation drives a passive, gravity-loaded damped hinge.

## Interaction reference

| Control | Action |
| :--- | :--- |
| Left click / `V` | Select in the viewport or model browser without changing geometry; show object-specific quick actions |
| Left click **⋯** | Open contextual commands for the model-browser object |
| Double-click a model-browser row | Inspect its properties or configuration |
| Click a model-browser group heading | Expand / collapse the group |
| `D` | Drag an assembled mechanism under its constraints |
| `M` | Edit initial layout without solving joint constraints |
| `L` / `G` / `T` | Create link / ground marker / body marker |
| `K` / Enter / Backspace | Draw profile / finish polygon / remove last draft vertex |
| Window title drag / corner drag | Move / resize an independent canvas window |
| Window title arrow keys / resize-handle arrow keys | Move / resize with keyboard; Shift for smaller increments |
| Results → New plot / Create plot | Configure one plot / keep its settings in a separate synchronized canvas chart |
| Trace point → body | Track a point; click it or its path or select its Traces tree row |
| F2 | Rename selected object via Properties |
| Delete / toolbar or tree trash icon | Delete selected object; Ctrl+Z restores |
| Pick → Traces | Select trace points and paths without hitting bodies or joints |
| `R` / `P` / `W` | Create revolute / guided prismatic / fixed joint |
| File → JSON workspace | Paste or validate model JSON, copy AI prompt, download template |
| Mouse wheel | Zoom at pointer |
| Middle drag / Space + drag | Pan viewport |
| `F` / `Esc` | Fit view / cancel command |
| Left click load glyph | Edit the specific load |
| Ctrl + click in Force tool | Free point placement on the chosen body |
| Right-click object / model-browser row | Context menu, including suppress / restore |
| `Ctrl+Z` / `Ctrl+Y` / `Ctrl+Shift+Z` | Undo / redo |
| Run tools → Reset playback | Return to first simulation frame without modifying model |
| File → Save / recover workspace → Revert | Restore last loaded or saved definition; undoable |
| Shift/Ctrl + click, Shift + blank drag | Multi-select, box select |
| Ctrl+C / Ctrl+V / Ctrl+D | Copy, paste, duplicate selected assembly |
| Ctrl+K | Find command |
| Select body → Appearance | Local asset editor and fill color (display only) |
| Messages | Review and export session diagnostic history |
| Left/Right arrow | Previous/next simulation frame |

## Numerical methods

The planar rigid-body model uses position and orientation coordinates for each moving body, with holonomic constraints representing R/P/F joints. At a conceptual level, the kinematic system is

$$
\Phi(q,t)=0,\qquad J=\frac{\partial\Phi}{\partial q}.
$$

The corresponding force balance can be expressed, using a consistent reaction sign convention, as

$$
M(q)\ddot q=Q(q,\dot q,t)+J^{\mathsf T}\lambda.
$$

- **Kinematics:** constraint assembly and continuation, analytic constraint Jacobians, and differentiated constraints for rates.
- **Inverse dynamics:** equilibrium along the prescribed trajectory, including inertial effects, applied wrenches and joint resistance. Quasi-static analysis neglects inertia.
- **Forward dynamics:** constrained acceleration solve, adaptive fourth-order Runge–Kutta integration with step doubling, and position/velocity projection. For mixed motion, the time-dependent motion-constraint targets are evaluated at every integration stage. Entered initial COM linear velocities and body spin are projected onto active velocity constraints using the mass metric. A zero request defaults to the prescribed-compatible minimum-energy state. Prescribed-only analyses derive velocity from the commands instead. The solver requires positive body mass and centroidal inertia.

For prescribed motion rows, the solver enforces their exact time-dependent right-hand sides together with the physical joint constraints. For the remaining coordinates, the constrained mass system determines acceleration and reaction multipliers. Driver effort is additional effort after known user loads; total effort includes any explicitly applied joint effort.

### Constraint spectrum

Let $J_p$ denote the physical joint Jacobian and $J_a$ the same Jacobian augmented by active prescribed-motion rows. For each solved configuration, a direct one-sided Jacobi SVD computes singular values, with translational coordinates scaled by 100 mm and rotational coordinates in radians. The reported ratio is

$$
\rho = \frac{\sigma_{\min}}{\sigma_{\max}},\qquad \kappa_2=\frac{1}{\rho}.
$$

The ratio considers the smaller matrix dimension; structural coordinate nullity is reported separately. Rank is evaluated relative to the largest singular value with a diagnostic numerical tolerance. Condition is left undefined at numerical rank loss or for empty equations. This is a **coordinate-scaled, local** conditioning metric, not a force transmission index or a continuous-travel safety guarantee. The diagnostics view distinguishes sampled rank drop from a solver stop, where the rejected configuration is not available. Large audits compute in event-loop time slices and cache the result for plotting/export.

The forward solver regularizes kinetic Coulomb resistance as

$$
e_r(v)=-C\tanh(v/\varepsilon)-Bv,
$$

where $v$ is the signed relative joint speed, $C$ is the specified Coulomb effort, $B$ is the viscous coefficient, and $\varepsilon=0.001$ in the corresponding SI speed unit.

Geometry is entered in millimetres and degrees; physical calculations use SI units. The solver checks constraint rank and closure, stops on detected singularity or integration failure, and preserves the valid solution prefix. Redundant constraint reactions are not reported as unique values when they cannot be identified.

## Source architecture

```text
MechanismWorkbench/
├── index.html                      # Workbench and controls
├── styles.css                      # Layout and engineering visual system
├── src/
│   ├── compat.js                   # Compatibility helpers
│   ├── kinematics.js               # Topology, constraints, Jacobian, continuation
│   ├── dynamics.js                 # Motion laws and prescribed-motion equilibrium
│   ├── forward.js                  # Free and mixed constrained time integration
│   ├── diagnostics.js              # Physical and augmented Jacobian spectra
│   ├── study.js                    # Immutable one-factor parameter cases
│   ├── trace.js                    # Body-local traces and independent workspace sampling
│   ├── app.js                      # Application state and simulation commands
│   ├── editor.js                   # Geometry and joint creation tools
│   ├── interaction.js              # Pointer, keyboard and history handling
│   ├── scene.js                    # Mechanism schematic rendering
│   ├── workspace.js                # Model tree, inspector and example gallery
│   ├── plots.js                    # Results, measurement traces and export
│   ├── analysis-ui.js              # Physics and analysis configuration
│   ├── study-ui.js                 # Study worksheet and interaction
│   ├── results-workspace.js        # Independent non-modal canvas window manager
│   ├── canvas-plots.js             # Independent live result charts
│   ├── measurements.js             # Body-local distance and angle instruments
│   ├── solver-run.js               # Shared stepped calculation pipeline
│   ├── solver-worker.js            # Same-origin background computation
│   ├── run-workspace.js            # Calculation status and cancel lifecycle
│   ├── contact.js                  # Explicit circle-plane and circle-circle contact
│   ├── run-comparison.js           # Frozen comparison curves and initial model audit
│   ├── machine-examples.js         # Guided real-machine example models
│   ├── dynamics-examples.js        # Free, forced and controlled dynamics examples
│   ├── demo-guide.js               # Contextual example workflows and plots
│   ├── specialized-tools.js        # Gear, belt, cam and cable workspaces
│   ├── force-workspace.js          # Force analysis and result review
│   ├── motion-workspace.js         # Draft-first prescribed motion editor
│   ├── load-workspace.js           # Draft-first force and joint load editor
│   ├── smart-selection.js          # Context actions and eligible target picking
│   ├── manager-dock.js             # Single sidebar and task lifecycle
│   ├── json-workspace.js           # Assembly templates, description prompt and import validation
│   └── main.js                     # Final workbench initialization
├── assets/
│   ├── results-workspace.css       # Non-modal result windows and chart styles
│   ├── specialized-tools.css       # Element panel styles
│   ├── force-workspace.css          # Force analysis workspace styles
│   ├── motion-workspace.css         # Motion setup styles
│   ├── load-workspace.css           # Load setup styles
│   ├── smart-selection.css          # Contextual selection bar styles
│   ├── manager-dock.css             # Integrated task manager
│   ├── tree-manager.css             # Model tree hierarchy and actions
│   └── legacy-manager.css           # Docked engineering/contact forms
├── reference/
│   └── offset-slider-crank.html    # Standalone historical reference study
├── .nojekyll
└── README.md
```

The static scripts share application scope and are loaded in an explicit order in [`index.html`](index.html). Preserve that order when modifying the source. The public repository contains runnable web source and documentation; private development and test artifacts are maintained separately.

## Verification

Open **Results → Verify** to run the built-in reference checks. Results are written to the solver log.

The JSON starter templates were validated through the same import checks and solver: slider-driven 241/241, crank-driven 361/361, four-bar 281/281, RR arm 241/241, force-driven slider 181/181, mixed dynamics 241/241, spring-damper oscillator 241/241, compliant travel stops 241/241, ideal rotary gear pair 241/241, reciprocating pin loads 361/361, disk-plane 401/401, disk pair 401/401, servo-slider 321/321, cable-slider 321/321 samples. The empty template intentionally has no motion. V20 additionally validates all 14 machine model imports and 4,454/4,454 emitted simulation frames with maximum scaled constraint closure below 1e-10, plus finite recommended plot channels. These are numerical checks of the idealized models, not validation of real machines.

Reference cases cover:

- Analytical slider-crank and Scotch-yoke displacement and finite-difference Jacobian checks.
- Two-driver RR arm pose and constrained dragging.
- Detection of infeasible travel and the near-singular toggle configuration.
- Quasi-static slider actuation and support reaction.
- Closure of the classical mechanism examples.
- Forward-dynamics integration, dissipative resistance power and suppression dependencies.
- Mixed prescribed/free dynamics, rectangular Jacobian SVD and an independent damped-slider design-study reference.

The numerical core was additionally tested with independent numerical and interaction regression checks. Representative results for the shipped example settings:

| Test | Observed result |
| :--- | :--- |
| Built-in reference suite | 20/20 passed |
| Offset slider-crank sweep | 361/361 frames; max. scaled closure residual $9.62\times10^{-11}$ |
| Gravity-driven pendulum | 241/241 frames |
| Force-driven damped slider | 181/181 frames; analytical position error $2.49\times10^{-11}$ m |
| Moving-support pendulum | 241/241 frames; max. scaled closure $4.14\times10^{-11}$; instantaneous power residual $1.67\times10^{-16}$ W |
| Direct Jacobian SVD | 21 independent NumPy/LAPACK comparisons, max. normalized absolute singular-value error $8.55\times10^{-15}$ |
| V13 circular point trace | 361/361 samples; max analytic position error $1.75\times10^{-10}$ mm |
| V13 independent RR workspace map | 289/289 valid sampled configurations; max analytic endpoint error $1.77\times10^{-9}$ mm |

These are numerical verification results for the bundled models, not experimental validation or a guarantee for arbitrary assemblies.

## Scope and limitations

MechanismWorkbench models **planar rigid bodies with ideal holonomic joints and explicit compliant forces**. It is not a general rigid-impact/contact engine: no automatic general body collision detection or response, rigid impacts, static friction, stick-slip, exact rigid stops, curved-slot/cam contact, flexible solids or 3D dynamics. Explicit circular-proxy–fixed-plane and circle–circle contact are compliant and support only regularized sliding friction. Sampled polygon clearance does not certify collision-free continuous motion or out-of-plane assembly. The DXF subset does not interpret splines, arcs, blocks, holes or binary DXF; circles use optional polygon approximations. General expression scripting (beyond safe two-channel arithmetic), arbitrary runtime controllers and direct external co-simulation are not implemented. The supported closed-loop actuator is a bounded, predefined PD law, not a general controller programming environment. The cable is compliant, tension-only and explicitly connected; no inextensible rope/pulley constraints. Drivers must be independent. The trace hull is not a certified reachable region. Single-factor sampled studies are not global optimization. A full Working Model 2D feature/accuracy equivalence is not claimed.

The intended use is research exploration and education, not certified engineering design verification. Independently validate model geometry, physical parameters, load cases, convergence and safety-critical results before applying them to a real mechanism.

## Feedback

[Report an issue](https://github.com/Daydreamer2812/MechanismWorkbench/issues) with a minimal model JSON, analysis mode, steps to reproduce, expected result and actual solver log. For numerical discrepancies, include the analytical or experimental reference and the units used.

**Maintainer:** [Daydreamer2812](https://github.com/Daydreamer2812)
