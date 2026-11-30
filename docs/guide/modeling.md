# Build and edit mechanisms

[Documentation home](../README.md) · [Quick start](quickstart.md) · User guide

## Coordinate conventions

The model occupies the XY plane. +X points right, +Y points up and positive rotation is counter-clockwise (CCW). Each moving rigid body has three configuration variables: world origin (x,y) and rotation a. Its local coordinates rotate with that body. A local point u is transformed to world coordinates by

$$
p=\begin{bmatrix}x\\y\end{bmatrix}+R(a)u,
\quad
R(a)=\begin{bmatrix}\cos a&-\sin a\\\sin a&\cos a\end{bmatrix}.
$$

The drawing and JSON use mm and deg; physical mass, inertia, velocity, acceleration, force and moment inputs use the indicated SI units (kg, kg·m², m/s, rad/s, N, N·m). The displayed body origin is not necessarily its center of mass. A marker is a named local point, not a separate rigid body or a constraint. Ground is fixed and has stable ID **G**; with zero pose, its local and world coordinates coincide.

Each joint connects body A to body B. Reversing A and B can change the coordinate, reaction and effort signs; carefully check which one is the guide/reference frame.

| Joint | Relative freedom | Independent planar equations | Intended application |
| --- | --- | --- | --- |
| Revolute (R) | Rotation about coincident anchors | 2 | Pin, hinge |
| Prismatic (P) | Translation along A's axis; relative rotation locked | 2 | Linear guide, slider |
| Fixed (F) | None | 3 | Rigid connection |

A regular unconstrained planar assembly with n moving bodies has 3n generalized coordinates. For independent constraints subtract their rank, not simply the row count. Redundancies and singularity can make the intuitive count misleading. The workbench reports ranks and physical versus driven DOF after assembly. A body can be isolated; if unintentional, complete its constraints before solving.

## Create a mechanism

1. Save any existing model. Choose **File → New assembly**.
2. Enable **Grid** and **Snap** if needed; choose a grid increment. Wheel zoom is anchored at the pointer. Fit returns to a model-centered view.
3. Use **Link** and specify two endpoints by clicks or drag. Use **Bodies → Block**, **Rectangle**, **Circle** or **Draw profile** for more shapes. Exact coordinates / polar placement are available in the construction task. A schematic link is not a finite-element mesh.
4. Use **Bodies → Ground** for fixed markers and **Bodies → Marker** for body-local attachment points. Select the correct eligible body if several geometries overlap.
5. Select a joint tool and connect the bodies. Prefer existing endpoints or markers when practical. The target picker resolves ambiguous hits, and exact coordinates are useful for repeated dimensions.
6. Exit the tool (Esc). Select each object to inspect its name, ID, pose and connections. Inspect the topology by clicking **Run tools → Check model…**; click **Assemble** to solve initial joint constraints.
7. Choose prescribed motion or applied loads. See [Motion, loads and controllers](motion-and-loads.md).
8. Save the assembly as JSON before exploring alternatives.

## Draft and edit a link precisely

With **Link** active, set Direction and Length in the construction task; choose a reference link for parallel/perpendicular, relative angle, equal span or proportional span. The preview reflects the selected restrictions. With both direction and span specified, use the exact polar placement action to commit the link.

Use **Dimension** (or select a link and open Properties) to open Construction geometry. Set the direction and length or a reference link, hold endpoint A or B, and check the proposed dimensions before choosing Apply geometry. Relative angle and length ratio are supported in addition to parallel/perpendicular and equality. This edits only the target link’s initial geometry; it does not introduce an extra dynamic constraint. If joints are attached, assemble again and check for closure.

## Pins and fixed joints

For a revolute joint, select a point on the first body/ground and the corresponding point on the second body; the solver enforces coincidence of both local anchors. For a fixed joint the anchors coincide and relative orientation is kept. If the geometry was drafted with a gap, Assemble attempts to close it without silently redefining the local anchors. Inspect the resulting pose. It may differ from the initial layout; no guarantee is made that a branch remains the desired one after a large layout change.

When points overlap, distinguish a body from a joint, ground marker or trace. Use the picker menu, Tab cycling, or the canvas Pick filter in Select mode; specialized target picking narrows eligible objects. A click in the empty canvas can represent a point on ground when the selected tool permits.

## Tutorial: horizontal slider

### Coordinate-first slider and mate

![Coordinate-defined rail, guide and carriage](../assets/slider-mate.svg)

1. Choose **Slider** in the Joints toolbar (or **Prismatic → Define rail by coordinates & mate…**).
2. Select **Guide body (A)** — Ground for a stationary rail or an existing moving link for a body-fixed rail. Enter its Start (X, Y) and End (X, Y) in the initial world frame, in mm. A dashed preview displays the endpoints, positive direction and exact rail length. Use **Fit rail preview** if necessary.
3. Select **Sliding body (B)**, then a marker, body origin, or exact body-local point. Alternatively click **Pick existing attachment on canvas** and select a body/marker. Or choose **Create new carriage** and enter its initial distance from Start.
4. **Keep existing pose** requires the selected point to be on the finite rail. For deliberate placement choose **Translate body onto rail**, enter distance from Start (0…L), and inspect the reported translation. The link's angle and local geometry are preserved; other attached joints may need Assembly.
5. **Mate prismatic joint** commits one P joint and, only when requested, a new rigid carriage. The preview is not an extra physical rail or constraint. Undo removes the entire operation together. Assign a driver from the joint, Assemble, then Run as usual.

