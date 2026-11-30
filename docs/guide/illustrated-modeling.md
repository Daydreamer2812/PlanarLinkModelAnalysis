# Illustrated modeling tutorials

[Documentation home](../README.md) · [Quick start](quickstart.md) · [Illustrated analysis tutorials](illustrated-analysis.md)

Follow these exercises from the first click to a validated assembly. The figures are original **schematic illustrations**, not screenshots or measured results. Menu names describe released commands; diagrams clarify what the controls do. Use a desktop browser and mouse. Start with a blank model when directed and save current work before loading another assembly. Each workflow specifies what should change, what remains unchanged, and what to check. Geometry is in mm, orientation in degrees, and physical quantities use labelled SI units.

## 1. Navigate the workbench and choose an example

**Goal:** identify commands, the single model manager and the simulation regions.

![Workspace orientation: commands above the canvas, one task manager at the side and a playback timeline below.](../assets/workspace.svg)

1. Open the workbench. Click **Examples** to open the example library. Choose **Offset slider-crank**. This replaces the current model; save the current assembly first if needed.
2. The top toolbar has file/edit actions and simulation controls. The secondary toolbar groups geometry, joints, elements, inputs and measurements. Hover for tooltips. **Find** (Ctrl+K) searches commands by name.
3. Click the crank, then locate its highlighted row in **Objects**. Click **Properties** for its stable ID, pose and available editing actions. Selection alone does not change the geometry.
4. Open **Motion** to display the task manager. Switch between **Objects**, **Properties** and **Tasks**, and between opened tasks. This allows target selection while retaining an unfinished draft.
5. Zoom at the cursor with the wheel, pan by dragging empty space in Select, and use **Fit** to reset the camera. Enable Grid and Snap only when useful for construction. The camera is not part of the mechanism.
6. Inspect the model tree and footer. **Messages** shows diagnostics.

**Check:** the three moving bodies and four joints of the slider–crank are present, the selected object's ID is unchanged, and navigation has not committed an edit.

## 2. Draw links, blocks and exact local markers

**Goal:** create rigid geometry with known dimensions instead of relying on pixel positions.

![Link construction with two endpoints, a body origin, local marker and exact polar dimensions.](../assets/geometry-link.svg)

1. Choose **File → New assembly**. Enable the grid and choose a snap increment, such as 5 or 10 mm. Press Esc before starting a new tool.
2. Click **Link**. Choose the first endpoint A and second endpoint B. Dragging can also define the two ends. To control length and orientation, use **Length (mm)**, **Direction (deg)** and **Place length & angle** in the tool task. The second point is relative to A.
   - Set **Direction** to Horizontal, Vertical, Absolute angle, Parallel, Perpendicular or Angle to reference, and **Length** to Specified span, Equal to link or Ratio to link. The reference-based modes use an existing straight link. Give the relative angle in degrees or the dimensionless span ratio where requested. The preview follows both restrictions; click to commit. These are drafting restrictions, not permanent motion constraints.
   - Click **Dimension** and select an existing straight link to open Construction geometry in Properties. Choose Direction (Keep, Horizontal, Vertical, Absolute angle, Parallel, Perpendicular, or Angle to reference), and Length (Specified span, Equal to link, or Ratio to link). For reference operations choose an existing straight link. Select **Hold position → Endpoint A/B**, inspect the target span and angle, and click **Apply geometry** or Enter. The selected datum remains fixed and the other link is unchanged. Attached joints may no longer close; Assemble and inspect the diagnostics. This is a construction edit, not a persistent sketch constraint or motion lock. Enable **Dims** to see dimensions together; disable it to keep the canvas uncluttered.

![Smart Dimension and bounded prismatic travel: exact link span and direction, and a rail between signed endpoints.](../assets/smart-dimension.svg)

