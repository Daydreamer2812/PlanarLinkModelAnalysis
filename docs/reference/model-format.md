# Model format (JSON)

[Documentation home](../README.md) · [Solver reference](solvers.md) · [Result channels](channels.md)

PlanarLinkModelAnalysis VU1.0 (v1.0.0) uses an assembly JSON document, not a script or an expression language. The same format is used by File → Open, Save assembly, and JSON workspace. A saved assembly contains geometry, analysis settings and instrument definitions; it does **not** contain integration results, arbitrary code or physical CAD solids. This release retains the predecessor's model representation. Unknown experimental fields are not a supported extension mechanism.

## Coordinate conventions

- The simulation plane is world XY, with counterclockwise positive rotation about +Z. Enter body-origin position in **mm**, orientation in **degrees**. Body-attached marker coordinates, outlines, joint anchors, force application points, connector endpoints and measurement points are in that body's local frame, in mm.
- Convert a local point `p` to world position by `p_world = origin + R(theta) p`. To convert a measured world position to a body-local attachment, use `p_local = R(-theta)(p_world - origin)`.
- Mass (kg), centroidal inertia (kg·m²), gravity (m/s²), force (N), torque (N·m), initial COM velocity (m/s) and angular velocity (rad/s) use SI units. Do not enter inertia in kg·mm².
- Ground is exactly one fixed body with ID `G`. Using its zero origin and zero orientation is recommended; its local frame is then identical to world XY. Ground cannot be suppressed or assigned moving-body loads.

## Document fields

| Field | Type | Purpose |
| --- | --- | --- |
| `name` | string, required | Assembly title |
| `bodies` | array, required | One ground + up to 20 moving bodies |
| `joints` | array, required | Up to 50 revolute, prismatic, fixed joints |
| `drive` | object, required | Primary prescribed coordinate or empty driver; owns output sample count |
| `drives` | array, optional | Up to 19 additional independent prescribed coordinates |
| `physics` | object, optional | Analysis mode, duration, physical loads, elements |
| `probe` | body ID, optional | Default tracked body for plots |
| `probeMarker`, `probeLocal` | marker ID or [x,y] | Probe attachment, local mm; valid explicit `probeLocal` takes precedence |
| `traces` | array, optional | Persistent paths of up to 12 distinct body-local points |
| `measurements` | array, optional | Up to 32 distances and included angles |
| `measureSerial` | integer | Highest allocated numeric MS suffix; nonnegative, below 1e9 |
| `instruments` | array, optional | Up to 8 saved independent graph/digital definitions |

All values must be JSON-compatible: finite numeric values, no comments, functions, NaN or Infinity. Use stable unique IDs within object kind; body, marker, joint, transmission, connector and contact IDs start with a letter then up to 30 letters, digits, hyphens or underscores. Do not reuse an identifier for a different physical object. Most editable geometry coordinates are bounded by ±10⁷ mm/deg. The paste workspace accepts one JSON object (also one fenced JSON block) up to 2 MB.

## Bodies and attachments

Required fields are `id,name,x,y,a`. Optional fields:

| Field | Value / units |
| --- | --- |
| `kind` | `ground`, `link`, `block`, `profile`; inferred if omitted |
| `markers` | Array of `{id,x,y}`; at most 60 per body |
| `outline` | Physical polygon for a moving `kind:"profile"` body only |
| `mass`, `inertia` | kg and kg·m², nonnegative; strictly positive for forward dynamics |
| `comX`, `comY` | Local center of mass (mm) |
| `vx0`, `vy0`, `omega0` | Initial global COM velocity (m/s) and spin (rad/s); projected to satisfy active velocity constraints |
| `showLabel` | Optional boolean; false hides only this body’s canvas name; absent means visible. Global Labels still overrides it. |
| `appearance` | Optional display-only `{color:"#RRGGBB",outline:[[x,y],...]}` for a moving body |
| `suppressed` | Boolean; preserves definition, excludes active body and dependent objects |

Polygons use 3–60 distinct finite vertices, implicit closing edge, no repeated first vertex, at least 0.01 mm separation between vertices, no self-intersections/edge overlaps and nonzero area. A visual-only appearance does not affect physical geometry, inertia, joints, clearance, DXF or contact proxies. The editor may generate marker, COM and inertia defaults; these are placeholders and must be reviewed or replaced for real research. The general importer defaults missing moving mass to 1 kg, COM to the mean of marker/attachment locations and inertia to a positive geometric estimate (not material identification). Omit unused fields rather than assign misleading units.