By default the start is s = 0 and the end is s = L, where L = hypot(EndX − StartX, EndY − StartY). The optional **Signed travel datum** changes the coordinate at Start; both ends move with A during simulation. To modify an existing P joint, select its rail or joint in the tree and click **Edit rail coordinates…**. Its joint ID, A/B attachments on B, relative orientation and original signed minimum are preserved. Existing prescribed excursions must fit the new interval.

### Legacy anchor-picking workflow

**Objective:** make a prismatic joint with absolute displacement of 50 mm at its initial pose.

1. Start a new assembly. Place a block with its origin near (50,0) mm and a fixed ground datum at (0,0).
2. Select **Prismatic** (P). Pick point A, the guide datum on Ground. Select point B, the origin of the moving block. Prefer explicit markers and exact coordinate/target selection. A and B must be on different bodies.
3. The guided joint task asks for direction. Choose **+X** (0°); the dashed arrow previews positive displacement. The interface reports the initial signed coordinate and off-axis gap. Set Travel min = 50 mm and Travel max = 150 mm (100 mm stroke), then choose **Create prismatic joint** to commit; picking an axis alone does not create it.
4. Select the joint and open **Motion**. Start at the model's initial coordinate (approximately 50 mm if you entered exact points). Set the end to 150 mm and duration to 2 s; select a smooth program. Commit the coordinate program.
5. Inspect the model check: one moving body and one P joint gives 3−2=1 physical DOF when regular; one independent driver leaves zero passive DOF. Assemble and Run. The slider should translate by 100 mm while retaining its orientation and guide alignment.

A P joint constrains the normal distance between its anchor points to zero and locks the relative rotation. If the global guide direction in the initial pose is θ, the JSON field **axis** equals θ−aA, local to body A; it is not a global angle for a moving guide. The signed coordinate is the projection of the anchor separation along the global axis, which rotates with body A. Positive direction is arbitrary but must remain consistent with inputs and results. Use **+Y**, **−X**, **−Y**, custom global angle, **Use A → B**, or **Pick direction on canvas** for other directions. **Back** reselects the slider; Esc cancels.

Every prismatic joint has a finite signed travel interval. The displayed rail length is max − min. Inspect or edit that interval through **Dimension** or joint Properties. The solver rejects out-of-travel configurations and returns only accepted frames. It also checks bounded intermediate configurations on coarse/near-limit passive P intervals; this finite numerical guard is not a continuous travel certificate. This is a validity boundary, not a rigid-impact or automatic locking law; a separate compliant stop can be placed inside the travel interval for physical stop response. For reproducible dimensions, an absolute coordinate travels from 50 to 150 mm, not from 0 to 100 mm.

## Body mass, inertia and shapes

- **Physical outline:** choose Draw profile, click successive vertices, then press Enter or click the first vertex to close. Backspace or Ctrl+Z removes the last draft vertex; Esc cancels. Simple convex/concave polygons up to 60 vertices are supported; no holes or splines. Rectangle is an exact polygon; circle is a 48-vertex approximation.
- **Mass properties:** select a moving body and enter positive mass, body-local center of mass and centroidal moment of inertia. A default 1 kg and uniform thin-lamina inertia for a profile are illustrative. Replace with measured or CAD-derived mass properties for research.
- **Individual link name:** select the body and use **Show name on canvas** in Properties, or right-click the body to hide/show its name. The global Labels control still acts as a master switch. This is a saved, reversible display preference; it does not hide or suppress the link, its joints, or its motion.
- **Appearance:** **Bodies → Appearance & link asset…** (or the selected object's Appearance action) edits visual fill and local polygon sketch. Appearance affects drawing, picking and Fit only; it does not redefine mass, contact proxies, joint anchors, clearance or exported physical outline.
- **DXF exchange:** **File → DXF exchange…** imports supported ASCII DXF entities (closed polylines and straight link segments, with optional circle polygonization); set the input unit explicitly. Nested contours remain separate profiles, not holes. Inspect unsupported entity reports. Export geometry at the initial or displayed pose. This is not an arbitrary CAD or STEP importer.
- **Clearance:** **Inspect → Clearance…** checks actual physical profile polygons using solved frames. This is a sampled geometric review, not a collision-force solver or continuous clearance certification.

## Edit without losing the model

| Command | Behavior |
| --- | --- |
| Select / V | Highlight objects in drawing and tree; select without changing geometry. |
| Drag / D | Move an assembled mechanism under kinematic constraints where possible. |
| Layout / M | Change initial geometry without solving the joints. |
| F2 / Rename selected | Edit a human-readable object name without changing stable ID. |
| Suppress | Temporarily exclude an object and its dependent definitions from analysis; Restore reenables it. |
| Delete | Permanently remove the object and supported dependencies from the current definition; deletion is undoable. |
| Copy / Paste / Duplicate | Remap supported internal references when copying a subassembly. External connections are not silently duplicated. |
| Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z | Undo/redo model edits. A physics/geometry edit may invalidate results. |

The model tree filters by object type, supports search, and groups bodies, joints, motion, loads, transmissions, measurements and traces. Click an entry to select it, or use its actions menu. Shift/Ctrl-click extends selection; Shift-drag on blank viewport box-selects. Click the group heading or the expand/collapse controls to manage a large tree. If a filter hides the selected entity, reveal it and inspect the actual ID rather than choosing a similarly named object.

## Save and exchange

Save records the model definition (body and joint geometry, physical parameters, drivers, instrument definitions and selected visual metadata) as JSON. It is not a full numerical archive of every computed sample. Use Results to export data separately. **File → JSON workspace…** allows template selection, pasted JSON, validation and import, as well as an offline prompt for an external AI tool. JSON validation checks schema, references and initial consistency; it does not certify the travel. Preserve exact model versions with each exported result.

Next: [Motion, loads and controllers](motion-and-loads.md).
