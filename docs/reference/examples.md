# Example library

[Documentation home](../README.md) · [Quick start](../guide/quickstart.md) · [Robot tutorial](../guide/robotics.md) · [Solver methods](solvers.md)

Open **Examples**. The library contains **114 curated entries** (113 runnable assemblies and one blank template), including 29 new robot models. Find a mechanism by name, ID, joint sequence or feature. **Family** describes the mechanism type; **Collection** filters provenance independently (New robotics, 507 Movements, Other built-ins). Every ID occurs once. Dynamics experiments can intentionally share hardware but change the physical experiment. All dimensions and loads are illustrative.

## Category index

| Family | Entries | Focus |
| --- | ---: | --- |
| Serial robots & positioners | 18 | Open kinematic chains and independently programmed axes |
| Parallel robots & platforms | 19 | Closed chains, multiple actuators and planar platforms |
| Grippers & handling | 7 | End effectors, synchronized jaws and material handling |
| Linkages & path generation | 11 | Four-bars, multi-loop mechanisms, and straight-line or curve generation |
| Motion conversion | 9 | Rotary/linear conversion, slotted links and mechanical inversions |
| Power transmission & cams | 10 | Shaft couplings, gears, belts and ideal cam laws |
| Industrial machines & vehicles | 12 | Engines, pumps, machine tools, steering, lifting and presses |
| Vibration & pendulums | 14 | Free, damped and forced oscillation; passive mechanical response |
| Actuation & control | 7 | Force-driven axes, bounded feedback and sample tracking |
| Contact & constraints | 6 | Compliant impacts, friction, cable and end stops |
| Start from scratch | 1 | Empty model for a custom mechanism |

## Complete catalog

IDs are stable CLI preset identifiers. Load a model and use Save assembly for editable JSON. Historical parameter cases remain in the [507 archive](brown-catalog.md).

### Serial robots & positioners

Open kinematic chains and independently programmed axes

| Preset ID | Example | Purpose | Collection |
| --- | --- | --- | --- |
| `machine-mech-rpr` | RPR polar manipulator | 3 DOF · rotation, radial extension and wrist | Built-in |
| `machine-mech-prr` | PRR rail-mounted robot | 3 DOF · rail and two revolute joints | Built-in |
| `machine-mech-prp` | PRP rotary slide manipulator | 3 DOF · linear, rotary, linear sequence | Built-in |
| `machine-pick-place` | Pick-and-place arm | Two independent motion programs · path and torque | Built-in |
| `machine-xy-gantry` | Cartesian gantry | Programmed X and Y axes · toolpath and drive forces | Built-in |
| `arm` | RR robot arm | 2 DOF · serial manipulator | Built-in |
| `robot-scara` | SCARA 2D · positioning + wrist | 3R planar chain · X/Y/yaw; no vertical axis | New robotics |
| `robot-rrp` | RRP articulated positioner | Rotary shoulder/elbow and telescoping tool | New robotics |
| `robot-ppr` | PPR Cartesian wrist | Cross slides and tool yaw | New robotics |
| `robot-rpp` | RPP rotary Cartesian stage | Rotary base and two local orthogonal slides | New robotics |
| `robot-rp` | RP polar positioner | Rotary base and radial reach | New robotics |
| `robot-pr` | PR rail-mounted rotary positioner | Linear translation and rotary tool | New robotics |
| `robot-4r` | 4R redundant planar arm | Four independent joints · 2D redundant tool pose | New robotics |
| `robot-prrr` | PRRR rail-mounted articulated robot | Rail, two arm joints and wrist | New robotics |
| `robot-rrpr` | RRPR telescoping wrist robot | Two rotary joints, reach axis and wrist | New robotics |
| `robot-rprr` | RPRR polar arm with elbow | Rotary base, reach, elbow and wrist | New robotics |
| `robot-pprr` | PPRR gantry with articulated wrist | Two Cartesian slides and two rotary axes | New robotics |
| `robot-prrp` | PRRP articulated rail with tool slide | Rail, shoulder, elbow and tool extension | New robotics |

### Parallel robots & platforms

Closed chains, multiple actuators and planar platforms