3. For an exact point, expand **Exact coordinates / target**, choose the intended body if required, enter X and Y, then click **Use coordinates**. Keep Auto-connect snapped endpoints enabled only when existing endpoints should join automatically. Chain links continuously when constructing a series of connected links.
4. Use **Body & geometry → Block**, Rectangle or Circle for additional moving geometry. Use **Body & geometry → Ground** for a fixed attachment site, and **Body & geometry → Marker** for a named point on a body. A marker is neither a new body nor a joint.
5. Use Select and Properties to inspect body origin, orientation and markers. Rename (F2) to indicate its physical role, such as Crank or Ram. Record the stable ID as well as the name.
6. Inspect mass, body-local COM and centroidal inertia. Replace illustrative defaults with measured or CAD-derived values for engineering dynamics.

**Check:** a 100 mm link at 30° has a second endpoint 86.603 mm in X and 50 mm in Y relative to its first point. A body-local marker rotates with its body.

## 3. Create revolute, prismatic and fixed joints

**Goal:** distinguish the three basic planar constraints and avoid duplicates.

![Three basic joints: revolute pin, prismatic guide and fixed connection.](../assets/joints.svg)

1. Create two links with common endpoints and one Ground marker. If Auto-connect already created the intended R joint, do not add another pin over the same connection.
2. Choose **Revolute**, then the first body's pin point and the second body's matching point. Ground may be one body. Inspect connected A/B IDs; anchors are stored locally.
3. Choose **Prismatic** for translation with locked relative orientation. Select the guide datum on A and point on B, then define the signed guide direction as shown in the next workflow.
4. Choose **Fixed** for no relative movement. Pick a point on each of two different bodies. This constrains both anchor coincidence and relative orientation.
5. Resolve overlaps with the target selector or exact coordinates. Tab cycles Select-mode candidates; the Pick filter narrows types. Inspect the ID instead of guessing similar names.
6. Choose **Assemble**, then **Run tools → Check model…**. Confirm initial consistency, physical DOF and rank before adding a driver.

**Check:** an unconstrained planar moving body has three DOF; an independent R/P joint to Ground leaves one, and an independent fixed connection leaves zero. In closed chains use computed rank rather than counting rows blindly. Duplicate constraints may make reactions non-identifiable.

## 4. Build a signed horizontal slider from scratch

