"use strict";
/* V8 — planar prescribed-motion kinematics and ideal inverse dynamics.
   Existing solver q = (x_mm/GL, y_mm/GL, theta_rad) for each moving body.
   Ls = GL/1000 m. Virtual work Q^T δq has energy units:
   Qx = Ls Fx, Qy = Ls Fy, Qtheta = torque about the body's origin.
   Model masses/inertias are inputs; defaults are illustrative only.
   Includes prescribed-motion kinetic Coulomb and viscous joint resistance.
   Includes joint springs, pairwise axial spring-dampers, compliant unilateral
   R/P stops, and load profiles.
   Optional explicit compliant circle/plane contact; no rigid impact, flexible bodies, static friction or motor/electrical dynamics. Optional bounded PD joint effort. Forward integration is in forward.js. */

const gPhysicsModes=['auto','kinematics','quasistatic','inverse','forward'];
const gPhysicsLaws=['linear','smooth','cycloidal','cosine'];
const gLoadProfileTypes=['constant','ramp','harmonic'];
// Scalar waveform on an explicitly configured reference wrench/effort.
// Time is always SI seconds, phase is degrees, frequency is Hz.
function gLoadMultiplier(profile,time,duration){
 if(!profile||profile.type==='constant')return 1;
 if(profile.type==='ramp'){const u=Math.max(0,Math.min(1,time/duration)),a=profile.startScale??0,b=profile.endScale??1;return a+(b-a)*u}
 if(profile.type==='harmonic')return (profile.bias??0)+(profile.amplitude??1)*Math.sin(2*Math.PI*(profile.frequency??1)*time+(profile.phase??0)*GDEG);
 throw Error('Invalid load profile.');
}
function gLoadProfileActive(profile){
 if(!profile||profile.type==='constant')return true;
 if(profile.type==='ramp')return (profile.startScale??0)!==0||(profile.endScale??1)!==0;
 if(profile.type==='harmonic')return (profile.frequency??1)===0?gLoadMultiplier(profile,0,1)!==0:(profile.bias??0)!==0||(profile.amplitude??1)!==0;
 return false;
}
// Position/velocity feedback is an applied generalized effort, not a constraint.
function gControllerCheck(c){
 const finite=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e12;
 if(!c||typeof c!=='object'||Array.isArray(c)||c.type!=='pd'||!['target','kp','kd','maxEffort'].every(k=>finite(c[k]))||
  !['amplitude','frequency','phase'].every(k=>c[k]===undefined||finite(c[k]))||c.kp<0||c.kd<0||c.maxEffort<=0||
  (c.frequency??0)<0||(c.frequency??0)>1e5||!(c.kp>0||c.kd>0))
  throw Error('Invalid PD controller. Use finite target and amplitude (deg/mm), 0 ≤ frequency ≤ 100000 Hz, phase deg, nonnegative SI Kp/Kd (at least one positive), and positive maximum effort (N·m/N).');
}
function gJointEffortStats(def,j,coord,speed,time,duration){
 // coord is rad (R) or mm/GL (P); speed is rad/s or m/s.
 const feedforward=def&&!def.suppressed?def.effort*gLoadMultiplier(def.profile,time,duration):0,c=def&&!def.suppressed?def.controller:null;
 if(!c)return {userEffort:feedforward};
 const uiToSI=j.type==='R'?GDEG:.001,actual=j.type==='R'?coord/GDEG:coord*GL,
  omega=2*Math.PI*(c.frequency??0),phase=omega*time+(c.phase??0)*GDEG,
  target=c.target+(c.amplitude??0)*Math.sin(phase),targetSpeed=(c.amplitude??0)*omega*Math.cos(phase)*uiToSI,
  error=target-actual,speedError=targetSpeed-speed,
  command=feedforward+c.kp*error*uiToSI+c.kd*speedError,
  effort=Math.max(-c.maxEffort,Math.min(c.maxEffort,command)),
  stats={userEffort:effort,controllerTarget:target,controllerError:error,controllerTargetSpeed:targetSpeed,controllerSpeedError:speedError,
   controllerFeedforward:feedforward,controllerCommand:command,controllerEffort:effort,controllerLimit:c.maxEffort,
   controllerSaturation:Math.abs(command)>c.maxEffort?1:0,controllerPower:effort*speed};
 if(!Object.values(stats).every(Number.isFinite))throw Error('Nonfinite PD controller response.');
 return stats;
}
function gPhysicsNormalize(m){
 gTravelNormalize(m);
 const p=m.physics&&typeof m.physics==='object'&&!Array.isArray(m.physics)?m.physics:(m.physics={});
 p.mode=p.mode??'auto';p.singularityPolicy=p.singularityPolicy??'strict';p.duration=p.duration??5;p.law=p.law??'linear';
 // New automatic/kinematic assemblies are load-free by default. Preserve the
 // historical Earth-gravity default when explicitly requesting load analysis.
 p.gravity=p.gravity??(['inverse','quasistatic','forward'].includes(p.mode)?[0,-9.80665]:[0,0]);p.loads=p.loads??[];p.efforts=p.efforts??[];p.resistances=p.resistances??[];p.springs=p.springs??[];p.connectors=p.connectors??[];p.stops=p.stops??[];p.gears=p.gears??[];
 for(const b of m.bodies){
  if(b.id==='G')continue;
  const pts=b.markers?.length?b.markers.map(x=>[x.x,x.y]):[[0,0],...m.joints.flatMap(j=>j.A===b.id?[[j.ax,j.ay]]:j.B===b.id?[[j.bx,j.by]]:[])];
  const center=pts.reduce((s,v)=>[s[0]+v[0]/pts.length,s[1]+v[1]/pts.length],[0,0]);
  b.mass=b.mass??(1);b.comX=b.comX??(center[0]);b.comY=b.comY??(center[1]);b.vx0=b.vx0??0;b.vy0=b.vy0??0;b.omega0=b.omega0??0;
  const r2=Math.max(0,...pts.map(v=>((v[0]-b.comX)**2+(v[1]-b.comY)**2)/1e6));
  b.inertia=b.inertia??(b.mass===0?0:Math.max(1e-6,b.mass*r2/3));
 }
 // Removing a body or joint in the editor also removes the associated loads.
 if(Array.isArray(p.loads))p.loads=p.loads.filter(v=>v&&m.bodies.some(b=>b.id===v.body&&b.id!=='G'));
 if(Array.isArray(p.efforts))p.efforts=p.efforts.filter(v=>v&&m.joints.some(j=>j.id===v.joint&&(j.type==='R'||j.type==='P')));
 if(Array.isArray(p.resistances))p.resistances=p.resistances.filter(v=>v&&m.joints.some(j=>j.id===v.joint&&(j.type==='R'||j.type==='P')));
 if(Array.isArray(p.springs))p.springs=p.springs.filter(v=>v&&m.joints.some(j=>j.id===v.joint&&(j.type==='R'||j.type==='P')));
 if(Array.isArray(p.stops))p.stops=p.stops.filter(v=>v&&m.joints.some(j=>j.id===v.joint&&(j.type==='R'||j.type==='P')));
 if(Array.isArray(p.gears))p.gears=p.gears.filter(v=>v&&m.joints.some(j=>j.id===v.jointA&&j.type==='R')&&m.joints.some(j=>j.id===v.jointB&&j.type===gTransmissionJointTypes(v)[1]));
 if(Array.isArray(p.connectors))p.connectors=p.connectors.filter(v=>v&&m.bodies.some(b=>b.id===v.A)&&m.bodies.some(b=>b.id===v.B));
 for(const r of (Array.isArray(p.resistances)?p.resistances:[])){r.coulomb=r.coulomb??0;r.viscous=r.viscous??0}
 const loadIDs=new Set((Array.isArray(p.loads)?p.loads:[]).map(v=>v.id).filter(Boolean));let nextLoad=1;
 for(const load of (Array.isArray(p.loads)?p.loads:[])){if(!load.id){while(loadIDs.has('L'+nextLoad))nextLoad++;load.id='L'+nextLoad++;loadIDs.add(load.id)}load.x=load.x??(0);load.y=load.y??(0);load.fx=load.fx??(0);load.fy=load.fy??(0);load.torque=load.torque??(0);load.frame=load.frame??('global')}
 if(typeof gContactNormalize==='function')gContactNormalize(m);
 return m;
}
// The automatic mode is resolved from active, nonzero physical inputs, not
// from the presence of placeholder load rows or illustrative body mass.
function gResolvedPhysicsMode(m){
 const p=m.physics||{},mode=p.mode??'auto';if(mode!=='auto')return mode;
 const bodies=new Set(gActiveBodies(m).map(b=>b.id)),joints=new Set(gActiveJoints(m).filter(j=>j.type!=='F').map(j=>j.id));
 const hasLoads=bodies.size>1&&(p.gravity||[]).some(v=>v!==0)||(p.loads||[]).some(v=>!v.suppressed&&v.body!=='G'&&bodies.has(v.body)&&gLoadProfileActive(v.profile)&&[v.fx,v.fy,v.torque].some(x=>(x??0)!==0))||(p.efforts||[]).some(v=>!v.suppressed&&joints.has(v.joint)&&(v.controller||gLoadProfileActive(v.profile)&&v.effort!==0))||(p.resistances||[]).some(v=>!v.suppressed&&joints.has(v.joint)&&((v.coulomb??0)>0||(v.viscous??0)>0));
 const hasInitial=gActiveBodies(m).some(b=>b.id!=='G'&&[b.vx0,b.vy0,b.omega0].some(v=>(v??0)!==0)),
  hasSpring=(p.springs||[]).some(v=>!v.suppressed&&joints.has(v.joint)&&v.stiffness>0)||
    (p.connectors||[]).some(v=>!v.suppressed&&bodies.has(v.A)&&bodies.has(v.B)&&((v.stiffness??0)>0||(v.damping??0)>0))||(p.stops||[]).some(v=>!v.suppressed&&joints.has(v.joint)&&v.stiffness>0);
 if(!hasLoads&&!hasSpring&&!hasInitial&&!(typeof gContactHasActive==='function'&&gContactHasActive(m)))return 'kinematics';
 const drivers=gDriveList(m);if(!drivers.length)return 'forward';
 // Loads on a partially driven mechanism govern its remaining coordinates.
 // The geometric rank here is a routing decision only: the integrator verifies
 // closure, independent driver rows, and regularity at the actual starting pose.
 const l=gLayout(m),c=gConstraints(m,l,l.q0),assembled=gpAbs(c.r)>1e-8?gSolve(m,l,l.q0):null;
 const rank=assembled?.ok?assembled.rank:gRankInfo(c.J,l.q0.length).rank;
 return drivers.length<l.q0.length-rank?'forward':'inverse';
}
function gPhysicsCheck(m){
 if(typeof gMotionProfilesCheck==='function')gMotionProfilesCheck(m);
 if(typeof gBearingCheck==='function')gBearingCheck(m);
 const finite=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e12,suppressed=v=>v.suppressed===undefined||typeof v.suppressed==='boolean';
 for(const b of m.bodies||[]){
  for(const f of ['mass','comX','comY','inertia','vx0','vy0','omega0'])if(b[f]!==undefined&&(!finite(b[f])||((f==='mass'||f==='inertia')&&b[f]<0)))throw Error('Invalid '+f+' for '+b.id+'. Supply finite SI mass/inertia and local mm COM.');
  if(b.id==='G'&&[b.vx0,b.vy0,b.omega0].some(v=>(v??0)!==0))throw Error('Ground initial velocity must be zero.');
 }
 function checkProfile(v){
  const p=v.profile;if(p===undefined)return;
  if(!p||typeof p!=='object'||Array.isArray(p)||!gLoadProfileTypes.includes(p.type)||!['startScale','endScale','frequency','phase','bias','amplitude'].every(k=>p[k]===undefined||finite(p[k]))||(p.frequency!==undefined&&p.frequency<0))throw Error('Invalid load profile. Use constant, ramp, or harmonic with nonnegative frequency (Hz).');
 }
 if(m.physics===undefined)return m;
 const p=m.physics;
 if(!p||typeof p!=='object'||Array.isArray(p))throw Error('Invalid physics settings.');
 if(p.mode!==undefined&&!gPhysicsModes.includes(p.mode))throw Error('Invalid analysis mode.');
 if(p.singularityPolicy!==undefined&&!['strict','branch'].includes(p.singularityPolicy))throw Error('Invalid singularity policy. Use strict or branch.');
 if(p.duration!==undefined&&(!finite(p.duration)||p.duration<1e-6||p.duration>1e8))throw Error('Motion duration must be between 0.000001 and 100000000 s.');
 if(p.law!==undefined&&!gPhysicsLaws.includes(p.law))throw Error('Invalid motion law.');
 if(p.gravity!==undefined&&(!Array.isArray(p.gravity)||p.gravity.length!==2||!p.gravity.every(finite)))throw Error('Gravity must be a finite [gx, gy] vector in m/s².');
 if(p.loads!==undefined){
  if(!Array.isArray(p.loads)||p.loads.length>200)throw Error('Limit: 200 applied body loads.');
  const ids=new Set();
  for(const v of p.loads){
   if(!v||!suppressed(v)||typeof v.body!=='string'||!m.bodies.some(b=>b.id===v.body&&b.id!=='G')||(v.id!==undefined&&(typeof v.id!=='string'||!v.id||ids.has(v.id)))||!['x','y','fx','fy','torque'].every(k=>v[k]===undefined||finite(v[k]))||v.frame!==undefined&&!['global','local'].includes(v.frame))throw Error('Invalid body point load.');
   checkProfile(v);if(v.id!==undefined)ids.add(v.id);
  }
 }
 if(p.efforts!==undefined){
  if(!Array.isArray(p.efforts)||p.efforts.length>50)throw Error('Limit: 50 applied joint efforts.');
  const ids=new Set();
  for(const v of p.efforts){if(!v||!suppressed(v)||typeof v.joint!=='string'||ids.has(v.joint)||!m.joints.some(j=>j.id===v.joint&&(j.type==='R'||j.type==='P'))||!finite(v.effort))throw Error('Invalid joint effort. Use one signed Nm (R) or N (P) effort per non-fixed joint.');checkProfile(v);if(v.controller!==undefined)gControllerCheck(v.controller);ids.add(v.joint)}
 }
 if(p.resistances!==undefined){
  if(!Array.isArray(p.resistances)||p.resistances.length>50)throw Error('Limit: 50 joint resistance definitions.');
  const ids=new Set();
  for(const v of p.resistances){if(!v||!suppressed(v)||typeof v.joint!=='string'||ids.has(v.joint)||!m.joints.some(j=>j.id===v.joint&&(j.type==='R'||j.type==='P'))||!['coulomb','viscous'].every(k=>v[k]===undefined||finite(v[k])&&v[k]>=0))throw Error('Invalid joint resistance. Use nonnegative kinetic Coulomb and viscous coefficients on distinct R/P joints.');ids.add(v.joint)}
 }
 if(p.springs!==undefined){
  if(!Array.isArray(p.springs)||p.springs.length>50)throw Error('Limit: 50 joint springs.');
  const ids=new Set();
  for(const v of p.springs){
   if(!v||!suppressed(v)||typeof v.joint!=='string'||ids.has(v.joint)||!m.joints.some(j=>j.id===v.joint&&(j.type==='R'||j.type==='P'))||!finite(v.stiffness)||v.stiffness<0||!finite(v.rest))throw Error('Invalid joint spring. Use nonnegative stiffness (N/m or Nm/rad) and absolute rest coordinate (mm or deg) on one R/P joint.');
   ids.add(v.joint);
  }
 }
 if(p.stops!==undefined){
  if(!Array.isArray(p.stops)||p.stops.length>50)throw Error('Limit: 50 joint end stops.');
  const ids=new Set();
  for(const v of p.stops){
   if(!v||!suppressed(v)||typeof v.joint!=='string'||ids.has(v.joint)||!m.joints.some(j=>j.id===v.joint&&(j.type==='R'||j.type==='P'))||!['min','max','stiffness','damping'].every(k=>finite(v[k]))||v.min>=v.max||v.stiffness<=0||v.damping<0)throw Error('Invalid compliant stop. Use one R/P joint, min < max (deg/mm), positive SI stiffness and nonnegative SI damping.');
   ids.add(v.joint);
  }
 }
 if(typeof gGearCheck==='function')gGearCheck(m);
 if(typeof gContactCheck==='function')gContactCheck(m);
 if(p.connectors!==undefined){
  if(!Array.isArray(p.connectors)||p.connectors.length>200)throw Error('Limit: 200 axial connectors.');
  const bodies=new Set(m.bodies.map(b=>b.id)),ids=new Set();
  for(const v of p.connectors){
   if(!v||!suppressed(v)||typeof v.id!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,30}$/.test(v.id)||ids.has(v.id)||(v.name!==undefined&&typeof v.name!=='string')||v.A===v.B||!bodies.has(v.A)||!bodies.has(v.B)||!['ax','ay','bx','by','rest','stiffness','damping'].every(k=>finite(v[k]))||v.rest<0||v.stiffness<0||v.damping<0||(v.type!==undefined&&!['spring','cable'].includes(v.type)))throw Error('Invalid axial connector. Use type spring or cable, two distinct bodies, local anchors and rest length (mm), and nonnegative stiffness/damping (SI).');
   ids.add(v.id);
  }
 }
 return m;
}
const gpDot=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s};
const gpAbs=a=>a.reduce((s,v)=>Math.max(s,Math.abs(v)),0);
const gpCross=(a,b)=>a[0]*b[1]-a[1]*b[0];
const gpRot=(a,v)=>[Math.cos(a)*v[0]-Math.sin(a)*v[1],Math.sin(a)*v[0]+Math.cos(a)*v[1]];
// A joint coordinate is natively rad (R) or GL-scaled length (P).
// Rest coordinates are unwrapped degrees/mm in the model; output energy SI.
function gJointSpringStats(def,j,coord,speed){
 if(!def||def.suppressed||def.stiffness===0)return {springEffort:0,springPotential:0,springPower:0};
 const deformation=j.type==='R'?coord-def.rest*GDEG:(coord*GL-def.rest)/1000,effort=-def.stiffness*deformation;
 return {springEffort:effort,springPotential:.5*def.stiffness*deformation**2,springPower:effort*speed};
}
// Unilateral compliant (not rigid) end stops. With penetration z>0,
// contact on either bound is the inward scalar max(0,k*z+c*zdot). The
// effective dissipative component is the difference from the elastic
// force -k*z; clipping on rapid unloading cannot create adhesive force.
// Its power <= 0 even when clipped: then zdot < -k*z/c, Vdot < 0 and
// the lost elastic energy is accounted for as effective dissipation.
function gJointStopStats(def,j,coord,speed){
 const empty={stopEffort:0,stopPenetration:0,stopSide:null,stopPotential:0,stopPower:0,stopElasticPower:0,stopDampingPower:0,stopDampingEffort:0};
 if(!def||def.suppressed)return empty;
 const scale=j.type==='R'?GDEG:1/1000,s=j.type==='R'?coord:coord*GL/1000,min=def.min*scale,max=def.max*scale,side=s>max?1:s<min?-1:0;
 if(!side)return empty;
 const z=side===1?s-max:min-s,zdot=side*speed,elastic=-side*def.stiffness*z,
  effort=-side*Math.max(0,def.stiffness*z+def.damping*zdot),damping=effort-elastic;
 return {stopEffort:effort,stopPenetration:z,stopSide:side===1?'max':'min',stopPotential:.5*def.stiffness*z*z,stopPower:effort*speed,stopElasticPower:elastic*speed,stopDampingPower:damping*speed,stopDampingEffort:damping};
}
// A two-point connector applies equal and opposite forces at actual local
// anchors. Translation and lever-arm torque are computed by the SAME wrench
// helper as point loads. It does not constrain DOF. Positive scalar effort
// is force along A→B acting on B (compression positive, tension negative).
// The optional tension-only cable is an extensible, straight axial element;
// it never constrains the DOF and is not an inextensible rope or pulley.
// Elastic energy V = 1/2*k*max(0,extension)^2. In extension, the total
// tension T=max(0,k*extension+c*speed). The non-elastic signed effort is
// total-minus-elastic (including rapid-unloading clipping), so its power
// is always non-positive. At slack/coincidence there is no axial force.
function gPhysicsConnectors(m,l,q,qd,wrench,record=true){
 const result={},rows=[];let potential=0,powerSpring=0,powerResistance=0;
 if(!m.physics.connectors?.length)return {result,potential,powerSpring,powerResistance,rows};
 const Ls=GL/1000,active=new Set(gActiveBodies(m).map(b=>b.id));
 function pt(id,x,y){
  const pose=gPose(l,q,id),r=gpRot(pose[2],[x/1000,y/1000]),i=l.map.get(id),v=i===undefined?[0,0,0]:qd.slice(i,i+3);
  return {r,i,p:[pose[0]*Ls+r[0],pose[1]*Ls+r[1]],v:[v[0]*Ls-v[2]*r[1],v[1]*Ls+v[2]*r[0]]};
 }
 for(const c of m.physics.connectors||[]){
  if(c.suppressed||!active.has(c.A)||!active.has(c.B))continue;
  const A=pt(c.A,c.ax,c.ay),B=pt(c.B,c.bx,c.by),d=B.p.map((v,i)=>v-A.p[i]),dv=B.v.map((v,i)=>v-A.v[i]),length=Math.hypot(...d),rest=c.rest/1000,extension=length-rest,cable=c.type==='cable';
  let speed=null,elastic=0,damping=0,F=[0,0];
  // Unlike a bilateral preloaded spring, a slack cable can safely have
  // coincident anchors. Its extension rate remains undefined exactly there.
  if(cable){
   if(length>0){
    const u=d.map(x=>x/length);speed=gpDot(dv,u);
    if(extension>0){
     elastic=-c.stiffness*extension;
     const tension=Math.max(0,c.stiffness*extension+c.damping*speed);
     damping=-tension-elastic;F=u.map(x=>-x*tension);
     // Stage-level explicit time-step restriction for active cables,
     // including radial elasticity/damping and transverse tensile stiffness.
     const gradient=axis=>{
      const row=Array(q.length).fill(0);
      for(const [p,sign] of [[A,-1],[B,1]])if(p.i!==undefined){row[p.i]=sign*Ls*axis[0];row[p.i+1]=sign*Ls*axis[1];row[p.i+2]=sign*gpCross(p.r,axis)}
      return row;
     };
     rows.push({gradient:gradient(u),stiffness:c.stiffness,damping:c.damping});
     if(tension>0)rows.push({gradient:gradient([-u[1],u[0]]),stiffness:tension/length,damping:0});
    }
   }
  }else if(length<=1e-12){
   // Zero-rest undamped spring has well-defined vector force -k*d.
   if(c.stiffness*rest!==0||c.damping!==0)throw Error('Spring-damper '+(c.name||c.id)+' has coincident anchors; axial direction undefined.');
   elastic=-c.stiffness*length;F=d.map(v=>-c.stiffness*v);
  }else{
   const u=d.map(x=>x/length);speed=gpDot(dv,u);elastic=-c.stiffness*extension;damping=-c.damping*speed;F=u.map(v=>v*(elastic+damping));
  }
  const V=.5*c.stiffness*(cable?Math.max(0,extension):extension)**2,Ps=speed===null?gpDot(F,dv):elastic*speed,Pd=speed===null?0:damping*speed,effort=elastic+damping;
  wrench(c.A,A.r,-F[0],-F[1]);wrench(c.B,B.r,F[0],F[1]);
  potential+=V;powerSpring+=Ps;powerResistance+=Pd;
  if(record)result[c.id]={length,extension,speed,springEffort:elastic,dampingEffort:damping,effort,forceX:F[0],forceY:F[1],potential:V,springPower:Ps,dampingPower:Pd,power:Ps+Pd,tension:Math.max(0,-effort),slack:cable?Math.max(0,-extension):null,loaded:cable?Number(effort<0):null};
 }
 return {result,potential,powerSpring,powerResistance,rows};
}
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
 const gearMap=new Map(gActiveGears(m).map(g=>['gear:'+g.id,g]));
 function spin(id){const i=l.map.get(id);return i===undefined?0:qd[i+2]}
 return meta.map(tag=>{
  const [id,k]=tag.split(' ');
  if(k!=='coupling')return info(jMap.get(id))[k];
  const g=gearMap.get(id);if(gTransmissionKind(g)!=='cam')return 0;
  const a=jMap.get(g.jointA),b=jMap.get(g.jointB),theta=gPose(l,q,a.B)[2]-gPose(l,q,a.A)[2],
   omega=spin(a.B)-spin(a.A),f=gCamProfile(g,theta);
  // Jdot*qdot for [P(q)-f(theta(q))]/GL, including rotating guide.
  return info(b).drive-f.curvatureMmPerRad2/GL*omega*omega;
 });
}
function gPhysicsBodyKinematics(b,l,q,qd,qdd){
 const Ls=GL/1000,p=gPose(l,q,b.id),i=l.map.get(b.id),vel=i===undefined?[0,0,0]:qd?.slice(i,i+3),acc=i===undefined?[0,0,0]:qdd?.slice(i,i+3),r=gpRot(p[2],[(b.comX||0)/1000,(b.comY||0)/1000]);
 const origin=[p[0]*Ls,p[1]*Ls],com=[origin[0]+r[0],origin[1]+r[1]];
 return {x:origin[0],y:origin[1],theta:p[2],vx:vel?vel[0]*Ls:null,vy:vel?vel[1]*Ls:null,omega:vel?vel[2]:null,ax:acc?acc[0]*Ls:null,ay:acc?acc[1]*Ls:null,alpha:acc?acc[2]:null,comX:com[0],comY:com[1],
  comVx:vel?vel[0]*Ls-vel[2]*r[1]:null,comVy:vel?vel[1]*Ls+vel[2]*r[0]:null,comAx:acc&&vel?acc[0]*Ls-acc[2]*r[1]-vel[2]**2*r[0]:null,comAy:acc&&vel?acc[1]*Ls+acc[2]*r[0]-vel[2]**2*r[1]:null,
  mass:b.id==='G'?null:b.mass,inertia:b.id==='G'?null:b.inertia,forceX:null,forceY:null,torque:null,inertiaFx:null,inertiaFy:null,inertiaTorque:null};
}
// Gear/belt multiplier is torque on B's rotary coordinate. Cam multiplier
// is conjugate to P/GL; divide by Ls (m) to obtain force. The input
// torque is minus the profile slope in m/rad times the output force.
// These are ideal coordinate efforts, NOT actual tooth or cam normal loads.
function gGearOutputs(m,c,speed,multiplier=()=>null,l=null,q=null){
 const out={},Ls=GL/1000,byId=new Map(m.joints.map(j=>[j.id,j]));
 for(const g of gActiveGears(m)){
  const i=c.meta.indexOf('gear:'+g.id+' coupling'),lambda=multiplier('gear:'+g.id,'coupling'),speedA=speed(g.jointA),vB=speed(g.jointB),kind=gTransmissionKind(g),unique=lambda!==null;
  if(kind==='cam'){
   const a=byId.get(g.jointA),theta=l&&q?gPose(l,q,a.B)[2]-gPose(l,q,a.A)[2]:null,
    f=Number.isFinite(theta)?gCamProfile(g,theta):null,
    forceB=unique?lambda/Ls:null,torqueA=unique&&f?-f.slopeMmPerRad*forceB/1000:null;
   out[g.id]={kind,unique,torqueA,forceB,torqueB:null,speedA,speedB:null,followerSpeed:vB,
    powerA:torqueA===null?null:torqueA*speedA,powerB:forceB===null?null:forceB*vB,
    ratio:null,phase:g.phase,closureError:null,camClosureMm:i<0?null:Math.abs(c.r[i])*GL,
    angleDeg:f?.angleDeg??null,displacementMm:f?.displacementMm??null,liftMm:f?.liftMm??null,
    slopeMmPerRad:f?.slopeMmPerRad??null,curvatureMmPerRad2:f?.curvatureMmPerRad2??null};
  }else{
   const torqueB=lambda,torqueA=lambda===null?null:-g.ratio*lambda;
   out[g.id]={kind,torqueA,torqueB,powerA:torqueA===null?null:torqueA*speedA,powerB:torqueB===null?null:torqueB*vB,unique,ratio:g.ratio,phase:g.phase,closureError:i<0?null:Math.abs(c.r[i]),speedA,speedB:vB};
  }
 }
 return out;
}
/* Joint wrench on B, at its joint anchor. The ideal reaction excludes the
   known and prescribed joint coordinate actions. For P, those contributions
   are forces along the moving guide; for R, they are couples. Ideal
   transmission efforts are generalized joint actions, NOT surface loads. Never reconstruct
   missing dual rows from the arbitrary minimum-norm solution. */