| Preset ID | Example | Purpose | Collection |
| --- | --- | --- | --- |
| `machine-mech-fivebar` | Five-bar parallel robot | 2 DOF · twin base revolute drives | Built-in |
| `machine-mech-pp-fivebar` | Dual-slider parallel positioner | 2 DOF · twin base prismatic drives | Built-in |
| `machine-mech-3rrr` | 3-RRR planar platform | 3 DOF · three rotary-actuated legs | Built-in |
| `machine-mech-3rpr` | 3-RPR planar platform | 3 DOF · three variable-length legs | Built-in |
| `machine-mech-variable-fourbar` | Variable-length four-bar | 2 DOF · rotary drive and telescoping coupler | Built-in |
| `robot-2rpr` | 2-RPR parallel point robot | Two rotary inputs · passive telescopic legs | New robotics |
| `robot-rrr-rpr` | RRR–RPR hybrid point robot | Two rotary inputs · one telescopic limb | New robotics |
| `robot-rrr-prr` | RRR–PRR hybrid point robot | Rotary and prismatic base actuators | New robotics |
| `robot-rpr-prr` | RPR–PRR hybrid point robot | Rotary/prismatic inputs · crossed limb types | New robotics |
| `robot-3prr` | 3-PRR parallel platform | Three independent base slides · X/Y/yaw | New robotics |
| `robot-3rrp` | 3-RRP parallel platform | Three rotary inputs · platform sliding joints | New robotics |
| `robot-3prp` | 3-PRP parallel platform | Three base slides · passive elbows and guides | New robotics |
| `robot-3ppr` | 3-PPR parallel platform | Three base slides and transverse slides | New robotics |
| `robot-rrr-rrr-rpr` | 2-RRR + RPR hybrid platform | Two rotary arms and one telescoping limb | New robotics |
| `robot-rrr-prr-rpr` | RRR–PRR–RPR hybrid platform | Three different limb architectures | New robotics |
| `robot-prr-prr-rrp` | 2-PRR + RRP hybrid platform | Two linear drives and one rotary drive | New robotics |
| `robot-rpr-rpr-prr` | 2-RPR + PRR hybrid platform | Two telescoping limbs and one rail limb | New robotics |
| `robot-delta2d` | Delta-type robot · planar 2 DOF | Double parallelogram limb · translation-only platform | New robotics |
| `robot-orthoglide2d` | Orthoglide-type planar stage | Orthogonal slide drives · orientation-preserving limb | New robotics |

### Grippers & handling

End effectors, synchronized jaws and material handling

| Preset ID | Example | Purpose | Collection |
| --- | --- | --- | --- |
| `machine-mech-gear-gripper` | Gear-synchronized parallel jaws | 1 DOF · coupled levers and two sliding jaws | Built-in |
| `machine-forklift` | Forklift mast | Prismatic lift and fixed fork assembly · quasi-static effort | Built-in |
| `machine-cable-crane` | Jib crane | Driven boom · freely suspended load and compliant cable | Built-in |
| `machine-bridge-crane` | Overhead bridge crane | Driven trolley · passive payload pendulum and sway | Built-in |
| `robot-slider-jaws` | Wedge-free symmetric jaw linkage | One axial ram · two pinned links and sliding jaws | New robotics |
| `robot-dual-finger` | Two-finger articulated gripper | Two independently articulated fingers · four driven joints | New robotics |
| `robot-fourbar-finger` | Four-bar parallel finger gripper | Independent jaw links retain finger orientation | New robotics |

### Linkages & path generation

Four-bars, multi-loop mechanisms, and straight-line or curve generation

| Preset ID | Example | Purpose | Collection |
| --- | --- | --- | --- |
| `machine-mech-peaucellier` | Peaucellier–Lipkin inversor | Seven moving links · exact straight-line locus | Built-in |
| `machine-mech-watt6` | Watt six-bar linkage | 1 DOF · adjacent ternary links and second loop | Built-in |
| `machine-mech-stephenson6` | Stephenson six-bar linkage | 1 DOF · grounded rocker dyad on coupler | Built-in |
| `machine-507-drag-3` | Drag link | Brown 231 · Input/output crank lengths | 507-inspired |
| `machine-507-watt-3` | Watt-type parallel linkage | Brown 332 · Coupler length / sweep | 507-inspired |
| `machine-wipers` | Windshield wipers | Synchronous four-bar parallelogram · two blade paths | Built-in |
| `machine-parallel-motion` | Straight-line parallel motion | No. 339 · midpoint radius bar and guided slider | 507-inspired |
| `fourbar` | Four-bar rocker | 1 DOF · non-Grashof, limited-angle motion | Built-in |
| `crank-rocker` | Grashof crank-rocker | 1 DOF · full crank revolution | Built-in |
| `parallelogram` | Parallelogram linkage | 1 DOF · constant platform orientation | Built-in |
| `trammel` | Elliptic trammel | 1 DOF · elliptical point trajectory | Built-in |

