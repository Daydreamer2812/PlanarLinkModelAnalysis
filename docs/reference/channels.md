# Result channels and exports

[Documentation home](../README.md) · [Model format](model-format.md) · [Solver methods](solvers.md)

Result channels are computed from the emitted run frames, not the current editor pose or decorative SVG shape. Every saved graph and digital instrument binds a quantity key, a target kind and ID and, for point kinematics, a body-local point. Select **Run**, then choose a channel using Results or a selected object's quick actions; Force analysis specializes joint/actuator/load inspection. See the [results workflow](../guide/results.md) for UI steps.

## Data conventions

- Any supported scalar result channel can be selected independently for the horizontal or vertical axis, including sample time, input coordinate and frame index. The input unit is seconds for time-programmed/forward runs, percentage for multiple legacy drivers, degrees for a single R drive, and millimetres for a single P drive. Custom XY pairs are aligned by frame index, not sorted or interpolated. A spatial point trajectory retains equal-scale world XY axes.

- World +X/+Y and CCW rotation follow the model; point positions mm, orientation deg, linear speed m/s, linear acceleration m/s², angular speed rad/s, angular acceleration rad/s².
- Body-point positions use the solved body origin + rotated local point. Where available, analytic origin rates are transported to the selected rigid point:
  - velocity = origin velocity + angular velocity × world offset;
  - acceleration = origin acceleration + angular acceleration × offset − angular speed² × offset.
- Angular, COM momentum, body force and net moment channels are body-wide; changing the probe location does not change them.
- Scalar derivative channels dX/dInput, dY/dInput and dθ/dInput differentiate solved positions versus the active input axis. For one R driver the derivative denominator is **rad**, even when the horizontal axis displays deg; for one P driver it is mm; for multiple monotone drivers it is percentage points; programmed/forward runs use physical seconds.
- Included angle has range [0°,180°] and is undefined for a zero-length ray; it is not unwrapped orientation. Distance is unsigned. XY trajectory uses world position samples.
- A sampled convex hull is an envelope of sampled points; its interior is not proven reachable.

## What is actually available?

Kinematics resolves geometric positions and rates, not load equilibrium; therefore load/reaction/effort, energy and power channels may be unavailable even if the model contains physical definitions. Quasi-static solves modeled equilibrium without inertial balance; kinetic-energy/net-inertia outputs are not a dynamic solution. Inverse and forward supply equilibrium and dynamic outputs if valid. A PD target/error stream requires an active controller and an appropriate physics run. Contact channels require a defined, active circular proxy. In every mode, invalid frames and detached/suppressed targets are unavailable. Individual reactions may be nonunique in a geometrically redundant assembly.

**Unavailable is not zero.** Inspect sample coverage and messages. A chart gap or digital "—" is not a no-load measurement. A true valid zero is preserved as numerical zero. Plot labels carry engineering units, and incompatible units are assigned distinct plot panels rather than silently summed or converted.

### Force channels: reaction versus transmission

Ideal constraint reaction (`jointFx`, `jointFy`, `jointTorque`, `jointNormal`) is **not** the full transmitted joint wrench. The latter (`jointTotalFx`, `jointTotalFy`, `jointTotalCouple`) acts on body B, including identified ideal reaction and modeled joint effort/resistance/elastic contributions. The couple is about the B-side anchor. For P joints:
- positive axial follows A's rotated guide axis,
- positive transverse is 90° CCW from that axis.
World-force direction is atan2(Fy,Fx) in deg, undefined for a zero vector. Local force components rotate the world transmitted force into B's solved local axes.

The prescribed additional drive effort is the solved ideal driver reaction needed **in addition to** known applied joint effort. Total drive effort sums the prescribed additional effort and user effort; passive spring/damping reactions are reported separately. Drive power is additional prescribed effort times signed speed. For a purely force-driven model, plot applied joint effort or delivered PD effort rather than looking for a nonexistent prescribed drive.

For an R joint with explicit pin geometry, nominal average projected pressure = resultant radial force / (diameter × loaded engagement length). Average direct shear stress = 4 × resultant / (shear-plane count × π × diameter²). With geometry in mm, both are MPa. These are bookkeeping averages, not stress concentration, bending, FEA, detailed contact pressure or bearing capacity ratings.

"External force" refers to known force contributions excluding unknown ideal constraint reactions. Its external moment is about the body origin. "Net force" in dynamic modes means m times actual COM acceleration; net moment about COM is centroidal I times angular acceleration. The net force need not equal known external force before ideal reactions are included.

