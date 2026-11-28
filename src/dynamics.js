"use strict";
/* V8 — planar prescribed-motion kinematics and ideal inverse dynamics.
   Existing solver q = (x_mm/GL, y_mm/GL, theta_rad) for each moving body.
   Ls = GL/1000 m. Virtual work Q^T δq has energy units:
   Qx = Ls Fx, Qy = Ls Fy, Qtheta = torque about the body's origin.
   Model masses/inertias are inputs; defaults are illustrative only.
   Includes prescribed-motion kinetic Coulomb and viscous joint resistance.
   No contact, compliance, static friction or motor saturation. Forward integration is in forward.js. */

const gPhysicsModes=['auto','kinematics','quasistatic','inverse','forward'];
const gPhysicsLaws=['linear','smooth'];
function gPhysicsNormalize(m){
 const p=m.physics&&typeof m.physics==='object'&&!Array.isArray(m.physics)?m.physics:(m.physics={});
 p.mode=p.mode??'auto';p.duration=p.duration??5;p.law=p.law??'linear';
 // New automatic/kinematic assemblies are load-free by default. Preserve the
 // historical Earth-gravity default when explicitly requesting load analysis.
 p.gravity=p.gravity??(['inverse','quasistatic','forward'].includes(p.mode)?[0,-9.80665]:[0,0]);p.loads=p.loads??[];p.efforts=p.efforts??[];p.resistances=p.resistances??[];
 for(const b of m.bodies){
  if(b.id==='G')continue;
  const pts=b.markers?.length?b.markers.map(x=>[x.x,x.y]):[[0,0],...m.joints.flatMap(j=>j.A===b.id?[[j.ax,j.ay]]:j.B===b.id?[[j.bx,j.by]]:[])];
  const center=pts.reduce((s,v)=>[s[0]+v[0]/pts.length,s[1]+v[1]/pts.length],[0,0]);
  b.mass=b.mass??(1);b.comX=b.comX??(center[0]);b.comY=b.comY??(center[1]);
  const r2=Math.max(0,...pts.map(v=>((v[0]-b.comX)**2+(v[1]-b.comY)**2)/1e6));
  b.inertia=b.inertia??(b.mass===0?0:Math.max(1e-6,b.mass*r2/3));
 }
 // Removing a body or joint in the editor also removes the associated loads.
 if(Array.isArray(p.loads))p.loads=p.loads.filter(v=>v&&m.bodies.some(b=>b.id===v.body&&b.id!=='G'));
 if(Array.isArray(p.efforts))p.efforts=p.efforts.filter(v=>v&&m.joints.some(j=>j.id===v.joint&&(j.type==='R'||j.type==='P')));
 if(Array.isArray(p.resistances))p.resistances=p.resistances.filter(v=>v&&m.joints.some(j=>j.id===v.joint&&(j.type==='R'||j.type==='P')));
 for(const r of (Array.isArray(p.resistances)?p.resistances:[])){r.coulomb=r.coulomb??0;r.viscous=r.viscous??0}
 const loadIDs=new Set((Array.isArray(p.loads)?p.loads:[]).map(v=>v.id).filter(Boolean));let nextLoad=1;
 for(const load of (Array.isArray(p.loads)?p.loads:[])){if(!load.id){while(loadIDs.has('L'+nextLoad))nextLoad++;load.id='L'+nextLoad++;loadIDs.add(load.id)}load.x=load.x??(0);load.y=load.y??(0);load.fx=load.fx??(0);load.fy=load.fy??(0);load.torque=load.torque??(0);load.frame=load.frame??('global')}
 return m;
}
// The automatic mode is resolved from active, nonzero physical inputs, not
// from the presence of placeholder load rows or illustrative body mass.
function gResolvedPhysicsMode(m){
 const p=m.physics||{},mode=p.mode??'auto';if(mode!=='auto')return mode;
 const bodies=new Set(gActiveBodies(m).map(b=>b.id)),joints=new Set(gActiveJoints(m).filter(j=>j.type!=='F').map(j=>j.id));
 const hasLoads=bodies.size>1&&(p.gravity||[]).some(v=>v!==0)||(p.loads||[]).some(v=>!v.suppressed&&v.body!=='G'&&bodies.has(v.body)&&[v.fx,v.fy,v.torque].some(x=>(x??0)!==0))||(p.efforts||[]).some(v=>!v.suppressed&&joints.has(v.joint)&&v.effort!==0)||(p.resistances||[]).some(v=>!v.suppressed&&joints.has(v.joint)&&((v.coulomb??0)>0||(v.viscous??0)>0));
 if(!hasLoads)return 'kinematics';
 const drivers=gDriveList(m);if(!drivers.length)return 'forward';
 // Loads on a partially driven mechanism govern its remaining coordinates.
 // The geometric rank here is a routing decision only: the integrator verifies
 // closure, independent driver rows, and regularity at the actual starting pose.
 const l=gLayout(m),c=gConstraints(m,l,l.q0),assembled=gpAbs(c.r)>1e-8?gSolve(m,l,l.q0):null;
 const rank=assembled?.ok?assembled.rank:gRankInfo(c.J,l.q0.length).rank;
 return drivers.length<l.q0.length-rank?'forward':'inverse';
}
function gPhysicsCheck(m){
 const finite=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e12,suppressed=v=>v.suppressed===undefined||typeof v.suppressed==='boolean';
 for(const b of m.bodies||[]){
  for(const f of ['mass','comX','comY','inertia'])if(b[f]!==undefined&&(!finite(b[f])||((f==='mass'||f==='inertia')&&b[f]<0)))throw Error('Invalid '+f+' for '+b.id+'. Supply finite SI mass/inertia and local mm COM.');
 }
 if(m.physics===undefined)return m;
 const p=m.physics;
 if(!p||typeof p!=='object'||Array.isArray(p))throw Error('Invalid physics settings.');
 if(p.mode!==undefined&&!gPhysicsModes.includes(p.mode))throw Error('Invalid analysis mode.');
 if(p.duration!==undefined&&(!finite(p.duration)||p.duration<1e-6||p.duration>1e8))throw Error('Motion duration must be between 0.000001 and 100000000 s.');
 if(p.law!==undefined&&!gPhysicsLaws.includes(p.law))throw Error('Invalid motion law.');
 if(p.gravity!==undefined&&(!Array.isArray(p.gravity)||p.gravity.length!==2||!p.gravity.every(finite)))throw Error('Gravity must be a finite [gx, gy] vector in m/s².');
 if(p.loads!==undefined){
  if(!Array.isArray(p.loads)||p.loads.length>200)throw Error('Limit: 200 applied body loads.');
  const ids=new Set();
  for(const v of p.loads){
   if(!v||!suppressed(v)||typeof v.body!=='string'||!m.bodies.some(b=>b.id===v.body&&b.id!=='G')||(v.id!==undefined&&(typeof v.id!=='string'||!v.id||ids.has(v.id)))||!['x','y','fx','fy','torque'].every(k=>v[k]===undefined||finite(v[k]))||v.frame!==undefined&&!['global','local'].includes(v.frame))throw Error('Invalid body point load.');
   if(v.id!==undefined)ids.add(v.id);
  }
 }
 if(p.efforts!==undefined){
  if(!Array.isArray(p.efforts)||p.efforts.length>50)throw Error('Limit: 50 applied joint efforts.');
  const ids=new Set();
  for(const v of p.efforts){if(!v||!suppressed(v)||typeof v.joint!=='string'||ids.has(v.joint)||!m.joints.some(j=>j.id===v.joint&&(j.type==='R'||j.type==='P'))||!finite(v.effort))throw Error('Invalid joint effort. Use one signed Nm (R) or N (P) effort per non-fixed joint.');ids.add(v.joint)}
 }
 if(p.resistances!==undefined){
  if(!Array.isArray(p.resistances)||p.resistances.length>50)throw Error('Limit: 50 joint resistance definitions.');
  const ids=new Set();
  for(const v of p.resistances){if(!v||!suppressed(v)||typeof v.joint!=='string'||ids.has(v.joint)||!m.joints.some(j=>j.id===v.joint&&(j.type==='R'||j.type==='P'))||!['coulomb','viscous'].every(k=>v[k]===undefined||finite(v[k])&&v[k]>=0))throw Error('Invalid joint resistance. Use nonnegative kinetic Coulomb and viscous coefficients on distinct R/P joints.');ids.add(v.joint)}
 }
 return m;
}
function gMotionProgress(t,law='linear'){
 t=Math.max(0,Math.min(1,t));return law==='smooth'?t*t*t*(10+t*(-15+6*t)):t;
}
function gMotionTime(u,law='linear'){
 u=Math.max(0,Math.min(1,u));if(law!=='smooth'||u===0||u===1)return u;
 let a=0,b=1;for(let k=0;k<55;k++){const x=(a+b)/2;if(gMotionProgress(x,law)<u)a=x;else b=x}
 return (a+b)/2;
}
function gMotionRates(t,law,duration){
 if(law==='smooth')return {du:30*t*t*(1-t)*(1-t)/duration,ddu:60*t*(1-t)*(1-2*t)/(duration*duration)};
 return {du:1/duration,ddu:0};
}
const gpDot=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s};
const gpAbs=a=>a.reduce((s,v)=>Math.max(s,Math.abs(v)),0);
const gpCross=(a,b)=>a[0]*b[1]-a[1]*b[0];
const gpRot=(a,v)=>[Math.cos(a)*v[0]-Math.sin(a)*v[1],Math.sin(a)*v[0]+Math.cos(a)*v[1]];
/* Rank-revealing pivoted modified Gram-Schmidt on ROWS with reorthogonalization.
   Build J_ind=T U, U orthonormal row basis. This avoids squaring conditioning
   (normal equations). T triangular. Factor can solve kinematics and J^T dual. */