### Motion conversion

Rotary/linear conversion, slotted links and mechanical inversions

| Preset ID | Example | Purpose | Collection |
| --- | --- | --- | --- |
| `machine-mech-slotted-bar` | Oscillating slotted-bar traverse | Brown 101 · swinging guide and horizontal carriage | 507-inspired |
| `machine-mech-compound-crank` | Compound slotted crank | Brown 168 · second crank, pitman and translating ram | 507-inspired |
| `machine-507-oscillating-3` | Oscillating cylinder | Brown 421 · Cylinder pivot distance | 507-inspired |
| `machine-bell-crank` | Bell-crank actuator | No. 126 · orthogonal force transmission through a rigid elbow | 507-inspired |
| `machine-elbow-slot` | Slotted elbow reciprocator | No. 156 · rotary crank, slotted elbow and guided output | 507-inspired |
| `slider` | Offset slider-crank | 1 DOF · rotary to linear motion | Built-in |
| `bearing-reciprocating` | Reciprocating linkage · pin loads | 1 DOF · periodic motion and nominal pin load pressure | Built-in |
| `yoke` | Scotch yoke | 1 DOF · sinusoidal displacement | Built-in |
| `quick-return` | Crank and slotted lever | 1 DOF · quick-return ram | Built-in |

### Power transmission & cams

Shaft couplings, gears, belts and ideal cam laws

| Preset ID | Example | Purpose | Collection |
| --- | --- | --- | --- |
| `machine-mech-oldham` | Oldham shaft coupling | R-P-P-R · two perpendicular sliding interfaces | Built-in |
| `machine-507-belt-3` | Open belt | Brown 001 · Pulley ratio | 507-inspired |
| `machine-507-train-3` | Three-gear idler train | Brown 027 · Idler / output radii | 507-inspired |
| `machine-gear-conveyor` | Geared conveyor | Spur-gear reduction and open belt · three shafts, output torque | Built-in |
| `machine-belt-drive` | Crossed belt drive | Opposite shaft rotation · ideal no-slip speed ratio | Built-in |
| `machine-cam-valve` | Cam-operated valve | Cycloidal rise/dwell/return · ideal follower, spring preload | Built-in |
| `machine-packaging-cam` | Packaging cam pusher | Coupled gear and cam · lift, spring preload | Built-in |
| `machine-flywheel` | Flywheel drive | Motor torque · passive angular acceleration and drag | Built-in |
| `machine-offset-coupling` | Slotted shaft coupling | No. 220 · continuously varying angular velocity ratio | 507-inspired |
| `gear-pair` | Ideal rotary gear pair | 1 DOF · signed gear ratio, no tooth contact | Built-in |

### Industrial machines & vehicles

Engines, pumps, machine tools, steering, lifting and presses

| Preset ID | Example | Purpose | Collection |
| --- | --- | --- | --- |
| `machine-mech-double-toggle` | Symmetric double-toggle press | 1 DOF · two hinged chains and common ram | Built-in |
| `machine-507-opposed-3` | Opposed piston crank | Brown 092 · Piston stroke / rod length | 507-inspired |
| `machine-shaper` | Metal-cutting shaper | Whitworth quick return · cutting thrust, pin pressure, stroke | Built-in |
| `machine-vtwin` | V-twin engine | Common crank pin · two piston guides, cyclic pressure-force proxies | Built-in |
| `machine-beam-pump` | Beam engine pump | Crank-rocker and reciprocating pump · torque and pin loads | Built-in |
| `machine-toggle-press` | Toggle press | Near-straight toggle · load multiplication, joint forces | Built-in |
| `machine-excavator` | Excavator boom | Hydraulic cylinder geometry · R-P-R loop, cylinder effort | Built-in |
| `machine-scissor-lift` | Scissor lift | Crossed links · powered base slide, platform height | Built-in |
| `machine-ackermann` | Ackermann steering | Steering trapezoid · two related kingpin angles | Built-in |
| `machine-power-saw` | Power hacksaw | Scotch yoke · ram motion, cutting-force proxy | Built-in |
| `machine-radial-pump` | Three-piston radial pump | Common eccentric · phased loads, three cylinder strokes | Built-in |
| `toggle` | Toggle mechanism | 1 DOF · singularity and travel limit | Built-in |

### Vibration & pendulums

Free, damped and forced oscillation; passive mechanical response

