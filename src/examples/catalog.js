"use strict";
/* Canonical gallery metadata, independent of the application UI and CLI. */
const gArchivedClassicIds=['asset-demo','double-pendulum'];
const gOriginalExampleCatalog=[
 ...(typeof gMachineCatalog==='undefined'?[]:gMachineCatalog),
 ...(typeof gDynamicsCatalog==='undefined'?[]:gDynamicsCatalog),
 ['Closed-loop linkages','Pin-connected rigid bodies and platform motion',[
  ['fourbar','Four-bar rocker','1 DOF · non-Grashof, limited-angle motion'],
  ['crank-rocker','Grashof crank-rocker','1 DOF · full crank revolution'],
  ['parallelogram','Parallelogram linkage','1 DOF · constant platform orientation'],
  ['toggle','Toggle mechanism','1 DOF · singularity and travel limit']
 ]],
 ['Motion conversion','Rotary input, linear guides and tracing points',[
  ['slider','Offset slider-crank','1 DOF · rotary to linear motion'],
  ['bearing-reciprocating','Reciprocating linkage · pin loads','1 DOF · periodic motion and nominal pin load pressure'],
  ['yoke','Scotch yoke','1 DOF · sinusoidal displacement'],
  ['quick-return','Crank and slotted lever','1 DOF · quick-return ram'],
  ['trammel','Elliptic trammel','1 DOF · elliptical point trajectory'],
  ['gear-pair','Ideal rotary gear pair','1 DOF · signed gear ratio, no tooth contact']
 ]],
 ['Open-chain systems','Prescribed joint motion; ready for load analysis',[
  ['pendulum','Simple pendulum','1 DOF · single revolute joint'],
  ['arm','RR robot arm','2 DOF · serial manipulator'],
  ['blank','Blank assembly','Create your own mechanism']
 ]],
 ['Force-driven dynamics','Free and partially prescribed time integration',[
  ['free-pendulum','Gravity-driven pendulum','1 DOF · gravity and viscous hinge damping'],
  ['damped-slider','Force-driven slider','1 DOF · constant force and viscous resistance'],
  ['circle-plane','Compliant disk-plane rebound','3 DOF · gravity, normal contact and sliding friction'],
  ['disk-pair','Disk pair · compliant collision','6 DOF · two-body action and reaction'],
  ['servo-slider','Position servo · limited actuator','1 DOF · closed-loop PD position tracking'],
  ['cable-slider','Cable-limited slider','1 DOF · slack and tension-only restraint'],
  ['spring-slider','Spring-damper oscillator','1 DOF · spring stiffness and viscous damping'],
  ['compliant-stop','Compliant travel stops','1 DOF · free slider with compliant end stops'],
  ['driven-pendulum','Moving-support pendulum','2 DOF · prescribed cart and passive hinge']
 ]]
];

const gHistoricalIds=new Set([...gBrownCatalog.flatMap(g=>g[2].map(r=>r[0])),'machine-bell-crank','machine-offset-coupling','machine-parallel-motion','machine-elbow-slot','machine-mech-slotted-bar','machine-mech-compound-crank']);
const gRobotFamilies=[
 ['serial','Serial robots & positioners','Open kinematic chains and independently programmed axes', ['arm','machine-pick-place','machine-xy-gantry','machine-mech-rpr','machine-mech-prr','machine-mech-prp']],
 ['parallel','Parallel robots & platforms','Closed chains, multiple actuators and planar platforms',['machine-mech-fivebar','machine-mech-pp-fivebar','machine-mech-3rrr','machine-mech-3rpr','machine-mech-variable-fourbar']],
 ['handling','Grippers & handling','End effectors, synchronized jaws and material handling',['machine-mech-gear-gripper','machine-forklift','machine-cable-crane','machine-bridge-crane']],
 ['linkages','Linkages & path generation','Four-bars, multi-loop mechanisms, and straight-line or curve generation',['fourbar','crank-rocker','parallelogram','machine-mech-peaucellier','machine-mech-watt6','machine-mech-stephenson6','machine-507-drag-3','machine-507-watt-3','machine-parallel-motion','trammel','machine-wipers']],
 ['conversion','Motion conversion','Rotary/linear conversion, slotted links and mechanical inversions',['slider','yoke','bearing-reciprocating','quick-return','machine-bell-crank','machine-elbow-slot','machine-mech-slotted-bar','machine-mech-compound-crank','machine-507-oscillating-3']],
 ['transmission','Power transmission & cams','Shaft couplings, gears, belts and ideal cam laws',['gear-pair','machine-mech-oldham','machine-offset-coupling','machine-507-train-3','machine-507-belt-3','machine-gear-conveyor','machine-belt-drive','machine-cam-valve','machine-packaging-cam','machine-flywheel']],
 ['machines','Industrial machines & vehicles','Engines, pumps, machine tools, steering, lifting and presses',['machine-shaper','machine-vtwin','machine-beam-pump','machine-toggle-press','machine-excavator','machine-scissor-lift','machine-ackermann','machine-power-saw','machine-radial-pump','machine-507-opposed-3','toggle','machine-mech-double-toggle']],
 ['vibration','Vibration & pendulums','Free, damped and forced oscillation; passive mechanical response',['pendulum','free-pendulum','spring-slider','driven-pendulum','dyn-msd-free','dyn-msd-damped','dyn-msd-forced','dyn-coupled-free','dyn-coupled-forced','dyn-pendulum-free','dyn-pendulum-damped','dyn-double-pendulum','machine-suspension','machine-vibratory-feeder']],
 ['control','Actuation & control','Force-driven axes, bounded feedback and sample tracking',['damped-slider','servo-slider','dyn-msd-servo','dyn-coupled-servo','dyn-pendulum-servo','machine-servo-table','machine-pneumatic-slide']],
 ['contact','Contact & constraints','Compliant impacts, friction, cable and end stops',['circle-plane','disk-pair','cable-slider','compliant-stop','machine-impact-buffer','machine-roller-brake']],
 ['starter','Start from scratch','Empty model for a custom mechanism',['blank']]
];
const gRobotCategoryFor={serial:'serial',point:'parallel',platform:'parallel',parallel:'parallel',tool:'handling'};
const gCatalogRows=[...gOriginalExampleCatalog.flatMap(g=>g[2]),...gRobotRows];
const gCategoryIndex=new Map(gRobotFamilies.flatMap(([key,,,ids])=>ids.map(id=>[id,key])));
for(const [id,,,type] of gRobotSpecs)gCategoryIndex.set(id,gRobotCategoryFor[type]);
const gExampleCatalog=gRobotFamilies.map(([key,name,desc])=>[name,desc,gCatalogRows.filter(r=>gCategoryIndex.get(r[0])===key),key]);
if(gExampleCatalog.flatMap(g=>g[2]).length!==gCatalogRows.length||new Set(gCatalogRows.map(r=>r[0])).size!==gCatalogRows.length)
 throw Error('Example catalog has unmapped or duplicate IDs: '+gCatalogRows.filter(r=>!gCategoryIndex.has(r[0])).map(r=>r[0]).join(', '));
function gExampleSource(id){return gHistoricalIds.has(id)?'brown':id.startsWith('robot-')?'robotics':'library'}
function gExampleSearch(id,name,summary,group,desc){return [id,name,summary,group,desc,gExampleSource(id)==='brown'?'507 mechanical movements Brown':'',...(gMachineDemoInfo[id]?.features||[]),...(gDynamicsDemoInfo[id]?.features||[])].join(' ').toLowerCase()}
