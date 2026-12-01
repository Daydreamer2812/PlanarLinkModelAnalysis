# Numerical methods and solver reference

[Documentation home](../README.md) · [Model format](model-format.md) · [Channels](channels.md) · [Examples](examples.md)

PlanarLinkModelAnalysis is a planar rigid multibody constraint and dynamics workbench. This page states the actual first-release formulations and numerical boundaries, not a guarantee of a globally correct solution or suitability for safety-related certification.

## Choosing an analysis

| Mode | Coordinate inputs | Result |
| --- | --- | --- |
| Kinematics | Independent prescribed R/P coordinates equal to physical mobility | Closure, position, velocity, acceleration; no solved equilibrium |
| Quasi-static | Fully prescribed | Forces/reactions at each pose without inertial balance terms; may include velocity-dependent loads at the configured motion rate |
| Inverse dynamics | Fully prescribed | Same trajectory plus required additional driver effort, ideal constraint reactions, energy and power |
| Forward dynamics | No prescribed driver, or independent prescribed drivers with at least one passive DOF | Time integration of unconstrained coordinates under mass, inertia and applied/passive forces; mixed prescribed/passive motion is supported |
| Auto | Determined from active loads and drive count | Load-free → kinematics; effective load with fully prescribed mobility → inverse; load with free coordinates → forward |

Auto considers gravity, nonzero active point/joint loads and waveforms, resistance, active spring/cable/stop/contact, controller and nonzero initial velocities. Placeholder mass, zero load rows and suppressed items do not trigger dynamic analysis. Auto dispatch does not establish driver independence or invertibility; the solver checks these separately. Explicit forward is useful for unforced motion with no physical input. Inverse/quasistatic modes do not integrate initial user-entered COM velocities: their motion law defines rates.

A prescribed-motion command enforces a coordinate regardless of force demand. A controller delivers a clipped force/torque; it is **not** an additional prescribed motion. Only independent driver rows should be added.

## Generalized coordinates and scaling

For each active moving rigid body, the solver's coordinates are

$$q_i=[x_i/L_0,\; y_i/L_0,\;\theta_i]^T,\quad L_0=100\ \mathrm{mm}=0.1\ \mathrm{m}.$$

Angles are radians internally; UI angles are degrees. The world attachment position is

$$p_i^{(a)}=r_i+R(\theta_i)a_i,\quad
R(\theta)=\begin{bmatrix}\cos\theta&-\sin\theta\\\sin\theta&\cos\theta\end{bmatrix}.$$

Use consistent units in this expression. Joint residuals use positions divided by 100 mm or angle difference in radians. Scaling helps balance translation and angular rows; it does not turn a condition number into a dimension-independent mechanical performance metric.

For virtual work, define $S=0.1$ m and body-origin to force point vector $r$ (m). A world force $F$ and free couple $\tau$ contribute

$$Q_i=[S F_x,\;S F_y,\;r_xF_y-r_yF_x+\tau]^T.$$

Thus $Q^T\delta q$ is in joules. Body-local forces rotate into world at each pose; attachment positions rotate independently of whether the force direction is world-fixed.

## Physical constraints and mobility

Let $p_A,p_B$ be the world anchor points expressed in scaled coordinates, $d=p_B-p_A$, and $u=[\cos(\theta_A+\beta),\sin(\theta_A+\beta)]^T$. Here $\beta$ is the A-local guide angle; $v=[-u_y,u_x]^T$ is its normal.

| Joint | Residual rows | Count |
| --- | --- | ---: |
| Revolute R | $d_x=0,\ d_y=0$ | 2 |
| Prismatic P | $v^Td=0,\ \theta_B-\theta_A-\theta_{rel}=0$ | 2 |
| Fixed F | $d_x=0,\ d_y=0,\ \theta_B-\theta_A-\theta_{rel}=0$ | 3 |
| Rotary gear/belt | $\psi_B-r\psi_A-\psi_0=0$ | 1 |
| Cam | $u^Td-f(\psi_A)/L_0=0$ on follower P | 1 |

In the cam formula $\psi_A$ denotes the input relative R coordinate and $f$ the follower position in mm. Gear/belt relative R coordinates $\psi$ are unwrapped radians; stored phase is converted from degrees. Transmission rows are bilateral ideal motion relations, independent of loading.

The physical constraint Jacobian is $J_p=\partial\Phi_p/\partial q$. For n active moving coordinates, local physical mobility is

$$dof=n-\operatorname{rank}J_p,$$

not simply n minus the number of rows. Duplicate/redundant geometric constraints need not reduce mobility, but may make individual force multipliers indeterminate. Each independent prescribed coordinate adds one row to $J_a$ (augmented Jacobian). For R the added residual is relative angle minus target (rad). For P it is axial projection minus target divided by $L_0$.