For exact rail endpoints and direct marker mating, see the [coordinate-first slider workflow](modeling.md#coordinate-first-slider-and-mate).

**Goal:** create a slider with initial absolute coordinate 50 mm and final coordinate 150 mm.

![Prismatic construction: select guide A, block B and +X; start at 50 mm and end at 150 mm.](../assets/prismatic.svg)

1. Start a new assembly. Place a Ground point A at global (0,0) mm and a Block whose origin is B at (50,0) mm. Inspect the local anchors and orientation.
2. Activate **Prismatic**. Select Ground A first, then the moving block and B origin. Guide and slider must be different bodies.
3. In the task choose **+X** (0°, pointing right). Review the signed initial coordinate and off-axis gap. Other choices include +Y, −X, −Y, Custom angle, Use A → B and Pick direction on canvas. Enter Travel min = 50 mm and Travel max = 150 mm (stroke 100 mm). Click **Create prismatic joint** to commit.
4. Inspect the P joint. This initial arrangement gives +50 mm. If negative, review which body was A and which axis was chosen.
5. Select the joint, open **Motion**, set Start to 50 mm, End to 150 mm and choose a smooth range law. If the initial coordinate differs, correct geometry or start rather than forcing an initial jump. Apply/update.
6. Set Stop time to 2 s beside Run and choose an appropriate output sample count from Settings. Select Auto or Kinematics, Assemble and Run. Open a joint-coordinate plot versus Time.
7. Verify the block retains orientation, follows the horizontal rail and reaches +150 mm.

**Check:** displacement is 100 mm, not 150 mm. The P axis is stored relative to A; a moving guide rotates its world direction. The rail endpoints are exactly min and max, giving a 100 mm stroke. Select the P joint with Dimension to edit the limits; the current coordinate is shown separately. The new interval must contain the initial pose for a valid run. Prescribed motion, dragging and forward integration cannot accept out-of-travel configurations. Simulation stops at the last valid sample if the range is exceeded; physical impact and rebound require a separate contact model and are not implied by this validity boundary.

## 5. Draw a physical profile and edit appearance

**Goal:** make planar shape data for supported geometry queries while maintaining independent styling.

![Physical polygon versus display-only appearance; body anchors remain explicit.](../assets/profiles.svg)

1. Choose **Body & geometry → Draw profile**. Click vertices successively around a simple convex or concave outline. Press Enter or click the first vertex to close. Backspace or Ctrl+Z removes a draft vertex; Esc abandons it.
2. A self-intersecting or degenerate outline should be rejected. Use a simple polygon (up to 60 vertices; no holes or splines). Rectangle is exact; Circle is polygonal.
3. Select the resulting body and specify mass, local COM coordinates and centroidal inertia. Defaults are illustrative. Mass and inertia are not inferred from a new color.
4. Open **Body & geometry → Appearance & link asset…** for the selected body. Choose a color preset or explicit color and construct a local drawing outline. Preview and apply.
5. Add markers and joints at intended body-local coordinates. If visible appearance reaches beyond the physical polygon, this does not create new anchors.
6. Run before and after an appearance-only edit and compare coordinate data.

**Check:** appearance influences display, picking and Fit, not physics, explicit contact proxies, physical profile clearance or physical DXF export. For an actual shape change, edit physical geometry.

## 6. Organize, suppress, delete and recover objects

**Goal:** use the hierarchy to review model structure and control edits.

![Selection, properties and draft tasks are separate from committed model edits.](../assets/edit-tree.svg)

1. Click a body in the viewport and locate it in **Objects**. Collapse/expand groups and use search/filter. Shift/Ctrl-click extends a selection; Shift-drag over blank space box-selects.
2. Right-click or use the object's actions menu for available commands. F2/Rename selected edits the display name, not the ID.
3. Inspect with **Select** (V). **Drag** (D) drives available motion with constraints where feasible; **Layout** (M) changes initial geometry and can make anchors inconsistent. Use Layout deliberately before Assemble.
4. Copy/paste or duplicate a supported subassembly. Inspect the new IDs and remapped internal references; do not assume external connections were copied.
5. **Suppress** temporarily excludes objects and supported dependents. Restore re-enables them. **Delete** removes objects and supported dependents. Try deletion on a disposable object. Undo/Redo are available in Edit and by Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z).
6. Open a task such as Load. Switch to Objects, choose a target, return to Tasks. Cancel abandons the draft; Apply/Update commits. Uncommitted drafts must not add physical elements.
7. Collapse/resize the sidebar for more drawing area. Applicable registered task panels can Float and Dock; canvas plots are independent.

**Check:** selection, rename and visibility are distinct from geometric edits. A committed physical edit can invalidate prior results; rerun rather than read stale curves. Use Save/recover workspace before major changes.

## 7. Set prescribed motion and time laws

**Goal:** drive an independent R or P coordinate with a reproducible program.

![Linear and smooth quintic normalized coordinate laws; duration controls real time scaling.](../assets/motion.svg)

