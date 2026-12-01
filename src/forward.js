"use strict";
/* Force-driven planar rigid bodies, optionally with independent prescribed motions.
   qx/qy are in GL mm, angle is rad. Dynamics in SI using generalized work.
   For joint targets u(t) expressed in scaled residual coordinates, solve
       M qdd = Q - h + J^T lambda, J qdd = udd - Jdot qdot.
   Initial velocities use body COM global components (m/s, rad/s),
   mass-metric projected to satisfy J qdot = ud; default is rest.
   Explicit adaptive RK4 (step doubling), then position and velocity projection.
   Dry resistance is a *regularized kinetic* law, not stiction or contact:
       E = -C tanh(v/eps) - B v, eps = 0.001 m/s (P) or rad/s (R).
   Joint-coordinate springs, axial spring-dampers, and compliant unilateral
   end stops. Optional compliant circle-plane contact. No rigid impacts, arbitrary collision, elastic bodies, stick-slip. */
const gForwardResistanceEpsilon=1e-3;
const gFdActiveJoints=m=>typeof gActiveJoints==='function'?gActiveJoints(m):m.joints.filter(j=>!j.suppressed);
const gFdActiveBodies=m=>typeof gActiveBodies==='function'?gActiveBodies(m):m.bodies.filter(b=>!b.suppressed||b.id==='G');
const gFdAdd=(a,b,s=1)=>a.map((x,i)=>x+s*b[i]);
const gFdFinite=a=>a.every(Number.isFinite);
// Each body block uses its COM translation and rotation. This is the analytic
// inverse of the mass matrix for the chosen body-origin coordinates.
function gFdMassInverse(l,q){
 const Ls=GL/1000,blocks=l.moving.map((b,i)=>{
  if(!(b.mass>0&&b.inertia>0))throw Error('Forward dynamics needs positive mass and centroidal inertia for '+b.name+'.');
  return {m:b.mass,I:b.inertia,r:gpRot(q[3*i+2],[b.comX/1000,b.comY/1000])};
 });
 return v=>{
  const a=Array(v.length);
  blocks.forEach(({m,I,r},k)=>{
   const i=3*k,F=[v[i]/Ls,v[i+1]/Ls],alpha=(v[i+2]-gpCross(r,F))/I;
   a[i]=(F[0]/m+alpha*r[1])/Ls;
   a[i+1]=(F[1]/m-alpha*r[0])/Ls;
   a[i+2]=alpha;
  });
  return a;
 };
}
// Driver values are in UI units (degrees/mm), while derivative right-hand
// sides are in the exact normalized units used by gConstraints (rad, mm/GL).
function gFdMotion(m,drivers,time){
 const t=Math.max(0,Math.min(1,time/m.physics.duration)),law=m.physics.law,
  progress=drivers.length&&!gProgrammedMotion(m)?gMotionProgress(t,law):t,
  {inputs,rates}=gMotionTargets(m,t,drivers),
  targets=new Map(drivers.map(d=>[d.joint+' drive',{v:rates[d.joint].velocity*d.scale,a:rates[d.joint].acceleration*d.scale}]));
 return {inputs,progress,targets};
}
function gFdConstraints(m,l,q,setup,time){
 const motion=gFdMotion(m,setup.drivers,time),c=gConstraints(m,l,q,motion.inputs),info=gRankInfo(c.J,q.length),expected=setup.rank;
 if(info.rank!==expected||info.rank&&info.ratio<1e-6)throw Error('Constraint rank changed or Jacobian is near singular; reduce the time interval or avoid a singular configuration.');
 // The drive rows must remain independent of the passive joint rows.
 if(setup.drivers.length&&gRankInfo(c.J.filter((_,i)=>!motion.targets.has(c.meta[i])),q.length).rank!==setup.baseRank)throw Error('Passive constraint rank changed.');
 // No rank-revealing QR needed for independent rows.
 const f=info.rank===c.J.length?null:gPhysicsFactor(c.J,q.length);
 if(f&&f.rank!==expected)throw Error('Constraint factorization lost rank.');
 const indices=f?.pivots||c.J.map((_,i)=>i),b1=c.meta.map(tag=>motion.targets.get(tag)?.v??0),b2=c.meta.map(tag=>motion.targets.get(tag)?.a??0);
 return {c,info,f,indices,J:indices.map(i=>c.J[i]),b1,b2,motion};
}
// Solve J M^-1 J^T x = rhs; diagonal equilibration limits scale disparities.
// J here is independent. Every original constraint is verified separately.
function gFdSchur(J,minv,rhs){
 if(!J.length)throw Error('Internal constraint solve requires independent rows.');
 const cols=J.map(r=>minv(r)),S=J.map(r=>cols.map(v=>gpDot(r,v)));
 const d=S.map((r,i)=>Math.sqrt(r[i]));
 if(!d.every(x=>Number.isFinite(x)&&x>0))throw Error('Invalid constraint mass matrix.');
 const z=gLinear(S.map((r,i)=>r.map((x,j)=>x/(d[i]*d[j]))),rhs.map((x,i)=>x/d[i]));
 if(!z||!gFdFinite(z))throw Error('Singular constraint mass matrix.');
 const x=z.map((v,i)=>v/d[i]);
 if(gpAbs(S.map((r,i)=>gpDot(r,x)-rhs[i]))>1e-7*Math.max(1,gpAbs(rhs)))throw Error('Constraint mass solve did not converge.');
 const generalized=Array(J[0].length).fill(0);
 J.forEach((r,i)=>r.forEach((v,k)=>generalized[k]+=v*x[i]));
 return {x,generalized};
}
function gFdForces(m,l,q,qd,record=false,time=0){
 const p=m.physics,Ls=GL/1000,Q=Array(q.length).fill(0),h=Q.slice(),joints=gFdActiveJoints(m),jointStats={};
 let powerGravity=0,powerResistance=0,springPotential=0,powerSpring=0,stopPotential=0,powerStop=0;const loadStats={},stopRows=[];
 function wrench(id,r,fx,fy,tau=0){
  const i=l.map.get(id);if(i===undefined)return;
  Q[i]+=Ls*fx;Q[i+1]+=Ls*fy;Q[i+2]+=gpCross(r,[fx,fy])+tau;
 }
 for(const b of l.moving){
  const i=l.map.get(b.id),r=gpRot(q[i+2],[b.comX/1000,b.comY/1000]),F=p.gravity.map(v=>b.mass*v),w=qd[i+2];
  wrench(b.id,r,F[0],F[1]);
  h[i]=-Ls*b.mass*w*w*r[0];h[i+1]=-Ls*b.mass*w*w*r[1]; // angular bias about origin is zero
  powerGravity+=gpDot(F,[Ls*qd[i]-w*r[1],Ls*qd[i+1]+w*r[0]]);
 }
 for(const load of p.loads){
  const i=l.map.get(load.body);if(load.suppressed||i===undefined)continue;
  const theta=q[i+2],r=gpRot(theta,[load.x/1000,load.y/1000]),scale=gLoadMultiplier(load.profile,time,p.duration),base=[load.fx*scale,load.fy*scale],F=load.frame==='local'?gpRot(theta,base):base,tau=load.torque*scale;
  wrench(load.body,r,F[0],F[1],tau);if(record)loadStats[load.id]={forceX:F[0],forceY:F[1],torque:tau,scale};
 }
 const known=new Map(p.efforts.filter(e=>!e.suppressed).map(e=>[e.joint,e])),res=new Map((p.resistances||[]).filter(e=>!e.suppressed).map(e=>[e.joint,e]));
 const springs=new Map((p.springs||[]).filter(e=>!e.suppressed).map(e=>[e.joint,e])),stops=new Map((p.stops||[]).filter(e=>!e.suppressed).map(e=>[e.joint,e]));
 const rp=joints.filter(j=>(j.type==='R'||j.type==='P')&&(record||known.has(j.id)||res.has(j.id)||springs.has(j.id)||stops.has(j.id)));
 if(rp.length){
  const con=gConstraints(m,l,q,Object.fromEntries(rp.map(j=>[j.id,0])));
  for(const j of rp){
   const i=con.meta.indexOf(j.id+' drive');if(i<0)continue;
   const row=con.J[i],factor=j.type==='R'?1:Ls,speed=gpDot(row,qd)*factor,r=res.get(j.id),ctrl=gJointEffortStats(known.get(j.id),j,con.r[i],speed,time,p.duration),userEffort=ctrl.userEffort;
   const resistanceEffort=r?-r.coulomb*Math.tanh(speed/gForwardResistanceEpsilon)-r.viscous*speed:0,resistancePower=resistanceEffort*speed;
   const sp=gJointSpringStats(springs.get(j.id),j,con.r[i],speed),def=stops.get(j.id),st=gJointStopStats(def,j,con.r[i],speed),effort=userEffort+resistanceEffort+sp.springEffort+st.stopEffort;
   if(st.stopPenetration>0)stopRows.push({gradient:row.map(x=>x*factor),stiffness:def.stiffness,damping:def.damping});
   // Bound local feedback bandwidth with the same conservative explicit
   // integration cap used for compliant elements. Clamp is Lipschitz; its
   // slope cannot exceed Kp/Kd, even when a step crosses saturation.
   const controller=known.get(j.id)?.controller;
   if(controller)stopRows.push({gradient:row.map(x=>x*factor),stiffness:controller.kp,damping:controller.kd});
   row.forEach((v,k)=>Q[k]+=v*effort*factor);
   if(record)jointStats[j.id]={speed,resistanceEffort,resistancePower,...sp,...st,...ctrl};
   powerResistance+=resistancePower+st.stopDampingPower;springPotential+=sp.springPotential;powerSpring+=sp.springPower;stopPotential+=st.stopPotential;powerStop+=st.stopElasticPower;
  }
 }
 const cx=gPhysicsConnectors(m,l,q,qd,wrench,record);springPotential+=cx.potential;powerSpring+=cx.powerSpring;powerResistance+=cx.powerResistance;stopRows.push(...cx.rows);
 const ct=typeof gContactEvaluate==='function'?gContactEvaluate(m,l,q,qd,wrench,record):{result:{},potential:0,powerElastic:0,powerResistance:0,rows:[]};stopRows.push(...ct.rows);powerResistance+=ct.powerResistance;
 return {Q,h,jointStats,loadStats,connector:cx.result,contact:ct.result,contactMaxStep:ct.maxStep??Infinity,contactPotential:ct.potential,powerContact:ct.powerElastic,powerGravity,powerResistance,springPotential,powerSpring,stopPotential,powerStop,stopRows};
}
/* Cam resolution guard. A short lift/return can begin and end between
   RK sample nodes, defeating purely local error/projection checks. Bound
   the predicted relative cam-angle change at every stage by one eighth of
   the narrowest transition, including angular acceleration. */