| Preset ID | Example | Purpose | Collection |
| --- | --- | --- | --- |
| `machine-vibratory-feeder` | Vibratory feeder | Driven eccentric · passive spring/damper trough | Built-in |
| `machine-suspension` | Quarter-car suspension | Road displacement input · passive sprung mass and damper | Built-in |
| `dyn-msd-free` | 1 DOF · free undamped vibration | Natural frequency · conservation of mechanical energy | Built-in |
| `dyn-msd-damped` | 1 DOF · damped free vibration | Viscous damping · decaying oscillation | Built-in |
| `dyn-msd-forced` | 1 DOF · harmonically forced vibration | Sinusoidal force · forced response and phase | Built-in |
| `dyn-coupled-free` | 2 DOF · free coupled vibration | Two natural modes · exchange of energy | Built-in |
| `dyn-coupled-forced` | 2 DOF · forced coupled vibration | Harmonic disturbance on second mass · coupled response | Built-in |
| `dyn-pendulum-free` | 1 DOF · free physical pendulum | Uniform rigid rod · gravity · no damping | Built-in |
| `dyn-pendulum-damped` | 1 DOF · damped physical pendulum | Hinge damping · approach to equilibrium | Built-in |
| `dyn-double-pendulum` | 2 DOF · free double pendulum | Two rigid rods · nonlinear coupled gravity response | Built-in |
| `pendulum` | Simple pendulum | 1 DOF · single revolute joint | Built-in |
| `free-pendulum` | Gravity-driven pendulum | 1 DOF · gravity and viscous hinge damping | Built-in |
| `spring-slider` | Spring-damper oscillator | 1 DOF · spring stiffness and viscous damping | Built-in |
| `driven-pendulum` | Moving-support pendulum | 2 DOF · prescribed cart and passive hinge | Built-in |

### Actuation & control

Force-driven axes, bounded feedback and sample tracking

| Preset ID | Example | Purpose | Collection |
| --- | --- | --- | --- |
| `machine-servo-table` | Servo feed table | Force-limited position servo · friction and tracking error | Built-in |
| `machine-pneumatic-slide` | Pneumatic slide | Ramped effort · return spring, damped end stop | Built-in |
| `dyn-msd-servo` | 1 DOF · PD position control | Bounded actuator · target tracking and effort | Built-in |
| `dyn-coupled-servo` | 2 DOF · controlled coupled masses | PD on second mass · first mass remains passive | Built-in |
| `dyn-pendulum-servo` | 1 DOF · controlled pendulum | Rotary PD · sinusoidal command · torque saturation | Built-in |
| `damped-slider` | Force-driven slider | 1 DOF · constant force and viscous resistance | Built-in |
| `servo-slider` | Position servo · limited actuator | 1 DOF · closed-loop PD position tracking | Built-in |

### Contact & constraints

Compliant impacts, friction, cable and end stops

| Preset ID | Example | Purpose | Collection |
| --- | --- | --- | --- |
| `machine-impact-buffer` | Industrial impact buffer | Two guided disks · compliant contact, spring and travel stop | Built-in |
| `machine-roller-brake` | Roller friction test | Driven disk and compliant fixed plane · kinetic friction and power loss | Built-in |
| `circle-plane` | Compliant disk-plane rebound | 3 DOF · gravity, normal contact and sliding friction | Built-in |
| `disk-pair` | Disk pair · compliant collision | 6 DOF · two-body action and reaction | Built-in |
| `cable-slider` | Cable-limited slider | 1 DOF · slack and tension-only restraint | Built-in |
| `compliant-stop` | Compliant travel stops | 1 DOF · free slider with compliant end stops | Built-in |

### Start from scratch

Empty model for a custom mechanism

| Preset ID | Example | Purpose | Collection |
| --- | --- | --- | --- |
| `blank` | Blank assembly | Create your own mechanism | Built-in |

## Robotics gallery

![Robot gallery generated from the actual model geometry](../assets/gallery-robotics.svg)

Delta-type and Orthoglide-type examples are planar mechanisms. SCARA is the RRR planar positioning/yaw abstraction, not a spatial SCARA with a vertical axis. The 3-leg platforms move in X/Y/yaw. The geometry is not validated for physical collisions or industrial packaging.

## Extend the catalog

The authoritative category and ID registry lives in [src/examples/catalog.js](../../src/examples/catalog.js). Factories are grouped in [robots.js](../../src/examples/robots.js), [machines.js](../../src/examples/machines.js), and [dynamics.js](../../src/examples/dynamics.js). Rebuild this document and the gallery figure with `node tools/build_catalog.cjs`, then rebuild the portal using `python tools/build_docs.py`.
