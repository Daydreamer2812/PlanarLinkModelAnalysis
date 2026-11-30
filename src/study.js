"use strict";
/* Reproducible one-factor design studies. Every case starts from the same
   assembly snapshot (including its initial branch seed) and the normal solver.
   Units: local geometry mm, angular driver degrees, forces/inertia SI.
   Summary metrics are sampled, not continuous extrema or certifications. */
const gStudyLimits=Object.freeze({cases:31,frames:401});
const gStudyFinite=x=>typeof x==='number'&&Number.isFinite(x);
const gStudyClock=()=>typeof performance!=='undefined'?performance.now():Date.now();
const gStudyClone=x=>JSON.parse(JSON.stringify(x));
function gStudyPrepare(input){
 gCheck(input);gPhysicsCheck(input);
 const m=gPhysicsNormalize(gStudyClone(input));
 // Imported assemblies can name marker references explicitly. Match editor
 // normalization's authoritative marker coordinate, before computing scales.
 for(const j of m.joints)for(const side of ['a','b']){
  const b=m.bodies.find(b=>b.id===j[side.toUpperCase()]);
  const p=b?.markers?.find(p=>p.id===j[side+'m']);
  if(p){j[side+'x']=p.x;j[side+'y']=p.y}
 }
 gCheck(m);gPhysicsCheck(m);return m;
}
function gStudyDefinitions(m){
 const list=[];
 const add=(id,group,label,unit,value,min,max,set,note='')=>{
  if(gStudyFinite(value))list.push({id,group,label,unit,value,min,max,set,note});
 };
 const dRange=1e7,physicalMax=1e12;
 for(const d of gDriveList(m)){
  const j=m.joints.find(j=>j.id===d.joint),unit=j.type==='R'?'deg':'mm',group='Motion drivers';
  const motion=d.motion,sync=()=>{const [a,b]=gDriveEndpoints(m,d);d.start=a;d.end=b};
  if(motion?.type==='sinusoidal'){
   for(const [key,label,u,min,max] of [['offset','offset',unit,-dRange,dRange],['amplitude','amplitude',unit,-dRange,dRange],['cycles','cycles per run','1',1e-6,100],['phase','phase','deg',-dRange,dRange]])add('drive:'+j.id+':'+key,group,j.name+' — '+label,u,motion[key],min,max,v=>{motion[key]=v;sync()});
   continue;
  }
  if(motion?.type==='keyframes'){
   for(const [i,pt] of motion.points.entries())add('drive:'+j.id+':key:'+i,group,j.name+' — keyframe '+(i+1)+' (t/T='+pt.t+')',unit,pt.value,-dRange,dRange,v=>{pt.value=v;sync()});
   continue;
  }
  if(motion?.type==='sequence'){
   const syncSequence=()=>{const c=gCompileMotionSequence(motion,m,j.id);d.start=c.points[0].value;d.end=c.points.at(-1).value};
   add('drive:'+j.id+':sequence:start',group,j.name+' — program start',unit,motion.start,-dRange,dRange,v=>{motion.start=v;syncSequence()});
   for(const [i,stage] of motion.stages.entries()){
    const label=j.name+' — stage '+(i+1)+' ',prefix='drive:'+j.id+':sequence:'+i+':';
    if(stage.mode==='move'||stage.mode==='rate')add(prefix+'target',group,label+(stage.basis==='relative'?'increment':'target'),unit,stage.target,-dRange,dRange,v=>{stage.target=v;syncSequence()});
    if(['move','timedRate','hold'].includes(stage.mode))add(prefix+'duration',group,label+'duration','s',stage.duration,1e-6,1e8,v=>{stage.duration=v;syncSequence()});
    if(stage.mode==='rate'||stage.mode==='timedRate')add(prefix+'speed',group,label+'average rate',unit+'/s',stage.speed,stage.mode==='rate'?1e-12:-1e7,1e7,v=>{stage.speed=v;syncSequence()});
    if(stage.mode==='wait'&&stage.condition==='time')add(prefix+'time',group,label+'wait until time','s',stage.time,0,1e8,v=>{stage.time=v;syncSequence()});
    if(stage.mode==='wait'&&stage.condition==='coordinate'){
     const ref=m.joints.find(k=>k.id===stage.joint),refUnit=ref?.type==='R'?'deg':'mm';
     add(prefix+'coordinate',group,label+'wait for '+stage.joint+' coordinate',refUnit,stage.coordinate,-dRange,dRange,v=>{stage.coordinate=v;syncSequence()});
    }
   }
   continue;
  }
  add('drive:'+j.id+':start',group,j.name+' — start',unit,d.start,-dRange,dRange,v=>{d.start=v});
  add('drive:'+j.id+':end',group,j.name+' — end',unit,d.end,-dRange,dRange,v=>{d.end=v});
  add('drive:'+j.id+':span',group,j.name+' — travel range',unit,d.end-d.start,-dRange-d.start,dRange-d.start,v=>{d.end=d.start+v},'Signed end minus start; start remains fixed.');
 }
 const scaleBody=(b,f)=>{
  const pts=b.markers||[];
  for(const p of pts){p.x*=f;p.y*=f}
  if(Array.isArray(b.outline))b.outline=b.outline.map(v=>v.map(x=>x*f));if(gAssetOutline(b))b.appearance.outline=b.appearance.outline.map(v=>v.map(x=>x*f));
  for(const j of m.joints)for(const side of ['a','b'])if(j[side.toUpperCase()]===b.id){
   const p=pts.find(p=>p.id===j[side+'m']);
   if(p){j[side+'x']=p.x;j[side+'y']=p.y}else{j[side+'x']*=f;j[side+'y']*=f}
   if(side==='a'&&Array.isArray(j.travelLimit)){j.travelLimit=j.travelLimit.map(v=>v*f);j.visualGuide=j.travelLimit.slice()}else if(side==='a'&&Array.isArray(j.visualGuide))j.visualGuide=j.visualGuide.map(v=>v*f);
  }
  b.comX*=f;b.comY*=f;
  for(const l of m.physics.loads.filter(l=>l.body===b.id)){l.x*=f;l.y*=f}
  for(const c of m.physics.connectors||[]){if(c.A===b.id){c.ax*=f;c.ay*=f}if(c.B===b.id){c.bx*=f;c.by*=f}}
  for(const c of m.physics.contacts||[]){if(c.body===b.id){c.cx*=f;c.cy*=f;c.radius*=f}if(c.type==='circle-circle'&&c.bodyB===b.id){c.cxB*=f;c.cyB*=f;c.radiusB*=f}}
  for(const ms of m.measurements||[])for(const pt of ms.points||[])if(pt.body===b.id)pt.local=pt.local.map(x=>x*f);
  if(m.probe===b.id&&Array.isArray(m.probeLocal))m.probeLocal=m.probeLocal.map(v=>v*f);
  for(const t of m.traces||[])if(t.body===b.id&&Array.isArray(t.local))t.local=t.local.map(v=>v*f);
 };
 for(const b of gActiveBodies(m).filter(b=>b.id!=='G')){
  const points=[...(b.outline||[]).flat(),...(b.markers||[]).flatMap(p=>[p.x,p.y]),...m.joints.flatMap(j=>j.A===b.id?[j.ax,j.ay]:j.B===b.id?[j.bx,j.by]:[]),b.comX,b.comY,...m.physics.loads.filter(l=>l.body===b.id).flatMap(l=>[l.x,l.y]),...(m.probe===b.id&&Array.isArray(m.probeLocal)?m.probeLocal:[])];
  if(points.some(v=>v!==0))add('body:'+b.id+':scale','Body geometry',b.name+' — local geometry scale','%',100,1,1000,v=>scaleBody(b,v/100),'Scales the profile and visual outlines, local markers, joint anchors, COM, point loads, local probe and trace points about the body origin. Connector and measurement attachments scale too; mass and inertia are held fixed, global initial poses remain branch seeds.');
  add('body:'+b.id+':mass','Mass properties',b.name+' — mass','kg',b.mass,0,physicalMax,v=>{b.mass=v},'Inertia held fixed.');
  add('body:'+b.id+':inertia','Mass properties',b.name+' — central inertia','kg·m²',b.inertia,0,physicalMax,v=>{b.inertia=v},'Mass held fixed.');
  for(const [k,label,unit] of [['vx0','initial Vx','m/s'],['vy0','initial Vy','m/s'],['omega0','initial spin','rad/s']])add('body:'+b.id+':'+k,'Initial state',b.name+' — '+label,unit,b[k]??0,-1e7,1e7,v=>{b[k]=v});
 }
 const p=m.physics;
 add('physics:duration','Analysis settings','Motion duration','s',p.duration,1e-6,1e8,v=>{p.duration=v},'Changes the run horizon; normalized profiles rescale, absolute-second sequence stages do not. A shorter run truncates a sequence.');
 for(const [i,axis] of ['X','Y'].entries())add('physics:gravity:'+axis,'Analysis settings','Gravity '+axis,'m/s²',p.gravity[i],-physicalMax,physicalMax,v=>{p.gravity[i]=v});
 for(const l of p.loads.filter(l=>!gIsSuppressed(m,'load:'+l.id))){
  const b=m.bodies.find(b=>b.id===l.body),label=l.id+' ('+b.name+')',mag=Math.hypot(l.fx,l.fy);
  const angle=mag?Math.atan2(l.fy,l.fx):gStudyFinite(l.directionHint)?l.directionHint*GDEG:0;
  add('load:'+l.id+':force','Applied loads',label+' — force magnitude','N',mag,0,physicalMax,v=>{l.fx=v*Math.cos(angle);l.fy=v*Math.sin(angle)},'Preserves direction '+(angle/GDEG).toFixed(2)+'° in the '+l.frame+' force frame (zero defaults to +X without a stored direction).');
  add('load:'+l.id+':torque','Applied loads',label+' — applied moment','N·m',l.torque,-physicalMax,physicalMax,v=>{l.torque=v});
 }
 for(const l of p.efforts.filter(l=>!gIsSuppressed(m,'effort:'+l.joint))){
  const j=m.joints.find(j=>j.id===l.joint);
  add('effort:'+l.joint,'Applied loads',j.name+(l.controller?' — servo feedforward':' — applied joint effort'),j.type==='R'?'N·m':'N',l.effort,-physicalMax,physicalMax,v=>{l.effort=v});
  if(l.controller){const c=l.controller,R=j.type==='R';for(const [key,unit,min,max,label] of [
   ['kp',R?'N·m/rad':'N/m',0,physicalMax,'Kp'],['kd',R?'N·m·s/rad':'N·s/m',0,physicalMax,'Kd'],
   ['target',R?'deg':'mm',-physicalMax,physicalMax,'target offset'],['amplitude',R?'deg':'mm',-physicalMax,physicalMax,'target amplitude'],
   ['frequency','Hz',0,1e5,'target frequency'],['phase','deg',-physicalMax,physicalMax,'target phase'],['maxEffort',R?'N·m':'N',1e-12,physicalMax,'effort limit']
  ])add('servo:'+l.joint+':'+key,'PD servos',j.name+' — '+label,unit,c[key]??0,min,max,v=>{c[key]=v})}
 }
 for(const l of p.resistances.filter(l=>!gIsSuppressed(m,'resistance:'+l.joint))){
  const j=m.joints.find(j=>j.id===l.joint),rot=j.type==='R';
  add('resistance:'+l.joint+':coulomb','Resistance',j.name+' — kinetic Coulomb',rot?'N·m':'N',l.coulomb,0,physicalMax,v=>{l.coulomb=v});
  add('resistance:'+l.joint+':viscous','Resistance',j.name+' — viscous coefficient',rot?'N·m·s/rad':'N·s/m',l.viscous,0,physicalMax,v=>{l.viscous=v});
 }
 for(const s of p.springs||[]){if(gIsSuppressed(m,'spring:'+s.joint))continue;const j=m.joints.find(j=>j.id===s.joint),rot=j.type==='R';add('spring:'+s.joint+':stiffness','Elastic elements',j.name+' — spring stiffness',rot?'N·m/rad':'N/m',s.stiffness,0,physicalMax,v=>{s.stiffness=v});add('spring:'+s.joint+':rest','Elastic elements',j.name+' — spring rest coordinate',rot?'deg':'mm',s.rest,-1e7,1e7,v=>{s.rest=v})}
 for(const c of p.connectors||[]){if(gIsSuppressed(m,'connector:'+c.id))continue;for(const [key,unit] of [['stiffness','N/m'],['damping','N·s/m'],['rest','mm']])add('connector:'+c.id+':'+key,'Elastic elements',(c.name||c.id)+' — '+(key==='rest'?'unstretched length':key),unit,c[key],0,physicalMax,v=>{c[key]=v},c.type==='cable'?'Tension-only elastic cable. Shorter unstretched length can provide pretension; slack cable transmits no load.':'Bilateral axial spring-damper.')}
 for(const s of p.stops||[]){if(gIsSuppressed(m,'stop:'+s.joint))continue;const j=m.joints.find(j=>j.id===s.joint),rot=j.type==='R';for(const [key,unit,lower] of [['stiffness',rot?'N·m/rad':'N/m',1e-12],['damping',rot?'N·m·s/rad':'N·s/m',0],['min',rot?'deg':'mm',-1e7],['max',rot?'deg':'mm',-1e7]])add('stop:'+s.joint+':'+key,'Travel limits',j.name+' — '+key,unit,s[key],lower,physicalMax,v=>{s[key]=v})}
 for(const j of gActiveJoints(m))if(j.type==='R'&&j.bearing)for(const [key,label] of [['diameter','pin diameter'],['length','bearing engagement']])add('bearing:'+j.id+':'+key,'Pin dimensions',j.name+' — '+label,'mm',j.bearing[key],1e-6,1e7,v=>{j.bearing[key]=v},'Changes nominal pin stress only; no geometric constraint or structural stiffness change.');
 for(const c of p.contacts||[]){if(gIsSuppressed(m,'contact:'+c.id))continue;for(const [key,unit,min,max] of [['radius','mm',1e-6,1e7],...(c.type==='circle-circle'?[['radiusB','mm',1e-6,1e7]]:[]),['stiffness','N/m',1e-12,1e12],['damping','N·s/m',0,1e12],['mu','1',0,10],['slipVelocity','m/s',1e-5,1e4]])add('contact:'+c.id+':'+key,'Compliant contact',(c.name||c.id)+' — '+key,unit,c[key],min,max,v=>{c[key]=v})}
 return list;
}
function gStudyParameters(input){return gStudyDefinitions(gStudyPrepare(input)).map(({set,...meta})=>meta)}
function gStudyRange(start,end,count){
 if(![start,end].every(gStudyFinite)||start===end)throw Error('Enter distinct finite range endpoints.');
 if(!Number.isInteger(count)||count<2||count>gStudyLimits.cases)throw Error('Use 2–'+gStudyLimits.cases+' cases.');
 // Convex combination avoids overflow for very large opposed endpoints.
 return Array.from({length:count},(_,i)=>i===0?start:i===count-1?end:(1-i/(count-1))*start+(i/(count-1))*end);
}
function gStudyCaseModel(input,paramId,value,options={}){
 const m=gStudyPrepare(input),d=gStudyDefinitions(m).find(p=>p.id===paramId);
 if(!d)throw Error('Parameter is not available in the active assembly.');
 if(!gStudyFinite(value)||value<d.min||value>d.max)throw Error('Parameter must be between '+d.min+' and '+d.max+' '+d.unit+'.');
 d.set(value);
 if(options.mode!==undefined&&options.mode!=='model'){
  if(!gPhysicsModes.includes(options.mode))throw Error('Unknown analysis mode.');
  m.physics.mode=options.mode;
 }
 if(options.samples!==undefined){
  if(!Number.isInteger(options.samples)||options.samples<2||options.samples>gStudyLimits.frames)throw Error('Use 2–'+gStudyLimits.frames+' samples per case.');
  m.drive.steps=options.samples;
 }else if(!options.preserveSamples)m.drive.steps=Math.min(m.drive.steps,gStudyLimits.frames);
 gCheck(m);gPhysicsCheck(m);return m;
}
function gStudyProbePoint(m,l,q){
 if(!l||!Array.isArray(q)||!gActiveBodies(m).some(b=>b.id===m.probe))return null;
 const b=m.bodies.find(b=>b.id===m.probe),mark=b.markers?.find(p=>p.id===m.probeMarker),local=Array.isArray(m.probeLocal)&&m.probeLocal.length===2&&m.probeLocal.every(gStudyFinite)?m.probeLocal:mark?[mark.x,mark.y]:[0,0];
 const p=gWorld(gPose(l,q,m.probe),...local).map(v=>v*GL);
 return p.every(gStudyFinite)?p:null;
}
function gStudyPeak(frames,ids,measure){
 if(!frames.length||!ids.length)return null;
 let peak=0;
 for(const f of frames)for(const id of ids){const v=measure(f,id);if(!gStudyFinite(v))return null;peak=Math.max(peak,Math.abs(v))}
 return peak;
}
function gStudyCase(input,paramId,value,options={}){
 const started=gStudyClock(),out={parameter:paramId,label:'',unit:'',value,mode:'',status:'invalid',complete:false,expected:0,solved:0,valid:0,maxResidual:null,minPivot:null,minDrivenRatio:null,minPhysicalRatio:null,probeStrokeX:null,probeStrokeY:null,probeTravel:null,peakRotaryEffort:null,peakLinearEffort:null,peakReaction:null,peakJointLoad:null,peakPinPressure:null,peakServoLinearEffort:null,peakServoRotaryEffort:null,peakServoLinearError:null,peakServoRotaryError:null,servoClippedSampleFraction:null,runtimeMs:null,message:''};
 const finish=()=>{out.runtimeMs=Math.max(0,gStudyClock()-started);return out};
 try{
  const m=gStudyCaseModel(input,paramId,value,options),d=gStudyDefinitions(gStudyPrepare(input)).find(p=>p.id===paramId);
  out.label=d.label;out.unit=d.unit;out.expected=m.drive.steps;out.mode=gResolvedPhysicsMode(m);out.status='failed';
  const result=out.mode==='forward'?gForwardSweep(m):gSweep(m);
  const physics=out.mode==='forward'?result.physics:gPhysicsSweep(m,result);
  const all=result.frames||[],pf=physics?.frames||[],valid=[];out.solved=all.length;
  let maxResidual=null,minPivot=null;
  for(let i=0;i<all.length;i++){
   const f=all[i],p=pf[i];
   if(f.ok&&gStudyFinite(f.res))maxResidual=maxResidual===null?f.res:Math.max(maxResidual,f.res);
   if(f.ok&&gStudyFinite(f.pivot))minPivot=minPivot===null?f.pivot:Math.min(minPivot,f.pivot);
   if(f.ok&&p?.ok)valid.push(i);
  }
  out.valid=valid.length;out.maxResidual=maxResidual;out.minPivot=minPivot;
  out.complete=!!result.complete&&!!physics?.complete&&out.valid===out.expected;
  out.status=out.complete?'complete':out.valid?'partial':'failed';
  out.message=result.message||'';
  if(physics?.message&&physics.message!==out.message)out.message=physics.message.startsWith(out.message)?physics.message:out.message+(out.message?' ':'')+physics.message;
  const points=valid.map(i=>({i,p:gStudyProbePoint(m,result.l,all[i].q)}));
  if(points.length===valid.length&&points.every(x=>x.p)&&points.length){
   let lo=points[0].p.slice(),hi=lo.slice(),distance=0;
   for(let k=0;k<points.length;k++){
    const {i,p}=points[k];for(let n=0;n<2;n++){lo[n]=Math.min(lo[n],p[n]);hi[n]=Math.max(hi[n],p[n])}
    if(k&&i===points[k-1].i+1)distance+=Math.hypot(p[0]-points[k-1].p[0],p[1]-points[k-1].p[1]);
   }
   out.probeStrokeX=hi[0]-lo[0];out.probeStrokeY=hi[1]-lo[1];out.probeTravel=distance;
  }
  if(out.mode!=='kinematics'){
   const ok=valid.map(i=>pf[i]),drivers=gDriveList(m).map(d=>m.joints.find(j=>j.id===d.joint));
   // Report magnitude maxima within each physical dimension. Across the valid
   // samples every target must be identifiable; an unknown is never zero.
   out.peakRotaryEffort=gStudyPeak(ok,drivers.filter(j=>j.type==='R').map(j=>j.id),(f,id)=>f.driver?.[id]?.totalEffort);
   out.peakLinearEffort=gStudyPeak(ok,drivers.filter(j=>j.type==='P').map(j=>j.id),(f,id)=>f.driver?.[id]?.totalEffort);
   const servoIds=(m.physics.efforts||[]).filter(e=>e.controller&&!gIsSuppressed(m,'effort:'+e.joint)).map(e=>e.joint),
    servoR=servoIds.filter(id=>m.joints.find(j=>j.id===id).type==='R'),servoP=servoIds.filter(id=>m.joints.find(j=>j.id===id).type==='P');
   out.peakServoRotaryEffort=gStudyPeak(ok,servoR,(f,id)=>f.joint?.[id]?.controllerEffort);
   out.peakServoLinearEffort=gStudyPeak(ok,servoP,(f,id)=>f.joint?.[id]?.controllerEffort);
   out.peakServoRotaryError=gStudyPeak(ok,servoR,(f,id)=>f.joint?.[id]?.controllerError);
   out.peakServoLinearError=gStudyPeak(ok,servoP,(f,id)=>f.joint?.[id]?.controllerError);
   const clipped=ok.flatMap(f=>servoIds.map(id=>f.joint?.[id]?.controllerSaturation));
   out.servoClippedSampleFraction=clipped.length&&clipped.every(v=>v===0||v===1)?clipped.reduce((a,b)=>a+b,0)/clipped.length:null;
   out.peakReaction=gStudyPeak(ok,gActiveJoints(m).map(j=>j.id),(f,id)=>{const k=f.joint?.[id];return gStudyFinite(k?.fx)&&gStudyFinite(k?.fy)?Math.hypot(k.fx,k.fy):null});
   const joints=gActiveJoints(m),resultant=(f,id)=>{const k=f.joint?.[id];return gStudyFinite(k?.totalFx)&&gStudyFinite(k?.totalFy)?Math.hypot(k.totalFx,k.totalFy):null};
   out.peakJointLoad=gStudyPeak(ok,joints.map(j=>j.id),resultant);
   out.peakPinPressure=gStudyPeak(ok,joints.filter(j=>j.type==='R'&&j.bearing).map(j=>j.id),(f,id)=>{const v=resultant(f,id),b=joints.find(j=>j.id===id).bearing;return v===null?null:v/(b.diameter*b.length)});

  }
  if(options.diagnostics!==false&&typeof gRunDiagnostics==='function'&&all.length){
   try{const s=gRunDiagnostics(m,result)?.summary;for(const key of ['minDrivenRatio','minPhysicalRatio'])if(gStudyFinite(s?.[key]))out[key]=s[key]}
   catch(e){out.message+=' Diagnostics unavailable: '+e.message;}
  }
  return finish();
 }catch(e){out.message=e?.message||String(e);return finish()}
}
const gStudyColumns=Object.freeze([
 ['value','Parameter value',''],['status','Status',''],['mode','Analysis',''],['valid','Valid samples',''],['expected','Requested samples',''],['solved','Returned configurations',''],
 ['maxResidual','Max scaled closure','1'],['minPivot','Min scaled pivot','1'],['minDrivenRatio','Min driven SVD ratio','1'],['minPhysicalRatio','Min physical SVD ratio','1'],
 ['probeStrokeX','Probe X stroke','mm'],['probeStrokeY','Probe Y stroke','mm'],['probeTravel','Probe path length','mm'],
 ['peakRotaryEffort','Peak total rotary effort','N·m'],['peakLinearEffort','Peak total linear effort','N'],['peakReaction','Peak ideal reaction','N'],['peakJointLoad','Peak transmitted joint force','N'],['peakPinPressure','Peak nominal pin pressure (configured pins)','MPa'],['peakServoLinearEffort','Peak delivered servo force','N'],['peakServoRotaryEffort','Peak delivered servo torque','N·m'],['peakServoLinearError','Peak servo linear error','mm'],['peakServoRotaryError','Peak servo angular error','deg'],['servoClippedSampleFraction','Fraction of clipped servo samples','1'],['runtimeMs','Runtime','ms'],['message','Solver message','']
]);
function gStudyCSV(cases){
 const cell=v=>{if(v===null||v===undefined)return '';if(gStudyFinite(v))return String(v);let s=String(v);if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
 const cols=[['parameter','Parameter ID',''],['label','Parameter',''],['unit','Parameter unit',''],...gStudyColumns];
 return cols.map(([,name,unit])=>cell(name+(unit?' ('+unit+')':''))).join(',')+'\r\n'+cases.map(c=>cols.map(([key])=>cell(c[key])).join(',')).join('\r\n')+'\r\n';
}
