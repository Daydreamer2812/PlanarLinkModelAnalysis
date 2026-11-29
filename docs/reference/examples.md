# Example library

[Documentation home](../README.md) · [Quick start](../guide/quickstart.md) · [Solver methods](solvers.md) · [Result channels](channels.md)

Open **Examples** in the main workbench. Search by name, model ID or feature; filter New mechanisms, Dynamics & control, Machine demos, 507 Movements or Fundamentals. The library contains **85 curated gallery entries** (84 constructed models and one blank assembly). All previews use the corresponding actual model. Machine and educational examples include a **Demo guide** with experiment instructions and recommended channels. Run the model before interpreting graphs, and inspect completion/force validity. Every preset uses illustrative engineering parameters; none represents a calibrated commercial product or measured robot.

## Complete gallery catalog

The IDs identify the respective built-in preset factories. They are not URL fragments or required model keys. For a reusable JSON version, load the example and use Save assembly; selected templates are also offered under File → JSON workspace.

### Vibration & control · 1 DOF

Mass–spring–damper experiments · same mass and stiffness

| Preset ID | Gallery title | What it demonstrates |
| --- | --- | --- |
| `dyn-msd-free` | 1 DOF · free undamped vibration | Natural frequency · conservation of mechanical energy |
| `dyn-msd-damped` | 1 DOF · damped free vibration | Viscous damping · decaying oscillation |
| `dyn-msd-forced` | 1 DOF · harmonically forced vibration | Sinusoidal force · forced response and phase |
| `dyn-msd-servo` | 1 DOF · PD position control | Bounded actuator · target tracking and effort |

### Coupled vibration · 2 DOF

Two independently guided masses with physical spring/damper connections

| Preset ID | Gallery title | What it demonstrates |
| --- | --- | --- |
| `dyn-coupled-free` | 2 DOF · free coupled vibration | Two natural modes · exchange of energy |
| `dyn-coupled-forced` | 2 DOF · forced coupled vibration | Harmonic disturbance on second mass · coupled response |
| `dyn-coupled-servo` | 2 DOF · controlled coupled masses | PD on second mass · first mass remains passive |

### Nonlinear pendulums

Gravity, joint dissipation and bounded control

| Preset ID | Gallery title | What it demonstrates |
| --- | --- | --- |
| `dyn-pendulum-free` | 1 DOF · free physical pendulum | Uniform rigid rod · gravity · no damping |
| `dyn-pendulum-damped` | 1 DOF · damped physical pendulum | Hinge damping · approach to equilibrium |
| `dyn-pendulum-servo` | 1 DOF · controlled pendulum | Rotary PD · sinusoidal command · torque saturation |
| `dyn-double-pendulum` | 2 DOF · free double pendulum | Two rigid rods · nonlinear coupled gravity response |

### Machine tools & engines

Working principles of real machines · illustrative geometry

| Preset ID | Gallery title | What it demonstrates |
| --- | --- | --- |
| `machine-shaper` | Metal-cutting shaper | Whitworth quick return · cutting thrust, pin pressure, stroke |
| `machine-vtwin` | V-twin engine | Common crank pin · two piston guides, cyclic pressure-force proxies |
| `machine-beam-pump` | Beam engine pump | Crank-rocker and reciprocating pump · torque and pin loads |
| `machine-toggle-press` | Toggle press | Near-straight toggle · load multiplication, joint forces |
| `machine-servo-table` | Servo feed table | Force-limited position servo · friction and tracking error |
| `machine-forklift` | Forklift mast | Prismatic lift and fixed fork assembly · quasi-static effort |

### Power transmission & automation

Ideal shafts and motion laws, actual model constraints

| Preset ID | Gallery title | What it demonstrates |
| --- | --- | --- |
| `machine-gear-conveyor` | Geared conveyor | Spur-gear reduction and open belt · three shafts, output torque |
| `machine-belt-drive` | Crossed belt drive | Opposite shaft rotation · ideal no-slip speed ratio |
| `machine-cam-valve` | Cam-operated valve | Cycloidal rise/dwell/return · ideal follower, spring preload |
| `machine-pick-place` | Pick-and-place arm | Two independent motion programs · path and torque |
| `machine-cable-crane` | Jib crane | Driven boom · freely suspended load and compliant cable |

