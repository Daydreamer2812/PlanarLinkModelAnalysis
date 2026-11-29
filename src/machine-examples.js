"use strict";
/* V20 machine-inspired presets. Coordinates are illustrative mm, angle deg;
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
 return null;
}
// Guided use is kept in the example catalog, not in an assembly JSON model.
const gMachineDemoInfo={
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
