"use strict";
/* Planar robot models, not projections of a solved spatial robot.
   Construct every joint from common world-frame anchors, then convert to
   each body's local frame. All dimensions and loads are illustrative. */
const gRobotSpecs=[
 ['robot-scara','SCARA 2D · positioning + wrist','3R planar chain · X/Y/yaw; no vertical axis','serial','RRR'],
 ['robot-rrp','RRP articulated positioner','Rotary shoulder/elbow and telescoping tool','serial','RRP'],
 ['robot-ppr','PPR Cartesian wrist','Cross slides and tool yaw','serial','PPR'],
 ['robot-rpp','RPP rotary Cartesian stage','Rotary base and two local orthogonal slides','serial','RPP'],
 ['robot-rp','RP polar positioner','Rotary base and radial reach','serial','RP'],
 ['robot-pr','PR rail-mounted rotary positioner','Linear translation and rotary tool','serial','PR'],
 ['robot-4r','4R redundant planar arm','Four independent joints · 2D redundant tool pose','serial','RRRR'],
 ['robot-prrr','PRRR rail-mounted articulated robot','Rail, two arm joints and wrist','serial','PRRR'],
 ['robot-rrpr','RRPR telescoping wrist robot','Two rotary joints, reach axis and wrist','serial','RRPR'],
 ['robot-rprr','RPRR polar arm with elbow','Rotary base, reach, elbow and wrist','serial','RPRR'],
 ['robot-pprr','PPRR gantry with articulated wrist','Two Cartesian slides and two rotary axes','serial','PPRR'],
 ['robot-prrp','PRRP articulated rail with tool slide','Rail, shoulder, elbow and tool extension','serial','PRRP'],
 ['robot-2rpr','2-RPR parallel point robot','Two rotary inputs · passive telescopic legs','point','RP','RP'],
 ['robot-rrr-rpr','RRR–RPR hybrid point robot','Two rotary inputs · one telescopic limb','point','RR','RP'],
 ['robot-rrr-prr','RRR–PRR hybrid point robot','Rotary and prismatic base actuators','point','RR','PR'],
 ['robot-rpr-prr','RPR–PRR hybrid point robot','Rotary/prismatic inputs · crossed limb types','point','RP','PR'],
 ['robot-3prr','3-PRR parallel platform','Three independent base slides · X/Y/yaw','platform','PRR','PRR','PRR'],
 ['robot-3rrp','3-RRP parallel platform','Three rotary inputs · platform sliding joints','platform','RRP','RRP','RRP'],
 ['robot-3prp','3-PRP parallel platform','Three base slides · passive elbows and guides','platform','PRP','PRP','PRP'],
 ['robot-3ppr','3-PPR parallel platform','Three base slides and transverse slides','platform','PPR','PPR','PPR'],
 ['robot-rrr-rrr-rpr','2-RRR + RPR hybrid platform','Two rotary arms and one telescoping limb','platform','RRR','RRR','RPR'],
 ['robot-rrr-prr-rpr','RRR–PRR–RPR hybrid platform','Three different limb architectures','platform','RRR','PRR','RPR'],
 ['robot-prr-prr-rrp','2-PRR + RRP hybrid platform','Two linear drives and one rotary drive','platform','PRR','PRR','RRP'],
 ['robot-rpr-rpr-prr','2-RPR + PRR hybrid platform','Two telescoping limbs and one rail limb','platform','RPR','RPR','PRR'],
 ['robot-delta2d','Delta-type robot · planar 2 DOF','Double parallelogram limb · translation-only platform','parallel','delta'],
 ['robot-orthoglide2d','Orthoglide-type planar stage','Orthogonal slide drives · orientation-preserving limb','parallel','ortho'],
 ['robot-slider-jaws','Wedge-free symmetric jaw linkage','One axial ram · two pinned links and sliding jaws','tool','jaws'],
 ['robot-dual-finger','Two-finger articulated gripper','Two independently articulated fingers · four driven joints','tool','fingers'],
 ['robot-fourbar-finger','Four-bar parallel finger gripper','Independent jaw links retain finger orientation','tool','finger4']
];
const gRobotRows=gRobotSpecs.map(([id,title,summary])=>[id,title,summary]);
function gRobotPreset(key){
 const row=gRobotSpecs.find(r=>r[0]===key);if(!row)return null;
 const [,name,,family,...spec]=row,m={name,bodies:[gb('G','Ground')],joints:[],drive:gMachineDrive('',0,0,151),drives:[],physics:gMachinePhysics(3,{mode:'inverse',gravity:[0,-9.80665]}),probe:'B1'};
 const add=(a,b)=>[a[0]+b[0],a[1]+b[1]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],len=(a,b)=>Math.hypot(...sub(b,a)),ang=(a,b)=>gMachineAngle(...sub(b,a)),P=gMachinePolar;
 const body=id=>m.bodies.find(b=>b.id===id),local=(id,p)=>{const b=body(id),[x,y]=sub(p,[b.x,b.y]),c=Math.cos(b.a*GDEG),s=Math.sin(b.a*GDEG);return [c*x+s*y,-s*x+c*y]};
 const uid=()=> 'B'+m.bodies.length, jid=()=> 'J'+(m.joints.length+1),push=b=>(m.bodies.push(b),b.id);
 const rod=(n,a,b,color='steel')=>push(gMachineRod(uid(),n,...a,ang(a,b),len(a,b),.65,color,6));
 const plate=(n,p,a,shape,color='teal')=>push(gMachineBody(uid(),n,...p,a,.8,0,0,.003,shape,color));
 const block=(n,p,a=0)=>push(gMachineBlock(uid(),n,...p,a,35,26,.55,'bronze'));
 const pin=(A,B,p,n='Revolute')=>{const j=jid();m.joints.push(gMachinePin(j,n,A,B,...local(A,p),...local(B,p)));return j};
 const guide=(A,B,p,q,axis,n='Prismatic')=>{const j=jid(),d=sub(q,p),u=P(1,axis),s=d[0]*u[0]+d[1]*u[1];m.joints.push(gMachineGuide(j,n,A,B,...local(A,p),...local(B,q),axis-body(A).a,body(B).a-body(A).a,[Math.min(0,s-35),Math.max(40,s+35)]));return j};
 const drive=(id,from,to)=>{const d={joint:id,start:from,end:to,motion:{type:'range',law:'smooth'}};if(!m.drive.joint)m.drive={...d,steps:151};else m.drives.push(d)};
 const trace=(id,p)=>{m.probe=id;m.probeLocal=local(id,p);m.traces=[gMachineTrace(1,'Tool trajectory',id,m.probeLocal,true)];m.physics.loads=[{id:'L1',body:id,x:m.probeLocal[0],y:m.probeLocal[1],fx:2,fy:-5,torque:0,frame:'global'}]};
 const O=[0,0], rect=(w,h)=>gMachinePlate(w,h);
 if(family==='serial'){
  const seq=spec[0];let A='G',p=O,a=0;
  for(let i=0;i<seq.length;i++){
   const r=seq[i]==='R',heading=r?a+[42,-62,48,-35][i]:a+(i&&seq[i-1]==='P'?90:0),L=r?[105,85,64,46][i]:[72,62,56,45][i],q=add(p,P(L,heading));
   let B,j,start;
   if(r){B=rod('Rotary axis '+(i+1),p,q,i%2?'teal':'blue');j=pin(A,B,p,'Axis '+(i+1)+' · R');start=heading-body(A).a;drive(j,start,start+[23,-18,25,-20][i]);}
   else{B=plate('Slide axis '+(i+1),q,heading,[[-L*.75,-9],[15,-9],[15,9],[-L*.75,9]],'bronze');j=guide(A,B,p,q,heading,'Axis '+(i+1)+' · P');drive(j,L,L+[32,23,18,15][i]);}
   A=B;p=q;a=heading;
  }trace(A,p);
 }else if(family==='point'||family==='platform'){
  const platform=family==='platform',center=[15,8],targets=platform?[[-48,34],[6,-52],[60,26]].map(p=>add(center,p)):[[105,145],[105,145]],bases=platform?[[-155,110],[-12,-175],[170,100]]:[[0,0],[220,0]];
  const tool=platform?plate('Moving platform',center,0,[[-56,34],[6,-60],[68,26]],'teal'):null;
  let prev=null;
  spec.forEach((seq,i)=>{
   const A=bases[i],T=targets[i],C=platform?[[-112,35],[40,-115],[118,19]][i]:i===0?[55,65]:[165,47],first=seq[0],second=seq[1],last=platform?seq[2]:'R';
   const B=first==='P'?block('Base carriage '+(i+1),C,ang(A,C)):rod('Proximal arm '+(i+1),A,C,'blue');
   let j,start;
   if(first==='P'){j=guide('G',B,A,C,ang(A,C),'Base slide '+(i+1));start=len(A,C);}else{j=pin('G',B,A,'Base pivot '+(i+1));start=ang(A,C);}
   // Adjacent slides require nonparallel axes; distal body angle follows initial
   // segment direction and its relative angle is fixed by a P constraint.
   let D;
   if(second==='P'){D=plate('Telescopic link '+(i+1),T,ang(C,T),[[-len(C,T)*.8,-7],[10,-7],[10,7],[-len(C,T)*.8,7]],'steel');guide(B,D,C,T,ang(C,T),'Distal slide '+(i+1));}
   else{D=rod('Distal link '+(i+1),C,T);pin(B,D,C,'Elbow '+(i+1));}
   if(platform){if(last==='P')guide(D,tool,T,T,ang(C,T),'Platform slide '+(i+1));else pin(D,tool,T,'Platform pin '+(i+1));}
   else if(prev)pin(prev,D,T,'Common tool pin');else prev=D;
   // RPR legs with base P? Inputs are independently prescribed, not IK.
   const span=family==='point'&&spec.includes('RP')?.35:1;
   drive(j,start,start+span*(first==='P'?[7,-6,8][i]:[4,-5,6][i]));
   if(!platform&&i===1)trace(D,T);
  });
  if(platform)trace(tool,center);
 }else if(spec[0]==='delta'||spec[0]==='ortho'){
  const delta=spec[0]==='delta',L=[-100,100],R=[115,95],C=[-55,22],T=[20,-100],d=[28,0];
  // A pair of grounded proximal arms carries a nonrotating elbow plate;
  // a second parallelogram carries a nonrotating tool. The other limb closes
  // the 2-DOF position loop, without adding redundant orientation constraints.
  let E,ja;
  if(delta){const A=rod('Left upper arm',L,C,'blue'),B=rod('Left upper parallel arm',add(L,d),add(C,d),'blue');E=plate('Elbow carrier',C,0,[[-9,-10],[37,-10],[37,10],[-9,10]],'bronze');ja=pin('G',A,L,'Left actuator');pin('G',B,add(L,d));pin(A,E,C);pin(B,E,add(C,d));drive(ja,ang(L,C),ang(L,C)+7);}
  else{E=plate('X carriage',C,0,[[-9,-10],[37,-10],[37,10],[-9,10]],'bronze');const base=[-115,C[1]];ja=guide('G',E,base,C,0,'X drive');drive(ja,60,78);}
  const F=rod('Parallel forearm A',C,T,'steel'),H=rod('Parallel forearm B',add(C,d),add(T,d),'steel'),tool=plate('Translation platform',T,0,[[-13,-13],[45,-13],[45,13],[-13,13]],'teal');pin(E,F,C);pin(E,H,add(C,d));pin(F,tool,T);pin(H,tool,add(T,d));
  const U=[80,12],Q=add(T,[28,0]);let B,j;
  if(delta){B=rod('Right upper arm',R,U,'blue');j=pin('G',B,R,'Right actuator');drive(j,ang(R,U),ang(R,U)-6);}
  else{B=block('Y carriage',U,90);const base=[U[0],-70];j=guide('G',B,base,U,90,'Y drive');drive(j,82,98);}
  const V=rod('Right forearm',U,Q);pin(B,V,U);pin(V,tool,Q);trace(tool,T);
 }else if(spec[0]==='jaws'){
  const T=[0,-55],ram=block('Center ram',T,90),j=guide('G',ram,[0,-155],T,90,'Ram actuator');drive(j,100,122);
  for(const s of [-1,1]){const Q=[s*70,40],jaw=plate(s<0?'Left jaw':'Right jaw',Q,0,rect(34,72),'teal'),B=rod('Jaw connecting link',T,Q);pin(ram,B,T);pin(B,jaw,Q);guide('G',jaw,[0,40],Q,0,'Jaw guide');if(s===1)trace(jaw,Q);}
 }else if(spec[0]==='fingers'){
  for(const s of [-1,1]){const A=[s*80,0],a=s<0?60:120,Q=add(A,P(85,a)),T=add(Q,P(65,s<0?110:70)),B=rod('Finger proximal',A,Q,'blue'),D=rod('Finger distal',Q,T,'teal'),j=pin('G',B,A,'Finger base'),k=pin(B,D,Q,'Finger elbow');drive(j,a,a+s*12);drive(k,ang(Q,T)-a,ang(Q,T)-a+s*10);if(s===1)trace(D,T);}
 }else if(spec[0]==='finger4'){
  const a=55,d=[42,0],L=90;
  for(const s of [-1,1]){const A=[s*95,0],Q=add(A,P(L,s<0?a:180-a)),B=rod('Finger rocker A',A,Q,'blue'),C=rod('Finger rocker B',add(A,d),add(Q,d),'steel'),D=plate('Parallel finger',Q,0,[[-8,-9],[50,-9],[50,12],[18,12],[18,50],[-8,50]],'teal');const j=pin('G',B,A,'Finger actuator');pin('G',C,add(A,d));pin(B,D,Q);pin(C,D,add(Q,d));drive(j,s<0?a:180-a,s<0?a+12:180-a-12);if(s===1)trace(D,add(Q,[10,44]));}
 }
 return m;
}
function gRobotGuide(key){
 const m=gRobotPreset(key);if(!m)return null;const row=gRobotSpecs.find(r=>r[0]===key);
 return {features:[row[2],'Planar coordinate model','Independent prescribed drivers','Illustrative tool load'],steps:['Inspect all R/P joints and independent driver coordinates. These are 2D models, not spatial robots.','Set stop time and output samples, then run the default range. Check closure and physical DOF.','Plot the output X/Y and driver effort. Edit one motion range at a time; the sampled tool trace is not a certified reachable workspace.'],plots:[{quantity:'x',id:m.probe,local:m.probeLocal},{quantity:'y',id:m.probe,local:m.probeLocal},{quantity:'driverEffort',id:m.drive.joint}],panel:'force'};
}