### Vehicle & industrial dynamics

Prescribed disturbances, passive response and compliant impact

| Preset ID | Gallery title | What it demonstrates |
| --- | --- | --- |
| `machine-suspension` | Quarter-car suspension | Road displacement input · passive sprung mass and damper |
| `machine-impact-buffer` | Industrial impact buffer | Two guided disks · compliant contact, spring and travel stop |
| `machine-roller-brake` | Roller friction test | Driven disk and compliant fixed plane · kinetic friction and power loss |

### Curated historical principles and archived studies

The [historical archive](brown-catalog.md) preserves 105 parameter studies without duplicating those variants in the main gallery. New 101 and 168 models are distinct compound and sliding-bar topologies.

## Industrial and historical additions

| Model ID | Mechanism | Analysis focus |
|---|---|---|
| machine-excavator | Excavator boom | Hydraulic cylinder geometry and lift effort |
| machine-scissor-lift | Scissor lift | Height and force amplification |
| machine-wipers | Synchronous wipers | Four-bar motion |
| machine-ackermann | Steering trapezoid | Related steering angles |
| machine-xy-gantry | Cartesian gantry | Independent axis motion |
| machine-power-saw | Power hacksaw | Scotch yoke and cutting force |
| machine-radial-pump | Three-piston radial pump | Phased strokes |
| machine-packaging-cam | Packaging cam pusher | Gear reduction and ideal cam law |
| machine-bridge-crane | Overhead crane | Load sway |
| machine-vibratory-feeder | Vibratory feeder | Mixed dynamic response |
| machine-pneumatic-slide | Pneumatic slide | Spring, effort and compliant stop |
| machine-flywheel | Flywheel drive | Torque, inertia and drag |
| machine-bell-crank | [Brown 126](https://507movements.com/mm_126.html) | Orthogonal force redirection (adapted) |
| machine-offset-coupling | [Brown 220](https://507movements.com/mm_220.html) | Variable shaft speed ratio |
| machine-parallel-motion | [Brown 339](https://507movements.com/mm_339.html) | Straight-line endpoint locus |
| machine-elbow-slot | [Brown 156](https://507movements.com/mm_156.html) | Slotted elbow and reciprocating ram (adapted) |

The historical references are Henry T. Brown's *507 Mechanical Movements*. These are original parameterized planar assemblies inspired by the mechanical principles, not copied illustrations or exact replicas. The sixteen additions passed 5,276/5,276 simulation frames and independent analytical or numerical reference checks. The largest scaled constraint residual was below 10⁻¹⁰. Contact switching, backlash, fluid power and structural stress are not represented by these idealized models.

## Closed-loop linkages

Pin-connected rigid bodies and platform motion

| Preset ID | Gallery title | What it demonstrates |
| --- | --- | --- |
| `fourbar` | Four-bar rocker | 1 DOF · non-Grashof, limited-angle motion |
| `crank-rocker` | Grashof crank-rocker | 1 DOF · full crank revolution |
| `parallelogram` | Parallelogram linkage | 1 DOF · constant platform orientation |
| `toggle` | Toggle mechanism | 1 DOF · singularity and travel limit |

### Motion conversion

Rotary input, linear guides and tracing points

| Preset ID | Gallery title | What it demonstrates |
| --- | --- | --- |
| `slider` | Offset slider-crank | 1 DOF · rotary to linear motion |
| `asset-demo` | Styled slider-crank | 1 DOF · custom local link assets and colors |
| `bearing-reciprocating` | Reciprocating linkage · pin loads | 1 DOF · periodic motion and nominal pin load pressure |
| `yoke` | Scotch yoke | 1 DOF · sinusoidal displacement |
| `quick-return` | Crank and slotted lever | 1 DOF · quick-return ram |
| `trammel` | Elliptic trammel | 1 DOF · elliptical point trajectory |
| `gear-pair` | Ideal rotary gear pair | 1 DOF · signed gear ratio, no tooth contact |

### Open-chain systems

Prescribed joint motion; ready for load analysis

| Preset ID | Gallery title | What it demonstrates |
| --- | --- | --- |
| `pendulum` | Simple pendulum | 1 DOF · single revolute joint |
| `double-pendulum` | Double pendulum | 2 DOF · two driven revolute joints |
| `arm` | RR robot arm | 2 DOF · serial manipulator |
| `blank` | Blank assembly | Create your own mechanism |

### Force-driven dynamics

Free and partially prescribed time integration

| Preset ID | Gallery title | What it demonstrates |
| --- | --- | --- |
| `free-pendulum` | Gravity-driven pendulum | 1 DOF · gravity and viscous hinge damping |
| `damped-slider` | Force-driven slider | 1 DOF · constant force and viscous resistance |
| `circle-plane` | Compliant disk-plane rebound | 3 DOF · gravity, normal contact and sliding friction |
| `disk-pair` | Disk pair · compliant collision | 6 DOF · two-body action and reaction |
| `servo-slider` | Position servo · limited actuator | 1 DOF · closed-loop PD position tracking |
| `cable-slider` | Cable-limited slider | 1 DOF · slack and tension-only restraint |
| `spring-slider` | Spring-damper oscillator | 1 DOF · spring stiffness and viscous damping |
| `compliant-stop` | Compliant travel stops | 1 DOF · free slider with compliant end stops |
| `driven-pendulum` | Moving-support pendulum | 2 DOF · prescribed cart and passive hinge |

## Guided experiments

### 1. Closed-loop kinematics — offset slider-crank

1. Open **Offset slider-crank** from Fundamentals; inspect the crank and rod anchor definitions. The illustrative mechanism uses crank length 100 mm, connecting rod 260 mm and guide offset −35 mm.
2. Run the prescribed crank rotation; inspect the slider X channel, crank coordinate and plot a crank-pin trace.
3. Compare horizontal slider coordinate with the positive branch formula (angles in radians, lengths in mm):

$$x(\alpha)=100\cos\alpha+\sqrt{260^2-(-35-100\sin\alpha)^2}.$$

4. Switch to the JSON workspace's slider-driven offset linkage if you wish to prescribe the P guide instead. Never drive both the crank and slider of this single-DOF loop. Choose a monotonic compatible interval for reverse control; the Jacobian of slider displacement versus crank angle can vanish at a dead center. Compare a sampled transmission derivative and available solver conditioning.

Expected check: Cartesian closure remains within scaled numerical tolerance on an admissible input branch. An incomplete/singular segment is not proof that the mechanism can move through it. Load the dedicated toggle example for singularity handling.

### 2. One-DOF vibration — free, damped and forced

Open **1 DOF · free undamped vibration**. It models a 1.5 kg translating mass on a P guide connected by an axial spring of 45 N/m; signed coordinate x is relative to equilibrium at the guide datum, not absolute world X. Initial deflection 55 mm with rest velocity zero. The free-case equation in SI is

$$m\ddot x+kx=0,\quad x(t)=0.055\cos(\sqrt{k/m} t).$$

For the damped variant the damper is 2.2 N·s/m, yielding damping ratio $c/(2\sqrt{mk})$ and the decaying transient. The forced variant starts at equilibrium with a 2.2 N sinusoidal force at 0.55 Hz. Use a force-driven analysis and compare x(t), load and damping power. The PD variant preserves the passive spring–damper and uses target 35 mm × sin(2π × 0.45t), Kp = 130 N/m, Kd = 15 N·s/m, limit 6 N. The actual trajectory is not imposed.

Suggested study:
- Compare displacement and kinetic/potential energies in the free model.
- Compare mechanical energy and connector damping power in the damped model.
- Vary the forcing frequency or damping in forced response.
- Vary controller gain or saturation limit, inspect command vs actual, error, requested vs delivered effort and saturation. Save model variants and freeze comparison curves before rerunning.

All four cases emit 501 output frames over 5 s in the current presets.

### 3. Two-DOF coupled vibration and control

Both masses translate independently on horizontal P guides. Their equilibrium positions are at the respective joint guide origins. The model has masses m1 = 1.2 kg and m2 = 1.6 kg, stiffness k1 = 42 and k2 = 32 N/m. In the damped variants c1 = 2 and c2 = 1.8 N·s/m.

Use signed deflections x1 and x2 (m) relative to their own joint origins:

$$m_1\ddot x_1=-k_1x_1-c_1\dot x_1+q_c,$$
$$m_2\ddot x_2=-q_c+F_2,$$
$$q_c=k_2(x_2-x_1)+c_2(\dot x_2-\dot x_1).$$

- Free undamped: c1 = c2 = 0, released from +35 and −18 mm; inspect beating, energy exchange and both responses.
- Forced: F2 = 1.6 sin(2π × 0.65t) N, initial equilibrium and zero speed. Observe coupling force and phase.
- Controlled: mass 2 target = 20 + 25 sin(2π × 0.4t) mm, Kp = 100 N/m, Kd = 12 N·s/m, ±5 N effort cap. Mass 1 remains passive. Compare both responses and controller tracking/saturation.

These models emit 601 output frames over 6 s. In all three, no prescribed coordinates are active; the constraints leave two physical DOF.

### 4. Nonlinear physical pendulum

For **1 DOF · free physical pendulum**, a uniform rod length 0.25 m and mass 1.2 kg pivots about an end with pivot inertia mL²/3. Its absolute angle θ is measured CCW from world +X; gravity points −Y. Starting angle −65° is 25° from downward vertical. The equation is

$$\frac{mL^2}{3}\ddot\theta=-mg\frac L2\cos\theta+\tau_{act}-c\dot\theta.$$

- Free: c = 0, actuator off. Inspect angular speed, tip path and energy.
- Damped: c = 0.025 N·m·s/rad. Inspect decreasing energy and relative pivot speed.
- Controlled: target −90° + 20° sin(2π × 0.4t), Kp = 2 N·m/rad, Kd = 0.16 N·m·s/rad, ±0.45 N·m cap, same damping. Compare tracking error, delivered moment and saturation.
- Free double physical pendulum: rods L1 = 0.22 m, L2 = 0.18 m; masses 1.1 and 0.7 kg; initial absolute angles −60° and −112°, gravity only. Inspect absolute body angles (not lower joint angle, which is relative), endpoint paths and energy. Nonlinear coupled response is sensitive to initial data.

Each variant emits 501 output frames over 5 s. All are genuinely forward-dynamic with no prescribed rotation.

### 5. Transmission, machine loads and mixed motion

- **Cam-operated valve:** use Demo guide to inspect cyclical lift, slope, follower load and power. The ideal R/P constraint is bilateral; do not use its result as cam-surface pressure.
- **Geared conveyor:** test ideal signed shaft ratios and input/output torque. Gear/belt rows constrain relative R coordinates. Ideal power transfers should balance; elasticity, tooth engagement and belt tension are not solved.
- **Metal-cutting shaper / toggle press:** review pin-force magnitudes, phase/coordinate and sampled peak; compare nominal projected pressure using explicitly sized pin geometry. Do not interpret idealized pin averages as FEA or an allowable press load.
- **Quarter-car suspension:** run prescribed road motion with passive spring/damper response; auto selects mixed forward. Plot sprung-mass response and relative suspension coordinate.
- **Jib crane / industrial impact buffer:** inspect cable slack/tension, contact gap and force; compliant elements can penetrate/extend. Increase output samples and review the transient; do not use the graphical outlines as automatic collision shapes.

## Baseline validation coverage

The predecessor V22 regression baseline includes:
- All 49 gallery preview definitions were checked for distinct IDs and finite SVG coordinates.
- All 14 machine examples completed expected frames (including mixed response), with independent coordinate/load reference checks and finite recommended/saved plot channels.
- All 11 new dynamics/control examples completed valid dynamic output and were compared to independently derived scalar, coupled or pendulum equations (closed-form or RK4 with steps ≤0.5 ms).
- Classical analytical models were tested separately; the toggle/singular case is expected to report an incomplete range at its singular boundary, not a fabricated valid path.

Representative educational numerical outcomes (state error is the maximum absolute component difference in SI versus independent reference: m/m·s⁻¹ for translational and rad/rad·s⁻¹ for angular states; closure is dimensionless/scaled):

| Model | Valid frames | Max scaled closure | Max state error |
| --- | ---: | ---: | ---: |
| 1 DOF free oscillator | 501/501 | 0 | 3.555e-8 |
| 1 DOF damped oscillator | 501/501 | 0 | 3.868e-9 |
| 1 DOF forced oscillator | 501/501 | 0 | 5.140e-9 |
| 1 DOF PD oscillator | 501/501 | 0 | 4.652e-9 |
| 2 DOF free coupled masses | 601/601 | 0 | 4.246e-7 |
| 2 DOF forced coupled masses | 601/601 | 0 | 2.384e-9 |
| 2 DOF controlled coupled masses | 601/601 | 0 | 3.305e-9 |
| Free pendulum | 501/501 | 3.004e-16 | 2.037e-6 |
| Damped pendulum | 501/501 | 2.238e-16 | 3.319e-7 |
| Controlled pendulum | 501/501 | 8.147e-17 | 1.602e-6 |
| Free double pendulum | 501/501 | 9.926e-11 | 3.037e-4 |

Together these educational tests cover 5,811 emitted valid frames. In the undamped oscillator, maximum mechanical energy span was 3.988e-10 J; for the undamped coupled masses it was 6.836e-9 J, and in the free double pendulum 2.096e-6 J. Passive damping was checked as non-positive mechanical power and applied actuator effort against its configured limits. These results concern the stated initial-value numerical cases, not global convergence or physical experimental accuracy.

Implementation: [gallery](../../src/workspace.js), [classic presets](../../src/kinematics.js), [machine presets](../../src/machine-examples.js), [dynamics presets](../../src/dynamics-examples.js), [demo guide](../../src/demo-guide.js).

## New distinct assemblies

![New mechanism previews](../assets/gallery-distinct.svg)

| Model ID | Mechanism | Focus |
|---|---|---|
| `machine-mech-oldham` | Oldham shaft coupling | R-P-P-R · two perpendicular sliding interfaces |
| `machine-mech-peaucellier` | Peaucellier–Lipkin inversor | Seven moving links · exact straight-line locus |
| `machine-mech-slotted-bar` | Oscillating slotted-bar traverse | Brown 101 · swinging guide and horizontal carriage |
| `machine-mech-compound-crank` | Compound slotted crank | Brown 168 · second crank, pitman and translating ram |
| `machine-mech-fivebar` | Five-bar parallel robot | 2 DOF · twin base revolute drives |
| `machine-mech-pp-fivebar` | Dual-slider parallel positioner | 2 DOF · twin base prismatic drives |
| `machine-mech-3rrr` | 3-RRR planar platform | 3 DOF · three rotary-actuated legs |
| `machine-mech-3rpr` | 3-RPR planar platform | 3 DOF · three variable-length legs |
| `machine-mech-variable-fourbar` | Variable-length four-bar | 2 DOF · rotary drive and telescoping coupler |
| `machine-mech-rpr` | RPR polar manipulator | 3 DOF · rotation, radial extension and wrist |
| `machine-mech-prr` | PRR rail-mounted robot | 3 DOF · rail and two revolute joints |
| `machine-mech-prp` | PRP rotary slide manipulator | 3 DOF · linear, rotary, linear sequence |
| `machine-mech-watt6` | Watt six-bar linkage | 1 DOF · adjacent ternary links and second loop |
| `machine-mech-stephenson6` | Stephenson six-bar linkage | 1 DOF · grounded rocker dyad on coupler |
| `machine-mech-double-toggle` | Symmetric double-toggle press | 1 DOF · two hinged chains and common ram |
| `machine-mech-gear-gripper` | Gear-synchronized parallel jaws | 1 DOF · coupled levers and two sliding jaws |
