# MechanismWorkbench

**An interactive planar multibody simulation workbench for mechanism design, motion analysis and engineering research.**

[Launch the online workbench](https://daydreamer2812.github.io/MechanismWorkbench/) · [Getting started](#getting-started) · [Numerical methods](#numerical-methods) · [Verification](#verification)

`v11.0` · Browser-based · HTML / CSS / JavaScript · No installation or backend required

---

MechanismWorkbench provides a single engineering workspace for building rigid-body assemblies, defining joints and motion inputs, applying loads, solving constrained motion, and examining the resulting trajectories, forces and torques. It is intended for rapid mechanism prototyping, robotics research and teaching, with explicit control of model parameters and numerical results.

## Capabilities

| Modeling | Simulation | Post-processing |
| :--- | :--- | :--- |
| Rigid links, blocks, ground and markers | Kinematics | Point trajectories and orientation |
| Revolute (R), prismatic (P) and fixed (F) joints | Inverse dynamics | Linear and angular rates |
| Multiple independent motion drivers | Forward dynamics | Actuator effort and joint reactions |
| Mass, center of mass and inertia | Quasi-static equilibrium | Transmission derivatives and diagnostics |
| Point forces, couples and gravity | Joint resistance and damping | Energy and power |
| Suppress / restore with dependency handling | Constraint rank and closure checks | Multi-trace plots, CSV and SVG export |

The workspace includes a searchable model tree, property inspector, geometric snapping, constrained dragging, undo/redo, model reset and a searchable example library. Assemblies can be saved and reopened as JSON. Select a body or joint in the drawing or model browser with the left mouse button. Each model-browser row has a dedicated command menu; the same context is available without right-clicking. Collapsible groups keep larger assemblies navigable. Selection uses a single blue accent across the browser and drawing, distinct from temporary hover feedback and load annotations.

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
4. Click **Assemble** to solve the initial constraints, then **Run** to calculate the motion.
5. Open **Results**, choose a body or use **Probe** to select a measurement point, and select a channel.
6. Use **+ Trace** to compare measurements. Export the plot as SVG, plotted data as CSV, or the complete solution table as CSV.

To construct a new mechanism, start with **New**, place bodies and ground markers, define joints, configure driving motion or applied effort, then assemble and run. Save the model as JSON before replacing it.

## Analysis modes

| Mode | Inputs and assumptions | Primary outputs |
| :--- | :--- | :--- |
| **Kinematics** | Geometry, constraints, prescribed independent motion | Position, velocity, acceleration and transmission derivatives |
| **Inverse dynamics** | Prescribed motion, mass properties and loads | Required actuation effort, joint reactions, energy and power |
| **Forward dynamics** | Initial assembled configuration, mass properties and external loads; no active prescribed driver | Force-driven motion versus time and associated reactions |
| **Quasi-static** | Prescribed configuration sequence and loads; inertia neglected | Equilibrium effort and reactions at each valid configuration |

**Auto** selects an analysis based on active nonzero loads and prescribed motion:

- No applied load, gravity or resistance → Kinematics.
- Active load with prescribed motion → Inverse dynamics.
- Active load without prescribed motion → Forward dynamics.

The appropriate mode can also be selected manually. A prescribed driver determines the motion in inverse dynamics; applying additional force does not change that trajectory. In forward dynamics, the applied forces determine the resulting acceleration and motion.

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

## Example library

Thirteen assembled mechanisms and one empty assembly are included.

| Category | Examples |
| :--- | :--- |
| Closed-loop linkages | Four-bar rocker, Grashof crank-rocker, parallelogram, toggle |
| Motion conversion | Offset slider-crank, Scotch yoke, elliptic trammel, crank and slotted lever (quick return) |
| Open-chain systems | RR robotic arm, simple pendulum, double pendulum |
| Force-driven systems | Gravity-driven pendulum, force-driven damped slider |

All example dimensions, mass properties and loads are illustrative. Try the **gravity-driven pendulum** or **force-driven damped slider** to explore forward dynamics without a prescribed motion driver.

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
| `R` / `P` / `W` | Create revolute / prismatic / fixed joint |
| Mouse wheel | Zoom at pointer |
| Middle drag / Space + drag | Pan viewport |
| `F` / `Esc` | Fit view / cancel command |
| Left click load glyph | Edit the specific load |
| Ctrl + click in Force tool | Free point placement on the chosen body |
| Right-click object / model-browser row | Context menu, including suppress / restore |
| `Ctrl+Z` / `Ctrl+Y` / `Ctrl+Shift+Z` | Undo / redo |
| Reset | Restore last loaded or saved model; undoable |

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
- **Forward dynamics:** constrained acceleration solve, adaptive fourth-order Runge–Kutta integration with step doubling, and position/velocity projection. The current integrator starts from rest and requires positive body mass and centroidal inertia.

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
│   ├── forward.js                  # Constrained force-driven time integration
│   ├── app.js                      # Application state and simulation commands
│   ├── editor.js                   # Geometry and joint creation tools
│   ├── interaction.js              # Pointer, keyboard and history handling
│   ├── scene.js                    # Mechanism schematic rendering
│   ├── workspace.js                # Model tree, inspector and example gallery
│   ├── plots.js                    # Results, measurement traces and export
│   ├── analysis-ui.js              # Physics and analysis configuration
│   └── main.js                     # Final workbench initialization
├── reference/
│   └── offset-slider-crank.html    # Standalone historical reference study
├── .nojekyll
└── README.md
```

The static scripts share application scope and are loaded in an explicit order in [`index.html`](index.html). Preserve that order when modifying the source. The public repository contains runnable web source and documentation; private development and test artifacts are maintained separately.

## Verification

Open **Results → Verify** to run the built-in reference checks. Results are written to the solver log.

Reference cases cover:

- Analytical slider-crank and Scotch-yoke displacement and finite-difference Jacobian checks.
- Two-driver RR arm pose and constrained dragging.
- Detection of infeasible travel and the near-singular toggle configuration.
- Quasi-static slider actuation and support reaction.
- Closure of the classical mechanism examples.
- Forward-dynamics integration, dissipative resistance power and suppression dependencies.

The v9.1 release was additionally tested with independent numerical and interaction checks. Representative results for the shipped example settings:

| Test | Observed result |
| :--- | :--- |
| Built-in reference suite | 17/17 passed |
| Offset slider-crank sweep | 361/361 frames; max. scaled closure residual $9.62\times10^{-11}$ |
| Gravity-driven pendulum | 241/241 frames |
| Force-driven damped slider | 181/181 frames; analytical position error $2.49\times10^{-11}$ m |

These are numerical verification results for the bundled models, not experimental validation or a guarantee for arbitrary assemblies.

## Scope and limitations

MechanismWorkbench currently models **planar rigid bodies with ideal holonomic joints**. It does not implement 3D dynamics, elastic bodies, contact or collision, impacts, joint stops, static friction, stick-slip, or contact-dependent friction. Forward dynamics does not yet support a mixture of free and prescribed coordinates in the same simulation.

The intended use is research exploration and education, not certified engineering design verification. Independently validate model geometry, physical parameters, load cases, convergence and safety-critical results before applying them to a real mechanism.

## Feedback

[Report an issue](https://github.com/Daydreamer2812/MechanismWorkbench/issues) with a minimal model JSON, analysis mode, steps to reproduce, expected result and actual solver log. For numerical discrepancies, include the analytical or experimental reference and the units used.

**Maintainer:** [Daydreamer2812](https://github.com/Daydreamer2812)