A rotation-dependent guide origin and axis are differentiated with respect to both bodies; a moving prismatic guide is not a stationary world axis. Each P joint additionally has a finite signed interval `travelLimit`. After closure, the prescribed-motion solver rejects a configuration beyond the interval (1e-6 mm numerical tolerance); constrained drag and forward integration reject invalid trial states. Results contain the valid prefix and a named limit diagnostic. Prescribed configuration intervals also receive bounded adaptive intermediate probes when coarse or near a passive slider limit; the requested output grid remains unchanged. This finite numerical guard is not proof of continuous travel safety; refine sampling near limits and singularities. This inequality is a domain check, not an additional equality/DOF constraint or a prediction of rigid-stop impact, reaction or rebound. For compliant stop response, define a separate stop inside the allowed axial domain.

## Assembly, continuation and differentiated rates

Initial assembly and prescribed continuation solve $\Phi(q,t)=0$ using damped least squares:

$$(J^TJ+\lambda I)\Delta q=-J^T\Phi.$$

The damping and limited correction length adapt to residual norm improvement. The numerical implementation targets max scaled residual 1e-10 during iterations and accepts finite configurations with closure ≤1e-8. These are solver-scale residual thresholds, not dimensional tolerances on real components.

Continuation walks neighboring input states, subdividing increments and including sinusoidal extrema, keyframe knots, absolute-second sequence stages and narrow cam segments. Output frames contain the requested grid. Geometric closure alone is not validity of differentiated motion: fully prescribed rates require full augmented column rank and a sufficiently regular local Jacobian.

Write the rows as $\Phi_0(q)=u(t)$, with zero on passive rows; prescribe driver targets and differentiate:

$$J_a\dot q=\dot u,\qquad J_a\ddot q=\ddot u-\dot J_a\dot q.$$

The rate solver uses analytic constraint rows and analytic acceleration-bias terms, with rank-revealing factorization and consistency checks. This differs from numerical differentiation of plotted samples. One-sided sample derivative estimates and rates close to singularities are not interchangeable.

### Motion laws

Let $s=t/T$ on [0,1], $\Delta=u_1-u_0$, and $u(t)=u_0+\Delta h(s)$. The range functions are:

| Law | h(s) |
| --- | --- |
| Linear | $s$ |
| Smooth (quintic) | $10s^3-15s^4+6s^5$ |
| Cycloidal | $s-\sin(2\pi s)/(2\pi)$ |
| Half-cosine | $(1-\cos(\pi s))/2$ |

The derivatives with physical time are $\dot u=\Delta h'(s)/T$, $\ddot u=\Delta h''(s)/T^2$. Smooth and cycloidal have zero endpoint velocity and acceleration; cosine zero velocity but nonzero endpoint acceleration. Programmed sinusoidal motion uses $u=o+A\sin(2\pi N s+\varphi)$; keyframe intervals and absolute-second sequence stages use the smooth quintic law. For sequences, each physical interval has its own duration, and the coordinate holds with zero velocity/acceleration after the final stage. Average speed determines a stage duration or displacement, not a constant instantaneous velocity. Conditional wait stages are resolved on the common absolute-second clock before integration. Absolute-time and referenced-stage completion waits release no earlier than their ready time. A coordinate wait finds the first eligible crossing in the known monotone quintic segments of another active sequence, in the native coordinate and requested direction; invert the quintic progress for the crossing time. The stage scheduler advances resolvable prefixes, including reciprocal dependencies when there is a causal ordering, and rejects unresolved/unreachable programs rather than silently falling back. Positive-duration waits add constant-coordinate intervals; zero-time waits preserve authored stage numbering without duplicate interpolation knots. The resulting prescribed curves still use the same C² analytic derivatives. This is command scheduling, not event location on measured/passive state or contact. Stage boundaries within the run are included in continuation and resolved by internal forward integration; requested uniform output samples are preserved. A shorter Stop time truncates a sequence, not rescales it. For shared monotone range motion without per-driver programs, geometry samples are equally spaced in coordinate progress; physical time follows the inverse range law. Programmed and forward runs emit a uniformly spaced time grid. Plot the actual Time column rather than reconstructing it from frame index.

## Dynamics

Let $M(q)$ be the mass matrix in scaled body-origin coordinates. For each body define $r_c$ the rotated origin-to-COM vector (m), $S$ the translation scale, $m$ mass and $I_c$ centroidal inertia. Then

$$M_i=\begin{bmatrix}
mS^2 & 0 & -mS r_{c,y}\\
0 & mS^2 & mS r_{c,x}\\
-mS r_{c,y} & mS r_{c,x} & I_c+m\|r_c\|^2
\end{bmatrix}.$$

The offset COM contributes a convective term in the origin frame. The implemented forward form is

