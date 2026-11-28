"use strict";
/* Constraint-spectrum diagnostics, not a second solver.
   Same scaling as gConstraints: q=(x_mm/GL,y_mm/GL,theta_rad), GL=100 mm.
   Translation residuals are divided by GL; angular residuals are radians.
   The spectrum depends on this coordinate scaling and chosen body origins.
   It is not a mass-weighted condition number, mechanical advantage, or proof
   of singularity/branch safety. Nullity is distinct from spectral deficiency. */
const gDiagnosticRankTolerance=1e-8;

/* Direct one-sided cyclic Jacobi SVD; never square the condition number by
   forming J^T J. The rectangular transpose minimizes the number of columns
   to orthogonalize. Return exactly min(rows,cols) singular values, largest
   first, not the structural null-space zeros that every wide matrix has.
   A relative rank tolerance is used for diagnostics only, not solver control. */
function gJacobianSpectrum(J,nCols=J[0]?.length??0){
 const rows=J.length,cols=nCols,k=Math.min(rows,cols);
 if(!Number.isInteger(cols)||cols<0||!J.every(r=>r.length===cols))throw Error('Invalid Jacobian shape.');
 let scale=0;
 for(const r of J)for(const x of r){if(!Number.isFinite(x))throw Error('Nonfinite Jacobian.');scale=Math.max(scale,Math.abs(x))}
 const summarize=(values,normalized,converged,sweeps)=>{
  const max=values[0]??null,min=values[k-1]??null;
  const rank=normalized.filter(s=>s>gDiagnosticRankTolerance*(normalized[0]||0)).length;
  const ratio=k?(normalized[0]>0?normalized[k-1]/normalized[0]:0):null;
  const fullRank=rank===k;
  return {rows,cols,values,max,min,ratio,condition:k&&fullRank?1/ratio:null,
   rank,nullity:cols-rank,redundantRows:rows-rank,fullRank,
   rankTolerance:gDiagnosticRankTolerance,converged,sweeps};
 };
 if(!k||!scale){const z=Array(k).fill(0);return summarize(z,z,true,0)}
 const sqrt=Math.sqrt,hypot=Math.hypot,width=k,height=Math.max(rows,cols),a=Array.from({length:width},(_,j)=>
  Float64Array.from({length:height},(_,i)=>(rows>=cols?J[i][j]:J[j][i])/scale));
 // Stop tiny round-off-only columns from chasing their arbitrary null-space
 // basis. This floor is far below the diagnostic rank threshold.
 const zero2=Number.EPSILON**2;
 const orthogonalityTolerance=16*Number.EPSILON*sqrt(height);
 let sweeps=0,converged=false;
 for(;sweeps<60;sweeps++){
  let rotations=0;
  for(let i=0;i<width;i++)for(let j=i+1;j<width;j++){
   const x=a[i],y=a[j];let aa=0,bb=0,ab=0;
   for(let t=0;t<height;t++){const u=x[t],v=y[t];aa+=u*u;bb+=v*v;ab+=u*v}
   if(aa<=zero2||bb<=zero2||Math.abs(ab)<=orthogonalityTolerance*sqrt(aa*bb))continue;
   const tau=(bb-aa)/(2*ab),t=(tau<0?-1:1)/(Math.abs(tau)+hypot(1,tau));
   const c=1/hypot(1,t),s=c*t;
   for(let h=0;h<height;h++){const u=x[h],v=y[h];x[h]=c*u-s*v;y[h]=s*u+c*v}
   rotations++;
  }
  if(!rotations){converged=true;sweeps++;break}
 }
 const normalized=a.map(c=>sqrt(c.reduce((s,v)=>s+v*v,0))).sort((a,b)=>b-a);
 return summarize(normalized.map(s=>s*scale),normalized,converged,sweeps);
}

/* Evaluate the exact same active rows as the solver at an emitted frame.
   A recorded target is preferable to a reconstructed angle/displacement.
   For externally-created frames lacking targets, the derivative of each
   driver row is independent of its constant target; only the residual is
   unknown, so never report a synthesized residual as measured closure. */
function gFrameDiagnostics(m,l,frame){
 const invalid=reason=>({valid:false,reason,physical:null,driven:null});
 try{
  if(!frame||frame.ok===false||!Array.isArray(frame.q)||frame.q.length!==l.q0.length||!frame.q.every(Number.isFinite))return invalid('No finite solved configuration.');
  const q=frame.q,drivers=gDriveList(m),inputs=Object.create(null);
  let targetSource=drivers.length?'recorded':'none';
  for(const d of drivers){
   if(Number.isFinite(frame.inputs?.[d.joint]))inputs[d.joint]=frame.inputs[d.joint];
   else if(drivers.length===1&&Number.isFinite(frame.drive)&&frame.time===undefined)inputs[d.joint]=frame.drive;
   else {
    targetSource='configuration';
    const j=m.joints.find(j=>j.id===d.joint),A=gPose(l,q,j.A),B=gPose(l,q,j.B);
    if(j.type==='R')inputs[j.id]=(B[2]-A[2])/GDEG;
    else {const p=gWorld(A,j.ax,j.ay),b=gWorld(B,j.bx,j.by),angle=A[2]+j.axis*GDEG;inputs[j.id]=GL*((b[0]-p[0])*Math.cos(angle)+(b[1]-p[1])*Math.sin(angle))}
   }
  }
  const base=gConstraints(m,l,q,null),aug=drivers.length?gConstraints(m,l,q,inputs):base;
  const physical=gJacobianSpectrum(base.J,q.length),driven=drivers.length?gJacobianSpectrum(aug.J,q.length):physical;
  if(!physical.converged||!driven.converged||!physical.values.every(Number.isFinite)||!driven.values.every(Number.isFinite))return invalid('Constraint spectrum did not converge to finite values.');
  const physicalResidual=gMax(base.r),drivenResidual=targetSource==='configuration'?null:gMax(aug.r);
  return {valid:true,physical,driven,driverCount:drivers.length,targetSource,
   physicalResidual,drivenResidual,closureOK:physicalResidual<=1e-8&&(drivenResidual===null||drivenResidual<=1e-8)};
 }catch(e){return invalid(e.message)}
}

