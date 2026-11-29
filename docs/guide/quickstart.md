# Quick start

[Documentation home](../README.md) · **PlanarLinkModelAnalysis VU1.0 (v1.0.0)** · User guide

PlanarLinkModelAnalysis is an interactive planar rigid-body simulation framework. A model describes bodies, constraints, prescribed motion and forces; the solver calculates configurations or time responses and the workbench displays them. It is intended for mechanism design, lab exercises and exploratory research, not structural approval.

## 1. Open a workspace

Use the online workbench, or extract the downloaded source release into a directory and open **index.html** in a current desktop Chrome, Edge or Firefox browser. No sign-in, package manager, external runtime service or build is needed. To enable the ordinary same-origin background worker while developing locally, start a static server **from the extracted source root**:

    python -m http.server 8080

Then open http://localhost:8080. Stop the server with Ctrl+C. Opening the source directly from disk is supported by the cooperative calculation fallback. Do not open the HTML while it is still inside the ZIP: its sibling assets must be accessible. A distributed self-contained HTML can be opened directly.

Use a mouse and a desktop-size display for construction and inspection; the workbench is not designed primarily for small phone screens.

## 2. Understand the workspace

| Region | Purpose |
| --- | --- |
| File, Save, Examples, Edit, Find | Load, create, exchange and recover models; find a command with Ctrl+K (search by tool, category or related keyword; ↑/↓ and Enter to run). |
| Assemble, Run, Run tools, Results | Check/solve the constraints, calculate a trajectory, audit and study the results. |
| Navigate / Geometry / Joints | Select, constrained drag, initial layout, geometry creation and connection tools. |
| Elements / Motion / Load / Dynamics | Transmission, prescribed motion, applied loads and passive or feedback elements. |
| Measure / Force analysis / Inspect | Create instruments, inspect forces and work with traces. |
| Objects / Properties / Tasks (left) | Browse bodies, joints and loads; inspect selected objects; configure an active tool. |
| XY drawing (center) | Select and manipulate the planar geometry, view the mechanism; open the bounded Plots workspace, focus a result, or hide it to return to drafting. |
| Timeline (bottom) | Seek, play, step, reset and choose playback speed or repetition; playback is not a new solve. |
| Status and Messages | Read progress, errors and the diagnostic history. |

Tasks share the same sidebar. Open **Motion** and **Load**, then switch between the open tasks using the selector. Switch to **Objects** to select a target, or **Properties** to inspect it. Switching tasks alone does not commit your draft. In applicable panels, **Float current panel** moves a registered task onto the canvas; **Dock in task manager** returns it. Wide utility dialogs retain their own workspace. Floating graphs are not the task manager.

## 3. Tutorial: offset slider–crank

**Objective:** obtain the slider stroke, inspect the kinematic condition, and export traceable data.

1. Click **Examples** and select **Offset slider-crank**. The mechanism contains three moving bodies: Crank, Connecting rod and Slider. Ground is fixed. The joints comprise three revolute pins and one prismatic guide.
2. Select **Crank pivot** (J1) under Joints. The model has one physical degree of freedom (DOF), actuated by crank rotation. Click **Motion** and inspect the existing start angle 25°, end 385°, and shared run duration / output sample count. Leave the default one-revolution program (361 output samples) unchanged.
3. Inspect the analysis mode indicator: the unloaded template uses kinematics under Auto. Click **Assemble** to close the initial constraints. This checks the *initial* configuration, not the entire travel.
4. Click **Run**. The calculation overlay reports progress and has a Cancel button. On completion, the timeline should have 361 valid configurations. Use Play/Pause, step, or drag the timeline. Select **Once**, **Loop** or **Ping-pong**. Repetition only replays the stored solution; it does not assert a physically periodic dynamic state.
5. Select the Slider (B3), then **Results → New plot…**. In Setup choose a slider position channel, e.g. X position, and X axis **Input position**. Use **Create plot** to retain it as an independent canvas instrument. Export CSV. See [Results](results.md) for combined channels, units and failure handling.
6. Open **Results → Diagnostics**; inspect physical and driven ranks, valid frame count, closure residual and the smallest sampled singular-value ratio. Do not ignore a failure simply because the drawing moves.
7. Click Save to write the current assembly JSON. Preserve the CSV and model JSON together when reporting the result.

### Independent check

The supplied example uses crank length $r=100$ mm, connecting rod $l=260$ mm and guide ordinate $y=-35$ mm. On the initial right-hand assembly branch, the slider coordinate is

$$
x(\alpha)=r\cos\alpha+\sqrt{l^2-(e+r\sin\alpha)^2},\qquad e=35\ \mathrm{mm}.
$$

Use the angle in radians inside numerical trigonometric functions; the interface and CSV use the displayed coordinate units. For a full revolution, the ideal stroke is approximately

$$
\sqrt{(l+r)^2-e^2}-\sqrt{(l-r)^2-e^2}\approx 202.2\ \mathrm{mm}.
$$

The sampled extrema may not coincide exactly with the continuous extrema. This check applies only to the stated branch and dimensions. Verify the model settings if your results differ.

### Change the duration

Set **Stop time (s)** beside **Run**, or choose **Settings** to set analysis mode and resolution. For example, set 4 s and 201 samples (uniform Δt = 0.02 s for linear or programmed motion). Click Apply & Run to calculate using these settings. See [simulation settings](motion-and-loads.md#set-simulation-time-from-the-toolbar).

## 4. Tutorial: free vibration versus feedback

1. Open **Examples → Vibration & pendulums**. Load **1 DOF · free undamped vibration**. Click **Demo guide**, then Run. Motion is force-driven, not a prescribed coordinate.
2. The model has mass 1.5 kg, stiffness 45 N/m and a 55 mm starting displacement from equilibrium; zero initial speed. Plot the joint displacement and mechanical energy using the guide's recommended channels.
3. The analytic period is $T_n=2\pi\sqrt{m/k}\approx1.147$ s. Displacement oscillates about equilibrium and energy is nearly conserved to numerical tolerance. The equilibrium position should not drift under an ideal undamped, unforced model.
4. Load **1 DOF · damped free vibration**. The same system has viscous damping 2.2 N·s/m; the amplitude decreases and damping power is non-positive.
5. Load **1 DOF · PD position control**. In **Dynamics → Position controller (PD)…** inspect the bounded controller. Run and compare requested coordinate, actual response, error and delivered effort. The reference does not constrain the body to follow it exactly.
6. Try **2 DOF · controlled coupled masses**, where only the second mass is actuated and the first responds through mechanical coupling. The supplied result graph overlays both coordinates and the desired reference for mass 2. More plots can be created from **Demo guide** without replacing the first graph.

All model dimensions and physical properties are illustrative. These examples serve as reproducible test cases; they are not experimental data.

## 5. Where to go next

- [Modeling and joint construction](modeling.md): body-local frames, pins, guides, physical profiles and editing.
- [Motion, loads and controllers](motion-and-loads.md): selecting the analysis and applying engineering inputs.
- [Results and measurements](results.md): plots, trajectories, joint loads and exports.
- [Parameter studies](studies.md): case sweeps and frozen comparisons.
- [Troubleshooting and shortcuts](troubleshooting.md): recovery, numerical failures and repeatable verification.