$$M\ddot q=Q-h+J_a^T\lambda,\qquad
J_a\ddot q=\ddot u-\dot J_a\dot q,$$

where for each body $h_i=[-Sm\omega^2r_{c,x},-Sm\omega^2r_{c,y},0]^T$ and $Q$ includes modeled loads, elastic/damping inputs and gravity. Reaction sign is force/couple on the B-side of a joint according to its row convention.

Inverse dynamics evaluates the already prescribed state, reconstructs COM acceleration, and solves the dual balance $J_a^T\lambda=M\ddot q+h-Q$; quasi-static neglects the inertial right-hand-side terms. Physical equilibrium uses SI forces/torques. Redundant rows can make a particular multiplier non-unique even with a unique pose and drive effort. Only identifiable individual reactions are exported; missing components must not be interpreted as zero. A transmitted wrench aggregates ideal reactions plus identified joint load contributions; see [Channels](channels.md).

### Forward constrained acceleration

For independent active rows, eliminate acceleration:

$$\left(J_aM^{-1}J_a^T\right)\lambda =
\ddot u-\dot J_a\dot q - J_a M^{-1}(Q-h).$$

The implementation uses an analytic body-block inverse mass operator, diagonal equilibration of the Schur system, rank-revealing independent row selection when necessary, and checks original constraint rows. All active moving masses and centroidal inertias must be strictly positive. Prescribed and passive rows are handled together in mixed integration.

Initial user velocities are world COM components and angular speed, converted to body-origin coordinates and projected into the affine velocity constraints with the mass metric. A zero velocity request with nonzero prescribed motion becomes a compatible minimum-kinetic-energy velocity. Check recorded projection adjustments if initial conditions are important.

The time integrator advances $(q,\dot q)$ with adaptive fourth-order Runge–Kutta step doubling. Local differences between two half steps and a full step estimate error. The solver bounds steps for high-frequency inputs, narrow cam segments and active compliant elements/controller bandwidth; after a candidate step it projects position and velocity back to the constraint manifold. Projection corrections beyond tolerance cause rejection. Integration is explicit and is not a universal stiff-system solver. The source caps internal work and stops at minimum step or unresolved singularity. Output samples are not the internal integration steps.

## Force-law models

All following physical expressions use metres/radians and seconds where appropriate.

| Element | Signed model |
| --- | --- |
| Point force | Local attachment, global or rotating body-local components; free couple can be added |
| Joint effort | Signed actuator $e$ on R (N·m) or P (N) with power $e\dot s$ |
| Joint spring | $e_s=-k(s-s_0)$, $V=\tfrac12k(s-s_0)^2$ |
| Viscous/Kinetic resistance | $e_r=-C\tanh(\dot s/\epsilon)-B\dot s$ for forward, $\epsilon=0.001$ m/s or rad/s; not stiction |
| Axial spring-damper | $e=-k(L-L_0)-c\dot L$, force on B along A→B; tension is negative signed axial effort |
| Elastic cable | For $L>L_0$, $T=\max(0,k(L-L_0)+c\dot L)$; otherwise zero tension |
| Compliant stop | For penetration $z>0$, inward force/moment magnitude $\max(0,kz+c\dot z)$; not an exact travel constraint |
| PD actuator | $e=\operatorname{clip}(e_{ff}+K_p(s_d-s)+K_d(\dot s_d-\dot s),-e_{max},e_{max})$ |

Kinetic resistance in prescribed-motion inverse/quasistatic uses the signed direction of relative speed (the zero-speed value is zero), rather than attempting to infer static friction. Negative resistance power indicates dissipation. Ensure stop or cable stiffness/damping and mass scales permit a numerically resolved transient.

### Explicit contact

For a circular proxy and a fixed plane, outward normal $n$, circle center $c$, reference plane point $p$ and radius R, gap $g=n^T(c-p)-R$. Penetration is $z=\max(0,-g)$. While penetrating, use $N=\max(0,kz-c_dv_n)$ where $v_n$ is normal relative contact velocity. Signed sliding friction along tangent $t$ is

$$F_t=-\mu N\tanh(v_t/v_{slip}).$$

For circle pairs, the normal runs from center B to center A, gap is center distance minus both radii, and equal/opposite forces are applied at the common interface point. Coincident centers do not define a unique normal. Inspect gap/penetration and energy rather than interpreting overlap as a rigid collision. No restitution impulse or static friction algorithm is implemented.

### Cam and belt limits

The ideal cam follower uses periodic cycloidal rise/return; phase, high dwell, low dwell and rotation direction define its coordinate law. For a rise angular width $\Delta\psi$ and height H, $f=base+H[s-\sin(2\pi s)/(2\pi)]$ with $s$ the normalized angle. The analytic slope and curvature are included in the Jacobian and acceleration bias. Force and power are generalized quantities of this constraint, not surface contact pressure. Ideal gear/belt relations are lossless; there is no tooth geometry/contact, slip, backlash, belt tension or bearing rating model.

