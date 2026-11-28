"use strict";
/* Force-driven planar rigid bodies, no prescribed motion.
   qx/qy are in GL mm, angle is rad. Dynamics in SI using generalized work.
   Initial velocity is zero. Solve M qdd = Q - h + J^T lambda, J qdd = -Jdot qdot.
   Explicit adaptive RK4 (step doubling), then position and velocity projection.
   Dry resistance is a *regularized kinetic* law, not stiction or contact:
       E = -C tanh(v/eps) - B v, eps = 0.001 m/s (P) or rad/s (R).
   No contact, impacts, stops, collision, compliant/elastic links, or stick-slip. */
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
function gFdConstraints(m,l,q,expected){
 const c=gConstraints(m,l,q),info=gRankInfo(c.J,q.length);
 if(info.rank!==expected||info.rank&&info.ratio<1e-6)throw Error('Constraint rank changed or Jacobian is near singular; reduce the time interval or avoid a singular configuration.');
 // No rank-revealing QR needed for independent physical rows.
 const f=info.rank===c.J.length?null:gPhysicsFactor(c.J,q.length);
 if(f&&f.rank!==expected)throw Error('Constraint factorization lost rank.');
 // Retain a maximal independent subset of physical rows.
 const indices=f?.pivots||c.J.map((_,i)=>i);
 return {c,info,f,indices,J:indices.map(i=>c.J[i])};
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
function gFdForces(m,l,q,qd,record=false){
 const p=m.physics,Ls=GL/1000,Q=Array(q.length).fill(0),h=Q.slice(),joints=gFdActiveJoints(m),jointStats={};
 let powerGravity=0,powerResistance=0;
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
  const theta=q[i+2],r=gpRot(theta,[load.x/1000,load.y/1000]),F=load.frame==='local'?gpRot(theta,[load.fx,load.fy]):[load.fx,load.fy];
  wrench(load.body,r,F[0],F[1],load.torque);
 }
 const known=new Map(p.efforts.filter(e=>!e.suppressed).map(e=>[e.joint,e.effort])),res=new Map((p.resistances||[]).filter(e=>!e.suppressed).map(e=>[e.joint,e]));
 const rp=joints.filter(j=>(j.type==='R'||j.type==='P')&&(record||known.has(j.id)||res.has(j.id)));
 if(rp.length){
  const con=gConstraints(m,l,q,Object.fromEntries(rp.map(j=>[j.id,0])));
  for(const j of rp){
   const i=con.meta.indexOf(j.id+' drive');if(i<0)continue;
   const row=con.J[i],factor=j.type==='R'?1:Ls,speed=gpDot(row,qd)*factor,r=res.get(j.id),userEffort=known.get(j.id)||0;
   const resistanceEffort=r?-r.coulomb*Math.tanh(speed/gForwardResistanceEpsilon)-r.viscous*speed:0,resistancePower=resistanceEffort*speed;
   const effort=userEffort+resistanceEffort;
   row.forEach((v,k)=>Q[k]+=v*effort*factor);
   jointStats[j.id]={speed,userEffort,resistanceEffort,resistancePower};
   powerResistance+=resistancePower;
  }
 }
 return {Q,h,jointStats,powerGravity,powerResistance};
}
function gFdAcceleration(m,l,q,qd,rank,record=false){
 if(!gFdFinite(q)||!gFdFinite(qd))throw Error('Nonfinite state.');
 const con=gFdConstraints(m,l,q,rank),{c,J,indices}=con,minv=gFdMassInverse(l,q),forces=gFdForces(m,l,q,qd,record),a0=minv(gFdAdd(forces.Q,forces.h,-1)),bias=gPhysicsBias(m,l,q,qd,c.meta);
 let acc=a0,lambda=[],constraint=Array(q.length).fill(0);
 if(J.length){
  const rhs=indices.map(i=>-bias[i]-gpDot(c.J[i],a0)),v=gFdSchur(J,minv,rhs);
  lambda=v.x;constraint=v.generalized;acc=gFdAdd(a0,minv(constraint));
 }
 const error=gpAbs(c.J.map((r,i)=>gpDot(r,acc)+bias[i]));
 if(!gFdFinite(acc)||error>1e-7*Math.max(1,gpAbs(bias),gpAbs(c.J.map(r=>gpDot(r,acc)))))throw Error('Inconsistent acceleration constraints.');
 return {acc,lambda,constraint,con,forces,accelerationResidual:error};
}
function gFdProject(m,l,q,v,rank){
 // End-of-step projection. The geometric solver only corrects small local
 // errors; rejecting big corrections prevents jumps across assembly branches.
 const before=gConstraints(m,l,q),closed=gpAbs(before.r)<=1e-10?{q,ok:true}:gSolve(m,l,q,null);
 if(!closed.ok||gpAbs(gFdAdd(closed.q,q,-1))>0.02)throw Error('Position projection failed or left the local assembly branch.');
 q=closed.q;
 const {J,c}=gFdConstraints(m,l,q,rank);
 if(J.length){const minv=gFdMassInverse(l,q),cor=gFdSchur(J,minv,J.map(r=>-gpDot(r,v)));v=gFdAdd(v,minv(cor.generalized))}
 const err=gpAbs(c.J.map(r=>gpDot(r,v)));
 if(!gFdFinite(v)||err>1e-8*Math.max(1,gpAbs(v)))throw Error('Velocity projection did not converge.');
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
function gFdOutput(m,l,q,v,time,rank){
 const data=gFdAcceleration(m,l,q,v,rank,true),{acc,con,forces,constraint}=data,{c,info}=con,Ls=GL/1000,body={},joint={},mult=gFdUniqueMultipliers(con,data.lambda);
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
  k.unique=k.fx!==null&&k.fy!==null&&k.torque!==null;joint[j.id]=k;
 }
 const powerExternal=gpDot(forces.Q,v),powerConstraint=gpDot(constraint,v),closureError=gpAbs(c.r),velocityResidual=gpAbs(c.J.map(r=>gpDot(r,v))),redundantRows=c.J.length-rank;
 if(![kinetic,potential,powerInertia,powerExternal,powerConstraint,closureError,forceResidual,torqueResidual,velocityResidual].every(Number.isFinite)||forceResidual>1e-7*forceScale||torqueResidual>1e-7*torqueScale)throw Error('Nonfinite or inconsistent force equilibrium.');
 const physics={ok:true,time,progress:time/m.physics.duration,reason:redundantRows?'Redundant reactions reported only when identifiable.':'',body,joint,driver:{},kinetic,potential,powerExternal,powerDriver:0,powerBalance:powerExternal-powerInertia,powerConstraint,powerInertia,powerGravity:forces.powerGravity,powerResistance:forces.powerResistance,closureError,residual:Math.max(forceResidual*Ls,torqueResidual),forceResidual,torqueResidual,velocityResidual,accelerationResidual:data.accelerationResidual,redundantRows,mode:'forward'};
 const frame={ok:true,q:q.slice(),qd:v.slice(),qdd:acc.slice(),time,drive:time,inputs:{},res:closureError,rank,aug:rank,pivot:info.ratio,dof:q.length-rank,free:q.length-rank,iterations:0};
 return {frame,physics};
}
/* Output samples are evenly spaced in physical time, independent of integration
   substeps. Step doubling controls local truncation error; large state changes
   are rejected to preserve the local configuration branch. */