### Controller, passive elements and power

Controller request = feedforward + signed position/velocity feedback in SI. Delivered effort includes clipping; saturation is 1 when the request exceeds the signed absolute bound and 0 otherwise. Controller mechanical power uses actual signed relative speed. It is not an electrical power model.

Axial connector force acts on body B along A→B: positive effort indicates compression, negative tension. Cable tension is nonnegative magnitude, 0 when slack; "loaded" is 1 for nonzero tension. Connector lengths/rates are SI (m and m/s), unlike model length fields in mm. Compliant contact reports gap/penetration in mm; its velocity and force terms use SI, positive normal along outward normal or from B to A in a circle pair; tangential force sign follows the chosen tangent. Contact moments are about the corresponding body origin.

Potential energy includes elastic energy and gravitational potential. Mechanical energy = kinetic + potential. Passive resistance power includes dissipative joint, connector, stop and contact contributions; elastic power changes potential. "External power" includes known modeled generalized loads (including gravity, resistance and elasticity). Power balance is instantaneous external + additional prescribed-driver power − inertial power, not an integral energy conservation metric. Do not double-count component power while summing grouped channels.

## Complete channel identifiers

The following tables are generated from the actual plot registry in [src/plots.js](../../src/plots.js). They document the VU1.0 quantity identifiers accepted by saved instrument specifications. This is an internal registry, not a promised external programming API. "R/P" denotes variant units according to joint type. The target ID is a joint ID for driver/joint, attachment record ID for load/connector/contact/gear, body ID for body, measurement ID for measurement, and empty for model-level data. Transmission target kind is historically named `gear` for gears, belts and cams.

### Body and probe

| Quantity ID | Display label | Unit |
| --- | --- | --- |
| `x` | X position | mm |
| `y` | Y position | mm |
| `xy` | Point trajectory | mm |
| `a` | Orientation | deg |
| `vx` | X velocity | m/s |
| `vy` | Y velocity | m/s |
| `speed` | Point speed | m/s |
| `ax` | X acceleration | m/s² |
| `ay` | Y acceleration | m/s² |
| `acc` | Point acceleration | m/s² |
| `omega` | Angular velocity | rad/s |
| `alpha` | Angular acceleration | rad/s² |
| `dx` | dX / dInput | mm/rad, mm/mm, mm/% or mm/s |
| `dy` | dY / dInput | mm/rad, mm/mm, mm/% or mm/s |
| `da` | dθ / dInput | rad/rad, rad/mm, rad/% or rad/s |
| `momentumX` | COM linear momentum, X | kg·m/s |
| `momentumY` | COM linear momentum, Y | kg·m/s |
| `momentumMagnitude` | COM linear momentum magnitude | kg·m/s |
| `angularMomentum` | Angular momentum about COM | kg·m²/s |
| `netForceX` | Net force, X | N |
| `netForceY` | Net force, Y | N |
| `netForceMagnitude` | Net force magnitude | N |
| `netMomentCOM` | Net moment about COM | N·m |
| `forceX` | External Fx | N |
| `forceY` | External Fy | N |
| `forceMag` | External force | N |
| `torque` | External moment | N·m |

### Measurement

| Quantity ID | Display label | Unit |
| --- | --- | --- |
| `distance` | Distance | mm |
| `angle` | Included angle | deg |

### Prescribed driver

| Quantity ID | Display label | Unit |
| --- | --- | --- |
| `driverEffort` | Additional drive effort | N·m (R) / N (P) |
| `driverTotalEffort` | Total drive effort | N·m (R) / N (P) |
| `driverPower` | Drive power | W |

### Joint and applied/control effort

