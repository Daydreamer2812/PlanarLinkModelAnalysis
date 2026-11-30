# Motion, applied loads and physical elements

[Documentation home](../README.md) · [Quick start](quickstart.md) · [Modeling](modeling.md) · User guide

## Select the analysis

Choose the analysis-mode indicator next to Assemble. Start from the regular physical DOF, not the number of visible moving links.

| Mode | Required model | What determines motion? | Main results |
| --- | --- | --- | --- |
| Kinematics | Enough independent prescribed coordinates to determine the assembly along the range | Constraints and prescribed coordinates | Position, velocity, acceleration, Jacobian diagnostics |
| Inverse dynamics | Fully prescribed motion, mass/inertia, applied loads | Prescribed coordinates regardless of applied loads | Additional required actuation, ideal reactions, identified powers and energies |
| Forward dynamics | An assembled initial pose, positive mass/inertia, free or partially prescribed coordinates and physical inputs | Time integration of the remaining free coordinates | Free motion, reactions, required prescribed effort for mixed motion |
| Quasi-static | Prescribed configuration sequence and applied loads | Prescribed coordinates; inertia omitted from equilibrium | Equilibrium effort and reactions, not transient inertial effects |

Under **Auto**, a load-free model using prescribed coordinates selects kinematics; active loading with all independent coordinates prescribed selects inverse dynamics; loading with passive freedom selects forward dynamics. Adding gravity, a nonzero load or a spring can change the selected analysis. Initial velocities or active elastic elements can also require dynamics. Select the mode explicitly when comparing experiments or when a physically free but unloaded model must integrate inertial motion. A prescribed driver is not a force source: applying a load to a fully prescribed mechanism changes the required effort, not its trajectory.

## Set simulation time from the toolbar

![Simulation settings](../assets/run-settings.svg)

1. Type the stop time in seconds beside **Run**. Press Enter or leave the field to apply. The start time is fixed at zero.
2. Click **Settings**. Choose output samples (2–2001 including both endpoints) or uniform output interval. A requested interval of 0.03 s for a 4 s run gives 135 samples and an actual interval of 4/134 ≈ 0.02985 s. The interval is rounded down by selecting a sufficiently large sample count so the final sample is exactly the stop time.
3. Choose the analysis mode, then **Apply** (save settings without calculating) or **Apply & Run**. A change invalidates old results; Undo restores the previous model settings.
4. Interval mode preserves physical motion laws, converting legacy nonlinear ranges to equivalent time-programmed ranges if necessary. Sample-count mode preserves existing input-uniform legacy sweeps. Forward dynamics always integrates with adaptive internal steps; output intervals are not fixed integration steps or tolerance settings.

## Prescribed motion

1. Select an active R/P joint in the tree or viewport and click **Motion**. Choose the coordinate, or use the selection/pick controls. The direction preview is the positive coordinate convention, not measured instantaneous velocity.
2. Use the initial-coordinate action to avoid an unintended jump. Set a range start and end in deg (R) or mm (P). Enter the shared run duration in seconds and output sample count. On an R joint, continuous coordinates can span complete revolutions.
3. Choose a time law: linear (constant coordinate rate), smooth quintic, cycloidal, or half-cosine. For a sinusoidal reference use offset, amplitude, cycles per run and phase. For piecewise specified motion enter strictly ordered normalized keyframes including endpoints 0 and 1. Keyframes use C² quintic transitions with zero first and second derivative at knots.
4. Check the coordinate preview. Apply/update the motion to commit one undoable edit. Suppress or remove it when the joint should become passive.
5. Run and compare the joint-coordinate plot. The input coordinate and physical time are different axes; use Time when motion reverses or oscillates.

For normalized profiles, changing the duration changes velocities and accelerations even if the configuration path is unchanged: for equal normalized motion, velocities scale as 1/T and accelerations as 1/T². More output samples provide denser observation, not necessarily a smaller internal integration step.

## Multi-stage motion sequences

Choose **Motion → Definition → Motion sequence · timed stages** to build an ordered list of stages in **physical seconds**. Select a stage to edit it; add, duplicate, reorder or remove stages. The start coordinate can be the actual initial pose. Each stage starts at the previous endpoint; the end time and coordinate are calculated from its settings.

