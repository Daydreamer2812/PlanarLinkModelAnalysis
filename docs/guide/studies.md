# Parameter studies and comparative workflows

[Documentation home](../README.md) · [Quick start](quickstart.md) · [Results](results.md) · User guide

## When to use each tool

| Task | Tool | Output |
| --- | --- | --- |
| Check an assembly before running | Run tools → Check model… | Initial ranks, residuals, driver count and physical-parameter warnings |
| Solve one model | Assemble / Run | Valid sequence of configurations/time samples and outputs |
| Compare two full time histories | Results → Run comparison | Frozen independent curves and source models |
| Investigate one parameter across a range | Run tools → Design study… | Independent case solves and sampled metrics |
| Vary a selected model parameter interactively | Inspect → Parameter slider… | Undoable parameter update, optional rerun |
| Check physical-profile separation | Inspect → Clearance… | Pairwise sampled polygon overlap, contact and separation |

These tools have different meanings. A slider changes a model parameter, not a live dynamic control input. A design study reruns each independent variant; it does not continuously interpolate the assembly between cases. A sampled clearance study does not solve contact forces.

## Model audit

Open **Run tools → Check model…**. Inspect physical and augmented ranks, number of moving bodies, prescribed driver count, initial closure and start-coordinate differences, masses and centroidal inertias, gravity and time settings. The audit is read-only: use Assemble to correct feasible initial geometry, or Analysis setup to change physical inputs.

One successful initial audit does not demonstrate a valid continuous path. The run can reach a singularity, incompatible prescribed coordinate or failure later.

## Tutorial: damping study

**Objective:** evaluate how the viscous damping coefficient changes the excursion of a free oscillator.

1. Load **Examples → Vibration & pendulums → 1 DOF · damped free vibration**. Verify the model is using Forward dynamics (free P joint; mass 1.5 kg; stiffness 45 N/m).
2. Run once, then inspect the default displacement graph. Use Demo guide to add mechanical energy and damping-power plots. Save the baseline JSON if needed.
3. Open **Run tools → Design study…**. Under **Parameter**, choose the spring–damper connector's damping coefficient (N·s/m). Set **From = 0**, **To = 20**, **Cases = 11**, and **Samples per case = 401**. Set Analysis mode explicitly to **Forward dynamics**, including the undamped endpoint. Keep Jacobian SVD enabled.
4. Click **Run study**. Inspect complete/partial/failed status for all 11 independent cases. In Compare metric choose **Probe path length** or **Probe X stroke**. The probe is attached to the mass; path length counts its total sampled travel over the run.
5. Use the sorted table and solver messages to distinguish an actual response from an invalid case. Click Export CSV to preserve the sampled metrics and diagnostic context.
6. Select a complete case, e.g. 12 N·s/m, and click **Apply selected value**. Only the investigated parameter is applied, not the study's temporary sample count/mode override. Run again and compare the full time history. Use Undo to restore the original coefficient.

### Expected engineering trend

For an ideal unforced viscously damped single oscillator,

$$
m\ddot x+c\dot x+kx=0,\qquad
\omega_n=\sqrt{k/m},\qquad
\zeta=c/(2\sqrt{km}).
$$

The critical damping coefficient is $c_\mathrm{crit}=2\sqrt{45\cdot1.5}\approx16.43$ N·s/m. Cases below it oscillate with decaying amplitude; the critically/overdamped ideal response returns to equilibrium without oscillation for zero initial velocity. The sampled travel and stroke metrics are finite-horizon estimates, not direct settling-time measurements or continuous extrema. The user's model may differ from the ideal experiment if extra loads or constraints are present.

### Reference run

For the unmodified supplied template, cases from c = 0 to 20 N·s/m in increments of 2 were executed with 401 samples per case and 5 s duration. All 11 completed with 401/401 valid frames. Selected sampled results (rounded):

| Damping c (N·s/m) | Probe X stroke (mm) | Total probe travel (mm) |
| ---: | ---: | ---: |
| 0 | 110.00 | 969.51 |
| 4 | 79.99 | 146.45 |
| 12 | 56.91 | 58.96 |
| 20 | 55.00 | 55.00 |

These are computed numerical references for the documented model, not independent experimental observations. Reproduce the setup, and compare your results at the same sample density and duration.

## How a design study works

- It captures an immutable assembly snapshot and solves each case independently from its original initial geometry/branch seed.
- Supported parameters are generated from the actual model: driver endpoints or travel, geometry scale, mass, inertia, duration, gravity, applied forces and efforts, resistance, elasticity, controller gains and other supported physical elements.
- Geometry scale updates associated local geometry, markers, local anchors, COM and local load/probe/trace coordinates; it does **not** automatically rescale mass or inertia.
- Use the explicit analysis mode for a fair comparison. Auto can select different analysis types when a parameter switches a load on or off.
- Up to 31 cases, 401 output samples per case. Cancel stops between cases. Case table views include Overview, Motion, Loads, PD servos, Numerical and All metrics.
- Partial cases describe only their successfully solved region; the study does not interpolate missing frames. Undefined reactions remain blank.
- Report sampled extrema and the emitted coverage. Increasing the output density can improve the sampling of extrema, not guarantee discovery of all singularities.

## Tutorial: compare PD gains

1. Load **2 DOF · controlled coupled masses**, Run, inspect the PD position error plot and delivered force.
2. Use **Compare** on the error graph or **Results → Run comparison**. Choose the error channel, target joint (J2) and Time, then capture the curve.
3. Open **Dynamics → Position controller (PD)…**. Change only Kp (keep the target, Kd, actuator limit, model and duration fixed), commit and Run. Capture the same channel again.
4. Inspect both curves and separately check delivered effort and clipped samples. Repeat using another Kp if desired. A higher Kp does not automatically improve a saturated or coupled response.
5. Export CSV for quantitative comparison, SVG for visual comparison, or JSON including each exact source model and raw sample data. Captured series are session-local; save before closing the tab.

Run comparison supports up to eight frozen curves from independently sampled runs. A common quantity, units and horizontal axis are required. No resampling, interpolation or extrapolation is performed, so each curve retains its own grid and valid prefix. For tracking analysis, compare physical time rather than phase/coordinate position unless that is the intended independent variable.

Design Study also exposes controller-related metrics, such as peak sampled position error and delivered effort, and the clipped-sample fraction. Linear and angular error/effort remain separate. No stability or optimal-controller certificate is implied by a low sampled error or absence of clipping.

## Report an engineering result

Include the exact model JSON, source/release version, fixed and varied parameters with units, analysis mode, duration, samples, valid counts, sampled Jacobian condition/closure indicators, CSV, and the rationale for accepting or rejecting each case. For a research design decision, perform independent calculations and sensitivity to sampling/tolerance, and validate hardware loads separately. Never compare partial extrema to complete extrema without clearly annotating the coverage.

Next: [Troubleshooting and shortcuts](troubleshooting.md).
