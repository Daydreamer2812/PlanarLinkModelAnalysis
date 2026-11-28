# MechanismWorkbench

**Planar multibody simulation in your browser.** A dependency-free engineering workbench for building linkage assemblies, prescribing joint motion, measuring point trajectories, and evaluating ideal rigid-body loads.

[Open the web app](https://daydreamer2812.github.io/MechanismWorkbench/)

## Capabilities

- Build rigid bodies, markers, revolute, prismatic and fixed joints in the XY plane.
- Assemble closed-loop mechanisms and prescribe one or more independent motion drivers.
- Use linear or smooth quintic motion profiles; inspect topology, closure and Jacobian conditioning.
- Track arbitrary body-local points, velocity, acceleration, force, moment, joint reactions, power and energy.
- Apply body forces, torques and joint efforts; solve quasi-static equilibrium or prescribed-motion inverse dynamics.
- Configure multi-trace plots and export CSV data, vector SVG charts and model JSON.
- Start with slider-crank, four-bar, Scotch yoke, toggle, two-axis arm or a blank assembly.

## Run locally

Open `index.html` in a modern desktop browser, or use a local HTTP server:

```sh
python -m http.server 8080
```

Visit `http://localhost:8080`. No build, dependency installation, backend or network API is required.

## Source layout

| Path | Responsibility |
| --- | --- |
| `index.html`, `styles.css` | Workbench layout and visual design |
| `src/kinematics.js` | Model validation, constraints, Jacobian, motion sweep and pose tracking |
| `src/dynamics.js` | Time profiles, analytical rates, SI inverse dynamics and equilibrium |
| `src/app.js`, `src/analysis-ui.js` | Model state, analysis controls, load configuration, history and I/O |
| `src/editor.js`, `src/interaction.js` | Geometry editing, selection, snapping, pointer and keyboard gestures |
| `src/scene.js`, `src/workspace.js` | Schematic drawing and workspace |
| `src/plots.js` | Scientific plots, probe transport, SVG and CSV exports |
| `src/compat.js`, `src/main.js` | Compatibility helpers and ordered application initialization |
| `reference/offset-slider-crank.html` | Optional historical standalone reference study |

Classic scripts load in the explicit order in `index.html`. They share one global lexical environment; do not reorder them arbitrarily.

## Engineering scope

Geometry is entered in millimetres and degrees. Physical outputs use SI units. The solver handles **ideal planar rigid bodies with prescribed motion**. Quasi-static analysis omits inertia; inverse dynamics accounts for mass, centre of mass and rotational inertia. Applied efforts and required additional drive efforts are distinguished. Non-identifiable reactions in redundant constraints are left undefined, not arbitrarily distributed.

This is not a validated commercial CAE substitute. Forward dynamics under force-only excitation, 3D contact, compliant bodies, friction and collision are not implemented. Example dimensions and mass properties are illustrative.

Use the built-in **Verify** action for analytical kinematic and static reference checks before relying on computed results.

The public repository contains the runnable source only, with no development-agent instructions, private project documents or generated test artifacts.