## Energy, power and diagnostic interpretation

Kinetic energy sums translational COM and rotational centroidal terms. Potential energy includes gravity, joint/connector elasticity, compliant stop and contact elasticity. The ideal passive holonomic constraints do zero work on compatible velocities. The additional driver effort times signed relative speed is prescribed-driver power. Total known applied generalized power (including modeled gravity, elastic and damping loads) plus additional driver power balances inertial power in valid dynamic frames. The power-balance error is instantaneous, not long-run energy drift. In a conservative unactuated example, inspect mechanical energy over time separately.

Diagnostic SVD computes singular values of scaled physical and augmented Jacobians directly by one-sided Jacobi sweeps, not via eigenvalues of $J^T J$. Reported ratio $\rho=\sigma_{min}/\sigma_{max}$ considers the smaller matrix dimension; structural nullity is separately reported. The condition number $1/\rho$ is undefined on rank loss. Numerical pivot ratios used by the solver are distinct from SVD ratios. None is a universal force-transmission factor or a proof of avoiding all singularities between output frames.

## Interpreting failed or partial runs

- Unassembled starting pose: inspect local anchors, marker references and relative orientation. Do not move connection points independently to hide a geometry error.
- Wrong number of independent drivers: use local rank-based mobility, including ideal transmissions. Remove redundant drive commands.
- Dead centers and rank changes: modify the branch/range or topology; reducing frame density does not make a singularity physical. The valid prefix is preserved and rejected configurations are not extrapolated.
- Indeterminate forces: remove unintended duplicate constraints or report aggregate/identifiable loads only. Undefined does not mean zero.
- Stiff or unstable response: check SI stiffness/inertia, control gains, contact penetration and integration diagnostics. Increase output sample density for inspection; this alone does not control adaptive step tolerance.
- Validate every research case independently. Geometry, mass, inertia, material, contact, friction and measurement assumptions are user-supplied. The framework is neither FEA nor a real hardware safety certification tool.

## Numerical evidence from the release baseline

The predecessor V22 numerical verification was retained for the 1.0 framework baseline: 11 educational dynamics models emitted 5,811/5,811 requested valid frames, with maximum scaled closure 9.926e-11; independent closed-form or small-step SI RK4 checks gave worst tested angular state error 3.037e-4 (rad or rad/s) and worst tested linear state error 4.246e-7 (m or m/s). Seven independent prescribed solver groups included analytic slider/pendulum reference checks, redundant reactions, finite-difference Jacobians, singular-endpoint handling and mass validation. Seven forward groups included free offset-COM body, damped slider, pendulum, rotating guide, kinetic friction, redundant constraints and invalid mass. These are regression cases, not an accuracy bound for arbitrary assemblies.

Implementation: [kinematics](../../src/kinematics.js), [dynamics](../../src/dynamics.js), [forward](../../src/forward.js), [contact](../../src/contact.js), [diagnostics](../../src/diagnostics.js), [shared calculation pipeline](../../src/solver-run.js).


## Optional simple branch continuation (kinematics only)

Strict remains the default. Select **Simulation Settings → Singularity policy → Ask which branch to follow (positions)** for supported single-range, one-DOF models. This numerical continuation uses an implicit tangent predictor and a square Newton corrector. A sign reversal of the full driven Jacobian is localized along the incoming branch; a corank-one driven Jacobian, physical rank loss, and two distinct second-order tangent roots are required. A smooth candidate is first bracketed using matching two-sided tangents. Both outgoing roots are then independently corrected at two regular poses, checked for distinct geometries and local travel/closure feasibility. The run pauses at the crossing, even if it lies between requested samples. Choose A (incoming tangent) or B (different outgoing tangent); the remaining path is recomputed with that explicit choice. No default branch is selected. A tangent switch at nonzero input speed can produce a velocity discontinuity; this is only a geometric continuation. This does not provide a formal global reachability proof or a generic singular DAE integrator. Couplings/cams, multi-axis and non-range programs use Strict; rank-deficient initial/terminal configurations, unresolved branches and infeasible motion are not bridged. Inverse, quasi-static and forward dynamics always retain strict checks.

For the synthetic offset slider-crank with crank 500 mm, rod 700 mm and offset 200 mm, the slider can follow a smooth configuration branch across the center even though the constraint Jacobian loses rank. A 701 mm rod has a real infeasible interval around the center and must stop. Positions are reported only at event-neighbour samples; velocity, acceleration, joint reactions and effort are unavailable there. CSV and headless JSON include position-only flags; between-sample events are recorded in the run summary. A completed animation is **not** a force-transmission or singularity-free certification.