| Stage | Input | Completion |
| --- | --- | --- |
| Move in duration | Absolute coordinate or signed relative increment; duration (s) | At the requested coordinate and time |
| Move to target at mean speed | Absolute coordinate or signed increment; positive average rate (deg/s or mm/s) | At the target; duration = distance / average rate |
| Move at mean rate for duration | Signed average rate; duration (s) | At the requested time; displacement = average rate × duration |
| Hold position | Duration (s) | Retain the preceding coordinate |

R uses positive CCW and negative CW relative to body A; P uses signed axial mm. No wrapping at 360°: +360° and 0° are different unwrapped commands. All moves use smooth quintic **rest-to-rest** transitions: velocity and acceleration vanish at boundaries. The indicated rate is average, not constant; peak speed is 1.875 times the average magnitude. A stage finishing at a target or time is a deterministic planned transition, not a feedback-triggered event on a measured passive joint.

### Coordinate two independent axes

![Two-axis physical-time sequence: rotary direction reversal and linear-axis dwell/extension/return.](../assets/motion-sequence.svg)

Try **Examples → PR rail-mounted rotary positioner**. Its initial coordinates are J1 = 72 mm and J2 = −62°. Set Stop time to 4 s and use these stages:

| Time (s) | J1 linear stage | J2 rotary stage |
| --- | --- | --- |
| 0–1 | Hold at 72 mm | Move at −45 deg/s average for 1 s (CW; end −107°) |
| 1–2 | Move relative +25 mm in 1 s (end 97 mm) | Hold at −107° |
| 2–3 | Hold at 97 mm | Move to absolute −62° in 1 s (CCW) |
| 3–4 | Move relative −25 mm at average rate 25 mm/s | Hold at −62° (automatic or explicit) |

1. Open Motion, choose J1, select Motion sequence · timed stages and start at the initial pose. Enter the four J1 stages; update motion.
2. Select J2, choose Motion sequence · timed stages, set its initial coordinate and enter the three moving/hold stages. Update motion.
3. Inspect the coordinated timeline; both profiles share the same physical times. Click **Extend to longest active sequence** if Stop time is too short; this changes the draft and is saved by Update motion. An axis that finishes early holds its last coordinate; increasing Stop time does **not** stretch sequence stages. A shorter run truncates them deliberately.
4. Assemble and Run. Plot each joint coordinate, speed and acceleration versus **Time (s)**. The time-axis previews are stage commands, not guaranteed feasible mechanism trajectories. Check closure and travel limits. The editor validates the whole P program; the solver rejects any executed configuration outside travel limits.

Only independent actuators should be prescribed. A gear, cam or closed linkage may already constrain a follower coordinate. Prescribing it independently can add redundant or inconsistent equations.

## Load setup

Select a moving body or R/P joint, click **Load** and choose the load type.

| Load type | Target | Required inputs |
| --- | --- | --- |
| Point force | Active moving body | Magnitude N, direction deg, reference frame, local attachment point |
| Body torque | Active moving body | Signed moment N·m |
| Joint effort | Active R/P joint | Signed torque N·m (R) or force N (P) |
| Resistance | Active R/P joint | Kinetic Coulomb effort, viscous coefficient |

For a point force, choose World XY for a spatially fixed direction or Body XY for a force direction that rotates with the body. Select a marker, body origin, center of mass or custom body-local point; **Pick point** selects an attachment on the drawing. The body remains the target, even when the attachment is off the centroid. The action creates a wrench with a moment arm about the centroid. Set angle 0° for +X or 90° for +Y, positive CCW. The vector preview displays the reference components. An additional free couple and time-dependent law can be configured in the advanced fields.

For a joint effort the sign refers to the relative B-versus-A coordinate. A force on a guide is not automatically the same as a world force on the slider if the guide rotates. An ideal constraint reaction is not an applied actuator effort.

Resistance uses a regularized kinetic model

$$
e_r(v)=-C\tanh(v/\varepsilon)-Bv,\qquad\varepsilon=0.001\ \mathrm{(SI\ speed)}.
$$

C and B must be nonnegative. For a pin, velocity is rad/s, C is N·m and B is N·m·s/rad; for a guide, velocity is m/s, C is N and B is N·s/m. The sign opposes coordinate speed, so power e_r v is non-positive. It does not model sticking/static friction or load-dependent friction.