/* Compare rank against the largest OBSERVED rank of the same topology in
   this run, or an explicit known nominal rank. A topologically redundant or
   underconstrained system is not called a rank-loss event solely because it
   has a nonzero nullity. Absence of sampled rank loss is not a certification.
   An incomplete solver result remains incomplete, even if all returned
   configurations have well-conditioned Jacobians. No extrapolated frame. */
// Frame cache follows the immutable solution lifetime. Callers must discard
// the solver result when changing the model, as they do for playback/plots.
const gDiagnosticsCache=new WeakMap();
function gDiagnosticCacheEntry(m,result){
 let entry=gDiagnosticsCache.get(result);
 if(!entry||entry.model!==m||entry.source!==result.frames){
  entry={model:m,source:result.frames,frames:[],run:null};gDiagnosticsCache.set(result,entry);
 }
 return entry;
}
function gCachedFrameDiagnostics(m,result,index){
 if(!result||!result.frames?.[index])return {valid:false,reason:'No emitted frame.',physical:null,driven:null};
 const entry=gDiagnosticCacheEntry(m,result);
 return entry.frames[index]??=gFrameDiagnostics(m,result.l||gLayout(m),result.frames[index]);
}
function gRunDiagnostics(m,result,options={}){
 const cache=result&&gDiagnosticCacheEntry(m,result),defaultOptions=Object.keys(options).length===0;
 if(defaultOptions&&cache?.run)return cache.run;
 const frames=(result?.frames||[]).map((_,i)=>gCachedFrameDiagnostics(m,result,i));
 const good=frames.filter(f=>f.valid&&f.closureOK),requestedFrames=m.drive?.steps??frames.length;
 const vals=(kind,key)=>good.map(f=>f[kind][key]).filter(Number.isFinite);
 const min=(kind,key)=>{const a=vals(kind,key);return a.length?Math.min(...a):null};
 const max=(kind,key)=>{const a=vals(kind,key);return a.length?Math.max(...a):null};
 const expectedPhysicalRank=options.expectedPhysicalRank??max('physical','rank'),
       expectedDrivenRank=options.expectedDrivenRank??max('driven','rank');
 let firstRankLoss=null,firstFailure=null,physicalRankLossFrames=0,drivenRankLossFrames=0;
 frames.forEach((d,index)=>{
  const coordinate=result.frames[index].time??result.frames[index].drive??null;
  if(!d.valid||!d.closureOK){firstFailure??={index,sample:index+1,coordinate,reason:d.reason||'Recorded configuration does not satisfy the active constraint residual tolerance.'};return}
  const physicalRankLoss=d.physical.rank<expectedPhysicalRank,drivenRankLoss=d.driven.rank<expectedDrivenRank;
  if(physicalRankLoss)physicalRankLossFrames++;
  if(drivenRankLoss)drivenRankLossFrames++;
  if(physicalRankLoss||drivenRankLoss)firstRankLoss??={index,sample:index+1,coordinate,physical:physicalRankLoss,driven:drivenRankLoss};
 });
 // The rejected frame usually is not returned by the solver. Do not
 // invent its state, singular values or coordinate.
 if(result&&(result.complete===false||frames.length!==requestedFrames)&&!firstFailure)firstFailure={index:null,sample:null,coordinate:null,firstMissingIndex:frames.length,reason:result.message||'Solver stopped before completing the run.'};
 const summary={complete:result?.complete===true&&good.length===requestedFrames,
  requestedFrames,returnedFrames:frames.length,validFrames:good.length,firstFailure,firstRankLoss,
  expectedPhysicalRank,expectedDrivenRank,physicalRankLossFrames,drivenRankLossFrames,
  minPhysicalRatio:min('physical','ratio'),minDrivenRatio:min('driven','ratio'),
  maxPhysicalCondition:max('physical','condition'),maxDrivenCondition:max('driven','condition'),
  minPhysicalRank:min('physical','rank'),minDrivenRank:min('driven','rank'),
  maxPhysicalNullity:max('physical','nullity'),maxDrivenNullity:max('driven','nullity'),
  maxPhysicalRedundantRows:max('physical','redundantRows'),maxDrivenRedundantRows:max('driven','redundantRows'),
  physicalDeficientFrames:good.filter(f=>!f.physical.fullRank).length,drivenDeficientFrames:good.filter(f=>!f.driven.fullRank).length};
 const out={frames,summary};
 if(defaultOptions&&cache)cache.run=out;
 return out;
}
