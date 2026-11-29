# Robotics: serial and parallel kinematics

[Documentation home](../README.md) · [Example catalog](../reference/examples.md) · [Solver methods](../reference/solvers.md)

The robotics collection includes genuine assembled planar chains and loops. R means revolute, P means prismatic. Every model uses rigid bodies, local joint points and prescribed coordinates; the default runs compute inverse dynamics with illustrative mass properties, gravity and a tool force. No manufacturer specifications are implied.

![Representative robot geometries](../assets/gallery-robotics.svg)

## 1. SCARA 2D: planar positioning and wrist orientation

1. Open **Examples**; select **Serial robots & positioners**, type **SCARA**, and choose the RRR model.
2. In the Objects tree, expand Joints and Motion. The first two R joints control reach; the third R joint controls tool yaw. There is no vertical Z slide in this planar model.
3. Click **Settings** beside Run. Keep **Inverse dynamics**; set Stop time to 3 s and output samples to 151.
4. Click Run, then Play. Inspect the tool trace and the three independent angle programs.
5. In Results, create curves for tool X, tool Y, orientation and each drive effort. Change one angle range, rerun and compare the curve.

For a serial 3R chain with relative angles q1, q2, q3 and link lengths L1, L2, L3, the independent forward-kinematics reference is

$$
x=\sum_{i=1}^{3}L_i\cos\left(\sum_{k=1}^{i}q_k\right),\qquad
y=\sum_{i=1}^{3}L_i\sin\left(\sum_{k=1}^{i}q_k\right),\qquad
\theta=q_1+q_2+q_3 .
$$

Use radians in trigonometric calculations, and match the local probe at the tool tip. The browser displays angular joint coordinates in degrees and geometry in millimetres.

## 2. Delta-type planar robot: two translational DOF

1. Switch Family to **Parallel robots & platforms**; type **Delta**.
2. Inspect the left upper parallelogram, elbow carrier, two parallel forearms, right arm and common translation platform.
3. Find the two active base revolute joints in Motion. No separate drive controls platform yaw: the parallelogram constraints keep it constant.
4. Run the bundled motion. Create a tool orientation plot and X/Y curves. The platform angle should remain constant throughout the sampled trajectory.
5. Inspect constraint diagnostics before widening either drive range. Parallel robot architectures can have multiple assembly modes and singular configurations.

This is an explicit planar **analogue** with asymmetric limb construction, not a simulation of a three-dimensional, three-limb commercial Delta robot. Likewise, the Orthoglide-type example illustrates two linear input axes with an orientation-preserving limb rather than reproducing a spatial three-axis Orthoglide.

## 3. Parallel platform: 3-RRR, 3-RPR and 3-PRR

1. Clear the search and filter **Parallel robots & platforms**. Load the 3-PRR example.
2. Identify the three base prismatic actuators and the three limbs connecting to the rigid platform.
3. Run the default motion. The platform has three physical DOF: X/Y translation and yaw. All three independent drivers are prescribed in this example.
4. Plot platform position and orientation, and then the three base slide efforts. Compare the same quantities in 3-RRR (base rotary inputs) and 3-RPR (telescoping limb inputs).
5. Open **Diagnostics**; verify closure and rank at every emitted sample. A successful default trajectory does not certify the whole workspace, absence of mechanical interference or other drive combinations.

## 4. Grippers and handling

1. Filter **Grippers & handling**. Choose **Wedge-free symmetric jaw linkage**.
2. Inspect the single central ram, the two connecting links, and the horizontal jaw guides.
3. Run and plot each jaw displacement; the initial symmetric geometry produces opposite horizontal jaw motion.
4. Use the distance measurement between the two jaws and plot the signed input effort against the opening. Apply a new illustrative jaw load and compare.
5. Try the four-bar parallel finger gripper to inspect orientation-preserving finger motion or the articulated finger model to compare independent rotary motion.

The models describe mechanism opening and loads, not grasp stability, arbitrary jaw/object contact or a frictional grasp controller.

## 5. Run repeatable robot studies from the CLI

```bash
node tools/run-model.cjs --list
node tools/run-model.cjs --example robot-scara --out scara.json --csv scara.csv
node tools/run-model.cjs --example robot-delta2d --out delta.json --csv delta.csv
node tools/run-model.cjs --example robot-3prr --out platform.json
```

The headless and browser adapters share the same equations and presets. The CSV uses body-frame result records with SI-labelled columns; body origins and the configured off-origin tool point are different quantities. For arbitrary tool-point reference calculations, transform the local probe using the solved rigid-body pose. Preserve the original assembly JSON when comparing design cases.