function gForwardSweep(input){
 let l=null,frames=[],physical=[],reason='',evaluations=0,mode='forward';
 const finish=(complete=false)=>{
  const msg=(reason?reason+' ':'')+frames.length+'/'+(input?.drive?.steps||0)+' valid dynamic frames.';
  const redundant=physical.some(f=>f.redundantRows>0);
  return {l,frames,complete,message:msg,mode,kind:mode,physics:{frames:physical,complete,message:msg+(redundant?' Redundant reactions reported only when identifiable.':'')+' Initial rest; regularized kinetic resistance.',mode,requestedMode:input?.physics?.mode||'auto',evaluations,method:'Adaptive RK4 step-doubling with pose/velocity projection',initialVelocity:'rest',resistanceEpsilon:gForwardResistanceEpsilon}};
 };
 try{
  gCheck(input);gPhysicsCheck(input);
  const m=gPhysicsNormalize(JSON.parse(JSON.stringify(input)));gPhysicsCheck(m);
  l=gLayout(m);
  if(gDriveList(m).length)throw Error('Forward dynamics requires no active motion drivers. Suppress or remove the prescribed drivers, or use inverse dynamics.');
  if(!l.moving.length)throw Error('Add at least one active moving body.');
  // Reject invalid mass properties before integration; the initial constraints
  // are assembled first and are not confused with a load-induced displacement.
  gFdMassInverse(l,l.q0);
  const solved=gSolve(m,l,l.q0,null);
  if(!solved.ok)throw Error('Initial mechanism cannot be assembled.');
  let q=solved.q,v=Array(q.length).fill(0),time=0;
  const rank=gRankInfo(gConstraints(m,l,q).J,q.length).rank,T=m.physics.duration,steps=m.drive.steps,outputDt=T/(steps-1);
  function record(t){const out=gFdOutput(m,l,q,v,t,rank);frames.push(out.frame);physical.push(out.physics)}
  record(0);
  const limit=60000,minDt=Math.max(1e-11,1e-10*T),maxDt=Math.min(.1,Math.max(minDt,T/20)),tol=1e-8,rtol=5e-7;
  let dt=Math.min(outputDt,maxDt),previousError='';
  function deriv(x,y){if(++evaluations>limit)throw Error('Integration work limit reached. Shorten the duration or reduce stiffness.');return gFdAcceleration(m,l,x,y,rank).acc}
  function rk4(x,y,h){
   const a=deriv(x,y),y2=gFdAdd(y,a,h/2),x2=gFdAdd(x,y,h/2),b=deriv(x2,y2),y3=gFdAdd(y,b,h/2),x3=gFdAdd(x,y2,h/2),c=deriv(x3,y3),y4=gFdAdd(y,c,h),x4=gFdAdd(x,y3,h),d=deriv(x4,y4);
   return {q:x.map((z,i)=>z+h/6*(y[i]+2*y2[i]+2*y3[i]+y4[i])),v:y.map((z,i)=>z+h/6*(a[i]+2*b[i]+2*c[i]+d[i]))};
  }
  for(let i=1;i<steps;i++){
   const target=i===steps-1?T:i*outputDt;
   while(time<target-1e-13*Math.max(1,T)){
    const h=Math.min(dt,target-time);
    if(h<=0||time+h===time||evaluations>limit)throw Error(previousError||'Time integration stopped before end of interval.');
    try{
     const full=rk4(q,v,h),half=rk4(q,v,h/2),fine=rk4(half.q,half.v,h/2);
     let err=0;
     for(let k=0;k<q.length;k++){
      err=Math.max(err,Math.abs(fine.q[k]-full.q[k])/(15*(tol+rtol*Math.max(Math.abs(q[k]),Math.abs(fine.q[k])))),Math.abs(fine.v[k]-full.v[k])/(15*(tol+rtol*Math.max(Math.abs(v[k]),Math.abs(fine.v[k])))));
     }
     // Local continuation restriction, in scaled pose coordinates.
     if(gpAbs(gFdAdd(fine.q,q,-1))>.16)err=Math.max(err,2);
     if(!Number.isFinite(err)||err>1){dt=h*Math.max(.15,Math.min(.8,Number.isFinite(err)?.85*err**(-.2):.2));previousError='Adaptive integration could not resolve the motion.';if(dt<minDt)throw Error(previousError);continue}
     const projected=gFdProject(m,l,fine.q,fine.v,rank);
     if(gpAbs(gFdAdd(projected.q,fine.q,-1))>1e-5||gpAbs(gFdAdd(projected.v,fine.v,-1))>1e-5*Math.max(1,gpAbs(fine.v)))throw Error('Constraint correction exceeded integration tolerance.');
     q=projected.q;v=projected.v;time+=h;
     dt=Math.min(maxDt,h*Math.min(2,Math.max(.5,.9*Math.max(err,1e-5)**(-.2))));
     previousError='';
    }catch(e){
     previousError=e.message||String(e);dt=h/2;
     if(dt<minDt||evaluations>limit)throw Error(previousError);
    }
   }
   time=target;record(target);
  }
  return finish(true);
 }catch(e){reason=e?.message||String(e);return finish(false)}
}
