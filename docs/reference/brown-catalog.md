# 507 Movements — curated examples and parameter archive

[Documentation home](../README.md) · [Original historical reference](https://507movements.com/toc.html)

**Archive: 105 previously released parameter cases, 21 families, five physical configurations each (A–E).** The default gallery now shows only selected principles and original assemblies; repeated cases do not count as separate gallery assets. These are adaptations and experiments, not exact copies of the numbered historical plates, and not 105 unique topologies. The images come from actual model geometry; dimensions and loads are illustrative.

![Representative family previews](../assets/gallery-507.svg)

## Open and compare cases

1. Open **Examples**, select **Collection → 507 Movements**, search for a movement number or family name. The gallery includes selected cases plus the new slotted-bar traverse (Brown 101) and compound crank (Brown 168).
2. To compare archived cases, run their unchanged CLI IDs (below) and import the nested model JSON into the workbench.
3. Open Demo Guide for recommended output channels. Plot the output coordinate or traced point versus time.
4. Save the run or export CSV; run archived case E and repeat. Compare the same coordinate and duration or normalize time.
5. Explain the physical effects of the changed parameter and validate the numerical result independently.

The two new historical adaptations are [Brown 101](https://507movements.com/mm_101.html) and [Brown 168](https://507movements.com/mm_168.html); their original schematic models use the IDs `machine-mech-slotted-bar` and `machine-mech-compound-crank`. Oldham and Peaucellier–Lipkin are separate classical mechanisms, not numbered Brown reproductions.

## Archived family index

| Mechanism family | Historical inspiration | Physical experiment | IDs (A through E) |
|---|---|---|---|
| Slider crank | [Brown 92](https://507movements.com/mm_092.html) | Crank radius / offset | `machine-507-slider-1` … `-5` |
| Scotch yoke | [Brown 93](https://507movements.com/mm_093.html) | Crank throw | `machine-507-yoke-1` … `-5` |
| Bell crank | [Brown 126](https://507movements.com/mm_126.html) | Elbow arm ratio | `machine-507-bell-1` … `-5` |
| Slotted coupling | [Brown 220](https://507movements.com/mm_220.html) | Shaft offset | `machine-507-slot-1` … `-5` |
| Parallel motion | [Brown 339](https://507movements.com/mm_339.html) | Radius length / angular sweep | `machine-507-straight-1` … `-5` |
| Slotted elbow | [Brown 156](https://507movements.com/mm_156.html) | Crank eccentricity | `machine-507-elbow-1` … `-5` |
| Crank rocker | [Brown 231](https://507movements.com/mm_231.html) | Rocker length | `machine-507-rocker-1` … `-5` |
| Drag link | [Brown 231](https://507movements.com/mm_231.html) | Input/output crank lengths | `machine-507-drag-1` … `-5` |
| Parallel ruler | [Brown 325](https://507movements.com/mm_325.html) | Arm length / span | `machine-507-parallel-1` … `-5` |
| Ellipsograph | [Brown 152](https://507movements.com/mm_152.html) | Tracing overhang | `machine-507-ellipse-1` … `-5` |
| Lazy tongs lift | [Brown 144](https://507movements.com/mm_144.html) | Base travel / link length | `machine-507-scissor-1` … `-5` |
| Toggle press | [Brown 140](https://507movements.com/mm_140.html) | Knee angle / press reach | `machine-507-toggle-1` … `-5` |
| Spur gears | [Brown 24](https://507movements.com/mm_024.html) | Tooth ratio | `machine-507-gear-1` … `-5` |
| Open belt | [Brown 1](https://507movements.com/mm_001.html) | Pulley ratio | `machine-507-belt-1` … `-5` |
| Cam and follower | [Brown 95](https://507movements.com/mm_095.html) | Lift and rise angle | `machine-507-cam-1` … `-5` |
| Opposed piston crank | [Brown 92](https://507movements.com/mm_092.html) | Piston stroke / rod length | `machine-507-opposed-1` … `-5` |
| Oscillating cylinder | [Brown 421](https://507movements.com/mm_421.html) | Cylinder pivot distance | `machine-507-oscillating-1` … `-5` |
| Three-gear idler train | [Brown 27](https://507movements.com/mm_027.html) | Idler / output radii | `machine-507-train-1` … `-5` |
| Crossed belt | [Brown 2](https://507movements.com/mm_002.html) | Pulley ratio | `machine-507-crossed-1` … `-5` |
| Watt-type parallel linkage | [Brown 332](https://507movements.com/mm_332.html) | Coupler length / sweep | `machine-507-watt-1` … `-5` |
| Pantograph | [Brown 246](https://507movements.com/mm_246.html) | Tracing scale ratio | `machine-507-pantograph-1` … `-5` |

## Reproduce from the terminal

```bash
node tools/run-model.cjs --list
node tools/run-model.cjs --example machine-507-slider-1 --out slider-a.json
node tools/run-model.cjs --example machine-507-slider-5 --out slider-e.json
```

## Modeling limitations

The classic mechanisms use bilateral R/P/F constraints or ideal transmission laws. Gear and pulley outlines are schematic; the ratio is defined by pitch radii, not a simulated tooth mesh. Cam followers use a cycloidal lift schedule, not 3D contact. Watt-type, pantograph, oscillating cylinder, lazy-tongs and punching-machine entries are planar adaptations. No switchable Geneva/ratchet/escapement contact, screw thread, backlash or 3D mechanism is implied. All results must be validated for a real design.

## Historical verification of the archived cases

At the previous release, all 105 presets passed JSON round-trip, initial configuration/rank check, full simulation and finite recommended plot channels. 12,705/12,705 frames were valid; maximum scaled closure residual was 9.95 × 10⁻¹¹. Independent geometric relations were checked for each family, including input/output coordinates, transmission ratios and coupler length. These sampled checks are not a general proof of mechanism safety.