function gFdCamStep(m,l,qd,acc){
 const cams=gActiveGears(m).filter(g=>gTransmissionKind(g)==='cam');
 if(!cams.length)return Infinity;
 const joints=new Map(m.joints.map(j=>[j.id,j])),angular=(v,id)=>l.map.has(id)?v[l.map.get(id)+2]:0;
 let step=Infinity;
 for(const g of cams){
  const j=joints.get(g.jointA),w=Math.abs(angular(qd,j.B)-angular(qd,j.A)),a=Math.abs(angular(acc,j.B)-angular(acc,j.A)),
   arc=Math.min(g.rise,g.return)*GDEG/8;
  step=Math.min(step,a>0?2*arc/(w+Math.sqrt(w*w+2*a*arc)):w>0?arc/w:Infinity);
 }
 return step;
}
function gFdAcceleration(m,l,q,qd,setup,time,record=false){
 if(!gFdFinite(q)||!gFdFinite(qd))throw Error('Nonfinite state.');
 const con=gFdConstraints(m,l,q,setup,time),{c,J,indices,b2}=con,minv=gFdMassInverse(l,q),forces=gFdForces(m,l,q,qd,record,time),a0=minv(gFdAdd(forces.Q,forces.h,-1)),bias=gPhysicsBias(m,l,q,qd,c.meta);
 let acc=a0,lambda=[],constraint=Array(q.length).fill(0);
 if(J.length){
  const rhs=indices.map(i=>b2[i]-bias[i]-gpDot(c.J[i],a0)),v=gFdSchur(J,minv,rhs);
  lambda=v.x;constraint=v.generalized;acc=gFdAdd(a0,minv(constraint));
 }
 const error=gpAbs(c.J.map((r,i)=>gpDot(r,acc)+bias[i]-b2[i]));
 if(!gFdFinite(acc)||error>1e-7*Math.max(1,gpAbs(bias),gpAbs(b2),gpAbs(c.J.map(r=>gpDot(r,acc)))))throw Error('Inconsistent acceleration constraints.');
 let contactStep=forces.contactMaxStep??Infinity;
 for(const stop of forces.stopRows){
  const mobility=gpDot(stop.gradient,minv(stop.gradient)),rate=Math.sqrt(stop.stiffness*mobility)+stop.damping*mobility;
  if(!Number.isFinite(rate)||rate<0)throw Error('Invalid compliant-stop effective inertia.');
  if(rate>0)contactStep=Math.min(contactStep,.2/rate);
 }
 return {acc,lambda,constraint,con,forces,contactStep,camStep:gFdCamStep(m,l,qd,acc),accelerationResidual:error};
}
function gFdVelocityProject(l,q,v,con){
 const {J,c,indices,b1}=con;
 // Mass-metric projection: smallest kinetic-energy change satisfying Jv = ud.
 // With v=0 initially this is the minimum-kinetic-energy compatible velocity.
 if(J.length){const minv=gFdMassInverse(l,q),cor=gFdSchur(J,minv,indices.map(i=>b1[i]-gpDot(c.J[i],v)));v=gFdAdd(v,minv(cor.generalized))}
 const err=gpAbs(c.J.map((r,i)=>gpDot(r,v)-b1[i]));
 if(!gFdFinite(v)||err>1e-8*Math.max(1,gpAbs(v),gpAbs(b1)))throw Error('Velocity projection did not converge.');
 return v;
}
function gFdProject(m,l,q,v,setup,time){
 // End-of-step projection onto the current time-dependent manifold. The
 // geometric solver only corrects small local errors, preserving the branch.
 const inputs=gFdMotion(m,setup.drivers,time).inputs,before=gConstraints(m,l,q,inputs),
  closed=gpAbs(before.r)<=1e-10?{q,ok:true}:gSolve(m,l,q,inputs);
 if(closed.travelViolation)throw Error(closed.travelViolation.message);
 if(!closed.ok||gpAbs(gFdAdd(closed.q,q,-1))>0.02)throw Error('Position projection failed or left the local assembly branch.');
 q=closed.q;const travel=gTravelViolation(m,l,q);if(travel)throw Error(travel.message);v=gFdVelocityProject(l,q,v,gFdConstraints(m,l,q,setup,time));
 return {q,v};
}
// Multipliers on redundant rows are not uniquely identifiable. Keep only
// independent multipliers unaffected by the null space of J^T.
function gFdUniqueMultipliers(con,lambda){
 const {c,indices,f}=con,values=Array(c.J.length).fill(null);
 indices.forEach((r,i)=>values[r]=lambda[i]);
 if(indices.length===c.J.length)return values;
 const selected=new Set(indices),{basis,T}=f,rank=indices.length;
 for(let r=0;r<c.J.length;r++)if(!selected.has(r)){
  const coeff=Array(rank).fill(0),y=basis.map(v=>gpDot(v,c.J[r]));
  for(let i=rank-1;i>=0;i--){let v=y[i];for(let j=i+1;j<rank;j++)v-=T[j][i]*coeff[j];coeff[i]=v/T[i][i]}
  const tol=1e-8*Math.max(1,gpAbs(coeff));
  coeff.forEach((v,i)=>{if(Math.abs(v)>tol)values[indices[i]]=null});
 }
 return values;
}
function gFdOutput(m,l,q,v,time,setup){
 const data=gFdAcceleration(m,l,q,v,setup,time,true),{acc,con,forces,constraint}=data,{c,info,b1,motion}=con,Ls=GL/1000,body={},joint={},driver={},mult=gFdUniqueMultipliers(con,data.lambda);
 let kinetic=0,potential=0,powerInertia=0,forceResidual=0,torqueResidual=0,forceScale=1,torqueScale=1;
 for(const b of gFdActiveBodies(m)){
  const k=gPhysicsBodyKinematics(b,l,q,v,acc);body[b.id]=k;
  const i=l.map.get(b.id);if(i===undefined)continue;
  const r=[k.comX-k.x,k.comY-k.y],F=[b.mass*k.comAx,b.mass*k.comAy],tau=b.inertia*k.alpha+gpCross(r,F),Q=forces.Q;
  kinetic+=.5*b.mass*(k.comVx**2+k.comVy**2)+.5*b.inertia*k.omega**2;
  potential-=b.mass*gpDot(m.physics.gravity,[k.comX,k.comY]);
  powerInertia+=gpDot(F,[k.comVx,k.comVy])+b.inertia*k.alpha*k.omega;
  k.forceX=Q[i]/Ls;k.forceY=Q[i+1]/Ls;k.torque=Q[i+2];
  k.inertiaFx=F[0];k.inertiaFy=F[1];k.inertiaTorque=tau;
  forceResidual=Math.max(forceResidual,Math.abs(F[0]-(Q[i]+constraint[i])/Ls),Math.abs(F[1]-(Q[i+1]+constraint[i+1])/Ls));
  torqueResidual=Math.max(torqueResidual,Math.abs(tau-Q[i+2]-constraint[i+2]));
  forceScale=Math.max(forceScale,...F.map(Math.abs),Math.abs(Q[i]/Ls),Math.abs(Q[i+1]/Ls),Math.abs(constraint[i]/Ls),Math.abs(constraint[i+1]/Ls));
  torqueScale=Math.max(torqueScale,Math.abs(tau),Math.abs(Q[i+2]),Math.abs(constraint[i+2]));
 }
 const val=(id,key)=>{const k=c.meta.indexOf(id+' '+key);return k<0?null:mult[k]};
 for(const j of gFdActiveJoints(m)){
  const k={fx:null,fy:null,normal:null,torque:j.type==='R'?0:val(j.id,'rotation'),effort:null,unique:false,userEffort:0,...forces.jointStats[j.id]};
  if(j.type==='P'){
   const n=val(j.id,'normal'),theta=gPose(l,q,j.A)[2]+j.axis*GDEG;
   if(n!==null){k.normal=n/Ls;k.fx=-k.normal*Math.sin(theta);k.fy=k.normal*Math.cos(theta)}
  }else{
   const x=val(j.id,'x'),y=val(j.id,'y');k.fx=x===null?null:x/Ls;k.fy=y===null?null:y/Ls;
  }
  const servo=val(j.id,'drive');
  k.effort=servo===null?null:servo/(j.type==='R'?1:Ls);
  k.unique=k.fx!==null&&k.fy!==null&&k.torque!==null;joint[j.id]=k;
  if(motion.targets.has(j.id+' drive')){
   driver[j.id]={effort:k.effort,unit:j.type==='R'?'N·m':'N',power:k.effort===null?null:k.effort*k.speed,speed:k.speed,unique:servo!==null,userEffort:k.userEffort,totalEffort:k.effort===null?null:k.effort+k.userEffort};
  }
 }
 potential+=forces.springPotential+forces.stopPotential+forces.contactPotential;
 const powerExternal=gpDot(forces.Q,v),workAllConstraints=gpDot(constraint,v),closureError=gpAbs(c.r),velocityResidual=gpAbs(c.J.map((r,i)=>gpDot(r,v)-b1[i])),redundantRows=c.J.length-setup.rank;
 // Drives are independent of base rows, hence their servo effort is unique
 // even for redundant passive constraints. Never report nonunique individual
 // multipliers; aggregate servo power follows from the prescribed rates.
 const powerDriver=con.indices.reduce((p,i,k)=>p+data.lambda[k]*b1[i],0),
  powerConstraint=workAllConstraints-powerDriver,powerBalance=powerExternal+powerDriver-powerInertia;
 const known=Object.values(driver).filter(v=>v.power!==null),servoPowerScale=Math.max(1,Math.abs(powerDriver),known.reduce((p,d)=>p+Math.abs(d.power),0));
 if(known.length===Object.keys(driver).length&&Math.abs(known.reduce((p,d)=>p+d.power,0)-powerDriver)>1e-7*servoPowerScale)throw Error('Inconsistent servo power.');
 if(![kinetic,potential,powerInertia,powerExternal,powerDriver,powerConstraint,powerBalance,closureError,forceResidual,torqueResidual,velocityResidual].every(Number.isFinite)||forceResidual>1e-7*forceScale||torqueResidual>1e-7*torqueScale)throw Error('Nonfinite or inconsistent force equilibrium.');
 if(closureError>1e-8||velocityResidual>1e-8*Math.max(1,gpAbs(v),gpAbs(b1)))throw Error('Inconsistent output pose or velocity constraints.');
 const powerScale=Math.max(servoPowerScale,Math.abs(workAllConstraints),Math.abs(powerExternal),Math.abs(powerInertia));
 if(Math.abs(powerConstraint)>1e-7*powerScale)throw Error('Nonzero passive constraint power.');
 if(Math.abs(powerBalance)>1e-7*powerScale)throw Error('Inconsistent instantaneous power balance.');
 const gear=gGearOutputs(m,c,id=>forces.jointStats[id]?.speed??null,val,l,q);
 gPopulateJointWrenches(m,l,q,joint,driver,gear);
 const physics={ok:true,time,progress:motion.progress,reason:redundantRows?'Redundant reactions reported only when identifiable.':'',body,joint,driver,load:forces.loadStats,connector:forces.connector,contact:forces.contact,contactPotential:forces.contactPotential,powerContact:forces.powerContact,gear,kinetic,potential,springPotential:forces.springPotential,powerSpring:forces.powerSpring,stopPotential:forces.stopPotential,powerStop:forces.powerStop,powerExternal,powerDriver,powerBalance,powerConstraint,powerInertia,powerGravity:forces.powerGravity,powerResistance:forces.powerResistance,closureError,residual:Math.max(forceResidual*Ls,torqueResidual),forceResidual,torqueResidual,velocityResidual,accelerationResidual:data.accelerationResidual,redundantRows,mode:'forward'};
 const frame={ok:true,q:q.slice(),qd:v.slice(),qdd:acc.slice(),time,drive:time,inputs:motion.inputs,res:closureError,rank:setup.baseRank,aug:setup.rank,pivot:info.ratio,dof:q.length-setup.baseRank,free:q.length-setup.rank,iterations:0};
 return {frame,physics};
}
/* Output samples are evenly spaced in physical time, independent of integration
   substeps. Step doubling controls local truncation error; large state changes
   are rejected to preserve the local configuration branch. */