| Quantity ID | Display label | Unit |
| --- | --- | --- |
| `jointFx` | Reaction Fx | N |
| `jointFy` | Reaction Fy | N |
| `jointF` | Reaction force | N |
| `jointTorque` | Reaction couple | N·m |
| `jointNormal` | Guide normal reaction | N |
| `jointTotalF` | Transmitted resultant force on B | N |
| `jointTotalFx` | Transmitted force on B, world X | N |
| `jointTotalFy` | Transmitted force on B, world Y | N |
| `jointTotalCouple` | Transmitted couple at B anchor | N·m |
| `jointForceAngle` | Transmitted force direction (world) | deg |
| `jointLocalFx` | Transmitted force, B local X | N |
| `jointLocalFy` | Transmitted force, B local Y | N |
| `jointAxial` | Total axial force on B | N |
| `jointTransverse` | Total guide normal force on B | N |
| `jointDriveAxial` | Additional prescribed axial drive | N |
| `jointBearingPressure` | Nominal projected pin bearing pressure | MPa |
| `jointPinShearStress` | Nominal average pin direct shear stress | MPa |
| `controllerTarget` | PD target coordinate | deg (R) / mm (P) |
| `controllerError` | PD position error (target − actual) | deg (R) / mm (P) |
| `controllerTargetSpeed` | PD target speed | rad/s (R) / m/s (P) |
| `controllerSpeedError` | PD velocity error | rad/s (R) / m/s (P) |
| `controllerCommand` | PD requested effort before clipping | N·m (R) / N (P) |
| `controllerEffort` | PD delivered effort | N·m (R) / N (P) |
| `controllerLimit` | PD absolute effort limit | N·m (R) / N (P) |
| `controllerFeedforward` | PD feedforward request | N·m (R) / N (P) |
| `controllerSaturation` | PD saturation (1 = clipped) | 1 |
| `controllerPower` | PD actuator mechanical power | W |
| `appliedJointEffort` | Applied joint effort | N·m (R) / N (P) |
| `jointPosition` | Relative joint position | deg (R) / mm (P) |
| `jointSpeed` | Relative joint speed | rad/s (R) / m/s (P) |
| `resistanceEffort` | Joint resistance effort | N·m (R) / N (P) |
| `resistancePower` | Joint resistance power | W |
| `springEffort` | Joint spring effort | N·m (R) / N (P) |
| `springPotential` | Joint spring energy | J |
| `springPower` | Joint spring power | W |
| `stopEffort` | End-stop effort | N·m (R) / N (P) |
| `stopPenetration` | End-stop penetration | rad (R) / m (P) |
| `stopPotential` | End-stop elastic energy | J |
| `stopPower` | End-stop total power | W |
| `stopElasticPower` | End-stop elastic power | W |
| `stopDampingPower` | End-stop damping power | W |
| `stopDampingEffort` | End-stop damping effort | N·m (R) / N (P) |

### Point load

| Quantity ID | Display label | Unit |
| --- | --- | --- |
| `loadFx` | Applied force X | N |
| `loadFy` | Applied force Y | N |
| `loadForce` | Applied force magnitude | N |
| `loadTorque` | Applied torque | N·m |
| `loadScale` | Load multiplier | 1 |

### Gear, belt and cam

| Quantity ID | Display label | Unit |
| --- | --- | --- |
| `gearTorqueA` | Transmission input torque A | N·m |
| `gearTorqueB` | Transmission output torque B | N·m |
| `gearPowerA` | Transmission power A | W |
| `gearPowerB` | Transmission power B | W |
| `gearSpeedA` | Transmission angular rate A | rad/s |
| `gearSpeedB` | Transmission angular rate B | rad/s |
| `gearRatio` | Rotary transmission ratio | 1 |
| `gearClosure` | Rotary transmission closure error | rad |
| `camDisplacement` | Cam follower coordinate | mm |
| `camLift` | Cam lift from base | mm |
| `camSlope` | Cam lift slope | mm/rad |
| `camCurvature` | Cam lift curvature | mm/rad² |
| `camFollowerSpeed` | Cam follower speed | m/s |
| `camForceB` | Cam generalized follower force B | N |
| `camClosure` | Cam coordinate closure error | mm |

### Axial connector and cable

| Quantity ID | Display label | Unit |
| --- | --- | --- |
| `connectorLength` | Connector length | m |
| `connectorExtension` | Connector extension | m |
| `connectorSpeed` | Extension rate | m/s |
| `connectorEffort` | Axial effort | N |
| `connectorSpringEffort` | Axial spring effort | N |
| `connectorDampingEffort` | Axial damping effort | N |
| `connectorFx` | Force on B, X | N |
| `connectorFy` | Force on B, Y | N |
| `connectorPotential` | Connector elastic energy | J |
| `connectorSpringPower` | Connector spring power | W |
| `connectorDampingPower` | Connector damping power | W |
| `connectorTension` | Tensile force | N |
| `connectorSlack` | Cable slack length | m |
| `connectorLoaded` | Cable under tension | 1 |
| `connectorPower` | Connector total power | W |

### Compliant contact