function gPhysicsFactor(J,n,tol=1e-10){
 // A regular, nonredundant prescribed system has a square Jacobian. Pivoted
 // LU solves its kinematic and dual systems in O(n³/3); the direct residual
 // check below still guards accuracy. Rank-revealing QR handles redundant rows.
 if(J.length===n){
  const lu=J.map(r=>r.slice()),perm=J.map((_,i)=>i),ref=Math.max(1,...J.map(r=>gpAbs(r)));
  let valid=true;
  for(let i=0;i<n;i++){
   let k=i;for(let j=i+1;j<n;j++)if(Math.abs(lu[j][i])>Math.abs(lu[k][i]))k=j;
   if(Math.abs(lu[k][i])<=tol*ref){valid=false;break}
   if(k!==i){[lu[i],lu[k]]=[lu[k],lu[i]];[perm[i],perm[k]]=[perm[k],perm[i]]}
   for(let j=i+1;j<n;j++){const f=lu[j][i]/lu[i][i];lu[j][i]=f;if(f!==0)for(let c=i+1;c<n;c++)lu[j][c]-=f*lu[i][c]}
  }
  if(valid)return {J,n,rank:n,lu,perm};
 }
 const remain=J.map((r,i)=>({i,v:r.slice()})),basis=[],pivots=[],T=[];
 const ref=Math.max(1,...remain.map(r=>Math.sqrt(gpDot(r.v,r.v))));
 while(basis.length<n&&remain.length){
  let best=0,bestNorm=gpDot(remain[0].v,remain[0].v);
  for(let i=1;i<remain.length;i++){const norm=gpDot(remain[i].v,remain[i].v);if(norm>bestNorm){best=i;bestNorm=norm}}
  const pick=remain.splice(best,1)[0],length=Math.sqrt(bestNorm);
  if(length<=tol*ref)break;
  // Reorthogonalize pivot to suppress accumulated roundoff.
  const v=J[pick.i].slice(),coeff=[];
  for(let pass=0;pass<2;pass++)for(let j=0;j<basis.length;j++){
   const e=gpDot(v,basis[j]);coeff[j]=(coeff[j]||0)+e;
   for(let c=0;c<n;c++)v[c]-=e*basis[j][c];
  }
  const diag=Math.sqrt(gpDot(v,v));
  if(diag<=tol*ref)continue;
  const e=v.map(x=>x/diag);basis.push(e);pivots.push(pick.i);T.push([...coeff,diag]);
  for(const row of remain)for(let pass=0;pass<2;pass++){const a=gpDot(row.v,e);for(let c=0;c<n;c++)row.v[c]-=a*e[c]}
 }
 return {J,n,basis,pivots,T,rank:basis.length};
}
function gPhysicsForward(f,b){
 if(f.lu){
  const {lu,perm,n,J}=f,y=perm.map(i=>b[i]),x=Array(n).fill(0);
  for(let i=0;i<n;i++)for(let j=0;j<i;j++)y[i]-=lu[i][j]*y[j];
  for(let i=n-1;i>=0;i--){let v=y[i];for(let j=i+1;j<n;j++)v-=lu[i][j]*x[j];x[i]=v/lu[i][i]}
  const res=gpAbs(J.map((r,i)=>gpDot(r,x)-b[i]));return {x,res,relative:res/Math.max(1,gpAbs(b))};
 }
 const {basis,pivots,T,rank,n}=f;
 if(rank!==n)return null;
 const y=[];
 for(let i=0;i<rank;i++){let s=b[pivots[i]];for(let j=0;j<i;j++)s-=T[i][j]*y[j];y.push(s/T[i][i])}
 const x=Array(n).fill(0);for(let i=0;i<rank;i++)for(let c=0;c<n;c++)x[c]+=basis[i][c]*y[i];
 const res=gpAbs(f.J.map((r,i)=>gpDot(r,x)-b[i]));
 return {x,res,relative:res/Math.max(1,gpAbs(b))};
}
function gPhysicsDual(f,b){
 if(f.lu){
  const {lu,perm,n,J}=f,y=Array(n).fill(0),z=Array(n).fill(0),lambda=Array(n).fill(0);
  // P J = L U => J^T λ = U^T L^T P λ. Solve U^T y, then L^T z.
  for(let i=0;i<n;i++){let v=b[i];for(let j=0;j<i;j++)v-=lu[j][i]*y[j];y[i]=v/lu[i][i]}
  for(let i=n-1;i>=0;i--){let v=y[i];for(let j=i+1;j<n;j++)v-=lu[j][i]*z[j];z[i]=v}
  for(let i=0;i<n;i++)lambda[perm[i]]=z[i];
  const recon=Array(n).fill(0);
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)recon[j]+=J[i][j]*lambda[i];
  const res=recon.map((v,k)=>v-b[k]),err=gpAbs(res);
  return {lambda,unique:Array(n).fill(true),res:err,relative:err/Math.max(1,gpAbs(b)),resVector:res};
 }
 const {rank,basis,pivots,T,J,n}=f;
 if(rank!==n)return null;
 const solveLowerT=y=>{const c=Array(rank).fill(0);for(let i=rank-1;i>=0;i--){let s=y[i];for(let j=i+1;j<rank;j++)s-=T[j][i]*c[j];c[i]=s/T[i][i]}return c};
 const mu=solveLowerT(basis.map(r=>gpDot(r,b))),lambda=Array(J.length).fill(0),unique=Array(J.length).fill(false),pSet=new Set(pivots);
 pivots.forEach((r,i)=>{lambda[r]=mu[i];unique[r]=true});
 // A redundant row J_r = sum_i c_i J_ind,i introduces a free multiplier.
 // Every nonzero c_i makes that associated selected row multiplier ambiguous.
 // Unique drivers remain identifiable by virtual work even with duplicate
 // physical reaction rows. Never report an arbitrary minimum-norm reaction.
 for(let r=0;r<J.length;r++)if(!pSet.has(r)){
  const c=solveLowerT(basis.map(v=>gpDot(v,J[r]))),tol=1e-8*Math.max(1,gpAbs(c));
  c.forEach((v,i)=>{if(Math.abs(v)>tol)unique[pivots[i]]=false});
 }
 const recon=Array(n).fill(0);J.forEach((r,i)=>r.forEach((v,k)=>recon[k]+=v*lambda[i]));
 const res=recon.map((v,k)=>v-b[k]);
 return {lambda:lambda.map((v,i)=>unique[i]?v:null),unique,res:gpAbs(res),relative:gpAbs(res)/Math.max(1,gpAbs(b)),resVector:res};
}
/* Exact directional second derivative of constraint residual C(q) for qdd=0.
   R/F Cartesian rows: acceleration of point due to angular velocity = -ω²r.
   P axis rows (incl. input): d²(e·d)=e·d''+2ωA e_perp·d'-ωA² e·d.
   This is Jdot*qdot, in exactly the engine's normalized coordinates. */