function gForwardSweep(input){return gConsumeSteps(gForwardSweepSteps(input))}
function* gForwardSweepSteps(input){
 let l=null,frames=[],physical=[],reason='',evaluations=0,mode='forward',driverCount=0,initialVelocity='rest',initialVelocityProjection=null;
 const finish=(complete=false)=>{
  const msg=(reason?reason+' ':'')+frames.length+'/'+(input?.drive?.steps||0)+' valid dynamic frames.';
  const redundant=physical.some(f=>f.redundantRows>0);
  return {l,frames,complete,message:msg,mode,kind:mode,physics:{frames:physical,complete,message:msg+(redundant?' Redundant reactions reported only when identifiable.':'')+(initialVelocity==='projected'?' Initial COM velocities projected onto constraints; see initialVelocityProjection.':initialVelocity==='prescribed-compatible'?' Initial prescribed-compatible minimum kinetic-energy velocity.':' Initial rest.')+' Regularized kinetic resistance.',mode,requestedMode:input?.physics?.mode||'auto',evaluations,method:'Adaptive RK4 step-doubling with pose/velocity projection',initialVelocity,initialVelocityProjection,driverCount,resistanceEpsilon:gForwardResistanceEpsilon}};
 };
 try{
  gCheck(input);gPhysicsCheck(input);
  const m=gPhysicsNormalize(JSON.parse(JSON.stringify(input)));gPhysicsCheck(m);
  l=gLayout(m);
  if(!l.moving.length)throw Error('Add at least one active moving body.');
  // Reject invalid mass properties before integration; the initial constraints
  // are assembled first and are not confused with a load-induced displacement.
  gFdMassInverse(l,l.q0);
  const joints=new Map(gFdActiveJoints(m).map(j=>[j.id,j])),drivers=gDriveList(m).map(d=>({...d,scale:joints.get(d.joint).type==='R'?GDEG:1/GL}));
  driverCount=drivers.length;
  const solved=gSolve(m,l,l.q0,null);
  if(solved.travelViolation)throw Error(solved.travelViolation.message);if(!solved.ok)throw Error('Initial mechanism cannot be assembled.');
  const initial=driverCount?gSolve(m,l,solved.q,gFdMotion(m,drivers,0).inputs):solved;
  if(initial.travelViolation)throw Error(initial.travelViolation.message);if(!initial.ok)throw Error('Prescribed start targets cannot be assembled.');
  if(driverCount&&initial.dof===driverCount&&initial.free===0)throw Error('Motion is fully prescribed. Use inverse dynamics; forward dynamics needs no active motion drivers or at least one remaining free DOF.');
  if(driverCount&&(driverCount>initial.dof||initial.aug!==initial.rank+driverCount))throw Error('Inconsistent or redundant prescribed motion drivers. Each driver must remove one independent DOF.');
  const setup={drivers,baseRank:initial.rank,rank:initial.aug};
  let q=initial.q,time=0;
  const raw=l.moving.flatMap((b,k)=>{
   const r=gpRot(q[k*3+2],[b.comX/1000,b.comY/1000]),w=b.omega0??0,Ls=GL/1000;
   // body origin velocity = COM velocity minus omega × r.
   return [((b.vx0??0)+w*r[1])/Ls,((b.vy0??0)-w*r[0])/Ls,w];
  });
  let v=gFdVelocityProject(l,q,raw,gFdConstraints(m,l,q,setup,0));
  initialVelocity=raw.some(x=>x!==0)?'projected':driverCount?'prescribed-compatible':'rest';
  initialVelocityProjection={maxCOMAdjustment:0,maxOmegaAdjustment:0,body:{}};
  for(const b of l.moving){
   const state=gPhysicsBodyKinematics(b,l,q,v,null),dx=state.comVx-(b.vx0??0),dy=state.comVy-(b.vy0??0),dw=state.omega-(b.omega0??0);
   initialVelocityProjection.maxCOMAdjustment=Math.max(initialVelocityProjection.maxCOMAdjustment,Math.hypot(dx,dy));
   initialVelocityProjection.maxOmegaAdjustment=Math.max(initialVelocityProjection.maxOmegaAdjustment,Math.abs(dw));
   initialVelocityProjection.body[b.id]={requested:[b.vx0??0,b.vy0??0,b.omega0??0],actual:[state.comVx,state.comVy,state.omega]};
  }
  const T=m.physics.duration,steps=m.drive.steps,outputDt=T/(steps-1);
  function record(t){const out=gFdOutput(m,l,q,v,t,setup);frames.push(out.frame);physical.push(out.physics)}
  record(0);yield {stage:'integration',done:1,total:steps};
  const activeLoads=[...m.physics.loads.filter(x=>!gIsSuppressed(m,'load:'+x.id)),...m.physics.efforts.filter(x=>!gIsSuppressed(m,'effort:'+x.joint))],
   frequency=Math.max(0,...activeLoads.filter(x=>x.profile?.type==='harmonic'&&(x.profile.amplitude??1)!==0).map(x=>x.profile.frequency??1),...activeLoads.filter(x=>x.controller&&(x.controller.amplitude??0)!==0).map(x=>x.controller.frequency??0)),
   activeStops=m.physics.stops.some(x=>!gIsSuppressed(m,'stop:'+x.joint))||(typeof gContactHasActive==='function'&&gContactHasActive(m))||(m.physics.connectors||[]).some(x=>x.type==='cable'&&!gIsSuppressed(m,'connector:'+x.id)),
   limit=60000,minDt=Math.max(1e-11,1e-10*T),maxDt=Math.min(.1,Math.max(minDt,T/20),frequency>0?1/(32*frequency):Infinity),tol=activeStops||activeLoads.some(x=>x.controller)?1e-9:1e-8,rtol=activeStops||activeLoads.some(x=>x.controller)?5e-8:5e-7;
  if(maxDt<minDt)throw Error('Harmonic load frequency exceeds time-integration resolution.');
  let dt=Math.min(outputDt,maxDt),previousError='';
  function deriv(x,y,t,h){const travel=gTravelViolation(m,l,x);if(travel)throw Error(travel.message);if(++evaluations>limit)throw Error('Integration work limit reached. Shorten the duration or reduce stiffness.');const out=gFdAcceleration(m,l,x,y,setup,t);
   // Unprojected mobility bounds the constrained one. Resolve each explicit
   // contact stage at a conservative fraction of its local elastic/damping
   // time scale; rejected attempts halve dt and fail honestly at minDt/cap.
   if(h>out.contactStep)throw Error('Compliant stop or controller requires a smaller time step; reduce stiffness/damping/gains or shorten the run.');
   if(h>out.camStep)throw Error('Cam rise/return requires a smaller time step. Widen the transitions or shorten the run.');
   return out.acc;
  }
  function rk4(x,y,t,h){
   const a=deriv(x,y,t,h),y2=gFdAdd(y,a,h/2),x2=gFdAdd(x,y,h/2),b=deriv(x2,y2,t+h/2,h),y3=gFdAdd(y,b,h/2),x3=gFdAdd(x,y2,h/2),c=deriv(x3,y3,t+h/2,h),y4=gFdAdd(y,c,h),x4=gFdAdd(x,y3,h),d=deriv(x4,y4,t+h,h);
   return {q:x.map((z,i)=>z+h/6*(y[i]+2*y2[i]+2*y3[i]+y4[i])),v:y.map((z,i)=>z+h/6*(a[i]+2*b[i]+2*c[i]+d[i]))};
  }
  for(let i=1;i<steps;i++){
   const target=i===steps-1?T:i*outputDt;
   while(time<target-1e-13*Math.max(1,T)){
    // Yield between adaptive steps as well, so local-file fallback can cancel stiff solves.
    yield {stage:'integration',done:frames.length,total:steps};
    const h=Math.min(dt,target-time,gMotionStepLimit(m,time));
    if(h<=0||time+h===time||evaluations>limit)throw Error(previousError||'Time integration stopped before end of interval.');
    try{
     const full=rk4(q,v,time,h),half=rk4(q,v,time,h/2),fine=rk4(half.q,half.v,time+h/2,h/2);
     let err=0;
     for(let k=0;k<q.length;k++){
      err=Math.max(err,Math.abs(fine.q[k]-full.q[k])/(15*(tol+rtol*Math.max(Math.abs(q[k]),Math.abs(fine.q[k])))),Math.abs(fine.v[k]-full.v[k])/(15*(tol+rtol*Math.max(Math.abs(v[k]),Math.abs(fine.v[k])))));
     }
     // Local continuation restriction, in scaled pose coordinates.
     if(gpAbs(gFdAdd(fine.q,q,-1))>.16)err=Math.max(err,2);
     if(!Number.isFinite(err)||err>1){dt=h*Math.max(.15,Math.min(.8,Number.isFinite(err)?.85*err**(-.2):.2));previousError='Adaptive integration could not resolve the motion.';if(dt<minDt)throw Error(previousError);continue}
     const projected=gFdProject(m,l,fine.q,fine.v,setup,time+h);
     if(gpAbs(gFdAdd(projected.q,fine.q,-1))>1e-5||gpAbs(gFdAdd(projected.v,fine.v,-1))>1e-5*Math.max(1,gpAbs(fine.v)))throw Error('Constraint correction exceeded integration tolerance.');
     // Rank at RK stages alone is insufficient: a singularity can occur
     // between stages. Check a common local rank chart across the accepted
     // half-step and endpoint, including passive and mixed-driver constraints.
     const mid=gFdProject(m,l,half.q,half.v,setup,time+h/2);
     const samples=[[time,q],[time+h/2,mid.q],[time+h,projected.q]].map(([t,x])=>gContinuationSample(m,l,x,gFdMotion(m,setup.drivers,t).inputs,driverCount>0));
     const rankRisk=gContinuationRankRisk(samples,setup.rank)||(driverCount?gContinuationRankRisk(samples.map(s=>s.base),setup.baseRank):'');
     if(rankRisk||gContinuationPoseRisk(q,mid.q,projected.q))throw Error('Near-singular or unresolved dynamic continuation at '+time.toPrecision(7)+'–'+(time+h).toPrecision(7)+' s: '+(rankRisk||'large configuration step')+'.');
     q=projected.q;v=projected.v;time+=h;
     dt=Math.min(maxDt,h*Math.min(2,Math.max(.5,.9*Math.max(err,1e-5)**(-.2))));
     previousError='';
    }catch(e){
     previousError=e.message||String(e);dt=h/2;
     if(dt<minDt||evaluations>limit)throw Error(previousError);
    }
   }
   time=target;record(target);yield {stage:'integration',done:frames.length,total:steps};
  }
  return finish(true);
 }catch(e){reason=e?.message||String(e);return finish(false)}
}
