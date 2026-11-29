"use strict";
/* Educational forward-dynamics experiments. Geometry mm/deg; physical
   parameters kg, m, N, N·m, seconds. Every system has independent free DOF;
   PD regulates an effort, never prescribes a coordinate. Models illustrate
   canonical textbook equations, not measurements or manufacturer data. */
const gDynamicsCatalog=[
 ['Vibration & control · 1 DOF','Mass–spring–damper experiments · same mass and stiffness',[
  ['dyn-msd-free','1 DOF · free undamped vibration','Natural frequency · conservation of mechanical energy'],
  ['dyn-msd-damped','1 DOF · damped free vibration','Viscous damping · decaying oscillation'],
  ['dyn-msd-forced','1 DOF · harmonically forced vibration','Sinusoidal force · forced response and phase'],
  ['dyn-msd-servo','1 DOF · PD position control','Bounded actuator · target tracking and effort']
 ]],
 ['Coupled vibration · 2 DOF','Two independently guided masses with physical spring/damper connections',[
  ['dyn-coupled-free','2 DOF · free coupled vibration','Two natural modes · exchange of energy'],
  ['dyn-coupled-forced','2 DOF · forced coupled vibration','Harmonic disturbance on second mass · coupled response'],
  ['dyn-coupled-servo','2 DOF · controlled coupled masses','PD on second mass · first mass remains passive']
 ]],
 ['Nonlinear pendulums','Gravity, joint dissipation and bounded control',[
  ['dyn-pendulum-free','1 DOF · free physical pendulum','Uniform rigid rod · gravity · no damping'],
  ['dyn-pendulum-damped','1 DOF · damped physical pendulum','Hinge damping · approach to equilibrium'],
  ['dyn-pendulum-servo','1 DOF · controlled pendulum','Rotary PD · sinusoidal command · torque saturation'],
  ['dyn-double-pendulum','2 DOF · free double pendulum','Two rigid rods · nonlinear coupled gravity response']
 ]]
];
const gDynamicsOscillatorInfo={m:1.5,k:45,c:2.2,x0:200,rest:162,dx0:55,T:5};
const gDynamicsCoupledInfo={m1:1.2,m2:1.6,k1:42,k2:32,c1:2,c2:1.8,x1:190,x2:390,rest1:152,rest2:124,T:6};
function gDynamicsMass(id,label,x,mass,color){
 const b=gMachineBlock(id,label,x,0,0,76,44,mass,color);b.markers=[{id:'M1',x:-38,y:0},{id:'M2',x:0,y:0},{id:'M3',x:38,y:0}];return b;
}
function gDynamicsConnector(id,name,A,B,ax,bx,rest,stiffness,damping){return {id,name,type:'spring',A,B,ax,ay:0,bx,by:0,rest,stiffness,damping}}
function gDynamicsForce(id,body,F,frequency){return {id,body,x:0,y:0,fx:F,fy:0,torque:0,frame:'global',profile:{type:'harmonic',bias:0,amplitude:1,frequency,phase:0}}}
function gDynamicsServo(joint,target,amplitude,frequency,kp,kd,maxEffort){return {joint,effort:0,controller:{type:'pd',target,amplitude,frequency,phase:0,kp,kd,maxEffort}}}
function gDynamicsRod(id,name,x,y,a,L,mass,color){
 const b=gMachineRod(id,name,x,y,a,L,mass,color,8);b.markers=[{id:'M1',x:0,y:0},{id:'M2',x:L,y:0}];return b;
}
function gDynamicsPreset(name){
 if(typeof name!=='string'||!name.startsWith('dyn-'))return null;
 const z=gb('G','Ground');
 if(['dyn-msd-free','dyn-msd-damped','dyn-msd-forced','dyn-msd-servo'].includes(name)){
  const {m,k,c,x0,rest,dx0,T}=gDynamicsOscillatorInfo,free=name==='dyn-msd-free',forced=name==='dyn-msd-forced',servo=name==='dyn-msd-servo';
  const initial=forced||servo?x0:x0+dx0;
  const joint=gMachineGuide('J1','Translation x','G','B1',x0,0,0,0,0,0,[-95,100]);
  return {name:({ 'dyn-msd-free':'Free undamped mass–spring', 'dyn-msd-damped':'Damped free mass–spring–damper','dyn-msd-forced':'Forced mass–spring–damper','dyn-msd-servo':'Controlled mass–spring–damper'})[name]+' · 1 DOF',
   bodies:[z,gDynamicsMass('B1','Mass m',initial,m,'steel')],joints:[joint],drive:gMachineDrive('',0,0,501),physics:gMachinePhysics(T,{
    connectors:[gDynamicsConnector('C1',free?'Spring k':'Spring–damper k, c','G','B1',0,-38,rest,k,free?0:c)],
    loads:forced?[gDynamicsForce('L1','B1',2.2,.55)]:[],
    efforts:servo?[gDynamicsServo('J1',0,35,.45,130,15,6)]:[]
   }),probe:'B1',probeLocal:[0,0],traces:[gMachineTrace(1,'Mass path','B1',[0,0])],
   instruments:[gMachineInstrument(1,servo?'Tracking · command vs actual':'Displacement x(t)',[
    ['jointPosition','joint','J1','mm','Displacement x'],
    ...(servo?[['controllerTarget','joint','J1','mm','Command']]:[])
   ])]};
 }
 if(['dyn-coupled-free','dyn-coupled-forced','dyn-coupled-servo'].includes(name)){
  const {m1,m2,k1,k2,c1,c2,x1,x2,rest1,rest2,T}=gDynamicsCoupledInfo,free=name==='dyn-coupled-free',forced=name==='dyn-coupled-forced',servo=name==='dyn-coupled-servo';
  return {name:free?'Free coupled masses · 2 DOF':forced?'Forced coupled masses · 2 DOF':'Controlled coupled masses · 2 DOF',
   bodies:[z,gDynamicsMass('B1','Mass m1',x1+(free?35:0),m1,'steel'),gDynamicsMass('B2','Mass m2',x2+(free?-18:0),m2,'teal')],
   joints:[gMachineGuide('J1','Translation x1','G','B1',x1,0,0,0,0,0,[-85,85]),gMachineGuide('J2','Translation x2','G','B2',x2,0,0,0,0,0,[-85,85])],
   drive:gMachineDrive('',0,0,601),physics:gMachinePhysics(T,{
    connectors:[gDynamicsConnector('C1',free?'Ground spring k1':'Ground spring–damper k1,c1','G','B1',0,-38,rest1,k1,free?0:c1),
     gDynamicsConnector('C2',free?'Coupling spring k2':'Coupling spring–damper k2,c2','B1','B2',38,-38,rest2,k2,free?0:c2)],
    loads:forced?[gDynamicsForce('L1','B2',1.6,.65)]:[],
    efforts:servo?[gDynamicsServo('J2',20,25,.4,100,12,5)]:[]
   }),probe:'B2',probeLocal:[0,0],traces:[gMachineTrace(1,'Mass m1 path','B1',[0,0]),gMachineTrace(2,'Mass m2 path','B2',[0,0])],
   instruments:[gMachineInstrument(1,'Coupled displacement response',[
    ['jointPosition','joint','J1','mm','x1'],['jointPosition','joint','J2','mm','x2'],
    ...(servo?[['controllerTarget','joint','J2','mm','Command x2']]:[])
   ])]};
 }
 if(['dyn-pendulum-free','dyn-pendulum-damped','dyn-pendulum-servo'].includes(name)){
  // Uniform physical rod: pivot inertia m L² / 3, center of mass L/2.
  const free=name==='dyn-pendulum-free',servo=name==='dyn-pendulum-servo';
  const L=250,mass=1.2,initial=-65;
  return {name:free?'Free physical pendulum · 1 DOF':servo?'Controlled physical pendulum · 1 DOF':'Damped physical pendulum · 1 DOF',
   bodies:[z,gDynamicsRod('B1','Uniform rigid rod',0,0,initial,L,mass,'steel')],joints:[gMachinePin('J1','Pendulum pivot','G','B1',0,0,0,0,18)],
   drive:gMachineDrive('',0,0,501),physics:gMachinePhysics(5,{gravity:[0,-9.80665],
    resistances:free?[]:[{joint:'J1',coulomb:0,viscous:.025}],
    efforts:servo?[gDynamicsServo('J1',-90,20,.4,2,.16,.45)]:[]
   }),probe:'B1',probeMarker:'M2',traces:[gMachineTrace(1,'Tip trajectory','B1',[L,0])],
   instruments:[gMachineInstrument(1,servo?'Angle tracking':'Pendulum angle',[
    ['jointPosition','joint','J1','deg','Pivot angle'],
    ...(servo?[['controllerTarget','joint','J1','deg','Command']]:[])
   ])]};
 }
 if(name==='dyn-double-pendulum'){
  const L1=220,L2=180,a1=-60,a2=-112,p=gMachinePolar(L1,a1);
  return {name:'Free double physical pendulum · 2 DOF',
   bodies:[z,gDynamicsRod('B1','Upper rigid rod',0,0,a1,L1,1.1,'steel'),gDynamicsRod('B2','Lower rigid rod',...p,a2,L2,.7,'teal')],
   joints:[gMachinePin('J1','Upper pivot','G','B1',0,0,0,0,18),gMachinePin('J2','Lower pivot','B1','B2',L1,0,0,0,15)],
   drive:gMachineDrive('',0,0,501),physics:gMachinePhysics(5,{gravity:[0,-9.80665]}),
   probe:'B2',probeMarker:'M2',traces:[gMachineTrace(1,'Upper rod tip','B1',[L1,0]),gMachineTrace(2,'Lower rod tip','B2',[L2,0])],
   instruments:[gMachineInstrument(1,'Absolute angular responses',[['a','body','B1','deg','Upper angle'],['a','body','B2','deg','Lower angle']])]};
 }
 return null;
}
// Task-specific short experiment notes and independently bound plot channels.
const gDynamicsDemoInfo={
 'dyn-msd-free':{features:['1.5 kg','45 N/m','Undamped','55 mm release','Forward dynamics'],steps:['Run the free response; no external drive is prescribed.','Read the displacement period and compare with Tn = 2π√(m/k) ≈ 1.147 s.','Plot mechanical energy; it should remain nearly constant within integration tolerance.'],plots:[{quantity:'jointPosition',id:'J1'},{quantity:'connectorEffort',id:'C1'},{quantity:'energyTotal',id:''}],panel:'force'},
 'dyn-msd-damped':{features:['1.5 kg','45 N/m','2.2 N·s/m','55 mm release','Dissipative'],steps:['Run the free response and observe the decaying displacement envelope.','Edit the spring–damper connector to compare damping ratios.','Check damping power is non-positive and mechanical energy decreases.'],plots:[{quantity:'jointPosition',id:'J1'},{quantity:'connectorDampingPower',id:'C1'},{quantity:'energyTotal',id:''}],panel:'force'},
 'dyn-msd-forced':{features:['1.5 kg','45 N/m','2.2 N·s/m','2.2 N harmonic force','0.55 Hz'],steps:['Run from static equilibrium with the harmonic point force.','Compare displacement, force and phase as the transient decays.','Change the excitation frequency and compare runs.'],plots:[{quantity:'jointPosition',id:'J1'},{quantity:'loadFx',id:'L1'},{quantity:'connectorDampingPower',id:'C1'}],panel:'force'},
 'dyn-msd-servo':{features:['Force-limited PD','Passive spring–damper','Kp 130 N/m','Kd 15 N·s/m','6 N limit'],steps:['Run the controller response; the command does not impose the displacement.','Compare desired and actual position, tracking error and delivered effort.','Change the gain or effort limit and compare the response.'],plots:[{quantity:'controllerError',id:'J1'},{quantity:'controllerEffort',id:'J1'},{quantity:'controllerSaturation',id:'J1'}],panel:'force'},
 'dyn-coupled-free':{features:['Two free DOF','Masses 1.2, 1.6 kg','42, 32 N/m','Undamped','Two modal responses'],steps:['Release both masses from different offsets and observe the coupled motion.','Compare x1 and x2; both physical degrees of freedom are solved.','Plot the mechanical energy to check the numerical conservation.'],plots:[{quantity:'jointPosition',id:'J1'},{quantity:'jointPosition',id:'J2'},{quantity:'energyTotal',id:''}],panel:'force'},
 'dyn-coupled-forced':{features:['Two DOF','Coupled damping','Harmonic disturbance','0.65 Hz','1.6 N amplitude'],steps:['Apply the harmonic force only to mass m2 and run.','Compare the responses of both masses and their relative phase.','Plot coupling effort and change damping or excitation frequency.'],plots:[{quantity:'jointPosition',id:'J1'},{quantity:'jointPosition',id:'J2'},{quantity:'connectorEffort',id:'C2'}],panel:'force'},
 'dyn-coupled-servo':{features:['Two DOF','PD on m2','Passive m1','Coupled spring–damper','5 N actuator cap'],steps:['Run with a bounded position servo on the second mass only.','Read both displacements and the second mass tracking error.','Compare with the uncontrolled forced example; coupling transmits the disturbance to m1.'],plots:[{quantity:'jointPosition',id:'J1'},{quantity:'controllerError',id:'J2'},{quantity:'controllerEffort',id:'J2'}],panel:'force'},
 'dyn-pendulum-free':{features:['Uniform rod','250 mm','1.2 kg','Gravity','No damping'],steps:['Run from 25° away from vertical and observe gravity-driven motion.','Physical pendulum inertia about the pivot is mL²/3.','Plot angle and total energy; compare the small-angle period 2π√(2L/(3g)) ≈ 0.819 s.'],plots:[{quantity:'jointPosition',id:'J1'},{quantity:'omega',id:'B1'},{quantity:'energyTotal',id:''}],panel:'force'},
 'dyn-pendulum-damped':{features:['Physical pendulum','Viscous hinge','0.025 N·m·s/rad','Gravity','Free response'],steps:['Run and observe amplitude decay toward the downward equilibrium.','Adjust hinge viscous resistance to compare settling times.','Plot angular speed and resistance power.'],plots:[{quantity:'jointPosition',id:'J1'},{quantity:'resistancePower',id:'J1'},{quantity:'energyTotal',id:''}],panel:'force'},
 'dyn-pendulum-servo':{features:['Rotary PD','Gravity','0.4 Hz target','Torque saturation','0.45 N·m limit'],steps:['Run with the sinusoidal command and gravity.','Plot error and delivered torque; actual angle is dynamically integrated.','Change the gains or torque limit and compare tracking.'],plots:[{quantity:'controllerError',id:'J1'},{quantity:'controllerEffort',id:'J1'},{quantity:'controllerSaturation',id:'J1'}],panel:'force'},
 'dyn-double-pendulum':{features:['Two free rotary DOF','Rigid rod inertia','Nonlinear gravity','No prescribed motion','Tip traces'],steps:['Run the two-rod gravity model and observe coupled angular motion.','Compare each absolute angular coordinate and endpoint trajectory.','Check total energy; this is an ideal planar model without contact or air resistance.'],plots:[{quantity:'a',id:'B1'},{quantity:'a',id:'B2'},{quantity:'energyTotal',id:''}],panel:'force'}
};