function gPopulateJointWrenches(m,l,q,joints,drivers,gears){
 const sum=(...xs)=>xs.every(Number.isFinite)?xs.reduce((a,b)=>a+b,0):null;
 const term=(a,c)=>Number.isFinite(a)?a*c:Math.abs(c)<1e-14?0:null;
 const driveSet=new Set(gDriveList(m).map(d=>d.joint));
 for(const j of gActiveJoints(m)){
  const r=joints[j.id];if(!r)continue;
  const servo=driveSet.has(j.id)?r.effort:0;
  const activeGearTerms=[];for(const g of gActiveGears(m)){
   if(g.jointA===j.id)activeGearTerms.push(gears?.[g.id]?.torqueA??null);
   if(g.jointB===j.id)activeGearTerms.push((gTransmissionKind(g)==='cam'?gears?.[g.id]?.forceB:gears?.[g.id]?.torqueB)??null);
  }
  const effort=j.type==='F'?0:sum(r.userEffort,r.resistanceEffort,r.springEffort,r.stopEffort,servo);
  r.totalAxial=null;r.totalNormal=null;r.driveAxial=null;
  if(j.type==='P'){
   const theta=gPose(l,q,j.A)[2]+j.axis*GDEG,c=Math.cos(theta),s=Math.sin(theta);
   const axial=sum(effort,...activeGearTerms);
   r.totalAxial=axial;r.totalNormal=r.normal;r.driveAxial=servo;
   r.totalFx=sum(term(axial,c),term(r.normal,-s));
   r.totalFy=sum(term(axial,s),term(r.normal,c));
   r.totalTorque=r.torque;
  }else{
   r.totalFx=r.fx;r.totalFy=r.fy;
   r.totalTorque=j.type==='F'?r.torque:sum(effort,...activeGearTerms);
  }
  r.totalUnique=[r.totalFx,r.totalFy,r.totalTorque].every(Number.isFinite);
 }
}
function gPhysicsFrame(m,gr,i,mode=gResolvedPhysicsMode(m)){
 const p=m.physics,bodies=gActiveBodies(m),joints=gActiveJoints(m),l=gr.l,s=gr.frames[i],q=s.q,Ls=GL/1000,n=q.length,ds=gDriveList(m),programmed=gr.kind==='programmed'||gProgrammedMotion(m),
  progress=programmed?(s.progress??Math.max(0,Math.min(1,s.time/p.duration))):gr.frames.length===1&&!ds.length?0:Math.max(0,Math.min(1,i/Math.max(1,m.drive.steps-1))),
  t=programmed?progress:gMotionTime(progress,p.law),schedule=gMotionTargets(m,t,ds),rate=gMotionRates(t,p.law,p.duration),
  inputs=s.inputs||schedule.inputs,c=gConstraints(m,l,q,inputs),factor=gPhysicsFactor(c.J,n),jointMap=new Map(joints.map(j=>[j.id,j])),driveMap=new Map(ds.map(d=>[d.joint,d])),
  b1=c.meta.map(tag=>{const [id,k]=tag.split(' '),d=driveMap.get(id);if(k!=='drive'||!d)return 0;const velocity=programmed?schedule.rates[id].velocity:(d.end-d.start)*rate.du;return velocity*(jointMap.get(id).type==='R'?GDEG:1/GL)}),
  b2=c.meta.map(tag=>{const [id,k]=tag.split(' '),d=driveMap.get(id);if(k!=='drive'||!d)return 0;const acceleration=programmed?schedule.rates[id].acceleration:(d.end-d.start)*rate.ddu;return acceleration*(jointMap.get(id).type==='R'?GDEG:1/GL)});
 const result={ok:false,time:t*p.duration,progress,reason:'',body:{},joint:{},driver:{},load:{},connector:{},gear:{},kinetic:null,potential:null,springPotential:null,powerSpring:null,stopPotential:null,powerStop:null,powerExternal:null,powerDriver:null,powerBalance:null,powerConstraint:null,powerInertia:null,powerGravity:null,powerResistance:null,closureError:gpAbs(c.r),residual:null,forceResidual:null,torqueResidual:null,velocityResidual:null,accelerationResidual:null,redundantRows:c.J.length-factor.rank,mode};
 let qd=null,qdd=null;
 function bodyKinematics(){for(const b of bodies)result.body[b.id]=gPhysicsBodyKinematics(b,l,q,qd,qdd)}
 const fail=why=>{result.reason=why;bodyKinematics();return result};
 if(!q.every(Number.isFinite)||result.closureError>1e-8||s.ok===false)return fail('Unclosed mechanism; motion/forces not defined.');
 if(mode==='kinematics'&&s.positionOnly&&gr.singularityPolicy==='branch'){
  result.ok=true;result.positionOnly=true;result.reason='Verified branch-event position only; instantaneous rates and forces are not reported.';bodyKinematics();return result;
 }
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
  jointRates.set(j.id,{grad,speed,coord:row<0?null:jointRows.r[row]});
  result.joint[j.id]={fx:null,fy:null,torque:null,normal:null,effort:null,unique:false,userEffort:null,speed,resistanceEffort:null,resistancePower:null,springEffort:null,springPotential:null,springPower:null,stopEffort:null,stopPenetration:null,stopSide:null,stopPotential:null,stopPower:null,stopElasticPower:null,stopDampingPower:null,stopDampingEffort:null};
 }
 for(const d of ds){
  const j=jointMap.get(d.joint),{speed}=jointRates.get(j.id);
  result.driver[j.id]={effort:null,unit:j.type==='R'?'N·m':'N',power:null,speed,unique:false,userEffort:null,totalEffort:null};
 }
 if(mode==='kinematics'){result.gear=gGearOutputs(m,c,id=>jointRates.get(id)?.speed??null,()=>null,l,q);result.ok=true;return result}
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
  const k=result.body[load.body],r=gpRot(k.theta,[load.x/1000,load.y/1000]),scale=gLoadMultiplier(load.profile,t*p.duration,p.duration),base=[load.fx*scale,load.fy*scale],F=load.frame==='local'?gpRot(k.theta,base):base,tau=load.torque*scale;wrench(load.body,r,...F,tau);
  result.load[load.id]={forceX:F[0],forceY:F[1],torque:tau,scale};
 }
 // Actuator effort is a signed generalized wrench pair, not a one-body force.
 // The engine's drive row includes the reaction torque of a rotating P guide.
 const known=new Map(p.efforts.filter(v=>!v.suppressed&&!gIsSuppressed(m,'joint:'+v.joint)).map(v=>[v.joint,v])),resistance=new Map(p.resistances.filter(v=>!v.suppressed&&!gIsSuppressed(m,'joint:'+v.joint)).map(v=>[v.joint,v]));
 const springs=new Map((p.springs||[]).filter(v=>!v.suppressed).map(v=>[v.joint,v])),stops=new Map((p.stops||[]).filter(v=>!v.suppressed).map(v=>[v.joint,v]));
 let powerResistance=0,springPotential=0,powerSpring=0,stopPotential=0,powerStop=0;
 for(const j of joints.filter(j=>j.type!=='F')){
  const {grad,speed,coord}=jointRates.get(j.id),r=resistance.get(j.id),sp=gJointSpringStats(springs.get(j.id),j,coord,speed),st=gJointStopStats(stops.get(j.id),j,coord,speed);
  // Kinetic Coulomb friction opposes motion; at zero speed no kinetic
  // Coulomb effort is assigned (static friction is not modeled).
  const coulombSign=Math.abs(speed)<=1e-10?0:Math.sign(speed),drag=r?-(r.coulomb*coulombSign+r.viscous*speed):0;
  const ctrl=gJointEffortStats(known.get(j.id),j,coord,speed,t*p.duration,p.duration),lambda=(ctrl.userEffort+drag+sp.springEffort+st.stopEffort)*(j.type==='R'?1:Ls);
  if(grad)grad.forEach((v,k)=>Q[k]+=v*lambda);
  const jv=result.joint[j.id];jv.resistanceEffort=drag;jv.resistancePower=drag*speed;powerResistance+=jv.resistancePower;Object.assign(jv,sp,st,ctrl);
  springPotential+=sp.springPotential;powerSpring+=sp.springPower;stopPotential+=st.stopPotential;powerStop+=st.stopElasticPower;powerResistance+=st.stopDampingPower;
 }
 try{
  const cx=gPhysicsConnectors(m,l,q,qd,wrench);result.connector=cx.result;springPotential+=cx.potential;powerSpring+=cx.powerSpring;powerResistance+=cx.powerResistance;
  const ct=typeof gContactEvaluate==='function'?gContactEvaluate(m,l,q,qd,wrench,true):{result:{},potential:0,powerElastic:0,powerResistance:0};result.contact=ct.result;result.contactPotential=ct.potential;result.powerContact=ct.powerElastic;potential+=ct.potential;powerResistance+=ct.powerResistance;
 }catch(e){return fail(e.message)}
 result.springPotential=springPotential;result.powerSpring=powerSpring;result.stopPotential=stopPotential;result.powerStop=powerStop;potential+=springPotential+stopPotential;result.powerResistance=powerResistance;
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
  jv.effort=le===null?null:le/(j.type==='R'?1:Ls);jv.userEffort=jv.userEffort??0;
  const d=result.driver[j.id];
  if(d){d.effort=jv.effort;d.unique=le!==null;d.userEffort=jv.userEffort;d.totalEffort=d.effort===null?null:d.effort+d.userEffort;d.power=d.effort===null?null:d.effort*d.speed}
 }
 result.gear=gGearOutputs(m,c,id=>jointRates.get(id)?.speed??null,multiplier,l,q);
 gPopulateJointWrenches(m,l,q,result.joint,result.driver,result.gear);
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
  const good=frames.filter(x=>x.ok).length,positionOnly=frames.filter(x=>x.positionOnly).length,initialInput=gActiveBodies(model).some(b=>b.id!=='G'&&[b.vx0,b.vy0,b.omega0].some(v=>(v??0)!==0));
  return {frames,complete:good===frames.length&&gr.complete!==false,message:good+'/'+frames.length+' valid '+(mode==='kinematics'?'kinematics':mode==='quasistatic'?'quasi-static':'inverse dynamics')+' frames. '+(good<frames.length?'Invalid/singular results are not extrapolated.':mode!=='kinematics'&&frames.some(x=>x.redundantRows)?'Redundant reactions are reported only if uniquely identifiable.':'')+(positionOnly?' '+positionOnly+' position-only samples near verified branch events; derivatives omitted.':'')+(initialInput?' Prescribed motion sets initial velocities; entered body velocities apply only to forward dynamics.':''),mode,positionOnlyFrames:positionOnly,requestedMode:model.physics.mode};
 }catch(e){return {frames:[],complete:false,message:'Physics analysis failed: '+(e?.message||String(e))}}
}