## Joints

Each joint is:

```json
{"id":"J1","name":"Guide","type":"P","A":"G","B":"B1",
 "ax":0,"ay":0,"bx":0,"by":0,"axis":0,"rel":0}
```

A and B are distinct existing body IDs. A is the reference body. Numeric anchors `ax,ay` and `bx,by` are local mm in A and B. Optional `am,bm` reference existing local marker IDs; valid marker references override coordinates during normalization. Keep both consistent. Optional `suppressed:true` disables that joint and its dependent drivers/elements.

| Type | Required initial geometry | Coordinate that may be driven |
| --- | --- | --- |
| R (revolute) | A and B anchors coincide | Unwrapped relative rotation, B angle − A angle (deg) |
| P (prismatic) | B anchor lies on A guide line; relative orientation equals `rel` | Signed projection of anchor separation on A guide axis (mm) |
| F (fixed) | Anchors coincide; relative orientation equals `rel` | None |

`axis` is the positive guide direction measured from A's **local** +X, deg. `rel` is the fixed B-minus-A angle, deg for P/F; ignored by R. Include numeric `axis` and `rel` for every joint (usually zero for R). For P, `travelLimit:[min,max]` is a finite ordered axial interval in mm (minimum stroke 0.001 mm). It bounds the signed guide coordinate and determines the exact displayed rail length, max − min. Legacy JSON without this field is normalized from its `visualGuide`, initial coordinate and prescribed motion range, or a finite fallback when no guide exists; the normalized `visualGuide` is a compatibility alias of `travelLimit`. Explicit limits are never expanded by a run. The boundary rejects invalid configurations, not a contact-force or impact law. For R only, optional `bearing:{diameter,length,shearPlanes}` defines a circular pin diameter and engagement length (positive mm, 1e-6–1e7) and one or two shear planes. The nominal average bearing/shear outputs are not structural stress certification.

## Drivers and time

`drive:{joint,start,end,steps}`: select an R/P joint ID, absolute signed coordinate start/end in deg/mm, integer steps 2–2001. `drives:[{joint,start,end}]` can add independent drivers on distinct joints; all share the primary sample count and duration. Set `joint:""` with start/end zero and a valid sample count for force-driven motion without an imposed coordinate. An optional `name` labels a driver; `suppressed:true` disables it.

The range starts at the actual signed relative coordinate. For a P joint with datum 0 and slider initially at +50 mm, a 100 mm stroke is start 50/end 150, not 0/100. The initial branch must satisfy all active constraints.

Optional `motion` on each driver overrides the shared law:

- `{"type":"range","law":"smooth"}`: start/end interpolation, law linear, smooth (quintic), cycloidal or cosine.
- `{"type":"sinusoidal","offset":25,"amplitude":15,"cycles":2,"phase":0}`: signed coordinate in deg/mm, positive cycles ≤100 per run, phase in deg. Compute metadata start/end from actual first/last values.
- `{"type":"keyframes","points":[{"t":0,"value":50},{"t":0.5,"value":120},{"t":1,"value":50}]}`: 2–200 points; normalized time 0–1, increasing with spacing ≥1e-6; zero velocity and acceleration at each knot using quintic interpolation. Values bounded by ±1e7. Supply consistent start/end metadata.

- `{"type":"sequence","start":0,"stages":[{"mode":"timedRate","speed":-90,"duration":2},{"mode":"hold","duration":1},{"mode":"rate","basis":"absolute","target":0,"speed":90}]}`: an absolute-second, smooth rest-to-rest program. Starts at 0, moves CW to −180° in 2 s, holds for 1 s, returns to 0° in 2 s. Set shared duration ≥5 s to execute all stages. Include `start:0,end:0` on the driver record as complete-program metadata.

Stage format (coordinates deg for R and mm for P; durations in s):
| `mode` | Required fields | Interpretation |
| --- | --- | --- |
| `move` | `basis` = absolute or relative, `target`, `duration` | Move to target or by signed increment in the given duration |
| `rate` | `basis`, `target`, `speed` > 0 | Move until target at specified average rate magnitude. Duration = absolute displacement / speed; target cannot equal present coordinate. |
| `timedRate` | `speed` signed, `duration` | Delta = speed × duration, with sign setting direction. |
| `hold` | `duration` | Stay at previous endpoint. |
| `wait` | `condition:"time", time` | Hold until absolute seconds, or immediately if past. |
| `wait` | `condition:"stage", joint, stage` | Hold until another active sequence’s 1-based stage finishes. |
| `wait` | `condition:"coordinate", joint, coordinate, direction` | Hold until the referenced sequence first arrives at native signed mm/deg, at or after wait start. Direction either, increasing or decreasing. |