Apply the draft using **Add load** or **Update load**. Cancel leaves the model unchanged. Select an existing load glyph or tree row to configure it. If geometry or the model changed while editing, reopen the task rather than applying stale data.

The **Dynamics → Advanced settings** commands additionally expose initial velocities, time-dependent loads and all model settings. Enter body-global initial COM velocity (m/s), spin (rad/s) and gravity (m/s²). Requested initial velocities are projected to satisfy active constraints in a forward solve; actual initial velocities can differ. Constant, linear ramp and harmonic load profiles multiply the reference load. For harmonic input use bias + amplitude sin(2π f t + phase), f in Hz, phase in deg.

## Passive and transmission elements

| Command | Model | Boundary |
| --- | --- | --- |
| Dynamics → Joint spring / damper… | Relative coordinate spring with SI stiffness, absolute equilibrium mm/deg and viscous damping | A spring acts on the signed coordinate, not its unsigned travel. |
| Dynamics → Spring / damper / cable… | Two local points connected by a bilateral axial spring/damper or tension-only cable | Finite rest length and compliance; cable does not push or route around pulleys. |
| Dynamics → Travel limits… | Compliant unilateral spring/damper outside lower/upper bounds | Allows finite penetration, not a hard impact. |
| Dynamics → Contact… | Explicit circle–plane or circle–circle penalty contact | Finite penetration; sliding resistance may be regularized. No automatic profile contact. |
| Elements → Gear pair… | Ideal signed rotary relation θB = ratio θA + phase | No tooth force, backlash, tooth geometry or center-distance constraint. |
| Elements → Belt drive… | Ideal same- or opposite-direction rotary coupling; optional pulley radii for geometry/ratio | No belt tension, elongation, slip or length compatibility. |
| Elements → Cam & follower… | Ideal bilateral R/P coordinate coupling with cyclic cycloidal rise–dwell–return–dwell | No lift-off, cam-surface collision or bearing contact stress. |
| Elements → Elastic cable… | Compliant axial tension-only connector | No exact inextensible rope or pulley model. |

Inspect targets before adding any element. The cross-body connector length depends on both local attachment points; a zero-length element has undefined direction if a force must be applied. Compliant contact proxies are manually defined, not inferred from appearance or profile shape. Higher penalty stiffness can demand smaller integration steps and may cause failures; validate penetration and convergence instead of making stiffness arbitrarily large.

## Position feedback (PD)

Open **Dynamics → Position controller (PD)…**, choose an R/P joint, and configure the reference and gains. The controller computes a signed effort rather than imposing the reference:

$$
e=e_\mathrm{ff}+K_p(q_d-q)+K_d(\dot q_d-\dot q),
\qquad u=\max(-u_{\max},\min(u_{\max},e)).
$$

Here q is in m for P and rad for R in the physical computation. The displayed target is in mm or degrees. Gain and effort units:

| Coordinate | Kp | Kd | Effort cap |
| --- | --- | --- | --- |
| Translation | N/m | N·s/m | N |
| Rotation | N·m/rad | N·m·s/rad | N·m |

The basic form shows target, Kp, Kd and maximum effort; **Advanced · tracking reference and feedforward** exposes sinusoidal reference and optional feedforward. If a driver is active on the same joint, it still enforces the prescribed coordinate, with any additional ideal drive effort reported separately. Suppress the prescribed motion for genuinely free feedback control.

### Tutorial: two coupled masses

1. Load **Examples → Actuation & control → 2 DOF · controlled coupled masses**. Two prismatic joints guide two masses, with one ground spring–damper and one coupling spring–damper.
2. The first mass is passive. The second receives a bounded PD effort (target offset 20 mm, amplitude 25 mm, 0.4 Hz; Kp=100 N/m, Kd=12 N·s/m, cap 5 N). The model has two physical free DOF and no prescribed drivers.
3. Run. The template emits 601 samples in 6 s. Inspect the default plot of both actual joint coordinates and the command. Use **Demo guide** to add PD position error and delivered effort plots.
4. Check that the delivered actuator force magnitude never exceeds 5 N. The first mass responds via the coupling. The command and actual second coordinate need not coincide.
5. Alter a gain, rerun and use [Run comparison](studies.md) to compare response and saturation. Report the exact model and parameter. This investigates a simulated bounded PD model; it does not certify hardware tracking or closed-loop stability.

Next: [Results and measurements](results.md).
