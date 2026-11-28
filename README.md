# MechanismWorkbench

**Planar multibody motion laboratory — browser and local desktop use.**
[Open MechanismWorkbench](https://daydreamer2812.github.io/MechanismWorkbench/).

## Workbench

- One engineering viewport with model tree, property inspector, analysis settings and collapsible results.
- Build rigid links, blocks, markers and revolute, prismatic or fixed joints. Snap, pan, zoom, select through overlaps, and edit precise coordinates.
- **Select (V)** inspects without editing. **Drag (D)** moves an assembled mechanism under its geometric constraints. **Layout (M)** edits the initial geometry. Middle or Space-drag pans, wheel zooms at the pointer, F fits, Esc cancels. Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z undo/redo.
- Suppress or restore individual bodies, joints, motion drivers, applied loads and joint resistance. Suppression is saved in the model and is undoable. Inactive bodies automatically deactivate incident joints, drivers and dependent loads without deleting definitions; restoration respects independently suppressed items.
- Search the model tree, choose measurements on an arbitrary body-local point, compare traces and export SVG, CSV and model JSON.
- Browse **14** examples (including a blank assembly): offset slider-crank, four-bar rocker, Grashof crank-rocker, parallelogram, Scotch yoke, toggle, RR arm, pendulum, double pendulum, elliptic trammel, crank-and-slotted-lever quick return, gravity-driven pendulum and force-driven damped slider. All geometry and physical properties are illustrative.

## Analysis modes

| Mode | Motion input | Result |
| --- | --- | --- |
| Auto | Determined by active loads and prescribed motion | No nonzero applied load, gravity or resistance selects kinematics; loaded prescribed motion selects inverse dynamics; loaded unprescribed motion selects forward dynamics. |
| Kinematics | One or more independent prescribed motion drivers | Positions, trajectories, velocities, accelerations, Jacobian/R/P/F closure. |
| Inverse dynamics | Prescribed motion, masses and loads | Additional required actuator effort, constraint reactions, powers and energies. |
| Quasi-static | Prescribed motion and loads | Static equilibrium at each solved pose, without inertia. |
| Forward dynamics | **No active prescribed driver** | Time-integrated force-driven planar rigid-body motion from rest, velocity, acceleration, reactions and energy. |

Geometry uses mm/deg; physical calculations use SI. Forward dynamics uses adaptive RK4 step doubling with position and velocity projection; it requires positive body mass and centroidal inertia. The generalized force model supports signed body point forces (global/body frame), couples, signed R/P joint efforts, gravity, specified Coulomb resistance and viscous resistance. R resistance input is N·m and N·m·s/rad; P is N and N·s/m. Kinetic Coulomb effort opposes relative motion; the forward solver regularizes with tanh(v/0.001) in SI. This is **not** static friction, stick-slip or contact-dependent friction (μN). Contact, impacts, hard stops, joint-limit events, continuous collision detection, elasticity and 3D are not implemented. Forward dynamics and prescribed-motion drivers cannot be mixed in one run. Non-identifiable redundant reactions remain undefined. Near singularities or failed integration, the solver stops and reports the valid prefix, not an invented trajectory.

## Run locally

Open `index.html` directly or serve the repository:

```sh
python -m http.server 8080
```

Open `http://localhost:8080`. No dependency install, build or backend required.

## Source modules

| File | Responsibility |
| --- | --- |
| `index.html`, `styles.css` | Original desktop workbench UI |
| `src/kinematics.js` | Assembly topology, suppression, constraints, synthesis examples, Jacobian and continuation |
| `src/dynamics.js` | Time laws, analytic rates, equilibrium and prescribed-motion dynamics |
| `src/forward.js` | Constrained force-driven integration |
| `src/app.js`, `src/analysis-ui.js` | State, commands, loads and analysis configuration |
| `src/editor.js`, `src/interaction.js` | Editor tools, selection, gestures and history |
| `src/scene.js`, `src/workspace.js` | Engineering schematic and model/gallery workspace |
| `src/plots.js` | Measurement channels, plots and SVG/CSV |
| `reference/offset-slider-crank.html` | Historical standalone analysis reference |

Classic scripts load in explicit HTML order. Do not reorder arbitrarily.
The public repository contains runnable source only; development checks remain separate.

Use **Verify** in the workbench for internal reference tests. The software is a research and teaching tool, not a certified commercial CAE substitute. Set measured mass/inertia/loading and independently validate results for engineering decisions.
