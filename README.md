<p align="left">
  <img src="assets/linkodyne.svg" alt="Linkodyne mark" width="68" height="68">
</p>

# Linkodyne

**Open-source planar multibody simulation for mechanism design, motion analysis, dynamics and control.**

Formerly MechanismWorkbench · First public framework release: **VU1.0 / v1.0.0**.

[![Release](https://img.shields.io/github/v/release/Daydreamer2812/Linkodyne?display_name=tag&style=flat-square&color=127c76)](https://github.com/Daydreamer2812/Linkodyne/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-334155?style=flat-square)](LICENSE)
[![Language](https://img.shields.io/badge/JavaScript-ES2020%2B-334155?style=flat-square)](src/)
[![Runtime](https://img.shields.io/badge/runtime-browser%20%7C%20Node.js-334155?style=flat-square)](#quick-start)
[![Examples](https://img.shields.io/badge/examples-65-127c76?style=flat-square)](docs/reference/examples.md)

[**Launch workbench**](https://daydreamer2812.github.io/Linkodyne/) ·
[**Read documentation**](https://daydreamer2812.github.io/Linkodyne/docs/) ·
[**Download VU1.0**](https://github.com/Daydreamer2812/Linkodyne/releases/tag/v1.0.0) ·
[**Report an issue**](https://github.com/Daydreamer2812/Linkodyne/issues)

---

Linkodyne brings geometry, constrained motion, applied loads, force analysis and scientific post-processing into one lightweight engineering workspace. Model a linkage from scratch, import a reusable JSON assembly, simulate prescribed or passive motion, and export reproducible results. The browser runs the calculation locally; no account, cloud solver, package installation or external runtime service is required.

It is a research and teaching framework, designed for mechanism exploration, robotics and mechanical-engineering coursework. It is not a replacement for certified industrial simulation or experimental validation.

## What you can do

| Model | Solve | Analyze |
| :--- | :--- | :--- |
| Rigid links, blocks, custom profiles, ground, local markers | Kinematics and quasi-static equilibrium | Position, velocity, acceleration and orientation |
| Revolute, prismatic and fixed joints | Prescribed-motion inverse dynamics | Joint reactions, drive effort, power and energy |
| Ideal gear, belt and cam couplings | Passive and mixed forward dynamics | Constraint rank, Jacobian spectra and closure |
| Gravity, forces, couples, joint resistance, springs, dampers, cables | Force-limited PD and time-dependent loads | Distances, angles, point trajectories and sample-based workspace |
| Explicit compliant circular contact and stops | One-factor parameter studies | Multiple live plots, frozen comparisons, CSV/SVG export |

The workbench uses a single resizable Objects / Properties / Tasks manager, context-aware point and body picking, visual load and motion conventions, reversible model edits, and independent canvas instruments.

## Quick start

### Run online

Open [Linkodyne](https://daydreamer2812.github.io/Linkodyne/) in an up-to-date desktop browser.

1. Select **Examples → Offset slider-crank**.
2. Inspect the model tree; choose **Motion** to configure the input coordinate.
3. Click **Assemble**, then **Run**.
4. Play, step or scrub the timeline. Choose **Results → Current plot setup** and create a plot.
5. Save the assembly JSON and export the plot as CSV or SVG. See [Quickstart](docs/guide/quickstart.md) for a reproducible first experiment.

### Offline / portable

Download the [release assets](https://github.com/Daydreamer2812/Linkodyne/releases/tag/v1.0.0). The portable HTML is the same web application with embedded runtime assets; the ZIP additionally includes offline documentation and licensing information. No installation is required. Extract ZIPs before use; open the HTML in a current browser. File-origin browsers may use the cooperative calculation fallback if worker creation is unavailable.

For the editable source:

```bash
git clone https://github.com/Daydreamer2812/Linkodyne.git
cd Linkodyne
python -m http.server 8080
```

Visit `http://localhost:8080`. Alternatively open `index.html` directly. For repeatable terminal calculations, see [Headless CLI](docs/reference/cli.md).

## Documentation

[**Online documentation portal**](https://daydreamer2812.github.io/Linkodyne/docs/) · [Documentation source index](docs/README.md)

| Tutorials and workflows | Technical reference |
| :--- | :--- |
| [Getting started](docs/guide/quickstart.md) | [Model JSON format](docs/reference/model-format.md) |
| [Modeling bodies and joints](docs/guide/modeling.md) | [Numerical solvers and equations](docs/reference/solvers.md) |
| [Motion, loads and control](docs/guide/motion-and-loads.md) | [Result channels and units](docs/reference/channels.md) |
| [Plots, traces and measurements](docs/guide/results.md) | [Example catalog](docs/reference/examples.md) |
| [Parameter studies and comparisons](docs/guide/studies.md) | [Source architecture](docs/reference/architecture.md) |
| [Troubleshooting and shortcuts](docs/guide/troubleshooting.md) | [Headless execution](docs/reference/cli.md) |

## Solver modes

| Mode | Independent drivers | Purpose |
| :--- | :--- | :--- |
| Kinematics | Equal to physical DOF | Compute motion under coordinate programs |
| Quasi-static | Equal to physical DOF | Static load equilibrium along a prescribed path |
| Inverse dynamics | Equal to physical DOF | Determine effort and reactions including inertia |
| Forward dynamics | Fewer than physical DOF | Integrate passive coordinates under forces/torques and optional independent prescribed coordinates |
| Auto | Resolved from effective loads and drivers | Select the appropriate supported mode |

The constrained equations are assembled from body poses, ideal joint equations and the applied physical terms. Motion inputs prescribe a coordinate; PD controllers apply bounded efforts and do not impose position constraints. Undefined/non-unique reaction channels are not treated as zero. See the [solver reference](docs/reference/solvers.md) for sign conventions, units, projection, integration and limitations.

## Examples and research workflows

The expanded industrial library includes hydraulic excavators, scissor lifts, steering trapezoids, XY gantries, radial pumps, vibratory feeders, crane sway, pneumatic slides and four classical mechanisms inspired by [507 Mechanical Movements](https://507movements.com/). Each is an editable assembly with real constraints; no decorative animation substitutes for a solved motion.

The 65 gallery entries cover fundamental mechanisms, 30 guided machines and 11 dynamics/control experiments. Start with:

- **Offset slider-crank, four-bar, Scotch yoke, two-link arm** — kinematics, speed and geometric constraints.
- **Mass–spring–damper (1 DOF), coupled masses (2 DOF)** — free response, forced response, damping and bounded PD.
- **Physical and double pendulums** — gravity, nonlinear coupling and control.
- **Quick-return shaper, V-twin, toggle press, gear conveyor, cam follower, quarter-car** — machine motion, ideal transmission, force and power.

Open the Demo guide for recommendations, configure conditions, run, and compare sampled curves. Geometry is in mm/degree; dynamics properties and calculations use SI units. Example parameters are illustrative, not equipment specifications or measured data.

## Architecture

```text
Linkodyne/
├── index.html, styles.css   # Static engineering workbench
├── src/
│   ├── kinematics.js        # Constraint topology, assembly, continuation
│   ├── dynamics.js          # Motion laws, loads and inverse equilibrium
│   ├── forward.js           # Constrained integration and projection
│   ├── contact.js           # Explicit compliant contact
│   ├── solver-run.js        # Shared calculation pipeline
│   ├── solver-worker.js     # Same-origin background worker
│   ├── diagnostics.js       # Rank and singular-value analysis
│   ├── study.js             # Independent sampled parameter cases
│   └── ...                 # Workspace, visualization and import modules
├── assets/                 # Local visual assets and panel styles
├── tools/                  # Portable build and headless execution source
├── docs/                   # Tutorial, reference and online manual
├── reference/              # Historical standalone mechanism study
└── LICENSE
```

The runtime scripts use an explicit classic-script order. The browser and terminal adapter share the solver core rather than maintaining separate equations. Internal functions are source-level extension points, not a frozen public SDK. See [Architecture](docs/reference/architecture.md) before contributing.

## Numerical verification

The included **Results → Verify** runs reference cases in the application. The V22 numerical baseline, preserved for VU1.0, includes the following independent checks:

| Reference model | Verified result |
| :--- | :--- |
| Offset slider-crank | 361/361 frames; scaled closure residual 9.62 × 10⁻¹¹ |
| Force-driven damped slider | 181/181 frames; analytical displacement error 2.49 × 10⁻¹¹ m |
| 14 guided machine examples | 4,454/4,454 frames; maximum scaled closure below 10⁻¹⁰ |
| 11 dynamics/control examples | 5,811/5,811 frames; maximum scaled closure 9.926 × 10⁻¹¹ |
| Independent model comparisons | Closed-form oscillator and SI RK4 pendulum/coupled-system references |

These results refer to the particular bundled settings and tolerances. They do not establish continuous collision safety or industrial-grade accuracy for every model. [Numerical reference](docs/reference/solvers.md) · [Release notes](CHANGELOG.md)

## Supported scope

Linkodyne models planar rigid bodies, ideal joints and explicitly configured compliant forces. It does not model arbitrary outline contact, hard impacts, exact static friction/stiction, flexible structures, 3D assemblies, arbitrary controller scripts or general-purpose co-simulation. Cam, belt and gear constraints are idealized coordinate laws, not tooth/surface contact models. Sampled workspace hulls and single-factor studies are not global reachability or optimization certificates. Validate safety-critical results independently.

## Contributing

Use GitHub issues for a minimal reproducible JSON model, analysis mode, version, expected result, actual result and solver log. For numerical changes, include the exact analytical or independently integrated reference, units, initial conditions and tolerances. For UI patches, preserve keyboard navigation, selection and undo/redo behavior. See [CONTRIBUTING.md](CONTRIBUTING.md).

Related work: [PMKS-Web](https://github.com/PMKS-Web/PMKS), [Pyslvs](https://github.com/KmolYuan/Pyslvs-UI), [linkage_design](https://github.com/jackhale98/linkage_design) and [mecEdit](https://github.com/jauhl/mecEdit). These projects have distinct modelling goals; no superiority claim is made.

## License and citation

Distributed under the [MIT License](LICENSE). If using Linkodyne in academic work, cite the release version and repository, and describe the particular numerical model, parameters, constraints and verification procedure. See [CITATION.cff](CITATION.cff).

Maintainer: [Daydreamer2812](https://github.com/Daydreamer2812).
