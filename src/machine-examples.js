"use strict";
/* Machine-inspired presets. Coordinates are illustrative mm, angle deg;
   dynamics use kg, m, N, N·m and s. These are planar mechanism abstractions,
   not manufacturer drawings, material/strength specifications or exact CAD.
   Visual-only outlines never alter physical dimensions or mass properties. */
const gMachineCatalog=[
 ['Machine tools & engines','Working principles of real machines · illustrative geometry',[
  ['machine-shaper','Metal-cutting shaper','Whitworth quick return · cutting thrust, pin pressure, stroke'],
  ['machine-vtwin','V-twin engine','Common crank pin · two piston guides, cyclic pressure-force proxies'],
  ['machine-beam-pump','Beam engine pump','Crank-rocker and reciprocating pump · torque and pin loads'],
  ['machine-toggle-press','Toggle press','Near-straight toggle · load multiplication, joint forces'],
  ['machine-servo-table','Servo feed table','Force-limited position servo · friction and tracking error'],
  ['machine-forklift','Forklift mast','Prismatic lift and fixed fork assembly · quasi-static effort']
 ]],
 ['Power transmission & automation','Ideal shafts and motion laws, actual model constraints',[
  ['machine-gear-conveyor','Geared conveyor','Spur-gear reduction and open belt · three shafts, output torque'],
  ['machine-belt-drive','Crossed belt drive','Opposite shaft rotation · ideal no-slip speed ratio'],
  ['machine-cam-valve','Cam-operated valve','Cycloidal rise/dwell/return · ideal follower, spring preload'],
  ['machine-pick-place','Pick-and-place arm','Two independent motion programs · path and torque'],
  ['machine-cable-crane','Jib crane','Driven boom · freely suspended load and compliant cable']
 ]],
 ['Industrial linkages & guided drives','Closed loops, coordinated axes and motion under load',[
  ['machine-excavator','Excavator boom','Hydraulic cylinder geometry · R-P-R loop, cylinder effort'],
  ['machine-scissor-lift','Scissor lift','Crossed links · powered base slide, platform height'],
  ['machine-wipers','Windshield wipers','Synchronous four-bar parallelogram · two blade paths'],
  ['machine-ackermann','Ackermann steering','Steering trapezoid · two related kingpin angles'],
  ['machine-xy-gantry','Cartesian gantry','Programmed X and Y axes · toolpath and drive forces'],
  ['machine-power-saw','Power hacksaw','Scotch yoke · ram motion, cutting-force proxy'],
  ['machine-radial-pump','Three-piston radial pump','Common eccentric · phased loads, three cylinder strokes'],
  ['machine-packaging-cam','Packaging cam pusher','Coupled gear and cam · lift, spring preload']
 ]],
 ['Actuation & machinery dynamics','Mixed dynamics, transient effort and compliant limits',[
  ['machine-bridge-crane','Overhead bridge crane','Driven trolley · passive payload pendulum and sway'],
  ['machine-vibratory-feeder','Vibratory feeder','Driven eccentric · passive spring/damper trough'],
  ['machine-pneumatic-slide','Pneumatic slide','Ramped effort · return spring, damped end stop'],
  ['machine-flywheel','Flywheel drive','Motor torque · passive angular acceleration and drag']
 ]],
 ['Classical industrial mechanisms · 507 Movements','Original planar models inspired by Henry T. Brown’s historical reference',[
  ['machine-bell-crank','Bell-crank actuator','No. 126 · orthogonal force transmission through a rigid elbow'],
  ['machine-offset-coupling','Slotted shaft coupling','No. 220 · continuously varying angular velocity ratio'],
  ['machine-parallel-motion','Straight-line parallel motion','No. 339 · midpoint radius bar and guided slider'],
  ['machine-elbow-slot','Slotted elbow reciprocator','No. 156 · rotary crank, slotted elbow and guided output']
 ]],
 ['Vehicle & industrial dynamics','Prescribed disturbances, passive response and compliant impact',[
  ['machine-suspension','Quarter-car suspension','Road displacement input · passive sprung mass and damper'],
  ['machine-impact-buffer','Industrial impact buffer','Two guided disks · compliant contact, spring and travel stop'],
  ['machine-roller-brake','Roller friction test','Driven disk and compliant fixed plane · kinetic friction and power loss']
 ]]
];
const gMachinePalette={steel:'#8095A7',blue:'#6685AC',teal:'#77A39E',bronze:'#BB956C',dark:'#869098',light:'#B7C2CB',red:'#AE7E71'};
function gMachinePolar(r,a){return [r*Math.cos(a*GDEG),r*Math.sin(a*GDEG)]}
function gMachineAngle(x,y){return Math.atan2(y,x)/GDEG}
function gMachineRodShape(L,h=12,r=16){return [[-r,-h],[-h,-r],[h,-r],[2*r,-h*.55],[L-2*r,-h*.55],[L-h,-r],[L+h,-r],[L+r,-h],[L+r,h],[L+h,r],[L-h,r],[L-2*r,h*.55],[2*r,h*.55],[h,r],[-h,r],[-r,h]]}
function gMachinePlate(w,h,c=Math.min(w,h)*.16){return [[-w/2+c,-h/2],[w/2-c,-h/2],[w/2,-h/2+c],[w/2,h/2-c],[w/2-c,h/2],[-w/2+c,h/2],[-w/2,h/2-c],[-w/2,-h/2+c]]}
function gMachineDisk(r,n=40){return Array.from({length:n},(_,i)=>gMachinePolar(r,i*360/n))}
function gMachineGear(r,n){return Array.from({length:n*4},(_,i)=>gMachinePolar([r*.89,r,r,r*.89][i%4],i*360/(4*n)))}
function gMachineAppearance(b,outline,color){b.appearance={outline,color:gMachinePalette[color]||color};return b}
function gMachineBody(id,name,x,y,a,mass,comX,comY,inertia,outline,color){return gMachineAppearance({...gb(id,name,x,y,a),mass,comX,comY,inertia},outline,color)}
function gMachineRod(id,name,x,y,a,L,mass=1,color='steel',h=10){return gMachineBody(id,name,x,y,a,mass,L/2,0,mass*(L/1000)**2/12,gMachineRodShape(L,h,h*1.45),color)}
function gMachineBlock(id,name,x,y,a,w,h,mass=1,color='bronze'){return gMachineBody(id,name,x,y,a,mass,0,0,mass*((w/1000)**2+(h/1000)**2)/12,gMachinePlate(w,h),color)}
function gMachineRotary(id,name,x,y,a,r,mass,color='blue',teeth=0){const b=gMachineBody(id,name,x,y,a,mass,0,0,.5*mass*(r/1000)**2,teeth?gMachineGear(r,teeth):gMachineDisk(r),color);b.markers=[{id:'M1',x:0,y:0},{id:'M2',x:r,y:0}];return b}
function gMachinePin(id,name,A,B,ax,ay,bx=0,by=0,d=20){return {...gj(id,name,'R',A,B,ax,ay,bx,by),bearing:{diameter:d,length:15,shearPlanes:2}}}
function gMachineGuide(id,name,A,B,ax,ay,bx,by,axis,rel,span){return {...gj(id,name,'P',A,B,ax,ay,bx,by,axis,rel),visualGuide:span}}
function gMachineDrive(joint='',start=0,end=0,steps=241,motion){return {joint,start,end,steps,...(motion?{motion}:{})}}
function gMachinePhysics(duration,extra={}){return {mode:'auto',duration,law:'linear',gravity:[0,0],loads:[],efforts:[],resistances:[],...extra}}
function gMachineTrace(i,name,body,local,envelope=false){return {id:'TR'+i,name,body,local,visible:true,envelope}}
function gMachineMeasure(i,name,A,p,B,q){return {id:'MS'+i,name,type:'distance',points:[{body:A,local:p},{body:B,local:q}],visible:true}}
function gMachineAngleMeasure(i,name,A,p,V,v,B,q){return {id:'MS'+i,name,type:'angle',points:[{body:A,local:p},{body:V,local:v},{body:B,local:q}],visible:true}}
function gMachineInstrument(i,title,channels,display='graph'){
 return {id:'canvas-plot-'+i,title,style:'line',display,xmode:'time',xspec:null,specs:channels.map(([quantity,kind,id,unit,label,local])=>({quantity,kind,id,unit,label,local:kind==='body'?(local||[0,0]):null,key:JSON.stringify([quantity,id,kind==='body'?(local||[0,0]):null])}))}
}
function gMachinePreset(name){
 if(typeof name!=='string'||!name.startsWith('machine-'))return null;
 const z=gb('G','Ground');
 if(name==='machine-shaper'){
  const m=gPreset('quick-return');m.name='Metal-cutting shaper · Whitworth mechanism';
  const crank=m.bodies[1],lever=m.bodies[2],pin=m.bodies[3],rod=m.bodies[4],ram=m.bodies[5];
  gMachineAppearance(crank,gMachineDisk(58),'blue');crank.mass=1.8;crank.comX=0;crank.comY=0;crank.inertia=.003;
  gMachineAppearance(lever,gMachineRodShape(180,13,20),'steel');
  gMachineAppearance(pin,gMachinePlate(24,18),'bronze');
  gMachineAppearance(rod,gMachineRodShape(190,9,15),'teal');
  gMachineAppearance(ram,[[-24,-22],[65,-22],[72,-12],[98,-12],[98,-25],[116,-25],[116,10],[72,10],[65,22],[-24,22]],'dark');
  for(const j of m.joints.filter(j=>j.type==='R'))j.bearing={diameter:j.id==='J1'?25:16,length:18,shearPlanes:2};
  m.physics=gMachinePhysics(2.4,{gravity:[0,-9.80665],loads:[{id:'L1',body:'B5',x:112,y:-12,fx:-85,fy:0,torque:0,frame:'global'}],resistances:[{joint:'J7',coulomb:8,viscous:12}]});
  m.probe='B5';m.probeLocal=[112,-12];m.traces=[gMachineTrace(1,'Tool tip travel','B5',[112,-12])];
  m.measurements=[gMachineMeasure(1,'Ram reach','G',[0,85],'B5',[112,0])];
  return m;
 }
 if(name==='machine-vtwin'){
  // Common crank pin; two connecting rods are projected onto the same plane.
  // Cylinders have a 70° included angle (not a 3D engine with staggered rods).
  const theta=20,r=38,L=145,A=gMachinePolar(r,theta),axes=[55,125],bodies=[z,gMachineRotary('B1','Crankshaft',0,0,theta,53,2,'blue')],joints=[gMachinePin('J1','Main bearing','G','B1',0,0,0,0,28)];
  const loads=[],traces=[],measurements=[];
  axes.forEach((ang,i)=>{
   const e=gMachinePolar(1,ang),along=A[0]*e[0]+A[1]*e[1],perp=-A[0]*e[1]+A[1]*e[0],s=along+Math.sqrt(L*L-perp*perp),P=e.map(v=>v*s),rod='B'+(2+i*2),piston='B'+(3+i*2),j='J'+(2+i*3);
   bodies.push(gMachineRod(rod,(i===0?'Right':'Left')+' connecting rod',...A,gMachineAngle(P[0]-A[0],P[1]-A[1]),L,.45,i===0?'steel':'teal',7),gMachineBlock(piston,(i===0?'Right':'Left')+' piston',...P,ang,46,46,.65,'bronze'));
   joints.push(gMachinePin(j,(i===0?'Right':'Left')+' big end','B1',rod,r,0,0,0,22),gMachinePin('J'+(3+i*3),'Wrist pin '+(i+1),rod,piston,L,0,0,0,15),gMachineGuide('J'+(4+i*3),'Cylinder '+(i+1),'G',piston,0,0,0,0,ang,ang,[85,210]));
   loads.push({id:'L'+(i+1),body:piston,x:20,y:0,fx:-110,fy:0,torque:0,frame:'local',profile:{type:'harmonic',bias:1,amplitude:.55,frequency:1/1.6,phase:i*95}});
   traces.push(gMachineTrace(i+1,'Piston '+(i+1)+' centre travel',piston,[0,0]));
   measurements.push(gMachineMeasure(i+1,'Piston '+(i+1)+' radial position','G',[0,0],piston,[0,0]));
  });
  return {name:'V-twin engine · common crank pin',bodies,joints,drive:gMachineDrive('J1',theta,theta+360,361),physics:gMachinePhysics(1.6,{loads,resistances:[{joint:'J1',coulomb:.05,viscous:.015}]}),probe:'B3',traces,measurements};
 }
 if(name==='machine-beam-pump'){
  const m=gPreset('crank-rocker');m.name='Beam engine · reciprocating pump';
  const rocker=m.bodies.find(b=>b.id==='B3'),a=rocker.a,p=gMachinePolar(-105,a),E=[rocker.x+p[0],rocker.y+p[1]],x=230,L=180,y=E[1]-Math.sqrt(L*L-(x-E[0])**2);
  gMachineAppearance(m.bodies[1],gMachineDisk(57),'blue');
  gMachineAppearance(m.bodies[2],gMachineRodShape(130,8,13),'steel');
  gMachineAppearance(rocker,gMachineRodShape(215,14,20).map(([x,y])=>[x-105,y]),'teal');
  m.bodies.push(gMachineRod('B4','Pump connecting rod',...E,gMachineAngle(x-E[0],y-E[1]),L,.7,'steel',8),gMachineBlock('B5','Pump ram',x,y,-90,42,54,.9,'bronze'));
  m.joints.push(gMachinePin('J5','Beam / pump pin','B3','B4',-105,0,0,0,20),gMachinePin('J6','Pump rod pin','B4','B5',L,0,0,0,16),gMachineGuide('J7','Pump cylinder','G','B5',x,0,0,0,-90,-90,[100,285]));
  for(const j of m.joints.filter(j=>j.type==='R'))j.bearing??={diameter:20,length:18,shearPlanes:2};
  m.drive.steps=361;m.physics=gMachinePhysics(3,{gravity:[0,-9.80665],loads:[{id:'L1',body:'B5',x:15,y:0,fx:-90,fy:0,torque:0,frame:'local'}],resistances:[{joint:'J7',coulomb:5,viscous:8}]});
  m.probe='B5';m.probeLocal=[0,0];m.traces=[gMachineTrace(1,'Pump ram motion','B5',[0,0]),gMachineTrace(2,'Beam tip arc','B3',[-105,0])];return m;
 }
 if(name==='machine-toggle-press'){
  const a=-55,L=105,O=[0,230],A=gMachinePolar(L,a).map((v,i)=>v+O[i]),B=[0,O[1]+2*L*Math.sin(a*GDEG)],b=-180-a;
  return {name:'Toggle press · approaching dead center',bodies:[z,gMachineRod('B1','Drive lever',...O,a,L,.85,'blue'),gMachineRod('B2','Toggle link',...A,b,L,.85,'steel'),gMachineBlock('B3','Press platen',...B,-90,40,100,2.5,'bronze')],
   joints:[gMachinePin('J1','Drive pivot','G','B1',...O),gMachinePin('J2','Toggle knee','B1','B2',L,0,0,0,18),gMachinePin('J3','Platen pin','B2','B3',L,0,0,0,25),gMachineGuide('J4','Vertical press guide','G','B3',...O,0,0,-90,-90,[145,245])],
   drive:gMachineDrive('J1',a,-85,241,{type:'range',law:'smooth'}),
   physics:gMachinePhysics(1.4,{loads:[{id:'L1',body:'B3',x:15,y:0,fx:-950,fy:0,torque:0,frame:'local'}],resistances:[{joint:'J4',coulomb:10,viscous:25}]}),
   probe:'B3',traces:[gMachineTrace(1,'Press travel','B3',[15,0])],
   measurements:[gMachineAngleMeasure(1,'Toggle included angle','B1',[0,0],'B1',[L,0],'B2',[L,0]),gMachineMeasure(2,'Press extension','G',O,'B3',[0,0])]};
 }
 if(name==='machine-servo-table'){
  return {name:'Servo feed table · limited actuator',
   bodies:[z,gMachineBlock('B1','Machine tool table',100,0,0,110,55,2.8,'steel')],
   joints:[gMachineGuide('J1','Linear feed axis','G','B1',0,0,0,0,0,0,[0,270])],drive:gMachineDrive('',0,0,321),
   physics:gMachinePhysics(3.2,{efforts:[{joint:'J1',effort:0,controller:{type:'pd',target:145,amplitude:55,frequency:.5,phase:-90,kp:145,kd:26,maxEffort:8}}],resistances:[{joint:'J1',coulomb:2,viscous:6}],loads:[{id:'L1',body:'B1',x:40,y:0,fx:-8,fy:-15,torque:0,frame:'global',profile:{type:'ramp',startScale:0,endScale:1}}],stops:[{joint:'J1',min:30,max:245,stiffness:1600,damping:30}]}),
   probe:'B1',traces:[gMachineTrace(1,'Table travel','B1',[0,0])],instruments:[gMachineInstrument(1,'Feed axis · command vs actual',[['controllerTarget','joint','J1','mm','Command'],['jointPosition','joint','J1','mm','Actual']])]};
 }
 if(name==='machine-gear-conveyor'){
  // Pitch-radius ratio 30/60 and equal-radius return pulley; ideal gear and
  // ideal belt constraints, no tooth contact or traction/lateral belt model.
  return {name:'Geared conveyor · three-shaft transmission',bodies:[z,gMachineRotary('B1','Motor pinion',-90,0,0,30,.4,'blue',7),gMachineRotary('B2','Drive gear / roller',0,0,0,60,2,'steel',14),gMachineRotary('B3','Tail roller',240,0,0,60,1.5,'teal')],
   joints:[gMachinePin('J1','Motor shaft','G','B1',-90,0),gMachinePin('J2','Drive roller shaft','G','B2',0,0),gMachinePin('J3','Tail roller shaft','G','B3',240,0)],
   drive:gMachineDrive('J1',0,720,361,{type:'range',law:'smooth'}),
   physics:gMachinePhysics(2.8,{gears:[{id:'GE1',name:'Spur gear reduction',jointA:'J1',jointB:'J2',ratio:-.5,phase:0},{id:'GE2',name:'Open conveyor belt',kind:'belt',jointA:'J2',jointB:'J3',ratio:1,phase:0,radiusA:60,radiusB:60}],efforts:[{joint:'J3',effort:.7}],resistances:[{joint:'J2',coulomb:.08,viscous:.03}]}),
   probe:'B3',probeMarker:'M2',traces:[gMachineTrace(1,'Roller index path','B3',[60,0])],
   instruments:[gMachineInstrument(1,'Shaft speed comparison',[['omega','body','B1','rad/s','Motor'],['omega','body','B2','rad/s','Drive roller'],['omega','body','B3','rad/s','Tail roller']])]};
 }
 if(name==='machine-belt-drive'){
  return {name:'Crossed belt · ideal no-slip transmission',bodies:[z,gMachineRotary('B1','Motor pulley',0,0,0,45,1,'blue'),gMachineRotary('B2','Driven pulley',220,0,0,75,2,'teal')],
   joints:[gMachinePin('J1','Motor shaft','G','B1',0,0),gMachinePin('J2','Driven shaft','G','B2',220,0)],drive:gMachineDrive('J1',0,360,241),
   physics:gMachinePhysics(2,{gears:[{id:'GE1',name:'Crossed belt',kind:'belt',jointA:'J1',jointB:'J2',ratio:-.6,phase:0,radiusA:45,radiusB:75}],efforts:[{joint:'J2',effort:.8}],resistances:[{joint:'J2',coulomb:0,viscous:.02}]}),
   probe:'B2',probeMarker:'M2',traces:[gMachineTrace(1,'Driven pulley index','B2',[75,0])]};
 }
 if(name==='machine-cam-valve'){
  // Radial point-follower silhouette computed from the illustrative lift
  // schedule. Solver uses ideal displacement coupling, not contact geometry;
  // no follower roller envelope, pressure-angle/contact stress prediction.
  const base=64,lift=32,rise=110,dwell=45,fall=110;
  const liftAt=a=>{const t=((90-a)%360+360)%360,cy=u=>u-Math.sin(2*Math.PI*u)/(2*Math.PI);return t<rise?lift*cy(t/rise):t<rise+dwell?lift:t<rise+dwell+fall?lift*(1-cy((t-rise-dwell)/fall)):0};
  const outline=Array.from({length:60},(_,i)=>{const a=i*6;return gMachinePolar(base+liftAt(a),a)});
  const cam=gMachineBody('B1','Camshaft',0,0,0,1.1,0,0,.0038,outline,'blue');
  const follower=gMachineBody('B2','Valve and follower',0,base,90,.45,24,0,.0006,[[0,-10],[8,-10],[8,-5],[70,-5],[70,-17],[78,-17],[78,17],[70,17],[70,5],[8,5],[8,10],[0,10]],'bronze');
  return {name:'Cam-operated valve · ideal lift law',bodies:[z,cam,follower],
   joints:[gMachinePin('J1','Cam shaft','G','B1',0,0,0,0,22),gMachineGuide('J2','Valve guide','G','B2',0,0,0,0,90,90,[54,172])],
   drive:gMachineDrive('J1',0,360,361),physics:gMachinePhysics(1.5,{gears:[{id:'GE1',name:'Cycloidal valve lift',kind:'cam',jointA:'J1',jointB:'J2',phase:0,base,lift,rise,dwell,return:fall}],springs:[{joint:'J2',stiffness:420,rest:35}],resistances:[{joint:'J2',coulomb:1,viscous:2.2}],gravity:[0,-9.80665]}),
   probe:'B2',probeLocal:[70,0],traces:[gMachineTrace(1,'Valve lift','B2',[70,0])],measurements:[gMachineMeasure(1,'Follower radial position','G',[0,0],'B2',[0,0])],instruments:[gMachineInstrument(1,'Valve lift',[['jointPosition','joint','J2','mm','Follower position']])]};
 }
 if(name==='machine-pick-place'){
  const m=gPreset('arm');m.name='Pick-and-place robot · programmed axes';
  gMachineAppearance(m.bodies[1],gMachineRodShape(100,11,16),'blue');
  gMachineAppearance(m.bodies[2],[[-12,-9],[0,-16],[14,-16],[25,-9],[76,-9],[83,-18],[105,-18],[105,-10],[94,-10],[94,10],[105,10],[105,18],[83,18],[76,9],[25,9],[14,16],[0,16],[-12,9]],'teal');
  m.bodies[1].mass=.85;m.bodies[1].comX=50;m.bodies[1].comY=0;m.bodies[1].inertia=.0011;
  m.bodies[2].mass=.7;m.bodies[2].comX=60;m.bodies[2].comY=0;m.bodies[2].inertia=.0012;
  m.drive=gMachineDrive('J1',30,30,321,{type:'keyframes',points:[{t:0,value:30},{t:.22,value:45},{t:.48,value:115},{t:.76,value:80},{t:1,value:30}]});
  m.drives=[{joint:'J2',start:-20,end:-20,motion:{type:'keyframes',points:[{t:0,value:-20},{t:.22,value:25},{t:.48,value:-40},{t:.76,value:-55},{t:1,value:-20}]}}];
  m.physics=gMachinePhysics(3.2,{gravity:[0,-9.80665],loads:[{id:'L1',body:'B2',x:97,y:0,fx:0,fy:-9.81,torque:0,frame:'global',profile:{type:'ramp',startScale:0,endScale:1}}]});
  m.probe='B2';m.probeLocal=[97,0];m.traces=[gMachineTrace(1,'Gripper path','B2',[97,0],true)];m.measurements=[gMachineMeasure(1,'Reach','G',[0,0],'B2',[97,0])];
  return m;
 }
 if(name==='machine-cable-crane'){
  const O=[0,0],a=32,L=265,A=gMachinePolar(L,a),mass=.9,k=700,rest=140,len=rest+1000*mass*9.80665/k;
  return {name:'Jib crane · suspended payload',bodies:[z,gMachineRod('B1','Luffing boom',...O,a,L,2.2,'blue',13),gMachineBlock('B2','Suspended load',A[0],A[1]-len,0,64,46,mass,'bronze')],
   joints:[gMachinePin('J1','Boom trunnion','G','B1',...O,0,0,28)],drive:gMachineDrive('J1',a,58,241,{type:'range',law:'smooth'}),
   physics:gMachinePhysics(2.4,{gravity:[0,-9.80665],connectors:[{id:'C1',name:'Suspension cable',type:'cable',A:'B1',B:'B2',ax:L,ay:0,bx:0,by:0,stiffness:k,damping:6,rest}]}),
   probe:'B2',traces:[gMachineTrace(1,'Payload path','B2',[0,0]),gMachineTrace(2,'Boom tip','B1',[L,0])],measurements:[gMachineMeasure(1,'Cable end separation','B1',[L,0],'B2',[0,0])],
   instruments:[gMachineInstrument(1,'Suspension cable',[['connectorTension','connector','C1','N','Cable tension']])]};
 }
 if(name==='machine-suspension'){
  // Road height is prescribed at the wheel centre (no tyre/contact model).
  // The spring and damper act between the wheel and passive chassis.
  const mass=3,k=360,rest=220,sep=rest-1000*mass*9.80665/k;
  return {name:'Quarter-car suspension · road disturbance',bodies:[z,gMachineRotary('B1','Unsprung wheel centre',0,0,90,28,.8,'dark'),gMachineBlock('B2','Sprung chassis',0,sep,90,76,118,mass,'blue')],
   joints:[gMachineGuide('J1','Prescribed wheel travel','G','B1',0,0,0,0,90,90,[-25,55]),gMachineGuide('J2','Chassis heave','G','B2',0,0,0,0,90,90,[90,260])],
   drive:gMachineDrive('J1',0,0,321,{type:'keyframes',points:[{t:0,value:0},{t:.2,value:0},{t:.36,value:28},{t:.52,value:0},{t:1,value:0}]}),
   physics:gMachinePhysics(3.2,{gravity:[0,-9.80665],connectors:[{id:'C1',name:'Suspension spring-damper',A:'B1',B:'B2',ax:0,ay:0,bx:0,by:0,stiffness:k,damping:15,rest}]}),
   probe:'B2',traces:[gMachineTrace(1,'Chassis vertical response','B2',[0,0])],measurements:[gMachineMeasure(1,'Suspension length','B1',[0,0],'B2',[0,0])],
   instruments:[gMachineInstrument(1,'Road and chassis motion',[['y','body','B1','mm','Wheel centre'],['y','body','B2','mm','Chassis']])]};
 }
 if(name==='machine-impact-buffer'){
  const r=24;
  function disk(id,name,x,m,v,color){const b={...gMachineRotary(id,name,x,0,0,r,m,color),kind:'profile',outline:gMachineDisk(r),vx0:v};delete b.appearance.outline;return b}
  return {name:'Industrial impact buffer · compliant contact',bodies:[z,disk('B1','Transfer puck',0,1.2,.65,'blue'),disk('B2','Spring buffer',105,.8,0,'bronze')],
   joints:[gMachineGuide('J1','Incoming guide','G','B1',0,0,0,0,0,0,[-80,235]),gMachineGuide('J2','Buffer guide','G','B2',0,0,0,0,0,0,[80,185])],
   drive:gMachineDrive('',0,0,401),physics:gMachinePhysics(.65,{contacts:[{id:'CT1',name:'Puck / buffer contact',type:'circle-circle',body:'B1',cx:0,cy:0,radius:r,bodyB:'B2',cxB:0,cyB:0,radiusB:r,stiffness:8500,damping:8,mu:0,slipVelocity:.02}],springs:[{joint:'J2',stiffness:300,rest:105}],resistances:[{joint:'J2',coulomb:0,viscous:6}],stops:[{joint:'J2',min:85,max:125,stiffness:1800,damping:15}]}),
   probe:'B2',traces:[gMachineTrace(1,'Buffer displacement','B2',[0,0])],instruments:[gMachineInstrument(1,'Impact normal load',[['contactNormalForce','contact','CT1','N','Normal force']])]};
 }
 if(name==='machine-forklift'){
  const carriage=gMachineBlock('B1','Mast carriage',0,75,90,70,45,4,'steel');
  const outline=[[-12,-30],[8,-30],[8,12],[125,12],[125,26],[-12,26]];
  const fork={...gb('B2','Fork assembly',0,45,0),kind:'profile',outline,mass:2,comX:32,comY:13,inertia:.008,appearance:{color:gMachinePalette.bronze}};
  const cargo={...gb('B3','Illustrative cargo',73,90,0),kind:'profile',outline:gMachinePlate(78,38),mass:8,comX:0,comY:0,inertia:.005,appearance:{color:gMachinePalette.teal}};
  return {name:'Forklift mast · fixed load assembly',bodies:[z,carriage,fork,cargo],
   joints:[gMachineGuide('J1','Lift guide','G','B1',0,0,0,0,90,90,[40,340]),gj('J2','Fork attachment','F','B1','B2',-30,0,0,0,0,-90),gj('J3','Secured cargo','F','B2','B3',73,45,0,0,0,0)],
   drive:gMachineDrive('J1',75,285,241),physics:gMachinePhysics(3,{mode:'quasistatic',gravity:[0,-9.80665],resistances:[]}),probe:'B3',traces:[gMachineTrace(1,'Cargo centre travel','B3',[0,0])],
   measurements:[gMachineMeasure(1,'Lift height','G',[73,0],'B3',[0,0])]};
 }
 if(name==='machine-roller-brake'){
  const r=50,rotor={...gMachineRotary('B1','Test roller',0,49,0,r,1.6,'steel'),kind:'profile',outline:gMachineDisk(r)};
  delete rotor.appearance.outline;
  return {name:'Roller friction test · compliant preload',bodies:[z,rotor],
   joints:[gMachinePin('J1','Test shaft','G','B1',0,49,0,0,24)],drive:gMachineDrive('J1',0,480,321,{type:'range',law:'smooth'}),
   physics:gMachinePhysics(2,{contacts:[{id:'CT1',name:'Roller / friction pad',body:'B1',cx:0,cy:0,radius:r,px:0,py:0,normal:90,stiffness:40000,damping:30,mu:.35,slipVelocity:.025}]}),
   probe:'B1',probeMarker:'M2',traces:[gMachineTrace(1,'Rim point trajectory','B1',[r,0])],
   instruments:[gMachineInstrument(1,'Brake friction power',[['contactFrictionPower','contact','CT1','W','Friction power']])]};
 }
 if(name==='machine-excavator'){
  // R-P-R cylinder closes a triangle between fixed trunnion and boom pin.
  const a=25,end=65,L=250,pin=115,O=[0,0],H=[35,-80],A=gMachinePolar(pin,a),angle=gMachineAngle(A[0]-H[0],A[1]-H[1]);
  const span=b=>Math.hypot(...gMachinePolar(pin,b).map((x,i)=>x-H[i]));
  const boom=gMachineRod('B1','Excavator boom',...O,a,L,3.4,'steel',15);
  const cylinder=gMachineBody('B2','Cylinder barrel',...H,angle,1.3,47,0,.0018,[[0,-14],[90,-14],[90,14],[0,14]],'blue');
  const ram=gMachineBody('B3','Piston rod',...A,angle,.7,-40,0,.0007,[[-105,-6],[0,-6],[10,-10],[14,0],[10,10],[0,6],[-105,6]],'light');
  return {name:'Excavator boom · hydraulic cylinder geometry',bodies:[z,boom,cylinder,ram],
   joints:[gMachinePin('J1','Boom heel','G','B1',...O),gMachinePin('J2','Cylinder trunnion','G','B2',...H),gMachineGuide('J3','Piston extension','B2','B3',0,0,0,0,0,0,[70,210]),gMachinePin('J4','Rod eye','B3','B1',0,0,pin,0)],
   drive:gMachineDrive('J3',span(a),span(end),241,{type:'range',law:'smooth'}),physics:gMachinePhysics(2.5,{mode:'quasistatic',gravity:[0,-9.80665],loads:[{id:'L1',body:'B1',x:L,y:0,fx:0,fy:-55,torque:0,frame:'global'}]}),probe:'B1',probeLocal:[L,0],
   traces:[gMachineTrace(1,'Boom-tip arc','B1',[L,0])],measurements:[gMachineMeasure(1,'Cylinder eye separation','B2',[0,0],'B3',[0,0])]};
 }
 if(name==='machine-scissor-lift'){
  const L=220,x=174,h=Math.sqrt(L*L-x*x),a=gMachineAngle(x,h),b=180-a;
  return {name:'Scissor lift · one-stage platform',bodies:[z,gMachineRod('B1','Ascending scissor link',0,0,a,L,1.4,'blue'),gMachineRod('B2','Crossed scissor link',x,0,b,L,1.4,'teal'),gMachineBlock('B3','Base slide',x,0,0,32,22,.45,'bronze'),gMachineBody('B4','Load platform',0,h,0,3,95,0,.012,[[ -24,-12],[210,-12],[210,22],[-24,22]],'steel'),gMachineBlock('B5','Upper slide',x,h,0,30,17,.35,'bronze')],
   joints:[gMachinePin('J1','Base hinge','G','B1',0,0),gMachineGuide('J2','Driven base slide','G','B3',0,0,0,0,0,0,[65,210]),gMachinePin('J3','Lower moving hinge','B3','B2',0,0),gMachinePin('J4','Scissor centre','B1','B2',L/2,0,L/2,0),gMachinePin('J5','Upper fixed hinge','B2','B4',L,0),gMachineGuide('J6','Platform guide','B4','B5',0,0,0,0,0,0,[65,210]),gMachinePin('J7','Upper moving hinge','B1','B5',L,0)],
   drive:gMachineDrive('J2',x,85,241,{type:'range',law:'smooth'}),physics:gMachinePhysics(2.8,{mode:'quasistatic',gravity:[0,-9.80665],loads:[{id:'L1',body:'B4',x:95,y:0,fx:0,fy:-75,torque:0,frame:'global'}]}),probe:'B4',probeLocal:[95,0],
   traces:[gMachineTrace(1,'Platform lift','B4',[95,0])],measurements:[gMachineMeasure(1,'Lift height','G',[0,0],'B4',[0,0])]};
 }
 if(name==='machine-wipers'){
  const a=35,d=170,r=55,L=135,A=gMachinePolar(r,a),wiperOutline=[[-10,-10],[10,-10],[18,-5],[L-30,-5],[L-30,-12],[L+35,-12],[L+35,12],[L-30,12],[L-30,5],[18,5],[10,10],[-10,10]];
  return {name:'Windshield wipers · synchronous tie rod',bodies:[z,gMachineBody('B1','Driving wiper',0,0,a,.5,67,0,.0017,wiperOutline,'blue'),gMachineRod('B2','Tie rod',...A,0,d,.45,'steel',6),gMachineBody('B3','Driven wiper',d,0,a,.5,67,0,.0017,wiperOutline,'teal')],
   joints:[gMachinePin('J1','Wiper motor','G','B1',0,0),gMachinePin('J2','Drive crank pin','B1','B2',r,0),gMachinePin('J3','Tie rod end','B2','B3',d,0,r,0),gMachinePin('J4','Second spindle','G','B3',d,0)],
   drive:gMachineDrive('J1',a,110,241,{type:'range',law:'smooth'}),physics:gMachinePhysics(1.2,{resistances:[{joint:'J4',coulomb:.07,viscous:.017}]}),probe:'B3',probeLocal:[L,0],traces:[gMachineTrace(1,'Left blade tip','B1',[L,0]),gMachineTrace(2,'Right blade tip','B3',[L,0])]};
 }
 if(name==='machine-ackermann'){
  // Top view of steering trapezoid. Steering geometry only, no tire model.
  const a=60,b=120,r=52,O=[-110,0],D=[110,0],A=gMachinePolar(r,a).map((v,i)=>v+O[i]),B=gMachinePolar(r,b).map((v,i)=>v+D[i]),L=Math.hypot(B[0]-A[0],B[1]-A[1]),outline=[[-12,-32],[12,-32],[12,-8],[r+5,-8],[r+5,8],[12,8],[12,32],[-12,32]];
  return {name:'Ackermann steering · planar trapezoid',bodies:[z,gMachineBody('B1','Left steering knuckle',...O,a,1,0,0,.002,outline,'blue'),gMachineRod('B2','Steering tie rod',...A,gMachineAngle(B[0]-A[0],B[1]-A[1]),L,.5,'steel',6),gMachineBody('B3','Right steering knuckle',...D,b,1,0,0,.002,outline,'teal')],
   joints:[gMachinePin('J1','Left kingpin','G','B1',...O),gMachinePin('J2','Left tie-rod end','B1','B2',r,0),gMachinePin('J3','Right tie-rod end','B2','B3',L,0,r,0),gMachinePin('J4','Right kingpin','G','B3',...D)],
   drive:gMachineDrive('J1',a,72,241,{type:'range',law:'smooth'}),physics:gMachinePhysics(1.6,{resistances:[{joint:'J4',coulomb:.16,viscous:.03}]}),probe:'B3',traces:[gMachineTrace(1,'Left arm end','B1',[r,0]),gMachineTrace(2,'Right arm end','B3',[r,0])],instruments:[gMachineInstrument(1,'Steering orientations',[['a','body','B1','deg','Left'],['a','body','B3','deg','Right']])]};
 }
 if(name==='machine-xy-gantry'){
  const keys=(a,b,c)=>({type:'keyframes',points:[{t:0,value:a},{t:.25,value:b},{t:.5,value:b},{t:.75,value:c},{t:1,value:a}]});
  return {name:'Cartesian gantry · two-axis toolpath',bodies:[z,gMachineBody('B1','X-axis bridge',35,0,0,2.7,0,85,.013,[[-14,-12],[14,-12],[14,210],[-14,210]],'steel'),gMachineBlock('B2','Y carriage / tool',35,45,0,40,34,.8,'bronze')],
   joints:[gMachineGuide('J1','Bridge travel','G','B1',0,0,0,0,0,0,[0,210]),gMachineGuide('J2','Carriage travel','B1','B2',0,0,0,0,90,0,[20,190])],
   drive:gMachineDrive('J1',35,35,321,keys(35,170,35)),drives:[{joint:'J2',start:45,end:45,motion:keys(45,140,140)}],physics:gMachinePhysics(3.2,{gravity:[0,-9.80665],resistances:[{joint:'J1',coulomb:2,viscous:5},{joint:'J2',coulomb:1,viscous:3}],loads:[{id:'L1',body:'B2',x:20,y:0,fx:0,fy:-15,torque:0,frame:'global'}]}),
   probe:'B2',probeLocal:[20,0],traces:[gMachineTrace(1,'Toolpath','B2',[20,0],true)],measurements:[gMachineMeasure(1,'Tool distance from origin','G',[0,0],'B2',[20,0])]};
 }
 if(name==='machine-bridge-crane'){
  const L=155,a=-90,mass=1.8,load=gMachineBody('B2','Rigid suspended load',0,160,a,mass,L,0,.0013,[[-6,-3],[L-25,-3],[L-25,-25],[L+25,-25],[L+25,25],[L-25,25],[L-25,3],[-6,3]],'bronze');
  return {name:'Overhead bridge crane · trolley sway',bodies:[z,gMachineBlock('B1','Driven trolley',0,160,0,58,30,2.2,'steel'),load],
   joints:[gMachineGuide('J1','Travel rail','G','B1',0,160,0,0,0,0,[-45,245]),gMachinePin('J2','Suspension pivot','B1','B2',0,0)],
   drive:gMachineDrive('J1',0,180,401,{type:'keyframes',points:[{t:0,value:0},{t:.55,value:180},{t:1,value:180}]}),physics:gMachinePhysics(4,{gravity:[0,-9.80665],resistances:[{joint:'J2',coulomb:0,viscous:.003}]}),probe:'B2',probeLocal:[L,0],traces:[gMachineTrace(1,'Swaying load path','B2',[L,0])],
   instruments:[gMachineInstrument(1,'Payload rotation',[['a','body','B2','deg','Suspension angle']])]};
 }
 if(name==='machine-power-saw'){
  const m=gPreset('yoke');m.name='Power hacksaw · crank-driven Scotch yoke';
  gMachineAppearance(m.bodies[1],gMachineDisk(90),'blue');m.bodies[1].mass=1.4;m.bodies[1].comX=0;m.bodies[1].comY=0;m.bodies[1].inertia=.00567;
  Object.assign(m.bodies[2],gMachineBlock('B2','Crank pin shoe',m.bodies[2].x,m.bodies[2].y,0,23,22,.22,'bronze'));
  Object.assign(m.bodies[3],gMachineBody('B3','Saw carriage',m.bodies[3].x,0,0,1.3,65,0,.012,[[-18,-92],[18,-92],[18,-19],[185,-19],[185,19],[18,19],[18,92],[-18,92]],'steel'));
  m.physics=gMachinePhysics(2.2,{loads:[{id:'L1',body:'B3',x:165,y:0,fx:-22,fy:0,torque:0,frame:'global',profile:{type:'harmonic',frequency:1/2.2,phase:0,bias:1,amplitude:.5}}],resistances:[{joint:'J4',coulomb:3,viscous:6}]});
  m.probe='B3';m.probeLocal=[165,0];m.traces=[gMachineTrace(1,'Blade motion','B3',[165,0])];return m;
 }
 if(name==='machine-radial-pump'){
  const theta=15,r=33,L=118,A=gMachinePolar(r,theta),axes=[90,210,330],bodies=[z,gMachineRotary('B1','Pump eccentric',0,0,theta,48,1.7,'blue')],joints=[gMachinePin('J1','Shaft bearing','G','B1',0,0)],loads=[],traces=[];
  axes.forEach((ang,i)=>{
   const e=gMachinePolar(1,ang),along=A[0]*e[0]+A[1]*e[1],perp=-A[0]*e[1]+A[1]*e[0],s=along+Math.sqrt(L*L-perp*perp),P=e.map(v=>v*s),rod='B'+(2+i*2),piston='B'+(3+i*2),j='J'+(2+i*3);
   bodies.push(gMachineRod(rod,'Rod '+(i+1),...A,gMachineAngle(P[0]-A[0],P[1]-A[1]),L,.3,i%2?'teal':'steel',6),gMachineBlock(piston,'Pump plunger '+(i+1),...P,ang,39,33,.48,'bronze'));
   joints.push(gMachinePin(j,'Eccentric pin '+(i+1),'B1',rod,r,0,0,0,18),gMachinePin('J'+(3+i*3),'Plunger pin '+(i+1),rod,piston,L,0,0,0,12),gMachineGuide('J'+(4+i*3),'Cylinder '+(i+1),'G',piston,0,0,0,0,ang,ang,[70,180]));
   loads.push({id:'L'+(i+1),body:piston,x:15,y:0,fx:-75,fy:0,torque:0,frame:'local',profile:{type:'harmonic',frequency:.5,phase:i*120,bias:1,amplitude:.55}});traces.push(gMachineTrace(i+1,'Plunger '+(i+1)+' stroke',piston,[0,0]));
  });
  return {name:'Three-piston radial pump · common eccentric',bodies,joints,drive:gMachineDrive('J1',theta,theta+360,361),physics:gMachinePhysics(2,{loads}),probe:'B3',traces};
 }
 if(name==='machine-vibratory-feeder'){
  const tray=gMachineBody('B1','Feeder trough',0,0,0,2,0,0,.012,[[-100,-14],[100,-14],[100,16],[90,16],[90,-2],[-90,-2],[-90,16],[-100,16]],'steel'),motor=gMachineBody('B2','Eccentric rotor',0,-35,0,.35,18,0,.00015,gMachineDisk(29),'blue');
  return {name:'Vibratory feeder · eccentric excitation',bodies:[z,tray,motor],
   joints:[gMachineGuide('J1','Tray flexure axis','G','B1',0,0,0,0,0,0,[-65,65]),gMachinePin('J2','Eccentric shaft','B1','B2',0,-35)],
   drive:gMachineDrive('J2',0,2880,501,{type:'keyframes',points:[{t:0,value:0},{t:.2,value:360},{t:.8,value:2520},{t:1,value:2880}]}),physics:gMachinePhysics(2.4,{springs:[{joint:'J1',stiffness:450,rest:0}],resistances:[{joint:'J1',coulomb:0,viscous:4.5}]}),probe:'B1',traces:[gMachineTrace(1,'Tray displacement','B1',[0,0])]};
 }
 if(name==='machine-pneumatic-slide'){
  return {name:'Pneumatic slide · force-driven stroke',bodies:[z,gMachineBody('B1','Piston and carriage',0,0,0,1.2,-20,0,.0018,[[-100,-8],[-35,-8],[-35,-18],[15,-18],[15,18],[-35,18],[-35,8],[-100,8]],'blue')],
   joints:[gMachineGuide('J1','Cylinder axis','G','B1',0,0,0,0,0,0,[-15,115])],drive:gMachineDrive('',0,0,401),
   physics:gMachinePhysics(1.5,{efforts:[{joint:'J1',effort:16,profile:{type:'ramp',startScale:0,endScale:1}}],springs:[{joint:'J1',stiffness:110,rest:0}],resistances:[{joint:'J1',coulomb:0,viscous:5}],stops:[{joint:'J1',min:-3,max:80,stiffness:2500,damping:22}]}),
   probe:'B1',traces:[gMachineTrace(1,'Carriage travel','B1',[0,0])]};
 }
 if(name==='machine-flywheel'){
  const rotor=gMachineRotary('B1','Flywheel',0,0,0,110,.9,'steel');rotor.omega0=0;
  return {name:'Flywheel drive · torque and viscous drag',bodies:[z,rotor],joints:[gMachinePin('J1','Flywheel shaft','G','B1',0,0)],drive:gMachineDrive('',0,0,401),
   physics:gMachinePhysics(2,{efforts:[{joint:'J1',effort:.15}],resistances:[{joint:'J1',coulomb:0,viscous:.035}]}),probe:'B1',probeLocal:[90,0],traces:[gMachineTrace(1,'Rim point','B1',[90,0])]};
 }
 if(name==='machine-packaging-cam'){
  const base=72,lift=38,rise=100,dwell=80,fall=110,cy=u=>u-Math.sin(2*Math.PI*u)/(2*Math.PI),liftAt=a=>{const t=((90-a)%360+360)%360;return t<rise?lift*cy(t/rise):t<rise+dwell?lift:t<rise+dwell+fall?lift*(1-cy((t-rise-dwell)/fall)):0};
  const outline=Array.from({length:60},(_,i)=>{const a=i*6;return gMachinePolar(base+liftAt(a),a)});
  return {name:'Packaging station · geared cam pusher',bodies:[z,gMachineRotary('B1','Motor pinion',-150,0,0,50,.8,'blue',10),gMachineBody('B2','Cam and driven shaft',0,0,0,1.6,0,0,.006,outline,'steel'),gMachineBody('B3','Packaging pusher',0,base,90,.9,36,0,.0008,[[0,-7],[58,-7],[58,-30],[75,-30],[75,30],[58,30],[58,7],[0,7]],'bronze')],
   joints:[gMachinePin('J1','Motor shaft','G','B1',-150,0),gMachinePin('J2','Camshaft','G','B2',0,0),gMachineGuide('J3','Pusher guide','G','B3',0,0,0,0,90,90,[55,140])],
   drive:gMachineDrive('J1',0,-720,361),physics:gMachinePhysics(2.5,{gears:[{id:'GE1',name:'Ideal reduction 2:1',jointA:'J1',jointB:'J2',ratio:-.5,phase:0},{id:'GE2',name:'Cycloidal pusher lift',kind:'cam',jointA:'J2',jointB:'J3',phase:0,base,lift,rise,dwell,return:fall}],springs:[{joint:'J3',stiffness:280,rest:45}],resistances:[{joint:'J3',coulomb:0,viscous:4}]}),probe:'B3',probeLocal:[75,0],traces:[gMachineTrace(1,'Pusher stroke','B3',[75,0])]};
 }
 if(name==='machine-bell-crank'){
  const a=35,r=85,k=70,L=130,A=gMachinePolar(r,a),B=gMachinePolar(k,a+90),x=A[0]+Math.sqrt(L*L-A[1]**2),y=B[1]+Math.sqrt(L*L-B[0]**2);
  return {name:'Bell-crank actuator · Brown 126 (adapted)',bodies:[z,gMachineBody('B1','Rigid elbow',0,0,a,1,20,20,.003,[[-12,-12],[r+12,-12],[r+12,12],[12,12],[12,k+12],[-12,k+12]],'blue'),gMachineRod('B2','Horizontal pushrod',...A,gMachineAngle(x-A[0],-A[1]),L,.45),gMachineRod('B3','Vertical pushrod',...B,gMachineAngle(-B[0],y-B[1]),L,.45,'teal'),gMachineBlock('B4','Horizontal carriage',x,0,0,38,30,.6),gMachineBlock('B5','Vertical carriage',0,y,90,38,30,.6)],
   joints:[gMachinePin('J1','Elbow pivot','G','B1',0,0),gMachinePin('J2','Input arm pin','B1','B2',r,0),gMachinePin('J3','Output arm pin','B1','B3',0,k),gMachinePin('J4','Horizontal rod end','B2','B4',L,0),gMachinePin('J5','Vertical rod end','B3','B5',L,0),gMachineGuide('J6','Horizontal guide','G','B4',0,0,0,0,0,0,[130,230]),gMachineGuide('J7','Vertical guide','G','B5',0,0,0,0,90,90,[135,220])],
   drive:gMachineDrive('J1',a,65,241),physics:gMachinePhysics(1.5,{loads:[{id:'L1',body:'B5',x:0,y:0,fx:0,fy:-80,torque:0,frame:'global'}]}),probe:'B5',traces:[gMachineTrace(1,'Output carriage','B5',[0,0])]};
 }
 if(name==='machine-offset-coupling'){
  const a=40,r=85,d=30,A=gMachinePolar(r,a),b=gMachineAngle(A[0]-d,A[1]);
  return {name:'Offset slotted shaft coupling · Brown 220',bodies:[z,gMachineRotary('B1','Driving crank',0,0,a,r,1,'blue'),gMachineRod('B2','Slotted output crank',d,0,b,125,.7,'teal'),gMachineBlock('B3','Sliding pin',...A,b,19,15,.15)],
   joints:[gMachinePin('J1','Input shaft','G','B1',0,0),gMachinePin('J2','Output shaft','G','B2',d,0),gMachinePin('J3','Crank pin','B1','B3',r,0),gMachineGuide('J4','Radial slot','B2','B3',0,0,0,0,0,0,[45,125])],
   drive:gMachineDrive('J1',a,a+360,361),physics:gMachinePhysics(2,{resistances:[{joint:'J2',coulomb:.1,viscous:.02}]}),probe:'B2',traces:[gMachineTrace(1,'Sliding pin orbit','B3',[0,0])],instruments:[gMachineInstrument(1,'Input and output speed',[['omega','body','B1','rad/s','Input'],['omega','body','B2','rad/s','Output']])]};
 }
 if(name==='machine-parallel-motion'){
  // Radius bar connects the midpoint of a bar whose end slides on X.
  // Equal half lengths yield an exact Y-axis locus on the selected branch.
  const a=50,L=100,B=[2*L*Math.cos(a*GDEG),0],M=gMachinePolar(L,a),b=180-a;
  return {name:'Straight-line parallel motion · Brown 339',bodies:[z,gMachineRod('B1','Radius bar',0,0,a,L,.7,'blue'),gMachineRod('B2','Tracing bar',...B,b,2*L,1,'teal'),gMachineBlock('B3','Guided end',...B,0,35,26,.5)],
   joints:[gMachinePin('J1','Radius pivot','G','B1',0,0),gMachinePin('J2','Midpoint pin','B1','B2',L,0,L,0),gMachinePin('J3','Guided pin','B2','B3',0,0),gMachineGuide('J4','Horizontal slide','G','B3',0,0,0,0,0,0,[45,195])],
   drive:gMachineDrive('J1',a,25,241),physics:gMachinePhysics(1.5),probe:'B2',probeLocal:[2*L,0],traces:[gMachineTrace(1,'Exact straight-line locus','B2',[2*L,0])],measurements:[gMachineMeasure(1,'End separation','B2',[0,0],'B2',[2*L,0])]};
 }
 if(name==='machine-elbow-slot'){
  const a=30,r=35,d=95,A=gMachinePolar(r,a),O=[0,-d],b=gMachineAngle(A[0],A[1]+d),k=95,L=135,T=gMachinePolar(k,b-90).map((v,i)=>v+O[i]),y=-d,x=T[0]+Math.sqrt(L*L-(y-T[1])**2);
  return {name:'Slotted elbow reciprocator · Brown 156 (adapted)',bodies:[z,gMachineRotary('B1','Crank disk',0,0,a,45,1,'blue'),gMachineBody('B2','Slotted elbow',...O,b,.85,45,-25,.006,[[-12,12],[145,12],[145,-12],[12,-12],[12,-k-12],[-12,-k-12]],'teal'),gMachineBlock('B3','Sliding crank pin',...A,b,20,16,.15),gMachineRod('B4','Output rod',...T,gMachineAngle(x-T[0],y-T[1]),L,.5),gMachineBlock('B5','Reciprocating ram',x,y,0,45,30,.7)],
   joints:[gMachinePin('J1','Crank shaft','G','B1',0,0),gMachinePin('J2','Elbow fulcrum','G','B2',...O),gMachinePin('J3','Crank pin','B1','B3',r,0),gMachineGuide('J4','Elbow slot','B2','B3',0,0,0,0,0,0,[55,145]),gMachinePin('J5','Elbow output','B2','B4',0,-k),gMachinePin('J6','Ram pin','B4','B5',L,0),gMachineGuide('J7','Ram guide','G','B5',0,y,0,0,0,0,[200,250])],
   drive:gMachineDrive('J1',a,a+360,361),physics:gMachinePhysics(2,{loads:[{id:'L1',body:'B5',x:0,y:0,fx:-45,fy:0,torque:0,frame:'global'}]}),probe:'B5',traces:[gMachineTrace(1,'Ram stroke','B5',[0,0])]};
 }
 return null;
}
// Guided use is kept in the example catalog, not in an assembly JSON model.
const gMachineDemoInfo={
 'machine-bell-crank':{features:['Rigid elbow','Orthogonal guides','Force redirection','Joint reactions'],steps:['Run the limited elbow motion.','Compare horizontal and vertical carriage travel.','Inspect input torque and pin reactions under the output load.'],plots:[{quantity:'x',id:'B4'},{quantity:'y',id:'B5'},{quantity:'driverEffort',id:'J1'}],panel:'force'},
 'machine-offset-coupling':{features:['Two offset shafts','Radial sliding joint','Variable speed ratio','Full rotation'],steps:['Run one complete input revolution.','Compare the input and output angular speed curves.','Inspect the slot displacement and output shaft torque.'],plots:[{quantity:'omega',id:'B1'},{quantity:'omega',id:'B2'},{quantity:'jointPosition',id:'J4'}],panel:'force'},
 'machine-parallel-motion':{features:['Midpoint radius bar','Straight-line locus','Closed loop','Trace'],steps:['Run the angular sweep.','The free endpoint follows a straight vertical line on this branch.','Plot its X and Y coordinates to verify the geometric property.'],plots:[{quantity:'x',id:'B2',local:[200,0]},{quantity:'y',id:'B2',local:[200,0]}],panel:'force'},
 'machine-elbow-slot':{features:['Slotted rigid elbow','Continuous input','Guided ram','Applied force'],steps:['Run one input revolution.','Inspect the crank pin travel along the elbow slot.','Compare ram stroke, speed and required input torque.'],plots:[{quantity:'x',id:'B5'},{quantity:'vx',id:'B5'},{quantity:'driverEffort',id:'J1'}],panel:'force'},

 'machine-excavator':{features:['R-P-R actuator','Closed-loop geometry','Quasi-static force','Gravity','Tip trajectory'],steps:['Select Piston extension in the Objects tree and inspect the start/end cylinder lengths.','Run the boom lift. Plot cylinder effort and compare extension to the boom-tip arc.','Change payload force on the boom; rerun. No hydraulic pressure/flow model or structural strength certification is implied.'],plots:[{quantity:'jointPosition',id:'J3'},{quantity:'driverEffort',id:'J3'},{quantity:'y',id:'B1',local:[250,0]}],panel:'force'},
 'machine-scissor-lift':{features:['Five moving bodies','Closed crossed-link loop','Prismatic base input','Gravity','Height measurement'],steps:['Run the inward base slide and observe the platform rise.','Plot the lift height and required signed base effort; inspect centre-pin resultant.','Change the platform load or start/end slide coordinate; keep the crossed links away from their flat singular configuration.'],plots:[{quantity:'distance',id:'MS1'},{quantity:'driverEffort',id:'J2'},{quantity:'jointTotalF',id:'J4'}],panel:'force'},
 'machine-wipers':{features:['Four-bar parallelogram','Two blade trajectories','Programmed drive','Joint resistance'],steps:['Run the sweep from 35 to 110 degrees. The two blades should share the same orientation.','Overlay the two orientation channels and inspect drive effort with resistance on the driven spindle.','Edit the smooth range or choose Ping-pong playback to view the reverse sweep; playback reversal is not a new dynamic solution.'],plots:[{quantity:'a',id:'B1'},{quantity:'a',id:'B3'},{quantity:'driverEffort',id:'J1'}],panel:'force'},
 'machine-ackermann':{features:['Four-bar steering trapezoid','Offset pin axes','Orientation graphs','Joint effort'],steps:['Run steering from the symmetric initial pose. Compare changes of the two kingpin angles, not their absolute orientation offsets.','Inspect the tie-rod force and effort to overcome the right knuckle resistance.','Try a revised tie-rod length with reassembled geometry. This is planar steering geometry, not a verified vehicle turning-radius or tire model.'],plots:[{quantity:'a',id:'B1'},{quantity:'a',id:'B3'},{quantity:'driverEffort',id:'J1'}],panel:'force'},
 'machine-xy-gantry':{features:['Two independent P drives','Keyframe programs','Programmed toolpath','Gravity','Guide friction'],steps:['Select the two travel joints and inspect their keyframe programs.','Run both axes and display the toolpath trace; select XY trajectory to plot it.','Compare drive efforts while the tool moves upward against gravity and an illustrative tool load.'],plots:[{quantity:'x',id:'B2',local:[20,0]},{quantity:'driverEffort',id:'J1'},{quantity:'driverEffort',id:'J2'}],panel:'force'},
 'machine-bridge-crane':{features:['Mixed prescribed/forward dynamics','Moving pivot','Rigid payload pendulum','Gravity','Sway graph'],steps:['Run the programmed trolley travel. Observe that the load swings freely under gravity.','Compare trolley position, load angle and trolley effort, including the dwell.','Increase pivot damping and compare a frozen load-angle trace. The rigid hanging body represents a simplified suspension, not a flexible cable.'],plots:[{quantity:'jointPosition',id:'J1'},{quantity:'a',id:'B2'},{quantity:'driverEffort',id:'J1'}],panel:'force'},
 'machine-power-saw':{features:['Scotch yoke','Sliding crank shoe','Harmonic force proxy','Drive torque','Guide friction'],steps:['Run a crank revolution and observe the yoke and blade translate.','Plot blade travel and shaft torque under the repeating load.','Vary friction and compare torque curves. The force is an illustrative cutting proxy; no blade/material interaction is modeled.'],plots:[{quantity:'x',id:'B3',local:[165,0]},{quantity:'driverEffort',id:'J1'},{quantity:'resistanceEffort',id:'J4'}],panel:'force'},
 'machine-radial-pump':{features:['Three radial piston guides','Common eccentric','Three harmonic loads','Inverse dynamics','Three stroke traces'],steps:['Run one eccentric revolution and follow the three piston centres.','Compare the three guide coordinates and shaft torque under the phased force proxies.','Change one pressure-force proxy and rerun. Hydraulic fluid, valves and leakage are not simulated.'],plots:[{quantity:'jointPosition',id:'J4'},{quantity:'jointPosition',id:'J7'},{quantity:'jointPosition',id:'J10'},{quantity:'driverEffort',id:'J1'}],panel:'force'},
 'machine-vibratory-feeder':{features:['Mixed forward dynamics','Eccentric rotor','Spring-damper support','Time-programmed rotor','Tray response'],steps:['Inspect eccentric rotor COM offset and tray spring/damper.','Run rotor acceleration and deceleration; tray motion is a force-driven response.','Compare tray travel, rotor effort and spring energy after changing damping. The tray flexure is represented by an ideal guide; particles and transport are not simulated.'],plots:[{quantity:'x',id:'B1'},{quantity:'driverEffort',id:'J2'},{quantity:'springPotential',id:'J1'}],panel:'force'},
 'machine-pneumatic-slide':{features:['Force-driven P joint','Ramped effort','Return spring','Viscous resistance','Compliant end stop'],steps:['Run the forward dynamics with ramped axial effort.','Inspect the travel, applied effort and positive-side stop force as the carriage reaches the end.','Change axial damping or the ramp magnitude and compare curves. The pneumatic actuator is a prescribed force proxy, not a compressible-air model.'],plots:[{quantity:'jointPosition',id:'J1'},{quantity:'appliedJointEffort',id:'J1'},{quantity:'stopEffort',id:'J1'}],panel:'force'},
 'machine-flywheel':{features:['Torque-driven forward dynamics','Rotational inertia','Viscous drag','Angular speed','Energy'],steps:['Inspect the flywheel inertia and applied constant torque.','Run spin-up and plot shaft speed and drag effort.','Verify the asymptotic rate against torque divided by the viscous coefficient, then vary inertia to compare time constants.'],plots:[{quantity:'omega',id:'B1'},{quantity:'resistanceEffort',id:'J1'},{quantity:'angularMomentum',id:'B1'}],panel:'force'},
 'machine-packaging-cam':{features:['Ideal gear reduction','Cycloidal cam constraint','Spring preload','Coupled transmissions','Follower displacement'],steps:['Open Gears and inspect the motor-to-cam ratio, then Cams for the follower lift law.','Run two motor revolutions and watch one cam cycle with rise, dwell, return and low dwell.','Compare drive torque and follower force. The cam is an ideal motion law, not verified contact-profile or packaging-product collision geometry.'],plots:[{quantity:'camLift',id:'GE2'},{quantity:'camForceB',id:'GE2'},{quantity:'gearTorqueA',id:'GE1'}],panel:'cam'},
 'machine-shaper':{features:['Quick-return linkage','Inverse dynamics','Ram friction','Nominal bearing pressure','Point trace'],steps:['Run one crank revolution. Watch the ram travel forwards and return in less time.','Open Force analysis for shaft effort and pin pressure; select the ram joint to inspect guide loads.','Change the cutting-force proxy or guide resistance and rerun.'],plots:[{quantity:'x',id:'B5',local:[112,-12]},{quantity:'driverEffort',id:'J1'},{quantity:'jointBearingPressure',id:'J6'}],panel:'force'},
 'machine-vtwin':{features:['Two piston sliders','Shared crank pin','Harmonic body-local forces','Two traces','Inverse dynamics'],steps:['Run one shaft revolution. Compare both piston strokes and their phase difference.','Inspect the crank bearing load and motor torque. The supplied harmonic piston forces are illustrative pressure proxies, not a combustion model.','Change one force profile; compare the resulting shaft torque.'],plots:[{quantity:'jointPosition',id:'J4'},{quantity:'jointPosition',id:'J7'},{quantity:'driverEffort',id:'J1'}],panel:'force'},
 'machine-beam-pump':{features:['Compound six-bar mechanism','Pin reactions','Gravity','Ram friction','Two traces'],steps:['Run the crank revolution and observe the oscillating beam and pump ram.','Compare the ram position and input torque with the pump thrust applied.','Inspect the pin at the pump end of the beam.'],plots:[{quantity:'y',id:'B5'},{quantity:'driverEffort',id:'J1'},{quantity:'jointTotalF',id:'J5'}],panel:'force'},
 'machine-toggle-press':{features:['Near-toggle motion','Quintic motion law','Inclination measurement','Force analysis','Bearing pressure'],steps:['Run the safe angular range up to 5° before the straight configuration.','Compare press extension, the included angle and input effort against the platen load.','Stop before the dead centre: high mechanical advantage does not certify strength or safe operation.'],plots:[{quantity:'distance',id:'MS2'},{quantity:'angle',id:'MS1'},{quantity:'driverEffort',id:'J1'}],panel:'force'},
 'machine-servo-table':{features:['PD actuator','Force saturation','Ramped external load','Guide friction','Compliant stops','On-canvas tracking graph'],steps:['Run forward dynamics with the bounded servo controller. Observe command versus actual travel on the canvas.','Plot delivered effort and tracking error. The observed trajectory is a solved response, not prescribed motion.','Change the maximum effort or feedback gains and rerun.'],plots:[{quantity:'controllerError',id:'J1'},{quantity:'controllerEffort',id:'J1'},{quantity:'controllerSaturation',id:'J1'}],panel:'force'},
 'machine-forklift':{features:['Prismatic lift','Fixed joints','Quasi-static analysis','Physical profile geometry','Distance measurement'],steps:['Run the lift. The forks and cargo follow the moving carriage through fixed joints.','Open Force analysis. In quasi-static mode the required lift effort balances gravity without inertia.','Compare the nominal lift force to total supported mass times gravity.'],plots:[{quantity:'driverEffort',id:'J1'},{quantity:'distance',id:'MS1'},{quantity:'jointTotalF',id:'J3'}],panel:'force'},
 'machine-gear-conveyor':{features:['Ideal gear reduction','Open belt coupling','Three shafts','Applied rotary effort','On-canvas shaft-speed graph'],steps:['Open Gears and inspect the −0.5 reduction between motor and drive roller.','Open Belts and inspect the +1 coupling between drive and tail rollers; belt and tooth contact are not simulated.','Run the motion and compare all three angular rates and shaft effort.'],plots:[{quantity:'omega',id:'B1'},{quantity:'omega',id:'B2'},{quantity:'omega',id:'B3'},{quantity:'driverEffort',id:'J1'}],panel:'gear'},
 'machine-belt-drive':{features:['Crossed belt','Ideal signed ratio','Rotary resistance','Torque','Pulley trace'],steps:['Open Belts. Inspect the negative speed ratio (crossed routing).','Run one motor revolution. The driven pulley rotates 216° in the opposite direction.','Compare shaft rotations and input torque under the applied output effort.'],plots:[{quantity:'a',id:'B2'},{quantity:'gearTorqueA',id:'GE1'},{quantity:'gearPowerA',id:'GE1'}],panel:'belt'},
 'machine-cam-valve':{features:['Ideal cam lift constraint','Cycloidal rise/dwell/return','Spring preload','Viscous resistance','Follower displacement graph'],steps:['Open Cams. Inspect the base coordinate, 32 mm lift and rise/dwell/return angles.','Run one cam revolution and compare follower displacement with the scheduled lift.','Examine follower force and shaft torque. The drawn cam silhouette is illustrative, not a contact-profile certification.'],plots:[{quantity:'camLift',id:'GE1'},{quantity:'camForceB',id:'GE1'},{quantity:'gearTorqueA',id:'GE1'}],panel:'cam'},
 'machine-pick-place':{features:['Independent keyframe drives','Gravity','Ramped payload force','Tool trajectory','Sampled envelope'],steps:['Run both independent joint motion schedules and watch the gripper path.','Use the trace envelope and reach measurement. The hull bounds these samples; it is not collision-certified workspace reachability.','Plot additional joint effort for shoulder and elbow.'],plots:[{quantity:'distance',id:'MS1'},{quantity:'driverEffort',id:'J1'},{quantity:'driverEffort',id:'J2'}],panel:'force'},
 'machine-cable-crane':{features:['Mixed prescribed/forward dynamics','Tension-only cable','Gravity','Moving payload','Cable force graph'],steps:['Open the cable definition. Its unstretched length is 140 mm; the loaded cable starts at static extension.','Run the boom motion and observe the free payload swing. No rigid pulley constraint is present.','Inspect cable tension and elastic extension, or change cable damping and rerun.'],plots:[{quantity:'connectorTension',id:'C1'},{quantity:'connectorExtension',id:'C1'},{quantity:'connectorPower',id:'C1'}],panel:'cable'},
 'machine-suspension':{features:['Mixed dynamics','Programmed road input','Spring-damper connector','Gravity','Two-curve graph'],steps:['Run the road-bump height input. The chassis remains a passive, dynamically solved mass.','Compare chassis and wheel-centre displacement on the canvas. There is no explicit tyre/road contact model.','Inspect axial spring and damping effort; compare responses after changing damping.'],plots:[{quantity:'y',id:'B2'},{quantity:'connectorEffort',id:'C1'},{quantity:'connectorDampingPower',id:'C1'}],panel:'force'},
 'machine-impact-buffer':{features:['Two guided bodies','Initial velocity','Compliant circle-pair contact','Spring and stop','Normal-force graph'],steps:['Open Contact and inspect the circular collision proxies.','Run forward dynamics. Watch the moving puck close the gap and push the spring-loaded buffer.','Plot normal force, stop effort and spring energy. This is a compliant penalty contact, not a rigid impact.'],plots:[{quantity:'contactNormalForce',id:'CT1'},{quantity:'contactPenetration',id:'CT1'},{quantity:'springPotential',id:'J2'},{quantity:'stopEffort',id:'J2'}],panel:'contact'},
 'machine-roller-brake':{features:['Prescribed rotary motion','Circle-plane contact','Kinetic friction','Nominal pin reaction','Friction-power graph'],steps:['Open Contact. The roller is deliberately preloaded by 1 mm against the compliant plane.','Run the shaft motion. Inspect the normal reaction and frictional power; dissipation must be non-positive.','Compare the input torque with the tangential load. No static friction, wear or thermal model is used.'],plots:[{quantity:'contactNormalForce',id:'CT1'},{quantity:'contactFrictionPower',id:'CT1'},{quantity:'driverEffort',id:'J1'}],panel:'contact'}
};