1–100 stages; finite coordinate and speed magnitude ≤1e7; move/hold durations ≥1e-6 s, wait duration may be zero, total ≤1e8 s. The Motion editor checks the entire sequence's P travel, including stages beyond a shorter Stop time; the solver checks executed configurations. An imported program with a future invalid excursion may be retained but cannot execute that invalid configuration. Sequence times are never normalized or stretched; the endpoint holds if Stop time is longer. `start/end` on the driver describe the complete program, while the solver evaluates actual requested times. Cross-axis waits reference another active sequence by stable joint ID; reciprocal dependencies are allowed only if the stage schedule resolves. A coordinate event is an arrival from the specified direction (either also accepts already equal), with unwrapped R angles. Time/stage waits already satisfied are immediate. Stage indices are positional; review dependencies after reordering. Missing, inactive or unreachable references and unresolved cycles are rejected. These waits compile deterministically before the run; no event-triggered closed-loop control or measured-position feedback is implied. Do not prescribe additional dependent actuators.

Example stage to await a rotary axis:
```json
{"mode":"wait","condition":"coordinate","joint":"J2","coordinate":-107,"direction":"decreasing"}
```

See the [conditional PR transfer tutorial](../guide/motion-and-loads.md#coordinate-axes-with-conditional-waits) for a complete ready-to-run template.

## Physics and loads

Example:
```json
{"mode":"auto","duration":5,"law":"linear","gravity":[0,0],
 "loads":[],"efforts":[],"resistances":[],"springs":[],
 "connectors":[],"stops":[],"gears":[],"contacts":[]}
```

Optional `physics.singularityPolicy`: `"strict"` (default) or `"branch"`. The opt-in branch policy applies only to a regular-start, independent square one-DOF kinematic assembly with one monotonic R/P range driver and no ideal transmissions. It locates a simple two-branch intersection by tangent prediction, a sign bracket and second-order compatibility, independently corrects both outgoing branches, then pauses for an explicit choice. The selected branch is specific to the run and is not persisted in model JSON. It does not certify all singularities: unresolved events, endpoints, folds and impossible ranges still stop; unsupported applications fall back to Strict. Singular-event neighbours report positions only. All load and forward dynamics modes retain strict rank checks. The policy is editable in Run Settings and persists in JSON.

Modes: auto, kinematics, quasistatic, inverse, forward. Default auto, duration 5 s (allowed 1e-6–1e8), linear law. Explicit inverse/quasistatic/forward defaults gravity to [0,-9.80665] if omitted; auto/kinematics defaults zero. Always supply the gravity vector deliberately. Auto routing is described in [Solvers](solvers.md); use explicit forward for an unloaded drifting/free system with zero modeled loads if necessary.

| Collection | Definition and units | Limit |
| --- | --- | ---: |
| loads | `{id,body,x,y,fx,fy,torque,frame}`; moving body, local point mm, world or body-local force components N (`frame:"global"` or `"local"`), signed free couple N·m; omitted components 0 | 200 |
| efforts | `{joint,effort}`; one signed N (P) or N·m (R) actuator per joint, optional controller/profile | 50 |
| resistances | `{joint,coulomb,viscous}`; one nonnegative kinetic resistance per R/P, P units N and N·s/m, R N·m and N·m·s/rad; omitted coefficients 0 | 50 |
| springs | `{joint,stiffness,rest}`; one per R/P, nonnegative N/m or N·m/rad; absolute rest mm/deg | 50 |
| stops | `{joint,min,max,stiffness,damping}`; one per R/P, ordered bounds mm/deg, positive stiffness, nonnegative damping in corresponding SI units | 50 |
| connectors | `{id,name,type,A,B,ax,ay,bx,by,rest,stiffness,damping}`; A≠B local anchors mm, nonnegative rest mm, k N/m, c N·s/m; type spring (default) or cable (tension only) | 200 |
| gears | Ideal gear/belt/cam records described below | 50 |
| contacts | Explicit circle-plane/circle-circle proxy records described below | 50 |

All physical element records accept an optional Boolean `suppressed`. Suppressed bodies suppress associated joints/loads and dependent transmissions/contact/connector records without deleting them. Suppressing a joint does not remove it from the saved document. Ground cannot receive a point load. Body-load IDs can be inferred during normalization when absent, but explicit IDs improve reproducibility. The same joint may have effort, resistance, spring and stop together.

### Time-dependent loads
A body load or joint effort can include a scalar `profile` multiplying its reference force components and/or torque/effort. Every parameter is finite; frequency is nonnegative in Hz, phase in deg. Time is physical seconds, duration is run time T.

| Type | Fields | Multiplier |
| --- | --- | --- |
| constant (default) | none | 1 |
| ramp | `startScale` (default 0), `endScale` (1) | linear interpolation over [0,T] |
| harmonic | `bias` (0), `amplitude` (1), `frequency` (1 Hz), `phase` (0 deg) | bias + amplitude sin(2π f t + phase) |

### Bounded PD controller

A joint effort may contain `controller:{"type":"pd","target":100,"amplitude":25,"frequency":0.5,"phase":0,"kp":80,"kd":12,"maxEffort":20}`. These illustrative values represent a P actuator. Target/offset and amplitude are signed absolute relative coordinates (mm/deg); frequency is 0–100000 Hz and phase deg. Kp/Kd are nonnegative, at least one positive (N/m and N·s/m for P; N·m/rad and N·m·s/rad for R); maxEffort > 0 in N/N·m.

The base effort times its optional profile is feedforward. Feedback uses target minus actual position and speed, in SI; the total command is clipped to ±maxEffort. Feedback is not an extra kinematic constraint. Suppress prescribed motion on the same joint for genuinely passive/actuated forward response.

### Ideal transmissions

- Gear: `{"id":"GE1","name":"External pair","kind":"gear","jointA":"J1","jointB":"J2","ratio":-2,"phase":0}`. A and B are distinct R joints. Coordinate B = ratio × A + phase (unwrapped deg). Signed ratio magnitude in [0.0001,10000]; negative external gear.
- Belt: same definition with `kind:"belt"`. Positive ratio = open, negative = crossed. Optional positive `radiusA,radiusB` in mm; both present and abs(ratio) = radiusA/radiusB. Ideal angular constraint, not elastic belt or tooth-contact mechanics.
- Cam: `{"id":"GE1","name":"Cam","kind":"cam","jointA":"J1","jointB":"J2","phase":0,"base":20,"lift":15,"rise":90,"dwell":60,"return":90,"direction":1}`. A references R, B references P. Base and positive lift are mm; phase, rise/dwell/return deg. Rise/return ≥0.1°, dwell ≥0, sum ≤360°, remaining angle low dwell. Direction +1 or −1. Cam implements a bilateral periodic geometric relation, not surface contact.

Count transmission rows when selecting independent drivers. Never prescribe a dependent follower and its controlling driver independently.

### Explicit compliant contacts

Common fields: `id,name,body,cx,cy,radius,stiffness,damping,mu,slipVelocity`. The body A must be moving; local center/radius mm, radius positive; stiffness > 0 N/m, damping ≥ 0 N·s/m, regularized kinetic coefficient mu in [0,10] (default 0), slipVelocity in [1e-5,1e4] m/s (default 0.01).

- Plane: use optional `type:"circle-plane"` (default) plus `px,py,normal`: fixed world plane point in mm and outward normal angle in deg.
- Pair: `type:"circle-circle"` plus `bodyB,cxB,cyB,radiusB`. B is distinct, moving or ground, second local center and positive radius mm.

The sign of the gap is positive on separation. Collision proxies are explicit definitions: no automatic detection from rendered body shapes, arbitrary outline collision, rigid restitution or static friction.

## Persistent result definitions

Traces: `{"id":"TR1","name":"Tool path","body":"B1","local":[100,0],"visible":true,"envelope":false}`. IDs match TR followed by a positive integer up to 9 digits. Omitted IDs get allocated; duplicate body-local points are rejected. Name ≤100 nonempty characters. Envelope is the convex hull of emitted or separately sampled points, not proof of reachable interior.

Measurements: `{"id":"MS1","name":"Travel","type":"distance","visible":true,"points":[{"body":"G","local":[0,0]},{"body":"B1","local":[0,0]}]}`. IDs MS followed by positive integer up to 9 digits. Distance uses two points; `angle` uses three ordered A, vertex, B points and returns the unsigned included angle 0–180° (undefined for a zero-length ray).

Saved instrument definitions are normally generated in the UI rather than edited manually. Each instrument contains:

- `id` matches canvas-plot- followed by a positive integer ≤9 digits; `title` ≤120 chars.
- `style`: line, markers, both; `display`: graph, digital; `xmode`: input, time, frame, channel (requires `xspec`).
- `specs`: array of 1–12 channels. A basic channel record contains `quantity,kind,id,local,unit,label,key` and optional `detached` boolean. For body channels local is [x,y] mm; other channels local is null or omitted. For model channels use empty ID. Select a valid [channel identifier](channels.md). Derived channel has quantity/kind "derived", empty id, local null, unit/label/key, op +/−/*// (JSON operators "+", "-", "*", "/"), lhs and rhs basic scalar specifications. No nested derived expressions; no XY operands. Addition/subtraction require identical displayed unit strings.
- `xspec`: optional scalar channel specification, never XY. Target IDs missing or suppressed yield unavailable data rather than redirecting the instrument.

## Importable example: prescribed horizontal slider

Illustrative, exactly closed geometry. The drive starts at 50 mm and ends at 150 mm; the measurement increases from 50 to 150 mm. Copy the whole block into File → JSON workspace or save as a JSON file.

```json
{
  "name":"Prescribed horizontal slider",
  "bodies":[
    {"id":"G","name":"Ground","x":0,"y":0,"a":0},
    {"id":"B1","name":"Slider","kind":"block","x":50,"y":0,"a":0,
     "mass":1,"comX":0,"comY":0,"inertia":0.01,
     "markers":[{"id":"M1","x":0,"y":0}]}
  ],
  "joints":[
    {"id":"J1","name":"Guide","type":"P","A":"G","B":"B1",
     "ax":0,"ay":0,"bx":0,"by":0,"axis":0,"rel":0}
  ],
  "drive":{"joint":"J1","start":50,"end":150,"steps":101},
  "drives":[],
  "physics":{"mode":"kinematics","duration":2,"law":"smooth","gravity":[0,0]},
  "probe":"B1",
  "traces":[{"id":"TR1","name":"Path","body":"B1","local":[0,0],"visible":true,"envelope":false}],
  "measurements":[{"id":"MS1","type":"distance","name":"Travel","visible":true,
                   "points":[{"body":"G","local":[0,0]},{"body":"B1","local":[0,0]}]}],
  "measureSerial":1
}
```

## Importable example: free spring–damper oscillator

Illustrative single P coordinate. Mass 1 kg, stiffness 25 N/m, damping 2 N·s/m. Start at 40 mm deflection and zero speed; no prescribed driver. The equivalent equation (in metres) is m x'' + c x' + k x = 0. Run forward dynamics and plot relative joint position, joint resistance power and spring energy.

```json
{
  "name":"Free spring-damper oscillator",
  "bodies":[
    {"id":"G","name":"Ground","x":0,"y":0,"a":0},
    {"id":"B1","name":"Mass","kind":"block","x":40,"y":0,"a":0,
     "mass":1,"comX":0,"comY":0,"inertia":0.01,
     "vx0":0,"vy0":0,"omega0":0}
  ],
  "joints":[{"id":"J1","name":"Guide","type":"P","A":"G","B":"B1",
             "ax":0,"ay":0,"bx":0,"by":0,"axis":0,"rel":0}],
  "drive":{"joint":"","start":0,"end":0,"steps":401},
  "drives":[],
  "physics":{"mode":"forward","duration":4,"gravity":[0,0],"law":"linear",
             "springs":[{"joint":"J1","stiffness":25,"rest":0}],
             "resistances":[{"joint":"J1","coulomb":0,"viscous":2}]},
  "probe":"B1"
}
```

## Validation and interchange protocol

1. Copy the JSON or use the UI-generated AI prompt. Provide actual geometry, branch, coordinate and physical data rather than requesting an AI to infer them.
2. Validate: this checks syntax, object references, schema, initial closure, driver start consistency and local mobility. Warnings are not success certificates. Import replaces the active assembly after confirmation if edited; save existing work first.
3. Assemble: verify closures and actual relative coordinates; the solver may reposition bodies to find a nearby branch. Compare the assembled branch against the intended mechanism.
4. Run: inspect sample count, diagnostics, singularity indicators and appropriate force balance; validate against analytical or independent numerical references.
5. Save the normalized assembly and export CSV/SVG separately for reproducibility. Keep solver version and parameter assumptions with exported research results.

Implementation: [kinematics validator](../../src/kinematics.js), [physical input validator](../../src/dynamics.js), [contact validator](../../src/contact.js), [measurements and instruments](../../src/measurements.js), [normalization](../../src/editor.js), [JSON workspace](../../src/json-workspace.js).