| Quantity ID | Display label | Unit |
| --- | --- | --- |
| `contactGap` | Signed contact gap | mm |
| `contactPenetration` | Contact penetration | mm |
| `contactNormalForce` | Contact normal force | N |
| `contactFrictionForce` | Contact tangential force | N |
| `contactResultant` | Contact resultant force | N |
| `contactFx` | Contact force, world X | N |
| `contactFy` | Contact force, world Y | N |
| `contactTorque` | Contact moment about A origin | N·m |
| `contactTorqueB` | Contact moment about B origin (circle-pair) | N·m |
| `contactNormalSpeed` | Contact normal velocity | m/s |
| `contactSlipSpeed` | Contact slip velocity | m/s |
| `contactPotential` | Contact elastic energy | J |
| `contactPower` | Contact force power | W |
| `contactElasticPower` | Contact elastic power | W |
| `contactDampingPower` | Contact damping power | W |
| `contactFrictionPower` | Contact friction power | W |

### Whole model and numerical diagnostics

| Quantity ID | Display label | Unit |
| --- | --- | --- |
| `contactEnergyTotal` | Total contact elastic energy | J |
| `contactPowerTotal` | Total contact elastic power | W |
| `kinetic` | Kinetic energy | J |
| `potential` | Potential energy | J |
| `energyTotal` | Mechanical energy | J |
| `elasticEnergy` | Spring elastic energy | J |
| `elasticPower` | Spring elastic power | W |
| `limitEnergy` | End-stop elastic energy | J |
| `limitPower` | End-stop elastic power | W |
| `powerExternal` | External power | W |
| `powerResistance` | Total resistance power | W |
| `powerDriver` | Total driver power | W |
| `powerBalance` | Power balance error | W |
| `res` | Scaled closure residual | 1 |
| `rank` | Constraint rank | 1 |
| `pivot` | Driven Jacobian pivot ratio | 1 |
| `physicalSigma` | Physical singular-value ratio | 1 |
| `drivenSigma` | Augmented singular-value ratio | 1 |
| `physicalCondition` | Physical Jacobian condition | 1 |
| `drivenCondition` | Augmented Jacobian condition | 1 |
| `closureError` | Scaled closure error | 1 |
| `equationResidual` | Scaled equilibrium residual | N·m |

Notes on target eligibility:
- All active R/P joints allow coordinate, speed, resistance, spring, stop and controller channels. F has no actuator coordinate. Guide-normal and axial/transverse channels require P; nominal pin pressure/shear require R with bearing dimensions.
- Active prescribed drivers only for prescribed-driver channels.
- Cam quantities require cam elements. Rotary B torque, B speed, constant rotary ratio and rotary closure channels are not cam quantities. Cam follower generalized force and speed replace rotary B outputs.
- Cable slack and loaded flag require a cable; axial length/force/power also support spring-dampers.
- Circle-pair B contact moment only for a circle pair.
- Model SVD ratios/condition numbers derive from re-evaluated active constraints at emitted states. "Driven Jacobian pivot ratio" is a different solver-scaled rank metric. Equilibrium residual is reported in scaled generalized N·m, not dimensional linear force alone.

## Chart axes and derived channels

Input axis is one R coordinate in deg, one P coordinate in mm, multi-driver shared progress (%) or time (programmed/forward). Time uses actual run timestamps; Frame counts from one. A scalar channel may be used as X to construct a cross plot. XY trajectory is a geometric channel with paired millimetre values.

A derived scalar can combine two bound scalar channels with +, −, × or ÷. Addition/subtraction require identical displayed units; multiplication/division carry compound units. No arbitrary expression execution, nested compositions, XY operands or automatic unit conversion is provided. Missing operands or a zero denominator yield an unavailable result at that sample.

## CSV and SVG

In a chart or canvas instrument, use **CSV** for sampled data and **SVG** for a vector figure. CSV begins with Frame, Time [s], Input [unit], then an optional custom-axis column and one column per scalar channel; trajectories export X and Y in mm as separate columns. Finite values are formatted to 13 significant digits, unavailable fields are empty. Header labels are quoted; records use CRLF. SVG exports the currently rendered plotting configuration including the active frame cursor. It is a figure, not a model or data table.

For comparisons across model changes, capture a curve in Run comparison before editing. Frozen curves retain their channel identity, sampled values, input/time, model snapshot and completion metadata; use comparison CSV/JSON export to preserve them. A saved model's instrument definition is live and requires a new run after reopening.

For reproducible research, save the assembly JSON, exported raw CSV and chosen solver mode with the figure. Record the model name/version, driver law/duration, output samples, active loads, assumptions and completion diagnostics. Do not compare a partial valid prefix against a full-duration run without marking coverage.