function gPhysicsBias(m,l,q,qd,meta){
 const jMap=new Map(gActiveJoints(m).map(j=>[j.id,j])),cache=new Map();
 function point(id,x,y){
  const a=gPose(l,q,id),k=l.map.get(id),v=k===undefined?[0,0,0]:qd.slice(k,k+3),p=gWorld(a,x,y),r=[p[0]-a[0],p[1]-a[1]],w=v[2];
  return {p,v:[v[0]-w*r[1],v[1]+w*r[0]],bias:[-w*w*r[0],-w*w*r[1]],theta:a[2],omega:w};
 }
 function info(j){
  if(cache.has(j.id))return cache.get(j.id);
  const A=point(j.A,j.ax,j.ay),B=point(j.B,j.bx,j.by),sub=(a,b)=>a.map((v,k)=>v-b[k]),d=sub(B.p,A.p),dv=sub(B.v,A.v),dd=sub(B.bias,A.bias),t=A.theta+j.axis*GDEG,u=[Math.cos(t),Math.sin(t)],v=[-u[1],u[0]];
  const project=e=>gpDot(e,dd)+2*A.omega*gpDot([-e[1],e[0]],dv)-A.omega*A.omega*gpDot(e,d);
  const out={x:dd[0],y:dd[1],normal:project(v),rotation:0,drive:j.type==='R'?0:project(u)};cache.set(j.id,out);return out;
 }
 return meta.map(tag=>{const [id,k]=tag.split(' ');return info(jMap.get(id))[k]});
}
function gPhysicsBodyKinematics(b,l,q,qd,qdd){
 const Ls=GL/1000,p=gPose(l,q,b.id),i=l.map.get(b.id),vel=i===undefined?[0,0,0]:qd?.slice(i,i+3),acc=i===undefined?[0,0,0]:qdd?.slice(i,i+3),r=gpRot(p[2],[(b.comX||0)/1000,(b.comY||0)/1000]);
 const origin=[p[0]*Ls,p[1]*Ls],com=[origin[0]+r[0],origin[1]+r[1]];
 return {x:origin[0],y:origin[1],theta:p[2],vx:vel?vel[0]*Ls:null,vy:vel?vel[1]*Ls:null,omega:vel?vel[2]:null,ax:acc?acc[0]*Ls:null,ay:acc?acc[1]*Ls:null,alpha:acc?acc[2]:null,comX:com[0],comY:com[1],
  comVx:vel?vel[0]*Ls-vel[2]*r[1]:null,comVy:vel?vel[1]*Ls+vel[2]*r[0]:null,comAx:acc&&vel?acc[0]*Ls-acc[2]*r[1]-vel[2]**2*r[0]:null,comAy:acc&&vel?acc[1]*Ls+acc[2]*r[0]-vel[2]**2*r[1]:null,
  mass:b.id==='G'?null:b.mass,inertia:b.id==='G'?null:b.inertia,forceX:null,forceY:null,torque:null,inertiaFx:null,inertiaFy:null,inertiaTorque:null};
}
function gPhysicsFrame(m,gr,i,mode=gResolvedPhysicsMode(m)){
 const p=m.physics,bodies=gActiveBodies(m),joints=gActiveJoints(m),l=gr.l,s=gr.frames[i],q=s.q,Ls=GL/1000,n=q.length,ds=gDriveList(m),progress=gr.frames.length===1&&!ds.length?0:Math.max(0,Math.min(1,i/Math.max(1,m.drive.steps-1))),t=gMotionTime(progress,p.law),rate=gMotionRates(t,p.law,p.duration),inputs=s.inputs||Object.fromEntries(ds.map(d=>[d.joint,d.start+(d.end-d.start)*progress])),c=gConstraints(m,l,q,inputs),factor=gPhysicsFactor(c.J,n),jointMap=new Map(joints.map(j=>[j.id,j])),driveMap=new Map(ds.map(d=>[d.joint,d])),b1=c.meta.map(tag=>{const [id,k]=tag.split(' '),d=driveMap.get(id);if(k!=='drive'||!d)return 0;return (d.end-d.start)*(jointMap.get(id).type==='R'?GDEG:1/GL)*rate.du}),b2=c.meta.map(tag=>{const [id,k]=tag.split(' '),d=driveMap.get(id);if(k!=='drive'||!d)return 0;return (d.end-d.start)*(jointMap.get(id).type==='R'?GDEG:1/GL)*rate.ddu});
 const result={ok:false,time:t*p.duration,progress,reason:'',body:{},joint:{},driver:{},kinetic:null,potential:null,powerExternal:null,powerDriver:null,powerBalance:null,powerConstraint:null,powerInertia:null,powerGravity:null,powerResistance:null,closureError:gpAbs(c.r),residual:null,forceResidual:null,torqueResidual:null,velocityResidual:null,accelerationResidual:null,redundantRows:c.J.length-factor.rank,mode};
 let qd=null,qdd=null;
 function bodyKinematics(){for(const b of bodies)result.body[b.id]=gPhysicsBodyKinematics(b,l,q,qd,qdd)}
 const fail=why=>{result.reason=why;bodyKinematics();return result};
 if(!q.every(Number.isFinite)||result.closureError>1e-8||s.ok===false)return fail('Unclosed mechanism; motion/forces not defined.');
 if(factor.rank!==n||s.free>0||n>0&&s.pivot!==undefined&&s.pivot<1e-4)return fail('Singular or underconstrained prescribed motion; derivatives and forces are not unique.');
 const vel=gPhysicsForward(factor,b1);
 if(!vel||vel.relative>1e-7||!vel.x.every(Number.isFinite))return fail('Inconsistent driver velocity constraints.');
 qd=vel.x;result.velocityResidual=vel.res;
 const bias=gPhysicsBias(m,l,q,qd,c.meta),acc=gPhysicsForward(factor,b2.map((v,k)=>v-bias[k]));
 if(!acc||acc.relative>1e-7||!acc.x.every(Number.isFinite))return fail('Inconsistent driver acceleration constraints.');
 qdd=acc.x;result.accelerationResidual=acc.res;bodyKinematics();
 // The joint drive row is the differential of the exact relative coordinate,
 // including the convective term for an axis attached to a rotating body A.
 // Use it also for non-driven joints to compute resistance and its power.
 const jointRows=gConstraints(m,l,q,Object.fromEntries(joints.filter(j=>j.type!=='F').map(j=>[j.id,0]))),jointRates=new Map();
 for(const j of joints){
  const row=jointRows.meta.indexOf(j.id+' drive'),grad=row<0?null:jointRows.J[row],speed=grad?gpDot(grad,qd)*(j.type==='R'?1:Ls):null;
  jointRates.set(j.id,{grad,speed});
  result.joint[j.id]={fx:null,fy:null,torque:null,normal:null,effort:null,unique:false,userEffort:null,speed,resistanceEffort:null,resistancePower:null};
 }
 for(const d of ds){
  const j=jointMap.get(d.joint),{speed}=jointRates.get(j.id);
  result.driver[j.id]={effort:null,unit:j.type==='R'?'N·m':'N',power:null,speed,unique:false,userEffort:null,totalEffort:null};
 }
 if(mode==='kinematics'){result.ok=true;return result}
 const Q=Array(n).fill(0),inertia=Array(n).fill(0),g=p.gravity;let kinetic=0,potential=0,powerInertia=0,powerGravity=0;
 function wrench(id,r,fx,fy,tau=0){const k=l.map.get(id);if(k===undefined)return;Q[k]+=Ls*fx;Q[k+1]+=Ls*fy;Q[k+2]+=gpCross(r,[fx,fy])+tau}
 for(const b of bodies){
  const i=l.map.get(b.id);if(i===undefined)continue;
  const k=result.body[b.id],r=[k.comX-k.x,k.comY-k.y],F=[b.mass*k.comAx,b.mass*k.comAy],tau=b.inertia*k.alpha+gpCross(r,F),Fg=[b.mass*g[0],b.mass*g[1]];
  inertia[i]=Ls*F[0];inertia[i+1]=Ls*F[1];inertia[i+2]=tau;
  if(mode==='inverse'){k.inertiaFx=F[0];k.inertiaFy=F[1];k.inertiaTorque=tau}
  wrench(b.id,r,...Fg);kinetic+=.5*b.mass*(k.comVx**2+k.comVy**2)+.5*b.inertia*k.omega**2;
  potential-=gpDot(Fg,[k.comX,k.comY]);powerGravity+=gpDot(Fg,[k.comVx,k.comVy]);powerInertia+=gpDot(F,[k.comVx,k.comVy])+b.inertia*k.alpha*k.omega;
 }
 for(const load of p.loads.filter(v=>!v.suppressed&&!gIsSuppressed(m,'body:'+v.body))){
  const k=result.body[load.body],r=gpRot(k.theta,[load.x/1000,load.y/1000]),F=load.frame==='local'?gpRot(k.theta,[load.fx,load.fy]):[load.fx,load.fy];wrench(load.body,r,...F,load.torque);
 }
 // Actuator effort is a signed generalized wrench pair, not a one-body force.
 // The engine's drive row includes the reaction torque of a rotating P guide.
 const known=new Map(p.efforts.filter(v=>!v.suppressed&&!gIsSuppressed(m,'joint:'+v.joint)).map(v=>[v.joint,v.effort])),resistance=new Map(p.resistances.filter(v=>!v.suppressed&&!gIsSuppressed(m,'joint:'+v.joint)).map(v=>[v.joint,v]));
 let powerResistance=0;
 for(const j of joints.filter(j=>j.type!=='F')){
  const {grad,speed}=jointRates.get(j.id),r=resistance.get(j.id);
  // Kinetic Coulomb friction opposes motion; at zero speed no kinetic
  // Coulomb effort is assigned (static friction is not modeled).
  const coulombSign=Math.abs(speed)<=1e-10?0:Math.sign(speed),drag=r?-(r.coulomb*coulombSign+r.viscous*speed):0;
  const lambda=((known.get(j.id)||0)+drag)*(j.type==='R'?1:Ls);
  if(grad)grad.forEach((v,k)=>Q[k]+=v*lambda);
  const jv=result.joint[j.id];jv.resistanceEffort=drag;jv.resistancePower=drag*speed;powerResistance+=jv.resistancePower;
 }
 result.powerResistance=powerResistance;
 for(const b of bodies){const i=l.map.get(b.id);if(i!==undefined)Object.assign(result.body[b.id],{forceX:Q[i]/Ls,forceY:Q[i+1]/Ls,torque:Q[i+2]})}
 const demand=inertia.map((v,i)=>(mode==='inverse'?v:0)-Q[i]),dual=gPhysicsDual(factor,demand);
 result.kinetic=mode==='inverse'?kinetic:null;result.potential=potential;
 result.powerExternal=gpDot(Q,qd);result.powerGravity=powerGravity;result.powerInertia=mode==='inverse'?powerInertia:0;
 if(!dual||dual.relative>1e-7||dual.lambda.some(v=>v!==null&&!Number.isFinite(v)))return fail('Force equilibrium could not be solved.');
 result.residual=dual.res;result.forceResidual=gpAbs(dual.resVector.filter((_,k)=>k%3!==2))/Ls;result.torqueResidual=gpAbs(dual.resVector.filter((_,k)=>k%3===2));
 function multiplier(id,k){const i=c.meta.indexOf(id+' '+k);return i>=0?dual.lambda[i]:null}
 for(const j of joints){
  const a=gPose(l,q,j.A),theta=a[2]+j.axis*GDEG,u=[Math.cos(theta),Math.sin(theta)],v=[-u[1],u[0]],jv=result.joint[j.id],angle=j.type==='R'?0:multiplier(j.id,'rotation'),ln=multiplier(j.id,'normal'),lx=multiplier(j.id,'x'),ly=multiplier(j.id,'y'),le=multiplier(j.id,'drive');
  jv.torque=angle;
  if(j.type==='P'){jv.normal=ln===null?null:ln/Ls;jv.fx=ln===null?null:jv.normal*v[0];jv.fy=ln===null?null:jv.normal*v[1];jv.unique=ln!==null&&angle!==null}
  else {jv.fx=lx===null?null:lx/Ls;jv.fy=ly===null?null:ly/Ls;jv.unique=lx!==null&&ly!==null&&angle!==null}
  jv.effort=le===null?null:le/(j.type==='R'?1:Ls);jv.userEffort=known.get(j.id)||0;
  const d=result.driver[j.id];
  if(d){d.effort=jv.effort;d.unique=le!==null;d.userEffort=jv.userEffort;d.totalEffort=d.effort===null?null:d.effort+d.userEffort;d.power=d.effort===null?null:d.effort*d.speed}
 }
 const drv=Object.values(result.driver),knownDrivers=drv.every(x=>x.power!==null);
 result.powerDriver=knownDrivers?drv.reduce((s,v)=>s+v.power,0):null;
 // Constraints ideally do no work. Residual form checks instantaneous virtual power.
 result.powerBalance=knownDrivers?result.powerExternal+result.powerDriver-result.powerInertia:null;
 result.powerConstraint=knownDrivers?-result.powerBalance:null;
 result.ok=true;result.reason=result.redundantRows?'Redundant constraint reactions are shown only where independently identifiable.':'';
 return result;
}
function gPhysicsSweep(m,gr){return gConsumeSteps(gPhysicsSweepSteps(m,gr))}
function* gPhysicsSweepSteps(m,gr){
 if(!gr?.l||!Array.isArray(gr.frames)||!gr.frames.length)return {frames:[],complete:false,message:'Run a motion sweep first.'};
 try{
  gPhysicsCheck(m);
  // Backwards compatible without mutating the geometry/snapshot or inventing actual mass properties.
  const model=gPhysicsNormalize(JSON.parse(JSON.stringify(m)));gPhysicsCheck(model);
  const mode=gResolvedPhysicsMode(model);if(mode==='forward')return {frames:[],complete:false,message:'Forward dynamics needs the time-integration solver.',mode,requestedMode:model.physics.mode};
  const frames=[],total=gr.frames.length;
  yield {stage:'analysis',done:0,total,mode};
  for(let i=0;i<total;i++){frames.push(gPhysicsFrame(model,gr,i,mode));yield {stage:'analysis',done:frames.length,total,mode}}
  const good=frames.filter(x=>x.ok).length;
  return {frames,complete:good===frames.length&&gr.complete!==false,message:good+'/'+frames.length+' valid '+(mode==='kinematics'?'kinematics':mode==='quasistatic'?'quasi-static':'inverse dynamics')+' frames. '+(good<frames.length?'Invalid/singular results are not extrapolated.':mode!=='kinematics'&&frames.some(x=>x.redundantRows)?'Redundant reactions are reported only if uniquely identifiable.':''),mode,requestedMode:model.physics.mode};
 }catch(e){return {frames:[],complete:false,message:'Physics analysis failed: '+(e?.message||String(e))}}
}