1. Load Offset slider-crank, select Crank pivot (J1), and open **Motion**. Alternatively create a driver on a regular single-DOF mechanism.
2. Choose the independent R/P joint and confirm positive relative direction. Set start/end in deg or mm. Use **Set start from model** or the equivalent current-coordinate action when the initial pose is valid.
3. Choose Linear, Smooth quintic, Cycloidal or Cosine for range motion. For a sinusoidal program enter offset, amplitude, cycles per run and phase. For piecewise normalized motion enter ordered keyframes including 0 and 1. For multi-stage physical-time motion select **Motion sequence · timed stages**: move to an absolute or relative target in a duration or at an average rate, move at signed average rate for a duration, hold, or wait for absolute time, stage completion or another sequence’s directed coordinate arrival. See the [coordinated two-axis tutorial](motion-and-loads.md#multi-stage-motion-sequences).
4. Preview the law, confirm the first coordinate matches the assembled pose, and Apply/update. Avoid prescribing an already constrained follower independently.
5. Set Stop time and output samples in Run Settings, choose an appropriate analysis, Assemble and Run.
6. Plot joint position versus Time; add velocity and acceleration in appropriately separated units. Use Time for reversing inputs. Suppress prescribed motion to make a joint passive; a constant prescribed coordinate still constrains it.

**Check:** sequence stage durations stay in seconds if Stop time changes. For the same normalized law, doubling duration halves velocities and quarters accelerations but preserves the ideal configuration path. Playback speed does not modify dynamics. A prescribed input is a constraint, not a finite-force motor.

## 8. Apply point forces, moments and joint efforts

**Goal:** enter a load at its actual material attachment with defined direction.

![Point force, local reference, COM and moment arm.](../assets/forces.svg)

1. Load a machine demonstration such as Metal-cutting shaper. Select the target moving body and choose **Load**.
2. Choose **Point force** and target body. Select body origin, COM, marker or **Pick point** on the drawing. Check the attachment coordinates; an offset can create a moment.
3. Enter magnitude in N and direction in deg. World XY fixes direction in the world, whereas Body XY rotates it with the body. In either reference, 0° is +X and 90° is +Y.
4. Inspect the arrow. Add or Update, then find the load in the tree. A body torque is a signed free couple in N·m without a point-force lever arm.
5. For direct coordinate actuation choose an R/P joint and **Joint effort**. Enter N·m (R) or N (P) with sign defined by B versus A. Resistance uses opposing Coulomb and viscous coefficients, not a normal-force friction law.
6. Configure gravity from analysis Settings or **Dynamics → All model settings…**. For time-varying inputs configure supported constant, ramp or harmonic profiles and inspect physical time.
7. Run the loaded mechanism. Use **Force analysis → Evaluate results** to distinguish applied and required drive effort, transmitted wrench and ideal reactions.

**Check:** a point 0.1 m along +X from COM receiving +20 N in Y creates +2 N·m about COM. Kinematics alone cannot determine force reactions. Record world/body frame with each load.

## 9. Add a spring, damper, cable or travel limit

**Goal:** create compliant physical elements instead of ideal joints.

![Mechanical symbols generated from the viewport renderer.](../assets/mechanical-symbols.svg)

The zigzag is an axial spring, the spiral is a torsion spring, and the open cylinder with piston is viscous damping. Separate branches denote parallel spring and damper. Cable is solid when loaded and dashed when slack; its line is a schematic attachment, not a sagging rope. Joint-level symbols use dotted leaders to their actual joint; Coulomb-only resistance uses a friction shoe. The axial spring retains six schematic windings as its span changes; the piston travels inside a nominal cylinder (the depiction adapts at extreme strokes to avoid inventing hardware limits). The label reports signed extension ΔL or generalized joint deformation Δs/Δθ in mm or degrees. For prismatic springs/dampers the offset branch tracks the guide datum and carriage.

1. Load **Examples → Vibration & pendulums → 1 DOF · damped free vibration**, or the slider from workflow 4 with prescribed motion suppressed.
2. Choose **Dynamics → Joint spring / damper…** for an element on a signed R/P coordinate. Enter stiffness, absolute equilibrium coordinate and damping in labelled units. A P joint uses N/m and N·s/m; displayed equilibrium is in mm.
3. For two material points choose **Dynamics → Spring / damper / cable…** or **Elements → Elastic cable…**. Pick bodies and local attachment points, then rest length and elasticity/damping. Cable acts only in tension; it cannot push. Ground may be one attachment.
4. Use **Dynamics → Travel limits…** on a joint for lower/upper bounds with finite stiffness and damping. This is compliant penalty response, not exact geometric restriction.
5. Inspect initial displacement, rest length, mass and inertia. A free system at equilibrium with zero velocity and no forcing should not move. Start away from equilibrium or set admissible initial velocities under Dynamics for free oscillation.
6. Run Forward dynamics or suitable Auto. Plot displacement, velocity, spring/cable force and energy/power. Increase stiffness only with a convergence study.

**Check:** the spring acts restoratively; nonnegative damping opposes speed. Cable is slack in compression and compliant limits can admit finite penetration. These are not hard-stop or rigid-rope certificates.

## 10. Define explicit circular contact

**Goal:** use supported contact proxies within their physical limits.

![Circle–plane and circle–circle compliant contacts, illustrating normal force directions.](../assets/contact.svg)

1. Load Disk-plane contact, Disk pair contact or Industrial impact buffer. Inspect mass, inertia, geometry and initial pose.
2. Open **Dynamics → Contact…**. Select an existing element or add one. Choose supported circle–plane or circle–circle and appropriate bodies.
3. Define the local circular proxy center and radius in mm; for a plane define its datum and direction/normal according to the form. Check preview placement.
4. Enter nonnegative stiffness, damping and optional tangential resistance with displayed SI units. Avoid unrealistically high penalty stiffness without integration convergence tests.
5. Run Forward dynamics. Plot normal/tangential force, penetration/gap where available, and body motion before and after contact.
6. Suppress contact; compare the free result. Restore it and rerun. Check direction, force magnitude and energy behavior rather than relying on a plausible bounce.

**Check:** profiles alone do not produce automatic contact. Finite penetration, sliding regularization and compliant energy transfer are not exact rigid impact/sticking. Sampled Clearance is a separate geometric query.

## 11. Configure gear, belt and cam transmission

**Goal:** couple R or P coordinates analytically and inspect the resulting motion.

![Gear pair, open belt and cam/follower coordinate relations.](../assets/transmission.svg)

The canvas uses distinct tooth, belt and cam glyphs (see the symbol legend above). Specified positive pulley radii produce a closed path with exact tangent endpoints and sampled wrap arcs. If radii are unavailable or tangency is geometrically impossible, the compact belt icon is labelled ideal. Gear teeth and cam lobes are illustrative icons linked to their shaft/follower anchors; the signed ratio and cyclic lift law remain authoritative. They do not describe a verified tooth profile or a contact surface. During playback the unequal shaft spokes rotate with the solved body orientations; each belt dot advances along the closed path with signed shaft rotation times the displayed pitch radius (an illustrative phase for a radius-free ideal belt). The mark freezes on pause and reverses when the timeline is scrubbed backward. A cam output gauge beside the prismatic follower spans the configured base-to-peak lift; its moving marker uses the actual follower anchor. Moving-center belt paths are schematic and do not certify constant belt length or tension.

![Three successive solved configurations of a crossed belt, spring–damper and cam follower.](../assets/motion-symbols.svg)

1. Open Geared conveyor, Crossed belt drive or Cam-operated valve. **Demo guide** lists recommended plots. Alternatively make independent grounded R shafts or an R shaft and P follower for a cam.
2. **Elements → Gear pair…** selects two R joints, signed ratio and phase. Follower coordinate = ratio × driver coordinate + phase. Verify both initial coordinates.
3. **Elements → Belt drive…** defines ideal signed R/R coupling. Open/crossed direction and optional pulley radii affect ratio and display, not physical belt path or tension.
4. **Elements → Cam & follower…** couples an R driver to P follower. Configure base displacement, lift, rise, dwell, return and phase. Check cycle and initial lift in preview.
5. Apply one coupling; avoid redundantly prescribing both coupled joints. Set independent motion and direct run settings, Assemble and Run. Plot both shaft coordinates or follower displacement.
6. Compute signed ratio from data and compare to the chosen parameter. For cam check the coordinate against its cyclic schedule.

**Check:** a ratio −0.5 gives −180° follower travel for +360° driver travel. Gear/belt does not simulate tooth force, belt slip or tension. Cam is bilateral displacement coupling, not actual follower lift-off/contact.

## 12. Configure position feedback (PD)

**Goal:** distinguish bounded feedback from ideal motion.

![PD reference, effort law, saturation and physical joint response.](../assets/controller.svg)

1. Open a controlled oscillator or pendulum from Examples → Actuation & control. Select the controlled joint and inspect initial position and reference.
2. Choose **Dynamics → Position controller (PD)…**, target R/P joint, reference (mm/deg), proportional gain, derivative gain and maximum effort. Use advanced reference settings for optional feedforward or sinusoidal target.
3. Check physical units: P gains N/m and N·s/m, force cap N; R gains N·m/rad and N·m·s/rad, torque cap N·m.
4. Apply the controller. Suppress existing prescribed motion on this same joint for genuine bounded feedback. Confirm free DOF in Check model.
5. Set Stop time/output samples and Forward dynamics or Auto in Run Settings. Plot reference, actual motion, error, delivered effort and saturation.
6. Alter one gain, rerun and capture a frozen comparison. Observe passive coordinates when the plant is coupled.

**Check:** delivered effort must remain within its cap. Tracking error can be nonzero. This is not an ideal constraint, arbitrary state-space controller or stability certificate.

## 13. Import and regenerate models using JSON

**Goal:** exchange a versioned assembly and verify it before solving.

![JSON workflow: template or paste, validate, import and verify the interval.](../assets/json-workflow.svg)

1. Save current work. Choose **File → JSON workspace…**. Select a template, click **Use template**, inspect Model JSON.
2. Edit only known fields; retain stable unique IDs and valid body/joint/marker references. Follow [Model JSON format](../reference/model-format.md) for units and required fields. Ground retains fixed ID G.
3. Click Validate. Inspect field errors and initial warnings. Validation does not execute all requested motion frames.
4. Click Import assembly when valid. Review geometry, motion, physical elements, run settings and tree. Assemble and Run to test the intended interval.
5. Click Download JSON or Save to retain exact input. For AI setup choose **AI prompt**, copy the supplied prompt into an external AI, provide actual coordinates, dimensions, mass, cycle and loads, then paste its assembly JSON back into Model JSON. Never fill unknown engineering dimensions with unlabelled guesses.
6. On errors correct the field path or bad reference ID before import. Do not trust the model only because it renders.

**Check:** body/joint counts, IDs, units, driver range and loads match the intended model. JSON saves the definition, not all computed samples; export results separately.

## 14. Import and export DXF geometry

**Goal:** exchange supported 2D CAD entities without conflating geometry with constraints.

![DXF exchange: planar segments and closed polylines are imported before constraints are added.](../assets/dxf.svg)

1. Prepare a planar ASCII DXF of supported closed polylines and straight segments. Save current work, then open **File → DXF exchange…**.
2. Select file and explicit units. Review entity report and unsupported types. Circles may be polygonized by the supported option; nested contours are separate profiles, not holes.
3. Import. Inspect size, location and body origins. Fit. Assign mass, inertia and attachment locations separately.
4. Add appropriate joints, guide and independent motion. Assemble and Check model. DXF geometry does not transfer a general CAD assembly or physical elements.
5. Export at initial or displayed pose. For displayed pose, Run and seek a valid frame. Confirm whether output includes physical profiles or schematic segments.
6. Review exported DXF in compatible CAD or independently re-import a copy for dimensional checks. Preserve model JSON separately.

**Check:** units and axis orientations match known dimensions. This is planar DXF exchange, not arbitrary STEP assembly, spline or machining-data transfer. Appearance assets do not become physical export profiles.

## Continue to analysis

After any topology or physical edit, use model check and Assemble. [Illustrated analysis tutorials](illustrated-analysis.md) continue with run configuration, graphs, instruments, joint loads, clearance, sweeps and reproducibility. For exact fields and equations see [Model format](../reference/model-format.md) and [Numerical solvers](../reference/solvers.md).
