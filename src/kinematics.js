"use strict";
/* Planar multibody constraint engine. Coordinates: mm, rad. No external dependencies. */
const GDEG=Math.PI/180, GL=100;
const gb=(id,name,x=0,y=0,a=0)=>({id,name,x,y,a});
const gj=(id,name,type,A,B,ax,ay,bx,by,axis=0,rel=0)=>({id,name,type,A,B,ax,ay,bx,by,axis,rel});
function gMotionProgress(t,law='linear'){
 t=Math.max(0,Math.min(1,t));
 if(t===0||t===1)return t;
 if(law==='smooth')return t*t*t*(10+t*(-15+6*t));
 if(law==='cycloidal')return t-Math.sin(2*Math.PI*t)/(2*Math.PI);
 if(law==='cosine')return .5*(1-Math.cos(Math.PI*t));
 return t;
}
function gMotionTime(u,law='linear'){
 u=Math.max(0,Math.min(1,u));if(law==='linear'||u===0||u===1)return u;
 let a=0,b=1;for(let k=0;k<55;k++){const x=(a+b)/2;if(gMotionProgress(x,law)<u)a=x;else b=x}
 return (a+b)/2;
}
function gMotionRates(t,law,duration){
 if(law==='smooth')return {du:30*t*t*(1-t)*(1-t)/duration,ddu:60*t*(1-t)*(1-2*t)/(duration*duration)};
 if(law==='cycloidal'){const x=2*Math.PI*t;return {du:(1-Math.cos(x))/duration,ddu:(t===0||t===1?0:2*Math.PI*Math.sin(x))/(duration*duration)}}
 if(law==='cosine')return {du:(t===0||t===1?0:.5*Math.PI*Math.sin(Math.PI*t))/duration,ddu:.5*Math.PI**2*Math.cos(Math.PI*t)/(duration*duration)};
 return {du:1/duration,ddu:0};
}
// Programmed drivers share the run clock: legacy profiles use normalized
// time, sequence stages use physical seconds. Neither accepts callbacks or
// arbitrary formulas. Start/end remain fallback metadata.
const gMotionSequenceCache=new WeakMap(),gMotionProgramsCache=new WeakMap();
const gMotionSequenceFields=['mode','basis','target','duration','speed','condition','time','joint','stage','coordinate','direction'];
const gMotionFinite=(v,max=1e7)=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=max;
const gMotionSequenceError=(joint,i,message)=>Error('Motion sequence'+(joint?' '+joint:'')+' stage '+(i+1)+': '+message);
function gMotionSequenceFingerprint(profile){
 return {type:profile.type,start:profile.start,fields:profile.stages.map(s=>gMotionSequenceFields.map(f=>s[f]))};
}
function gMotionSequenceSame(profile,fingerprint){
 if(!profile||profile.type!==fingerprint.type||profile.start!==fingerprint.start||!Array.isArray(profile.stages)||profile.stages.length!==fingerprint.fields.length)return false;
 for(let i=0;i<profile.stages.length;i++){
  const s=profile.stages[i];
  if(!s||typeof s!=='object'||Array.isArray(s))return false;
  for(let k=0;k<gMotionSequenceFields.length;k++)if(s[gMotionSequenceFields[k]]!==fingerprint.fields[i][k])return false;
 }
 return true;
}
function gMotionSequencePlan(profile,joint=''){
 if(!profile||typeof profile!=='object'||profile.type!=='sequence'||!gMotionFinite(profile.start))throw Error('Motion sequence'+(joint?' '+joint:'')+' requires a finite start coordinate (magnitude ≤ 10,000,000).');
 const stages=profile.stages;
 if(!Array.isArray(stages)||stages.length<1||stages.length>100)throw Error('Motion sequence'+(joint?' '+joint:'')+' requires 1–100 stages.');
 const plan=[];let value=profile.start,earliest=0;
 for(let i=0;i<stages.length;i++){
  const s=stages[i],fail=message=>{throw gMotionSequenceError(joint,i,message)};
  if(!s||typeof s!=='object'||Array.isArray(s)||!['move','rate','timedRate','hold','wait'].includes(s.mode))fail('choose move, rate, timedRate, hold or wait.');
  let end=value,dt=0;
  if(s.mode==='wait'){
   if(!['time','stage','coordinate'].includes(s.condition))fail('choose a wait condition: time, stage or coordinate.');
   if(s.condition==='time'){
    if(!gMotionFinite(s.time,1e8)||s.time<0)fail('wait time must be an absolute time in 0–100,000,000 s.');
    earliest=Math.max(earliest,s.time);
   }else{
    if(typeof s.joint!=='string'||!s.joint.trim())fail('select another active Motion sequence driver.');
    if(joint&&s.joint===joint)fail('a wait cannot reference its own driver; choose another joint.');
    if(s.condition==='stage'&&(!Number.isInteger(s.stage)||s.stage<1||s.stage>100))fail('referenced stage must be a whole number from 1 to 100.');
    if(s.condition==='coordinate'&&(!gMotionFinite(s.coordinate)||!['either','increasing','decreasing'].includes(s.direction)))fail('enter a finite target coordinate (magnitude ≤ 10,000,000) and choose a crossing direction.');
   }
  }else{
   if(s.mode==='move'||s.mode==='rate'){
    if(!['absolute','relative'].includes(s.basis)||!gMotionFinite(s.target))fail('enter a finite absolute target or relative displacement (magnitude ≤ 10,000,000).');
    end=s.basis==='absolute'?s.target:value+s.target;
   }
   if(s.mode==='rate'){
    if(!gMotionFinite(s.speed)||s.speed<=0)fail('average speed magnitude must be positive and ≤ 10,000,000.');
    if(end===value)fail('target equals the current coordinate; use a Hold stage instead.');
    dt=Math.abs(end-value)/s.speed;
   }else{
    dt=s.duration;
    if(!gMotionFinite(dt,1e8)||dt<1e-6)fail('duration must be 0.000001–100,000,000 s.');
    if(s.mode==='timedRate'){
     if(!gMotionFinite(s.speed))fail('signed average speed must be finite (magnitude ≤ 10,000,000).');
     end=value+s.speed*dt;
    }
   }
   if(!gMotionFinite(dt,1e8)||dt<1e-6)fail('duration must be 0.000001–100,000,000 s.');
   if(!gMotionFinite(end))fail('end coordinate exceeds magnitude 10,000,000 or is nonfinite.');
   const next=earliest+dt;
   if(next<=earliest)fail('duration is below the representable time resolution.');
   earliest=next;
  }
  if(earliest>1e8||!Number.isFinite(earliest))fail('total sequence duration must not exceed 100,000,000 s.');
  plan.push({s:Object.fromEntries(gMotionSequenceFields.map(f=>[f,s[f]])),start:value,end,dt});value=end;
 }
 return plan;
}
function gMotionSequenceLocal(profile){
 const cached=gMotionSequenceCache.get(profile);
 if(cached&&gMotionSequenceSame(profile,cached.fingerprint))return cached;
 const plan=gMotionSequencePlan(profile),fingerprint=gMotionSequenceFingerprint(profile),local={plan,fingerprint};
 gMotionSequenceCache.set(profile,local);return local;
}
function gMotionSequenceFinish(state){
 const points=Object.freeze(state.points.map(p=>Object.freeze(p))),segments=Object.freeze(state.segments.map(s=>Object.freeze(s)));
 // points exclude zero-time waits; stages preserve *every* authored entry.
 return Object.freeze({points,duration:state.time,segments,stages:segments});
}
const gMotionCoordEqual=(a,b)=>Math.abs(a-b)<=2*Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b));
const gMotionTimeEqual=(a,b)=>Math.abs(a-b)<=2*Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b));
function gMotionSequenceCrossing(state,ready,coordinate,direction){
 // Events are exact monotonic quintic arrivals from the appropriate side,
 // not samples or a comparison of velocity at a rest-to-rest endpoint.
 const either=direction==='either',p=state.plan;
 if(either&&gMotionTimeEqual(ready,0)&&gMotionCoordEqual(state.points[0].value,coordinate))return ready;
 for(const seg of state.segments){
  if(seg.to<ready&&!gMotionTimeEqual(seg.to,ready))continue;
  const a=seg.start,b=seg.end,atStart=gMotionCoordEqual(a,coordinate),atEnd=gMotionCoordEqual(b,coordinate);
  if(a===b){if(either&&atStart)return Math.max(ready,seg.from);continue}
  if(!either&&(direction==='increasing'?b<a||atStart||coordinate<a: b>a||atStart||coordinate>a))continue;
  if(Math.min(a,b)>coordinate&&!atStart&&!atEnd||Math.max(a,b)<coordinate&&!atStart&&!atEnd)continue;
  const fraction=atStart?0:atEnd?1:(coordinate-a)/(b-a);
  // Invert from the nearer endpoint to avoid cancellation near u=1.
  const u=fraction<=.5?gMotionTime(fraction,'smooth'):1-gMotionTime(1-fraction,'smooth');
  const event=fraction===0?seg.from:fraction===1?seg.to:seg.from+(seg.to-seg.from)*u;
  if(event>=ready||gMotionTimeEqual(event,ready))return Math.max(ready,event);
 }
 // A completed driver holds its terminal coordinate forever. At a
 // partially known prefix end, that instantaneous coordinate is known.
 if(either&&(state.index===p.length||gMotionTimeEqual(ready,state.time))&&gMotionCoordEqual(state.value,coordinate))return Math.max(ready,state.time);
 return null;
}
function gMotionSequenceKnownHoldUntil(state,states){
 // The uncompiled prefix is not a signal. A blocked wait guarantees a
 // stationary coordinate only until its *earliest possible* release.
 // This lower bound can resolve simultaneous equality handshakes without
 // inventing a target trajectory or recursively assuming cycle completion.
 const p=state.plan[state.index];
 if(!p)return Infinity;
 const s=p.s;
 if(s.mode!=='wait')return state.time;
 if(s.condition==='time')return Math.max(state.time,s.time);
 const target=states.get(s.joint);
 if(!target||!target.available)return state.time;
 if(s.condition==='stage'){
  if(target.index>=s.stage)return Math.max(state.time,target.segments[s.stage-1].to);
  let earliest=target.time;
  for(let i=target.index;i<s.stage;i++){
   const q=target.plan[i];
   if(q.s.mode!=='wait')earliest+=q.dt;
   else if(q.s.condition==='time')earliest=Math.max(earliest,q.s.time);
  }
  return Math.max(state.time,earliest);
 }
 const event=gMotionSequenceCrossing(target,state.time,s.coordinate,s.direction);
 // If no match occurs within the known prefix, a future crossing cannot
 // occur before its end. A direction-specific wait may never resolve.
 return event===null?Math.max(state.time,target.time):event;
}
function gMotionSequenceTargetError(m,id){
 if(!m)return 'cross-driver waits require assembly context.';
 const joint=m.joints?.find(j=>j.id===id),driver=gAllDrives(m).find(d=>d.joint===id);
 if(!joint)return 'referenced joint '+id+' is missing; choose another joint.';
 if(!driver)return 'joint '+id+' has no prescribed driver; assign a Motion sequence.';
 if(gIsSuppressed(m,'drive:'+id))return 'referenced driver '+id+' is suppressed or inactive; activate it or change the wait.';
 return 'referenced driver '+id+' is not a Motion sequence; select a sequence driver.';
}
function gScheduleMotionSequences(entries,m=null){
 const states=new Map(entries.map(({id,profile,available=true})=>[id,{id,available,profile,plan:gMotionSequenceLocal(profile).plan,index:0,time:0,value:profile.start,points:[{t:0,value:profile.start}],segments:[]}]));
 // Validate references before advancing, even where an earlier wait blocks.
 for(const state of states.values())for(const [i,{s}] of state.plan.entries()){
  if(s.mode!=='wait'||s.condition==='time')continue;
  const fail=message=>{throw gMotionSequenceError(state.id,i,message)},target=states.get(s.joint);
  if(s.joint===state.id)fail('a wait cannot reference its own driver; choose another joint.');
  if(!target||!target.available)fail(gMotionSequenceTargetError(m,s.joint));
  if(s.condition==='stage'&&s.stage>target.plan.length)fail('referenced stage '+s.stage+' does not exist on '+s.joint+' (only '+target.plan.length+' stages).');
 }
 let remaining=[...states.values()].reduce((n,s)=>n+s.plan.length,0);
 while(remaining){
  let progress=0;
  for(const state of states.values())while(state.index<state.plan.length){
   const i=state.index,{s,start,end,dt}=state.plan[i],fail=message=>{throw gMotionSequenceError(state.id,i,message)};
   let next;
   if(s.mode==='wait'){
    if(s.condition==='time')next=Math.max(state.time,s.time);
    else{
     const target=states.get(s.joint);
     if(s.condition==='stage'){
      if(target.index<s.stage)break;
      next=Math.max(state.time,target.segments[s.stage-1].to);
     }else{
      let event=gMotionSequenceCrossing(target,state.time,s.coordinate,s.direction);
      if(event===null&&s.direction==='either'&&gMotionCoordEqual(target.value,s.coordinate)&&state.time>=target.time){
       const until=gMotionSequenceKnownHoldUntil(target,states);
       if(state.time<=until||gMotionTimeEqual(state.time,until))event=state.time;
      }
      if(event===null){
       if(target.index===target.plan.length)fail('coordinate '+s.coordinate+' on '+s.joint+' has no '+s.direction+' arrival at or after '+state.time+' s. Check the target sequence or crossing direction.');
       break;
      }
      next=event;
     }
    }
   }else next=state.time+dt;
   if(next>1e8||!Number.isFinite(next)||next<state.time||s.mode!=='wait'&&next===state.time)fail('total sequence duration must not exceed 100,000,000 s; each motion stage needs a representable positive duration.');
   state.segments.push({index:i+1,mode:s.mode,from:state.time,to:next,start,end});
   if(next>state.time)state.points.push({t:next,value:end});
   state.time=next;state.value=end;state.index++;remaining--;progress++;
  }
  if(!progress){
   const blocked=[...states.values()].filter(v=>v.index<v.plan.length).map(v=>{const s=v.plan[v.index].s;return v.id+' stage '+(v.index+1)+' waits for '+s.joint+' '+(s.condition==='stage'?'stage '+s.stage:'coordinate '+s.coordinate+' ('+s.direction+')')});
   throw Error('Motion sequence deadlock or unreachable wait: '+blocked.join('; ')+'. Move a referenced stage earlier, add an independent timed stage, or change the wait.');
  }
 }
 return new Map([...states].map(([id,s])=>[id,gMotionSequenceFinish(s)]));
}
function gMotionProgramEntries(m){
 return gDriveList(m).filter(d=>d.motion?.type==='sequence').map(d=>({id:d.joint,profile:d.motion}));
}
function gMotionProgramsInternal(m){
 const entries=gMotionProgramEntries(m),cached=gMotionProgramsCache.get(m);
 if(cached&&cached.entries.length===entries.length&&entries.every((d,i)=>d.id===cached.entries[i].id&&gMotionSequenceSame(d.profile,cached.entries[i].fingerprint)))return cached.programs;
 const programs=gScheduleMotionSequences(entries,m);
 gMotionProgramsCache.set(m,{entries:entries.map(d=>({id:d.id,fingerprint:gMotionSequenceFingerprint(d.profile)})),programs});
 return programs;
}
function gCompileMotionPrograms(m){return new Map(gMotionProgramsInternal(m))}
function gCompileMotionSequence(profile,m=null,joint=null){
 const local=gMotionSequenceLocal(profile),cross=local.plan.some(v=>v.s.mode==='wait'&&v.s.condition!=='time');
 // Preserve standalone and no-reference compilation, including time waits.
 // A supplied assembly isn't required for self-contained stages.
 if(!cross){
  if(!local.compiled)local.compiled=gScheduleMotionSequences([{id:'',profile}]).get('');
  return local.compiled;
 }
 if(!m||!joint||!Array.isArray(m.joints)||!Array.isArray(m.bodies))throw Error('Motion sequence cross-driver waits require an assembly and the edited joint.');
 const driver=gAllDrives(m).find(d=>d.joint===joint);
 if(driver?.motion===profile&&!gIsSuppressed(m,'drive:'+joint))return gMotionProgramsInternal(m).get(joint);
 // A draft can replace a record without mutating the assembly. A
 // suppressed source may be inspected, but cannot satisfy others' waits.
 const entries=gMotionProgramEntries(m).filter(d=>d.id!==joint),available=!!m.joints.find(j=>j.id===joint)&&!gIsSuppressed(m,'joint:'+joint)&&!driver?.suppressed;
 entries.push({id:joint,profile,available});
 return gScheduleMotionSequences(entries,m).get(joint);
}
const gMotionLawNames=['linear','smooth','cycloidal','cosine'];
function gMotionProfilesCheck(m){
 const finite=(v,max=1e7)=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=max;
 for(const d of [m?.drive,...(Array.isArray(m?.drives)?m.drives:[])]){
  if(!d||d.motion===undefined)continue;
  const p=d.motion;
  if(!d.joint||!p||typeof p!=='object'||Array.isArray(p))throw Error('Invalid motion profile; assign an R/P driver or remove its schedule.');
  if(p.type==='range'){
   if(!gMotionLawNames.includes(p.law))throw Error('Invalid per-driver range law.');
  }else if(p.type==='sinusoidal'){
   if(!finite(p.offset)||!finite(p.amplitude)||Math.abs(p.offset)+Math.abs(p.amplitude)>1e7||!finite(p.cycles,100)||p.cycles<=0||!finite(p.phase))throw Error('Invalid sinusoidal motion: finite offset/amplitude/phase, positive cycles ≤ 100 and coordinate magnitude ≤ 1e7.');
  }else if(p.type==='keyframes'){
   const q=p.points;
   if(!Array.isArray(q)||q.length<2||q.length>200||q[0]?.t!==0||q[q.length-1]?.t!==1||q.some((z,i)=>!z||!finite(z.t,1)||z.t<0||!finite(z.value)||(i&&z.t-q[i-1].t<1e-6)))throw Error('Invalid motion keyframes: 2–200 finite points, normalized time 0 to 1, increasing with minimum spacing 0.000001.');
  }else if(p.type==='sequence'){
   const plan=gMotionSequencePlan(p,d.joint);
   // A dormant sequence need not be executable yet, but its references
   // must still name existing sequence drivers/stages. A dangling ID must
   // never attach to an unrelated driver if the ID is later reused.
   if(Array.isArray(m.joints))for(const [i,{s}] of plan.entries()){
    if(s.mode!=='wait'||s.condition==='time')continue;
    const target=gAllDrives(m).find(v=>v.joint===s.joint),fail=message=>{throw gMotionSequenceError(d.joint,i,message)};
    if(!m.joints.some(j=>j.id===s.joint))fail('referenced joint '+s.joint+' is missing; choose another joint.');
    if(!target)fail('joint '+s.joint+' has no prescribed driver; assign a Motion sequence.');
    if(target.motion?.type!=='sequence')fail('referenced driver '+s.joint+' is not a Motion sequence; select a sequence driver.');
    if(s.condition==='stage'&&(!Array.isArray(target.motion.stages)||s.stage>target.motion.stages.length))fail('referenced stage '+s.stage+' does not exist on '+s.joint+'.');
   }
  }else throw Error('Invalid motion profile type: use range, sinusoidal, keyframes or sequence.');
 }
 if([m?.drive,...(Array.isArray(m?.drives)?m.drives:[])].some(d=>d?.motion?.type==='sequence'&&!d.suppressed)&&Array.isArray(m?.joints)&&Array.isArray(m?.bodies)&&gDriveList(m).some(d=>d.motion?.type==='sequence'))gMotionProgramsInternal(m);
 if([m?.drive,...(Array.isArray(m?.drives)?m.drives:[])].some(d=>d?.motion!==undefined)){
  const T=m.physics?.duration??5,law=m.physics?.law??'linear';
  if(!finite(T,1e8)||T<1e-6||!gMotionLawNames.includes(law))throw Error('Invalid motion duration or fallback law.');
 }
 return m;
}
function gProgrammedMotion(m){return gDriveList(m).some(d=>!!d.motion)}
function gKeyframeSegment(points,t){
 // Binary search; the final knot uses the last segment, both endpoint
 // derivatives are identically zero under the quintic interpolation.
 let lo=0,hi=points.length-1;
 while(hi-lo>1){const i=(lo+hi)>>1;if(points[i].t<=t)lo=i;else hi=i}
 return [points[lo],points[hi]];
}
function gDriveProfileAt(m,d,t,compiledSequence=null){
 t=Math.max(0,Math.min(1,t));
 const p=d.motion,T=m.physics?.duration??5;
 if(p?.type==='sinusoidal'){
  const w=2*Math.PI*p.cycles/T,theta=2*Math.PI*p.cycles*t+p.phase*GDEG,ss=Math.sin(theta),cc=Math.cos(theta);
  return {value:p.offset+p.amplitude*ss,velocity:p.amplitude*w*cc,acceleration:-p.amplitude*w*w*ss};
 }
 if(p?.type==='sequence'){
  const {points,duration}=compiledSequence||gCompileMotionSequence(p,m,d.joint),seconds=t*T;
  if(t>=duration/T)return {value:points[points.length-1].value,velocity:0,acceleration:0};
  const [a,b]=gKeyframeSegment(points,seconds),dt=b.t-a.t;
  // Exact normalized knot queries remain exact even if dividing then
  // multiplying the physical timestamp incurs a floating-point roundoff.
  if(t===a.t/T)return {value:a.value,velocity:0,acceleration:0};
  if(t===b.t/T)return {value:b.value,velocity:0,acceleration:0};
  const u=Math.max(0,Math.min(1,(seconds-a.t)/dt)),rate=gMotionRates(u,'smooth',dt),v=b.value-a.value;
  return {value:a.value+v*gMotionProgress(u,'smooth'),velocity:v*rate.du,acceleration:v*rate.ddu};
 }
 if(p?.type==='keyframes'){
  const [a,b]=gKeyframeSegment(p.points,t),dt=b.t-a.t,u=Math.max(0,Math.min(1,(t-a.t)/dt)),rate=gMotionRates(u,'smooth',T*dt),v=b.value-a.value;
  return {value:a.value+v*gMotionProgress(u,'smooth'),velocity:v*rate.du,acceleration:v*rate.ddu};
 }
 const law=p?.type==='range'?p.law:m.physics?.law??'linear',rate=gMotionRates(t,law,T),v=d.end-d.start;
 return {value:d.start+v*gMotionProgress(t,law),velocity:v*rate.du,acceleration:v*rate.ddu};
}
function gMotionTargets(m,t,drivers=gDriveList(m),compiledPrograms=null){
 const inputs={},rates={},programs=compiledPrograms||(drivers.some(d=>d.motion?.type==='sequence')&&Array.isArray(m.joints)&&Array.isArray(m.bodies)&&drivers.every(d=>gAllDrives(m).includes(d))?gMotionProgramsInternal(m):null);
 for(const d of drivers){const {value,velocity,acceleration}=gDriveProfileAt(m,d,t,programs?.get(d.joint));inputs[d.joint]=value;rates[d.joint]={velocity,acceleration}}
 return {inputs,rates};
}
function gDriveEndpoints(m,d){return [gDriveProfileAt(m,d,0).value,gDriveProfileAt(m,d,1).value]}
// Interior extrema/knot times ensure sparse output samples do not hide
// full sinusoidal excursions, including exact singular extrema.
function gDriverCriticalTimes(d,m){
 const p=d.motion;
 if(p?.type==='sequence'){
  const T=m?.physics?.duration??5;
  return gCompileMotionSequence(p,m,d.joint).points.slice(1).map(z=>z.t/T).filter(t=>t>0&&t<1);
 }
 if(p?.type==='keyframes')return p.points.slice(1,-1).map(v=>v.t);
 if(p?.type!=='sinusoidal')return [];
 const theta=p.phase*GDEG,w=2*Math.PI*p.cycles,out=[];
 for(let k=Math.ceil((theta-Math.PI/2)/Math.PI);k<=Math.floor((theta+w-Math.PI/2)/Math.PI);k++){
  const t=(Math.PI/2+k*Math.PI-theta)/w;
  if(t>1e-14&&t<1-1e-14)out.push(t);
 }
 return out;
}
function gDriverRange(m,d){const values=[0,...gDriverCriticalTimes(d,m),1].map(t=>gDriveProfileAt(m,d,t).value);return [Math.min(...values),Math.max(...values)]}
function gMotionCriticalTimes(m){return [...new Set(gDriveList(m).flatMap(d=>gDriverCriticalTimes(d,m)))].sort((a,b)=>a-b)}
// Time-integration bound: resolve periodic motion and each keyframe segment
// independently. No global tiny-segment cap over the rest of a long run.
function gMotionStepLimit(m,time){
 const T=m.physics?.duration??5,t=Math.max(0,Math.min(1,time/T)),drivers=gDriveList(m),programs=drivers.some(d=>d.motion?.type==='sequence')?gMotionProgramsInternal(m):null;let h=Infinity;
 for(const d of drivers){
  const p=d.motion;
  if(p?.type==='sinusoidal')h=Math.min(h,T/(32*p.cycles));
  if(p?.type==='sequence'){
   const {points,duration}=programs.get(d.joint),tol=4*Number.EPSILON*Math.max(1,time),tau=Math.max(0,time+tol);
   if(tau<duration){
    const [a,b]=gKeyframeSegment(points,tau),remaining=b.t-time;
    h=Math.min(h,(b.t-a.t)/16);if(remaining>tol)h=Math.min(h,remaining);
   }
  }
  if(p?.type==='keyframes'){
   // At a knot rounded just below its timestamp, advance to the next
   // segment rather than repeatedly requesting a sub-ulp integration step.
   const tau=Math.min(1,t+4*Number.EPSILON),[a,b]=gKeyframeSegment(p.points,tau),remaining=(b.t-t)*T;
   h=Math.min(h,(b.t-a.t)*T/16);if(remaining>1e-13*T)h=Math.min(h,remaining);
  }
 }
 return h;
}
// Finite guide limits for existing library cases whose former visual spans were
// too short for the verified default motion. Bounds are rounded outward with
// clearance margin; they are example settings, not certified continuous extrema.
const gPresetTravelOverrides=Object.freeze({"robot-prrp":{"J4":[0,81]},"robot-2rpr":{"J2":[0,130],"J4":[0,150]},"robot-rrr-rpr":{"J4":[0,150]},"robot-rrr-prr":{"J3":[0,108]},"robot-rpr-prr":{"J2":[0,130],"J3":[0,108]},"robot-3prr":{"J1":[0,122],"J4":[0,115],"J7":[0,132]},"robot-3prp":{"J1":[0,122],"J4":[0,115],"J7":[0,132]},"robot-3ppr":{"J1":[0,122],"J2":[0,115],"J4":[0,115],"J5":[0,109],"J7":[0,132],"J8":[0,81]},"robot-rrr-rrr-rpr":{"J8":[0,81]},"robot-rrr-prr-rpr":{"J4":[0,115],"J8":[0,81]},"robot-prr-prr-rrp":{"J1":[0,122],"J4":[0,115]},"robot-rpr-rpr-prr":{"J2":[0,115],"J5":[0,109],"J7":[0,132]},"machine-mech-gear-gripper":{"J7":[-153,-70],"J8":[70,153]},"machine-mech-compound-crank":{"J4":[2,145]},"dyn-msd-forced":{"J1":[-96,100]},"dyn-coupled-forced":{"J1":[-101,105],"J2":[-180,190]},"machine-507-scissor-2":{"J2":[48,166],"J6":[48,166]},"machine-507-scissor-3":{"J2":[52,179],"J6":[52,179]},"machine-507-scissor-4":{"J2":[56,192],"J6":[56,192]}});
function gPreset(name){
 const m=gPresetRaw(name),over=gPresetTravelOverrides[name]||{};
 for(const j of m.joints)if(j.type==='P'&&over[j.id])j.travelLimit=over[j.id].slice();
 return gTravelNormalize(m);
}
function gPresetRaw(name){
 if(typeof gRobotPreset==='function'){const demo=gRobotPreset(name);if(demo)return demo}
 if(typeof gDynamicsPreset==='function'){const demo=gDynamicsPreset(name);if(demo)return demo}
 if(typeof gMachinePreset==='function'){const demo=gMachinePreset(name);if(demo)return demo}
 const z=gb('G','Ground');
 // All library models use synthetic center-to-center geometry in millimetres.
 // Initial states are constructed by exact closure; motion ranges avoid known
 // singular configurations except the dedicated toggle/singularity example.
 const polar=(r,a)=>[r*Math.cos(a*GDEG),r*Math.sin(a*GDEG)];
 const angle=(x,y)=>Math.atan2(y,x)/GDEG;
 const rod=(id,label,x,y,a,length,mass=1)=>({...gb(id,label,x,y,a),markers:[{id:'M1',x:0,y:0},{id:'M2',x:length,y:0}],mass,comX:length/2,comY:0,inertia:mass*(length/1000)**2/12});
 if(name==='bearing-reciprocating'){
  const m=gPreset('slider');m.name='Reciprocating linkage · pin load study';
  m.drive={joint:'J1',start:25,end:25,steps:361,motion:{type:'sinusoidal',offset:25,amplitude:40,cycles:1,phase:0}};
  m.physics={mode:'auto',duration:4,law:'linear',gravity:[0,0],loads:[{id:'L1',body:'B3',x:0,y:0,fx:-100,fy:0,torque:0,frame:'global'}],efforts:[],resistances:[]};
  for(const j of m.joints.filter(j=>j.type==='R'))j.bearing={diameter:20,length:15,shearPlanes:2};
  return m;
 }
 if(name==='circle-plane'){
  const radius=20,outline=Array.from({length:48},(_,i)=>[radius*Math.cos(i*Math.PI/24),radius*Math.sin(i*Math.PI/24)]);
  const ball={...gb('B1','Contact disk',0,80,0),kind:'profile',outline,markers:[{id:'M1',x:0,y:0}],mass:1,comX:0,comY:0,inertia:.5*(radius/1000)**2,vx0:.3,vy0:0,omega0:0};
  return {name:'Compliant disk-plane rebound',bodies:[z,ball],joints:[],drive:{joint:'',start:0,end:0,steps:401},
   physics:{mode:'auto',duration:.8,law:'linear',gravity:[0,-9.80665],loads:[],efforts:[],resistances:[],
    contacts:[{id:'CT1',name:'Disk / floor',body:'B1',cx:0,cy:0,radius,px:0,py:0,normal:90,stiffness:15000,damping:12,mu:.15,slipVelocity:.025}]},probe:'B1'};
 }
 if(name==='servo-slider'){
  // Force-limited position feedback; the slider's actual motion is solved,
  // not imposed as a prescribed constraint.
  return {name:'Position servo · limited linear actuator',bodies:[z,{...gb('B1','Servo slider',0,0),mass:1.5,comX:0,comY:0,inertia:.015}],
   joints:[{...gj('J1','Linear servo','P','G','B1',0,0,0,0),visualGuide:[-40,220]}],drive:{joint:'',start:0,end:0,steps:321},
   physics:{mode:'auto',duration:3.2,law:'linear',gravity:[0,0],loads:[],efforts:[{joint:'J1',effort:0,controller:{type:'pd',target:100,amplitude:25,frequency:.5,phase:0,kp:80,kd:12,maxEffort:20}}],resistances:[]},probe:'B1'};
 }
 if(name==='disk-pair'){
  const radius=25,disk=(id,label,x,v,m)=>({...gb(id,label,x,0,0),kind:'profile',outline:Array.from({length:48},(_,i)=>[radius*Math.cos(i*Math.PI/24),radius*Math.sin(i*Math.PI/24)]),markers:[{id:'M1',x:0,y:0}],mass:m,comX:0,comY:0,inertia:.5*m*(radius/1000)**2,vx0:v,vy0:0,omega0:0});
  return {name:'Disk pair · compliant collision',bodies:[z,disk('B1','Disk A',-70,.7,1),disk('B2','Disk B',70,-.4,1.5)],joints:[],drive:{joint:'',start:0,end:0,steps:401},
   physics:{mode:'auto',duration:.4,law:'linear',gravity:[0,0],loads:[],efforts:[],resistances:[],
    contacts:[{id:'CT1',name:'Disk A / Disk B',type:'circle-circle',body:'B1',cx:0,cy:0,radius,bodyB:'B2',cxB:0,cyB:0,radiusB:radius,stiffness:16000,damping:8,mu:0,slipVelocity:.02}]},probe:'B1'};
 }
 if(name==='cable-slider'){
  // A slack, compliant two-end tether becomes loaded as the mass moves out.
  return {name:'Cable-limited slider',bodies:[z,{...gb('B1','Tethered slider',120,0),mass:1,comX:0,comY:0,inertia:.015,vx0:.55}],
   joints:[{...gj('J1','Guide','P','G','B1',0,0,0,0),visualGuide:[-30,260]}],drive:{joint:'',start:0,end:0,steps:321},
   physics:{mode:'auto',duration:.6,law:'linear',gravity:[0,0],loads:[],efforts:[],resistances:[],connectors:[{id:'C1',name:'Compliant tether',type:'cable',A:'G',B:'B1',ax:0,ay:0,bx:0,by:0,stiffness:180,damping:1.5,rest:160}]},probe:'B1'};
 }
 if(name==='free-pendulum'){
  // A physical pendulum (uniform rigid rod), released from rest at -35°.
  return {name:'Gravity-driven pendulum',bodies:[z,rod('B1','Rigid rod',0,0,-35,250,1.2)],
   joints:[gj('J1','Damped hinge','R','G','B1',0,0,0,0)],drive:{joint:'',start:0,end:0,steps:241},
   physics:{mode:'auto',duration:4,law:'linear',gravity:[0,-9.80665],loads:[],efforts:[],resistances:[{joint:'J1',coulomb:0,viscous:.012}]},
   probe:'B1',probeMarker:'M2'};
 }
 if(name==='damped-slider'){
  // Constant force and viscous joint resistance; terminal speed F/c = .3 m/s.
  return {name:'Force-driven slider',bodies:[z,{...gb('B1','Slider'),mass:2,comX:0,comY:0,inertia:.015}],
   joints:[{...gj('J1','Damped guide','P','G','B1',0,0,0,0),visualGuide:[-30,350]}],drive:{joint:'',start:0,end:0,steps:181},
   physics:{mode:'auto',duration:1.2,law:'linear',gravity:[0,0],loads:[{id:'L1',body:'B1',x:0,y:0,fx:3.6,fy:0,torque:0,frame:'global'}],efforts:[],resistances:[{joint:'J1',coulomb:0,viscous:12}]},
   probe:'B1'};
 }
 if(name==='spring-slider'){
  // Damped linear oscillator; 80 mm initial displacement from equilibrium.
  return {name:'Spring-damper oscillator',bodies:[z,{...gb('B1','Slider',180,0),mass:1.2,comX:0,comY:0,inertia:.015}],
   joints:[{...gj('J1','Spring guide','P','G','B1',0,0,0,0),visualGuide:[0,280]}],
   drive:{joint:'',start:0,end:0,steps:241},
   physics:{mode:'auto',duration:3,law:'linear',gravity:[0,0],loads:[],efforts:[],resistances:[{joint:'J1',viscous:1.2,coulomb:0}],springs:[{joint:'J1',stiffness:50,rest:100}]},
   probe:'B1'};
 }
 if(name==='compliant-stop'){
  // A free slider approaches a dissipative compliant end stop at 0.5 m/s.
  return {name:'Compliant travel stops',bodies:[z,{...gb('B1','Slider',60,0),mass:1,comX:0,comY:0,inertia:.015,vx0:.5}],
   joints:[{...gj('J1','Travel guide','P','G','B1',0,0,0,0),visualGuide:[-30,280]}],
   drive:{joint:'',start:0,end:0,steps:241},
   physics:{mode:'auto',duration:.8,law:'linear',gravity:[0,0],loads:[],efforts:[],resistances:[],stops:[{joint:'J1',min:0,max:250,stiffness:1000,damping:10}]},
   probe:'B1'};
 }
 if(name==='gear-pair'){
  // Ideal external ratio; the disk silhouettes and center spacing show
  // illustrative pitch-radius geometry, but tooth contact is NOT modeled.
  const disk=(id,label,x,r,mass)=>({...gb(id,label,x,0),kind:'profile',outline:Array.from({length:32},(_,i)=>{const t=2*Math.PI*i/32;return [r*Math.cos(t),r*Math.sin(t)]}),markers:[{id:'M1',x:0,y:0},{id:'M2',x:r,y:0}],mass,comX:0,comY:0,inertia:.5*mass*(r/1000)**2});
  return {name:'Ideal rotary gear pair',bodies:[z,disk('B1','Input gear',0,60,1),disk('B2','Output gear',90,30,.5)],
   joints:[gj('J1','Input shaft','R','G','B1',0,0,0,0),gj('J2','Output shaft','R','G','B2',90,0,0,0)],
   drive:{joint:'J1',start:0,end:180,steps:241},physics:{mode:'auto',duration:2,law:'linear',gravity:[0,0],loads:[],efforts:[{joint:'J2',effort:.2}],resistances:[],gears:[{id:'GE1',name:'External gear ratio',jointA:'J1',jointB:'J2',ratio:-2,phase:0}]},
   probe:'B2',probeMarker:'M2'};
 }
 if(name==='driven-pendulum'){
  // Moving-support physical pendulum: prescribed cart translation and passive
  // hinge. Demonstrates reaction/servo effort and nonlinear force-driven DOF.
  return {name:'Moving-support pendulum',bodies:[z,{...gb('B1','Actuated carriage'),mass:2,comX:0,comY:0,inertia:.015},rod('B2','Passive pendulum',0,0,-70,220,.8)],
   joints:[{...gj('J1','Carriage motion','P','G','B1',0,0,0,0),visualGuide:[-60,300]},gj('J2','Passive hinge','R','B1','B2',0,0,0,0)],
   drive:{joint:'J1',start:0,end:220,steps:241},
   physics:{mode:'auto',duration:2,law:'smooth',gravity:[0,-9.80665],loads:[],efforts:[],resistances:[{joint:'J2',coulomb:0,viscous:.012}]},
   probe:'B2',probeMarker:'M2'};
 }
 if(name==='pendulum'){
  return {name:'Simple pendulum',bodies:[z,rod('B1','Pendulum',0,0,-145,150)],
   joints:[gj('J1','Pivot','R','G','B1',0,0,0,0)],drive:{joint:'J1',start:-145,end:-35,steps:221},
   probe:'B1',probeMarker:'M2'};
 }
 if(name==='double-pendulum'){
  const a=-125,b=-65,L=125,K=105,p=polar(L,a);
  return {name:'Double pendulum',bodies:[z,rod('B1','Upper rod',0,0,a,L),rod('B2','Lower rod',...p,b,K,.8)],
   joints:[gj('J1','Support pivot','R','G','B1',0,0,0,0),gj('J2','Interlink pivot','R','B1','B2',L,0,0,0)],
   drive:{joint:'J1',start:a,end:-65,steps:241},drives:[{joint:'J2',start:b-a,end:-60}],
   probe:'B2',probeMarker:'M2'};
 }
 if(name==='crank-rocker'){
  // Grashof crank-rocker: 45 + 160 < 130 + 110. The crank can rotate
  // continuously; the circle intersection always stays off tangency.
  const r=45,c=130,s=110,d=160,a=115,A=polar(r,a),D=[d,0],dx=D[0]-A[0],dy=D[1]-A[1],k=Math.hypot(dx,dy),
   t=(c*c-s*s+k*k)/(2*k),h=Math.sqrt(c*c-t*t),B=[A[0]+t*dx/k-h*dy/k,A[1]+t*dy/k+h*dx/k];
  return {name:'Grashof crank-rocker',bodies:[z,gb('B1','Crank',0,0,a),gb('B2','Coupler',...A,angle(B[0]-A[0],B[1]-A[1])),gb('B3','Rocker',...D,angle(B[0]-D[0],B[1]-D[1]))],
   joints:[gj('J1','Input pivot','R','G','B1',0,0,0,0),gj('J2','Crank pin','R','B1','B2',r,0,0,0),
   gj('J3','Coupler pin','R','B2','B3',c,0,s,0),gj('J4','Output pivot','R','G','B3',d,0,0,0)],
   drive:{joint:'J1',start:a,end:a+360,steps:361},probe:'B3',probeLocal:[s,0]};
 }
 if(name==='parallelogram'){
  const L=160,r=90,a=55,A=polar(r,a);
  return {name:'Parallelogram linkage',bodies:[z,gb('B1','Input rocker',0,0,a),gb('B2','Parallel platform',...A,0),gb('B3','Output rocker',L,0,a)],
   joints:[gj('J1','Input pivot','R','G','B1',0,0,0,0),gj('J2','Input pin','R','B1','B2',r,0,0,0),
   gj('J3','Output pin','R','B2','B3',L,0,r,0),gj('J4','Output pivot','R','G','B3',L,0,0,0)],
   drive:{joint:'J1',start:a,end:125,steps:281},probe:'B2',probeLocal:[L/2,0]};
 }
 if(name==='trammel'){
  // Archimedes' trammel: sliders at (-L cos θ, 0) and (0, L sin θ).
  // The overhanging point traces an ellipse with semiaxes 40 and 160 mm.
  const L=120,a=35,[x,y]=polar(L,a);
  return {name:'Elliptic trammel',bodies:[z,gb('B1','Horizontal slider',-x,0,0),gb('B2','Vertical slider',0,y,0),
    {...gb('B3','Tracing arm',-x,0,a),markers:[{id:'M1',x:0,y:0},{id:'M2',x:L,y:0},{id:'M3',x:L+40,y:0}]}],
   joints:[{...gj('J1','Horizontal guide','P','G','B1',0,0,0,0),visualGuide:[-140,140]},
   {...gj('J2','Vertical guide','P','G','B2',0,0,0,0,90),visualGuide:[-140,140]},
   gj('J3','Tracing arm pivot','R','B1','B3',0,0,0,0),gj('J4','Vertical pin','R','B3','B2',L,0,0,0)],
   drive:{joint:'J3',start:a,end:a+360,steps:361},probe:'B3',probeMarker:'M3'};
 }
 if(name==='quick-return'){
  // Crank-and-slotted-lever quick return with a connecting rod and a
  // horizontal ram. d > r keeps the slot lever pivot outside the crank circle.
  const r=42,d=105,L=180,c=190,guideY=85,a=30,[px,py]=polar(r,a),
   b=angle(px,py+d),[lx,ly]=polar(L,b),ex=lx,ey=ly-d,x=ex+Math.sqrt(c*c-(guideY-ey)**2);
  return {name:'Crank and slotted lever',bodies:[z,gb('B1','Crank',0,0,a),gb('B2','Slotted lever',0,-d,b),gb('B3','Sliding pin',px,py,b),
   gb('B4','Connecting rod',ex,ey,angle(x-ex,guideY-ey)),gb('B5','Ram',x,guideY,0)],
   joints:[gj('J1','Crank pivot','R','G','B1',0,0,0,0),gj('J2','Lever pivot','R','G','B2',0,-d,0,0),
   gj('J3','Driving pin','R','B1','B3',r,0,0,0),{...gj('J4','Lever slot','P','B2','B3',0,0,0,0),visualGuide:[55,155]},
   gj('J5','Lever end','R','B2','B4',L,0,0,0),gj('J6','Ram pin','R','B4','B5',c,0,0,0),
   {...gj('J7','Ram guide','P','G','B5',0,guideY,0,0),visualGuide:[100,285]}],
   drive:{joint:'J1',start:a,end:a+360,steps:361},probe:'B5'};
 }
 if(name==='arm'){
  const a=30*GDEG,x=100*Math.cos(a),y=100*Math.sin(a);
  return {name:'Two-axis RR arm',bodies:[z,gb('B1','Upper arm',0,0,30),{...gb('B2','Forearm',x,y,10),markers:[{id:'M1',x:0,y:0},{id:'M2',x:85,y:0}]}],joints:[gj('J1','Shoulder','R','G','B1',0,0,0,0),gj('J2','Elbow','R','B1','B2',100,0,0,0)],drive:{joint:'J1',start:30,end:110,steps:241},drives:[{joint:'J2',start:-20,end:40}],probe:'B2'};
 }
 if(name==='fourbar'){
  const a=30*GDEG, A=[75*Math.cos(a),75*Math.sin(a)], D=[200,0], dx=D[0]-A[0],dy=D[1]-A[1],d=Math.hypot(dx,dy),t=(145**2-120**2+d*d)/(2*d),h=Math.sqrt(145**2-t*t),B=[A[0]+t*dx/d-h*dy/d,A[1]+t*dy/d+h*dx/d];
  return {name:'Four-bar linkage',bodies:[z,gb('B1','Crank',0,0,30),gb('B2','Coupler',...A,Math.atan2(B[1]-A[1],B[0]-A[0])/GDEG),gb('B3','Rocker',...D,Math.atan2(B[1],B[0]-200)/GDEG)],joints:[gj('J1','Crank pivot','R','G','B1',0,0,0,0),gj('J2','Crank–coupler','R','B1','B2',75,0,0,0),gj('J3','Coupler–rocker','R','B2','B3',145,0,120,0),gj('J4','Rocker pivot','R','G','B3',200,0,0,0)],drive:{joint:'J1',start:30,end:100,steps:281},probe:'B3'};
 }
 if(name==='yoke'){
  const a=20*GDEG, x=75*Math.cos(a),y=75*Math.sin(a);
  return {name:'Scotch yoke',bodies:[z,gb('B1','Crank',0,0,20),gb('B2','Pin block',x,y,0),gb('B3','Yoke',x,0,0)],joints:[gj('J1','Crank pivot','R','G','B1',0,0,0,0),gj('J2','Pin','R','B1','B2',75,0,0,0),{...gj('J3','Vertical slot','P','B3','B2',0,0,0,0,90,0),visualGuide:[-90,90]},{...gj('J4','Horizontal guide','P','G','B3',0,0,0,0,0,0),visualGuide:[-110,110]}],drive:{joint:'J1',start:20,end:380,steps:361},probe:'B3'};
 }
 if(name==='asset-demo'){
  // A visual-only restyling of the same offset slider-crank. All physical
  // properties and attachments are intentionally identical to the source.
  const m=gPreset('slider');m.name='Offset slider-crank · custom assets';
  m.bodies.find(b=>b.id==='B1').appearance={color:'#7795BD',outline:[[-14,-7],[-8,-15],[8,-15],[27,-8],[74,-8],[92,-14],[108,-14],[114,-8],[114,8],[108,14],[92,14],[74,8],[27,8],[8,15],[-8,15],[-14,7]]};
  m.bodies.find(b=>b.id==='B2').appearance={color:'#7EA7A1',outline:[[-12,-8],[-6,-14],[14,-14],[38,-7],[222,-7],[246,-14],[266,-14],[272,-8],[272,8],[266,14],[246,14],[222,7],[38,7],[14,14],[-6,14],[-12,8]]};
  m.bodies.find(b=>b.id==='B3').appearance={color:'#BD9870',outline:[[-24,-14],[24,-14],[28,-10],[28,10],[24,14],[-24,14],[-28,10],[-28,-10]]};
  return m;
 }
 if(name==='slider'){
  const r=100,l=260,e=35,a=25*GDEG,x=r*Math.cos(a)+Math.sqrt(l*l-(e+r*Math.sin(a))**2),y=-e,rx=r*Math.cos(a),ry=r*Math.sin(a);
  return {name:'Offset slider-crank',bodies:[z,gb('B1','Crank',0,0,25),gb('B2','Connecting rod',rx,ry,Math.atan2(y-ry,x-rx)/GDEG),gb('B3','Slider',x,y,0)],joints:[gj('J1','Crank pivot','R','G','B1',0,0,0,0),gj('J2','Crank pin','R','B1','B2',r,0,0,0),gj('J3','Rod end','R','B2','B3',l,0,0,0),{...gj('J4','Slider guide','P','G','B3',0,-e,0,0,0,0),visualGuide:[100,415]}],drive:{joint:'J1',start:25,end:385,steps:361},probe:'B3'};
 }
 if(name==='toggle'){
  return {name:'Two-link toggle',bodies:[z,gb('B1','Input link',0,0,30),gb('B2','Output link',Math.sqrt(7500),50,-30),gb('B3','Slider',2*Math.sqrt(7500),0,0)],joints:[gj('J1','Ground pivot','R','G','B1',0,0,0,0),gj('J2','Knee','R','B1','B2',100,0,0,0),gj('J3','Output pin','R','B2','B3',100,0,0,0),{...gj('J4','Guide','P','G','B3',0,0,0,0,0,0),visualGuide:[110,228]}],drive:{joint:'J4',start:2*Math.sqrt(7500),end:205,steps:161},probe:'B1'};
 }
 return {name:'Untitled assembly',bodies:[z],joints:[],drive:{joint:'',start:0,end:90,steps:181},probe:''};
}
/* Simple polygon geometry in mm, independent of solver pose. Vertices have an
   implicit closing edge. Signed integrals work for either winding order. */
function gProfileGeometry(points){
 const valid=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e7;
 if(!Array.isArray(points)||points.length<3||points.length>60||!points.every(p=>Array.isArray(p)&&p.length===2&&p.every(valid)))throw Error('Profile requires 3–60 finite vertices within ±10⁷ mm.');
 const n=points.length,base=points[0],p=points.map(v=>[v[0]-base[0],v[1]-base[1]]),distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const span=Math.max(1,...p.map(v=>Math.hypot(...v))),tol=Math.max(1e-8,Number.EPSILON*span*span*32);
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(distance(p[i],p[j])<.01)throw Error('Profile vertices must be distinct by at least 0.01 mm.');
 const orient=(a,b,c)=>{const v=cross(a,b,c);return Math.abs(v)<=tol?0:Math.sign(v)},
 on=(a,b,c)=>c[0]>=Math.min(a[0],b[0])-1e-8&&c[0]<=Math.max(a[0],b[0])+1e-8&&c[1]>=Math.min(a[1],b[1])-1e-8&&c[1]<=Math.max(a[1],b[1])+1e-8,
 intersects=(a,b,c,d)=>{const q=orient(a,b,c),r=orient(a,b,d),u=orient(c,d,a),v=orient(c,d,b);return q*r<0&&u*v<0||q===0&&on(a,b,c)||r===0&&on(a,b,d)||u===0&&on(c,d,a)||v===0&&on(c,d,b)};
 for(let i=0;i<n;i++){
  const a=p[(i+n-1)%n],b=p[i],c=p[(i+1)%n];
  if(orient(a,b,c)===0&&(a[0]-b[0])*(c[0]-b[0])+(a[1]-b[1])*(c[1]-b[1])>0)throw Error('Adjacent profile edges must not overlap.');
  for(let j=i+2;j<n;j++)if(!(i===0&&j===n-1)&&intersects(b,c,p[j],p[(j+1)%n]))throw Error('Profile edges must not intersect or touch.');
 }
 let a2=0,cx=0,cy=0;
 for(let i=0;i<n;i++){const a=p[i],b=p[(i+1)%n],k=a[0]*b[1]-b[0]*a[1];a2+=k;cx+=(a[0]+b[0])*k;cy+=(a[1]+b[1])*k}
 if(Math.abs(a2)<Math.max(.0002,tol*4))throw Error('Profile area is too small; choose non-collinear vertices.');
 cx/=3*a2;cy/=3*a2;
 const c=p.map(v=>[v[0]-cx,v[1]-cy]);let integral=0;
 for(let i=0;i<n;i++){const a=c[i],b=c[(i+1)%n],k=a[0]*b[1]-b[0]*a[1];integral+=k*(a[0]**2+a[0]*b[0]+b[0]**2+a[1]**2+a[1]*b[1]+b[1]**2)}
 const area=Math.abs(a2)/2,inertiaPerKg=Math.abs(integral/12)/area*1e-6;
 if(!Number.isFinite(inertiaPerKg)||inertiaPerKg<=0)throw Error('Invalid profile area moment.');
 return {area,centroid:[base[0]+cx,base[1]+cy],inertiaPerKg};
}
function gBearingCheck(m){
 for(const j of m.joints||[])if(j.bearing!==undefined){
  const b=j.bearing;
  if(j.type!=='R'||!b||typeof b!=='object'||Array.isArray(b)||!['diameter','length'].every(k=>typeof b[k]==='number'&&Number.isFinite(b[k])&&b[k]>=1e-6&&b[k]<=1e7)||![1,2].includes(b.shearPlanes))throw Error('Invalid pin bearing geometry on '+j.id+'. Use an R joint, positive diameter and loaded engagement length (mm), and one or two shear planes.');
 }
 return m;
}
// Optional body-local graphical asset. Deliberately independent of mass, markers,
 // the physical profile boundary, contact proxies and all solver equations.
function gAssetColor(b){const c=b?.appearance?.color;return typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)?c:undefined}
function gAssetOutline(b){const p=b?.appearance?.outline;return Array.isArray(p)&&p.length>=3?p:undefined}
function gAssetCheck(b){
 const a=b.appearance;if(a===undefined)return;
 if(b.id==='G'||!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).some(k=>!['color','outline'].includes(k)))throw Error('Invalid appearance on '+b.id+'. Use a moving-body appearance object with color or outline.');
 if(a.color!==undefined&&!gAssetColor(b))throw Error('Invalid appearance color on '+b.id+'. Use #RRGGBB hexadecimal color.');
 if(a.outline!==undefined){try{gProfileGeometry(a.outline)}catch(e){throw Error('Invalid visual outline on '+b.id+': '+e.message)}}
}
// A travel envelope is a signed coordinate interval in A's local guide frame,
 // independent of the display pose and of compliant force stops. The limit
 // applies to the B anchor (carriage datum), not the decorative carriage width.
const gTravelTolerance=1e-6; // mm, matches accepted scaled pose closure
const gTravelValid=v=>Array.isArray(v)&&v.length===2&&v.every(x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e7)&&v[1]-v[0]>=.001;
function gTravelCoordinate(l,q,j){
 const A=gPose(l,q,j.A),B=gPose(l,q,j.B),a=gWorld(A,j.ax,j.ay),b=gWorld(B,j.bx,j.by),t=A[2]+j.axis*GDEG;
 return GL*((b[0]-a[0])*Math.cos(t)+(b[1]-a[1])*Math.sin(t));
}
function gTravelInitial(m,j){
 // Read referenced marker positions as authoritative even before normalization.
 const A=m.bodies.find(b=>b.id===j.A),B=m.bodies.find(b=>b.id===j.B);
 if(!A||!B)return 0;
 const a=A.markers?.find(p=>p.id===j.am),b=B.markers?.find(p=>p.id===j.bm),
  world=(b,x,y)=>[b.x+Math.cos(b.a*GDEG)*x-Math.sin(b.a*GDEG)*y,b.y+Math.sin(b.a*GDEG)*x+Math.cos(b.a*GDEG)*y],
  pa=world(A,a?.x??j.ax,a?.y??j.ay),pb=world(B,b?.x??j.bx,b?.y??j.by),t=(A.a+j.axis)*GDEG;
 return (pb[0]-pa[0])*Math.cos(t)+(pb[1]-pa[1])*Math.sin(t);
}
function gDefaultTravelSpan(s){
 const h=Math.max(-1e7,Math.min(1e7-100,s-50));return [h,h+100];
}
function gTravelSpan(m,j){
 if(gTravelValid(j.travelLimit))return j.travelLimit;
 const x=gTravelInitial(m,j),legacy=gTravelValid(j.visualGuide),d=[m.drive,...(m.drives||[])].find(v=>v?.joint===j.id&&!v.suppressed);
 // Older assemblies had purely illustrative guides. Migrate the legacy
 // span once, including the initial datum and explicit motion range.
 const size=Math.max(d||legacy?100:5000,Math.abs(x),Math.abs(j.ax),Math.abs(j.ay),Math.abs(j.bx),Math.abs(j.by),
  ...m.bodies.flatMap(b=>[Math.abs(b.x),Math.abs(b.y),...(b.markers||[]).map(p=>Math.hypot(p.x,p.y))]));
 let v=legacy?j.visualGuide.slice():d?[x,x]:[x-size,x+size];
 const values=[x,...v];
 if(d){let r;try{r=d.motion?.type==='sequence'?gCompileMotionSequence(d.motion,m,d.joint).points.map(p=>p.value):gDriverRange(m,d)}catch{}if(r?.every(Number.isFinite))values.push(...r)}
 for(const g of m.physics?.gears||[])if(g.kind==='cam'&&g.jointB===j.id&&Number.isFinite(g.base)&&Number.isFinite(g.lift))values.push(g.base,g.base+g.lift);
 const lo=Math.max(-1e7,Math.min(...values)),hi=Math.min(1e7,Math.max(...values));
 if(hi-lo<.001)return gDefaultTravelSpan(x);
 return [lo,hi];
}
function gTravelNormalize(m){
 for(const j of m.joints||[]){
  if(j.type!=='P'){delete j.travelLimit;continue}
  if(j.travelLimit===undefined)j.travelLimit=gTravelSpan(m,j).slice();
  // Legacy visualGuide is maintained as an exact compatibility alias; no
  // separate expanding guide geometry is permitted.
  if(gTravelValid(j.travelLimit))j.visualGuide=j.travelLimit.slice();
 }
 return m;
}
function gTravelViolation(m,l,q){
 for(const j of gActiveJoints(m))if(j.type==='P'&&gTravelValid(j.travelLimit)){
  const [lo,hi]=j.travelLimit,s=gTravelCoordinate(l,q,j);
  if(!Number.isFinite(s)||s<lo-gTravelTolerance||s>hi+gTravelTolerance)
   return {joint:j.id,coordinate:s,min:lo,max:hi,message:'Prismatic travel limit · '+j.name+' ('+j.id+'): '+(Number.isFinite(s)?s.toFixed(6):'nonfinite')+' mm outside ['+lo+', '+hi+'] mm. Reduce motion or edit travel limits.'};
 }
 return null;
}
function gTravelSuggestedEnd(m,j,start,delta=100){if(!j||j.type!=='P')return start+delta;const [lo,hi]=gTravelSpan(m,j);return Math.max(lo,Math.min(hi,start+delta))}
function gTravelDriverError(m,d){
 const j=m.joints.find(j=>j.id===d?.joint&&j.type==='P');if(!j)return '';
 const [lo,hi]=gTravelSpan(m,j);
 // A sequence may be authored for longer than the present stop time. Check
 // the complete planned stroke in the editor, not just the truncated run.
 const points=d.motion?.type==='sequence'?gCompileMotionSequence(d.motion,m,d.joint).points:null,
  [a,b]=points?[Math.min(...points.map(p=>p.value)),Math.max(...points.map(p=>p.value))]:gDriverRange(m,d);
 return a<lo-gTravelTolerance||b>hi+gTravelTolerance?'Motion range ['+a.toFixed(3)+', '+b.toFixed(3)+'] mm exceeds '+j.name+' travel ['+lo+', '+hi+'] mm.':'';
}
function gCheck(m){
 if(!m||typeof m.name!=='string'||!Array.isArray(m.bodies)||!Array.isArray(m.joints)||!m.drive)throw Error('Invalid assembly format.');
 if(m.bodies.length<1||m.bodies.length>21||m.joints.length>50)throw Error('Limit: 20 moving bodies, 50 joints.');
 const ids=new Set(),js=new Set(),validId=x=>typeof x==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,30}$/.test(x),validNum=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e7;
 for(const b of m.bodies){if(!validId(b.id)||ids.has(b.id)||typeof b.name!=='string'||![b.x,b.y,b.a].every(validNum))throw Error('Invalid or duplicate body.');ids.add(b.id);gAssetCheck(b);if(b.kind==='profile'||b.outline!==undefined){if(b.id==='G'||b.kind!=='profile')throw Error('Only moving Profile bodies may contain an outline.');gProfileGeometry(b.outline)}if(b.markers!==undefined){if(!Array.isArray(b.markers)||b.markers.length>60||new Set(b.markers.map(p=>p.id)).size!==b.markers.length||!b.markers.every(p=>validId(p.id)&&validNum(p.x)&&validNum(p.y)))throw Error('Invalid body markers.')}}
 for(const b of m.bodies)if(b.showLabel!==undefined&&typeof b.showLabel!=='boolean')throw Error('Invalid body name visibility flag.');
 if(!ids.has('G'))throw Error('Ground body G is required.');
 for(const o of [...m.bodies,...m.joints,m.drive,...(Array.isArray(m.drives)?m.drives:[])])if(o?.suppressed!==undefined&&typeof o.suppressed!=='boolean')throw Error('Invalid suppression flag.');
 if(m.bodies.find(b=>b.id==='G').suppressed)throw Error('Ground cannot be suppressed.');
 for(const j of m.joints){if(!validId(j.id)||js.has(j.id)||typeof j.name!=='string'||!['R','P','F'].includes(j.type)||!ids.has(j.A)||!ids.has(j.B)||j.A===j.B||![j.ax,j.ay,j.bx,j.by,j.axis,j.rel].every(validNum))throw Error('Invalid joint or body reference.');js.add(j.id);if(j.travelLimit!==undefined&&(j.type!=='P'||!gTravelValid(j.travelLimit)))throw Error('Invalid prismatic travelLimit on '+j.id+'. Enter increasing finite min/max (mm).');if(j.visualGuide!==undefined&&(!Array.isArray(j.visualGuide)||j.visualGuide.length!==2||!j.visualGuide.every(validNum)||j.visualGuide[1]<=j.visualGuide[0]))throw Error('Invalid visual guide span.')}
 if(typeof m.drive.joint!=='string'||![m.drive.start,m.drive.end,m.drive.steps].every(validNum)||!Number.isInteger(m.drive.steps)||m.drive.steps<2||m.drive.steps>2001)throw Error('Invalid drive or sample count (2–2001).');
 if(m.drive.joint&&!m.joints.some(j=>j.id===m.drive.joint&&j.type!=='F'))throw Error('Drive must reference a revolute or prismatic joint.');
 const extra=m.drives??[];if(!Array.isArray(extra)||extra.length>19||!extra.every(d=>d&&typeof d.joint==='string'&&[d.start,d.end].every(validNum)&&m.joints.some(j=>j.id===d.joint&&j.type!=='F'))||new Set([m.drive.joint,...extra.map(d=>d.joint)]).size!==extra.length+1)throw Error('Invalid motion drivers. Use distinct R/P joints.');
 gGearCheck(m);gBearingCheck(m);gMotionProfilesCheck(m);if(typeof gTraceValidateModel==='function')gTraceValidateModel(m);if(typeof gMeasureValidateModel==='function')gMeasureValidateModel(m);
 return m;
}
// Transmissions are ideal, bilateral holonomic coordinate relations.
// Legacy records are rotary gears; a belt is a no-slip signed rotary
// ratio, not elastic/tension dynamics. A CAM is a guided output coordinate
// with cycloidal rise/return and optional dwells, not surface contact.
const gTransmissionKind=g=>g?.kind??'gear';
function gTransmissionJointTypes(g){return gTransmissionKind(g)==='cam'?['R','P']:['R','R']}
function gCamProfile(g,thetaRad){
 // angleDeg is cyclic progress in the specified rotation direction.
 // A reflected cam uses direction=-1; slope includes that chain rule.
 const direction=g.direction??1,turn=direction*(thetaRad-g.phase*GDEG),revolution=2*Math.PI;
 let t=((turn%revolution)+revolution)%revolution;
 // Guard roundoff exactly at the cycle seam.
 if(t>revolution-1e-13)t=0;
 const rise=g.rise*GDEG,dwell=g.dwell*GDEG,ret=g.return*GDEG;
 let liftMm=0,slopeMmPerRad=0,curvatureMmPerRad2=0;
 function segment(u,width,sign){
  u=Math.max(0,Math.min(1,u));const phase=2*Math.PI*u,
   y=u-Math.sin(phase)/(2*Math.PI);
  liftMm=g.lift*(sign>0?y:1-y);
  slopeMmPerRad=direction*sign*g.lift*(1-Math.cos(phase))/width;
  curvatureMmPerRad2=sign*g.lift*2*Math.PI*Math.sin(phase)/(width*width);
 }
 if(t<rise)segment(t/rise,rise,1);
 else if(t<rise+dwell)liftMm=g.lift;
 else if(t<rise+dwell+ret)segment((t-rise-dwell)/ret,ret,-1);
 return {angleDeg:t/GDEG,displacementMm:g.base+liftMm,liftMm,slopeMmPerRad,curvatureMmPerRad2};
}
function gGearCheck(m){
 const gears=m.physics?.gears;if(gears===undefined)return m;
 if(!Array.isArray(gears)||gears.length>50)throw Error('Limit: 50 ideal transmission couplings.');
 const ids=new Set(),types=new Map(m.joints.map(j=>[j.id,j.type])),finite=x=>typeof x==='number'&&Number.isFinite(x);
 for(const g of gears){
  if(!g||typeof g.id!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,30}$/.test(g.id)||ids.has(g.id)||(g.name!==undefined&&typeof g.name!=='string')||(g.suppressed!==undefined&&typeof g.suppressed!=='boolean')||!['gear','belt','cam'].includes(gTransmissionKind(g))||g.jointA===g.jointB||!finite(g.phase)||Math.abs(g.phase)>1e12)throw Error('Invalid ideal transmission identifier, kind, or phase.');
  const kind=gTransmissionKind(g),[typeA,typeB]=gTransmissionJointTypes(g);
  if(types.get(g.jointA)!==typeA||types.get(g.jointB)!==typeB)throw Error(kind==='cam'?'Cam requires a revolute input and a prismatic follower.':'Invalid ideal gear/belt coupling. Use two distinct R joints.');
  if(kind==='cam'){
   if(!['base','lift','rise','dwell','return'].every(k=>finite(g[k]))||Math.abs(g.phase)>1e7||Math.abs(g.base)>1e7||g.lift<=0||g.lift>1e7||g.rise<.1||g.return<.1||g.dwell<0||g.rise+g.dwell+g.return>360+1e-10||g.direction!==undefined&&![1,-1].includes(g.direction))throw Error('Invalid cam profile. Enter finite base and positive lift (mm), rise/return ≥ 0.1°, nonnegative high dwell with total ≤ 360°, and direction +1 or −1.');
  }else{
   if(!finite(g.ratio)||Math.abs(g.ratio)<1e-4||Math.abs(g.ratio)>1e4)throw Error('Invalid ideal gear/belt coupling. Signed ratio magnitude must be 0.0001–10000.');
   if(kind==='belt'&&(g.radiusA!==undefined||g.radiusB!==undefined)&&(!finite(g.radiusA)||g.radiusA<=0||g.radiusA>1e7||!finite(g.radiusB)||g.radiusB<=0||g.radiusB>1e7||Math.abs(Math.abs(g.ratio)-g.radiusA/g.radiusB)>1e-8*Math.abs(g.ratio)))throw Error('Pulley radii must both be positive (mm), and their ratio must equal the magnitude of the belt ratio.');
  }
  ids.add(g.id);
 }
 return m;
}
function gActiveGears(m){return (m.physics?.gears||[]).filter(g=>!gIsSuppressed(m,'gear:'+g.id))}
// Resolve narrow cam lobes at internal continuation points even when the
// requested result grid is sparse. Use unwrapped relative R increments.
function gCamAngularSteps(m,l,q0,q1){
 const cams=gActiveGears(m).filter(g=>gTransmissionKind(g)==='cam');if(!cams.length)return 0;
 const joints=new Map(m.joints.map(j=>[j.id,j]));let ratio=0;
 for(const g of cams){const j=joints.get(g.jointA),angle=q=>gPose(l,q,j.B)[2]-gPose(l,q,j.A)[2],limit=Math.min(g.rise,g.return)*GDEG/8;
  ratio=Math.max(ratio,Math.abs(angle(q1)-angle(q0))/limit);
 }
 return ratio;
}
/* Suppression is non-destructive. Dependencies remain in the model JSON;
   effective bodies/joints/drivers alone participate in the active system. */
function gAllDrives(m){return [m.drive,...(m.drives||[])].filter(d=>d&&d.joint)}
function gIsSuppressed(m,key){
 const [kind,id]=key.split(':');if(id===undefined)return false;
 if(kind==='body')return id!=='G'&&!!m.bodies.find(b=>b.id===id)?.suppressed;
 if(kind==='joint'){const j=m.joints.find(j=>j.id===id);return !j||!!j.suppressed||gIsSuppressed(m,'body:'+j.A)||gIsSuppressed(m,'body:'+j.B)}
 if(kind==='drive'){const d=gAllDrives(m).find(d=>d.joint===id);return !d||!!d.suppressed||gIsSuppressed(m,'joint:'+id)}
 if(kind==='load'){const d=m.physics?.loads?.find(d=>d.id===id);return !d||!!d.suppressed||gIsSuppressed(m,'body:'+d.body)}
 if(kind==='effort'||kind==='resistance'||kind==='spring'||kind==='stop'){const d=m.physics?.[kind==='effort'?'efforts':kind==='spring'?'springs':kind==='stop'?'stops':'resistances']?.find(d=>d.joint===id);return !d||!!d.suppressed||gIsSuppressed(m,'joint:'+id)}
 if(kind==='gear'){const d=m.physics?.gears?.find(d=>d.id===id);return !d||!!d.suppressed||gIsSuppressed(m,'joint:'+d.jointA)||gIsSuppressed(m,'joint:'+d.jointB)||m.joints.find(j=>j.id===d.jointA)?.type!=='R'||m.joints.find(j=>j.id===d.jointB)?.type!==gTransmissionJointTypes(d)[1]}
 if(kind==='contact'){const d=m.physics?.contacts?.find(d=>d.id===id);return !d||!!d.suppressed||gIsSuppressed(m,'body:'+d.body)||(d.type==='circle-circle'&&gIsSuppressed(m,'body:'+d.bodyB))}
 if(kind==='connector'){const d=m.physics?.connectors?.find(d=>d.id===id);return !d||!!d.suppressed||gIsSuppressed(m,'body:'+d.A)||gIsSuppressed(m,'body:'+d.B)}
 return false;
}
function gActiveBodies(m){return m.bodies.filter(b=>!gIsSuppressed(m,'body:'+b.id))}
function gActiveJoints(m){return m.joints.filter(j=>!gIsSuppressed(m,'joint:'+j.id))}
function gDriveList(m){return gAllDrives(m).filter(d=>!gIsSuppressed(m,'drive:'+d.joint))}
function gLayout(m){const moving=gActiveBodies(m).filter(b=>b.id!=='G'),map=new Map(moving.map((b,i)=>[b.id,i*3]));return {moving,map,q0:moving.flatMap(b=>[b.x/GL,b.y/GL,b.a*GDEG]),ground:m.bodies.find(b=>b.id==='G'),allBodies:new Map(m.bodies.map(b=>[b.id,b]))}}
function gPose(l,q,id){const i=l.map.get(id);if(i!==undefined)return q.slice(i,i+3);const b=id==='G'?l.ground:l.allBodies?.get(id);return b?[b.x/GL,b.y/GL,b.a*GDEG]:[NaN,NaN,NaN]}
function gWorld(p,x,y){const c=Math.cos(p[2]),s=Math.sin(p[2]);return [p[0]+(c*x-s*y)/GL,p[1]+(s*x+c*y)/GL]}
function gConstraints(m,l,q,drive=null,jac=true){
 let r=[],J=[],meta=[];const n=q.length;
 function push(v,d,tag){r.push(v);if(jac)J.push(d);meta.push(tag)}
 function row(j,A,B,pa,pb,k,axis){const d=Array(n).fill(0),ia=l.map.get(j.A),ib=l.map.get(j.B),ra=[pa[0]-A[0],pa[1]-A[1]],rb=[pb[0]-B[0],pb[1]-B[1]];
  if(k==='angle'){if(ia!==undefined)d[ia+2]=-1;if(ib!==undefined)d[ib+2]=1;return d}
  const [ux,uy]=axis,dp=[pb[0]-pa[0],pb[1]-pa[1]];
  if(ia!==undefined){d[ia]=-ux;d[ia+1]=-uy;d[ia+2]=ux*ra[1]-uy*ra[0]+(k==='rotate'?-uy*dp[0]+ux*dp[1]:0)}
  if(ib!==undefined){d[ib]=ux;d[ib+1]=uy;d[ib+2]=-ux*rb[1]+uy*rb[0]}
  return d;
 }
 for(const j of gActiveJoints(m)){
  const A=gPose(l,q,j.A),B=gPose(l,q,j.B),pa=gWorld(A,j.ax,j.ay),pb=gWorld(B,j.bx,j.by),dx=pb[0]-pa[0],dy=pb[1]-pa[1],t=A[2]+j.axis*GDEG,u=[Math.cos(t),Math.sin(t)],v=[-u[1],u[0]];
  if(j.type==='R'||j.type==='F'){push(dx,row(j,A,B,pa,pb,'static',[1,0]),j.id+' x');push(dy,row(j,A,B,pa,pb,'static',[0,1]),j.id+' y')}
  if(j.type==='P')push(v[0]*dx+v[1]*dy,row(j,A,B,pa,pb,'rotate',v),j.id+' normal');
  if(j.type!=='R')push(B[2]-A[2]-j.rel*GDEG,row(j,A,B,pa,pb,'angle'),j.id+' rotation');
  const target=typeof drive==='number'?(j.id===gDriveList(m)[0]?.joint?drive:undefined):drive&&Object.prototype.hasOwnProperty.call(drive,j.id)?drive[j.id]:undefined;
  if(target!==undefined){
   if(j.type==='R')push(B[2]-A[2]-target*GDEG,row(j,A,B,pa,pb,'angle'),j.id+' drive');
   if(j.type==='P')push(u[0]*dx+u[1]*dy-target/GL,row(j,A,B,pa,pb,'rotate',u),j.id+' drive');
  }
 }
 // Transmission rows use a consistent scaling: rad for gear/belt;
 // P-coordinate / GL for cam. Their ideal multiplier has energy units.
 if(m.physics?.gears?.length){
  const byId=new Map(m.joints.map(j=>[j.id,j])),rel=j=>gPose(l,q,j.B)[2]-gPose(l,q,j.A)[2];
  function addAngle(d,j,coefficient){
   const ia=l.map.get(j.A),ib=l.map.get(j.B);
   if(ia!==undefined)d[ia+2]-=coefficient;
   if(ib!==undefined)d[ib+2]+=coefficient;
  }
  for(const g of gActiveGears(m)){
   const a=byId.get(g.jointA),b=byId.get(g.jointB),tag='gear:'+g.id+' coupling';
   if(gTransmissionKind(g)==='cam'){
    const f=gCamProfile(g,rel(a)),A=gPose(l,q,b.A),B=gPose(l,q,b.B),
     pa=gWorld(A,b.ax,b.ay),pb=gWorld(B,b.bx,b.by),theta=A[2]+b.axis*GDEG,
     u=[Math.cos(theta),Math.sin(theta)],d=row(b,A,B,pa,pb,'rotate',u);
    addAngle(d,a,-f.slopeMmPerRad/GL);
    push(u[0]*(pb[0]-pa[0])+u[1]*(pb[1]-pa[1])-f.displacementMm/GL,d,tag);
   }else{
    const d=Array(n).fill(0);addAngle(d,a,-g.ratio);addAngle(d,b,1);
    push(rel(b)-g.ratio*rel(a)-g.phase*GDEG,d,tag);
   }
  }
 }
 return {r,J,meta};
}
function gRankInfo(A,n,tol=1e-8){
 const a=A.map(r=>r.slice()),m=a.length,rows=Array.from({length:m},(_,i)=>i),cols=Array.from({length:n},(_,i)=>i);let rank=0,first=0,last=0,sign=1;
 // Complete pivoting avoids dependence on the order of bodies and constraint rows.
 // Preserve the orientation and selected independent minor, not only its rank.
 for(let k=0;k<Math.min(m,n);k++){
  let p=k,c=k,largest=0;for(let i=k;i<m;i++)for(let j=k;j<n;j++)if(Math.abs(a[i][j])>largest){largest=Math.abs(a[i][j]);p=i;c=j}
  if(k===0)first=largest;
  if(!Number.isFinite(largest)||largest<=tol*Math.max(1,first))break;
  if(p!==k){[a[p],a[k]]=[a[k],a[p]];[rows[p],rows[k]]=[rows[k],rows[p]];sign=-sign}
  if(c!==k){for(let i=0;i<m;i++)[a[i][c],a[i][k]]=[a[i][k],a[i][c]];[cols[c],cols[k]]=[cols[k],cols[c]];sign=-sign}
  last=largest;sign*=Math.sign(a[k][k]);for(let i=k+1;i<m;i++){const f=a[i][k]/a[k][k];for(let j=k;j<n;j++)a[i][j]-=f*a[k][j]}
  rank++;
 }
 return {rank,ratio:rank&&first?last/first:0,rows:rows.slice(0,rank),cols:cols.slice(0,rank),detSign:m===n&&rank===n?sign:0};
}
function gRank(A,n,tol=1e-8){return gRankInfo(A,n,tol).rank}
function gLinear(A,b){const n=b.length,a=A.map((r,i)=>[...r,b[i]]);for(let k=0;k<n;k++){let p=k;for(let i=k+1;i<n;i++)if(Math.abs(a[i][k])>Math.abs(a[p][k]))p=i;if(Math.abs(a[p][k])<1e-18)return null;[a[p],a[k]]=[a[k],a[p]];for(let i=k+1;i<n;i++){const f=a[i][k]/a[k][k];for(let j=k;j<=n;j++)a[i][j]-=f*a[k][j]}}const x=Array(n).fill(0);for(let i=n-1;i>=0;i--){let v=a[i][n];for(let j=i+1;j<n;j++)v-=a[i][j]*x[j];x[i]=v/a[i][i]}return x}
const gMax=r=>r.reduce((m,x)=>Math.max(m,Math.abs(x)),0);
const gNorm=r=>r.reduce((s,v)=>s+v*v,0);
function gSolve(m,l,q0,drive=null){
 let q=q0.slice(),iterations=0,lambda=1e-10,c=gConstraints(m,l,q,drive);
 for(;iterations<70&&gMax(c.r)>1e-10;iterations++){
  const n=q.length;if(!n)break;
  const H=Array.from({length:n},()=>Array(n).fill(0)),b=Array(n).fill(0);
  c.J.forEach((row,k)=>{for(let i=0;i<n;i++){b[i]-=row[i]*c.r[k];for(let j=0;j<n;j++)H[i][j]+=row[i]*row[j]}});
  let accepted=false;
  for(let attempt=0;attempt<10;attempt++){
   const d=gLinear(H.map((r,i)=>r.map((v,j)=>v+(i===j?lambda:0))),b);
   if(!d||!d.every(Number.isFinite)){lambda*=10;continue}
   const factor=Math.min(1,0.4/Math.max(1e-12,gMax(d))),next=q.map((x,i)=>x+d[i]*factor),cn=gConstraints(m,l,next,drive);
   if(gNorm(cn.r)<gNorm(c.r)){q=next;c=cn;lambda=Math.max(1e-13,lambda/3);accepted=true;break}
   lambda*=10;
  }
  if(!accepted)break;
 }
 const base=gConstraints(m,l,q,null),rank=gRank(base.J,q.length),info=gRankInfo(c.J,q.length),aug=info.rank;
 const closed=gMax(c.r)<=1e-8&&q.every(Number.isFinite),travelViolation=closed?gTravelViolation(m,l,q):null;
 return {q,drive,res:gMax(c.r),rank,aug,pivot:info.ratio,dof:q.length-rank,free:q.length-aug,iterations,travelViolation,ok:closed&&!travelViolation};
}
// Consume the same step iterator synchronously for existing numerical callers.
function gConsumeSteps(iterator,report=()=>{}){for(let next=iterator.next();;next=iterator.next()){if(next.done)return next.value;report(next.value)}}
function gSweep(m,choices=[]){return gConsumeSteps(gSweepSteps(m,choices))}
// A passive P coordinate may have an interior extremum even when both
// requested output samples lie inside its limits (e.g. x = r cos(theta)).
// Probe coarse or near-limit intervals without changing the requested output
// grid. The bounded refinement is a numerical guard, not a proof of continuous
// feasibility; very narrow excursions between checked configurations can
// still require a finer requested step size.
function gPassiveTravelJoints(m,drivers){
 const driven=new Set(drivers.map(d=>d.joint));
 return gActiveJoints(m).filter(j=>j.type==='P'&&!driven.has(j.id)&&gTravelValid(j.travelLimit));
}
function gTravelInteriorCheck(m,l,joints,targets,problem,t0,previous,t1,next){
 let work=0;
 if(!joints.length)return {message:'',work};
 const maxDepth=4,minPoseStep=1e-4,exactTime=gDriveList(m).some(d=>d.motion?.type==='sequence');
 function walk(lo,a,hi,b,depth){
  const delta=gMax(b.map((v,k)=>v-a[k])),mid=(lo+hi)/2;
  if(depth>=maxDepth||mid<=lo||mid>=hi||!exactTime&&hi-lo<1e-12||delta<=minPoseStep)return '';
  const near=joints.some(j=>{
   const x=gTravelCoordinate(l,a,j),y=gTravelCoordinate(l,b,j),[jmin,jmax]=j.travelLimit;
   const margin=Math.min(x-jmin,y-jmin,jmax-x,jmax-y);
   // Change in signed coordinate and a curvature-sensitive pose scale are
   // refinement heuristics only, not a certified bound on the true path.
   const local=GL+Math.hypot(j.ax,j.ay)+Math.hypot(j.bx,j.by)+Math.max(Math.abs(x),Math.abs(y));
   return margin<=Math.max(.02,.5*Math.abs(y-x),2*local*delta*delta);
  });
  if(delta<=.06&&!near)return '';
  const trial=gSolve(m,l,a,targets(mid));work++;
  const failure=problem(trial,mid);
  if(failure)return failure+' (intermediate travel check; reduce the motion excursion or increase output samples.)';
  if(gMax(trial.q.map((v,k)=>v-a[k]))>.65||gMax(b.map((v,k)=>v-trial.q[k]))>.65)
   return 'Intermediate prismatic travel check could not verify the same assembly branch. Increase sample count.';
  return walk(lo,a,mid,trial.q,depth+1)||walk(mid,trial.q,hi,b,depth+1);
 }
 const message=walk(t0,previous,t1,next,0);
 return {message,work};
}
/* Rank-aware local continuation, for arbitrary R/P/F, transmission, and
   driver combinations. For a square driven Jacobian, a determinant sign
   reversal proves that a zero lies within the continuous interval (even when
   both output samples converge). For rectangular/redundant constraints use
   a fixed independent minor; pivot changes alone are NOT singularities.
   The perturbation test bounds the rank of matrices within a sampled local
   neighborhood; it is not an interval-arithmetic proof of the entire path.
   Resolve the actual midpoint, subdivide suspicious intervals, and never
   accept an interval when the bounded verification budget is exhausted. */
const gContinuationMaxDepth=18,gContinuationMaxWork=30000;
const gContinuationMinPivot=1e-4;
function gContinuationSample(m,l,q,inputs,includeBase=false){
 const c=gConstraints(m,l,q,inputs),info=gRankInfo(c.J,q.length),out={q,J:c.J,info};
 if(includeBase){const b=gConstraints(m,l,q);out.base={J:b.J,info:gRankInfo(b.J,q.length)}}
 return out;
}
function gMinorMatrix(J,info){return info.rows.map(i=>info.cols.map(j=>J[i][j]))}
function gMatrixInfinityDelta(a,b){let d=0;for(let i=0;i<a.length;i++){let row=0;for(let j=0;j<a[i].length;j++)row+=Math.abs(a[i][j]-b[i][j]);d=Math.max(d,row)}return d}
function gInverseInfinityNorm(A){
 const n=A.length;if(!n)return 0;
 const a=A.map((r,i)=>[...r,...Array.from({length:n},(_,j)=>i===j?1:0)]);
 for(let k=0;k<n;k++){
  let p=k;for(let i=k+1;i<n;i++)if(Math.abs(a[i][k])>Math.abs(a[p][k]))p=i;
  if(!Number.isFinite(a[p][k])||Math.abs(a[p][k])<1e-15)return Infinity;
  if(p!==k)[a[p],a[k]]=[a[k],a[p]];
  const d=a[k][k];for(let j=k;j<2*n;j++)a[k][j]/=d;
  for(let i=0;i<n;i++)if(i!==k){const f=a[i][k];if(f!==0)for(let j=k;j<2*n;j++)a[i][j]-=f*a[k][j]}
 }
 return Math.max(...a.map(r=>r.slice(n).reduce((v,x)=>v+Math.abs(x),0)));
}
function gContinuationRankRisk(samples,rank){
 if(samples.some(s=>s.info.rank!==rank))return 'Constraint Jacobian rank changed';
 if(!rank)return '';
 const signs=samples.map(s=>s.info.detSign).filter(Boolean);
 if(signs.length>1&&signs.some(v=>v!==signs[0]))return 'Singularity bracketed by a driven/constraint Jacobian determinant sign reversal';
 // A common minor may remain nonzero even when the best pivot set changes.
 // Try the midpoint chart first, then both endpoint charts; use the infinity
 // norm of the actual minor inverse instead of a pivot-ratio-only heuristic.
 const mid=samples[1],charts=[mid.info,samples[0].info,samples[2].info],seen=new Set();
 for(const chart of charts){
  const key=chart.rows.join(',')+'|'+chart.cols.join(',');if(seen.has(key))continue;seen.add(key);
  const mats=samples.map(s=>gMinorMatrix(s.J,chart)),center=mats[1],d=Math.max(gMatrixInfinityDelta(center,mats[0]),gMatrixInfinityDelta(center,mats[2]));
  if(d===0){if(gRankInfo(center,rank).rank===rank)return '';continue}
  // Neumann perturbation radius with a safety factor for unsampled curvature.
  const inv=gInverseInfinityNorm(center);
  if(Number.isFinite(inv)&&inv*d<=.25)return '';
 }
 return 'Jacobian rank margin varies too rapidly to verify the local branch';
}
function gContinuationPoseRisk(a,b,c){
 const step=Math.max(gMax(b.map((x,i)=>x-a[i])),gMax(c.map((x,i)=>x-b[i]))),
       bend=gMax(b.map((x,i)=>x-(a[i]+c[i])/2));
 return step>.10||bend>.025+step*.20;
}
function gKinematicIntervalCheck(m,l,targets,problem,atText,lo,left,hi,right,budget){
 const sample=(t,s)=>gContinuationSample(m,l,s.q,targets(t));
 function walk(a,sa,ja,b,sb,jb,depth){
  const mid=(a+b)/2;
  if(++budget.work>gContinuationMaxWork)return 'Singularity/branch verification work limit reached between '+atText(a)+' and '+atText(b)+'. Reduce the motion interval; unverified configurations were not accepted.';
  if(mid<=a||mid>=b)return 'Singularity/branch interval is unresolved near '+atText(a)+'.';
  // Start from the previous accepted pose; do not seed by jumping to a
  // different solution at the right end. The midpoint is a real closure solve.
  const sm=gSolve(m,l,sa.q,targets(mid)),failure=problem(sm,mid);
  if(failure&&sm.ok)return failure+' (intermediate continuation check between '+atText(a)+' and '+atText(b)+').';
  const jm=sm.ok?sample(mid,sm):null;
  const risk=failure||gContinuationPoseRisk(sa.q,sm.q,sb.q)&&'Large or curved configuration step'||
   (jm&&gContinuationRankRisk([ja,jm,jb],sa.aug))||'';
  if(!risk)return '';
  if(depth>=gContinuationMaxDepth||b-a<=1e-13)return 'Near-singular or unresolved continuation interval between '+atText(a)+' and '+atText(b)+': '+risk+'. Reduce excursion; no branch crossing assumed.';
  if(!sm.ok)return failure+' (intermediate continuation check; could not verify the same branch).';
  return walk(a,sa,ja,mid,sm,jm,depth+1)||walk(mid,sm,jm,b,sb,jb,depth+1);
 }
 return walk(lo,left,sample(lo,left),hi,right,sample(hi,right),0);
}
// Programmed paths can reverse within one *output* interval. Walk every
// analytical extremum and keyframe, then subdivide large drive-space travel
// before advancing the geometry. Only requested output times are exported.
function* gProgramSweepSteps(m,l,drivers){
 const steps=m.drive.steps,T=m.physics?.duration??5,frames=[],critical=gMotionCriticalTimes(m),types=new Map(m.joints.map(j=>[j.id,j.type])),scale=id=>types.get(id)==='R'?GDEG:1/GL;
 const exactTime=drivers.some(d=>d.motion?.type==='sequence'),cutEps=exactTime?0:1e-13,skipEps=exactTime?0:1e-14,programs=exactTime?gMotionProgramsInternal(m):null;
 // The solver consumes its own fixed model snapshot, so compile once per
 // sweep rather than rescanning all stage dependencies for every trial.
 const targets=t=>gMotionTargets(m,t,drivers,programs).inputs,passiveTravel=gPassiveTravelJoints(m,drivers);
 const cannotSplit=(lo,hi,eps)=>exactTime?(lo+hi)/2<=lo||(lo+hi)/2>=hi:hi-lo<eps;
 let q=l.q0,lastT=0,lastInputs=targets(0),reason='',work=0,ci=0,previous=null;const rankBudget={work:0};
 const finish=()=>({l,frames,kind:'programmed',message:reason||('Completed '+frames.length+' / '+steps+' programmed configurations.'),complete:frames.length===steps&&!reason,continuationSteps:work+rankBudget.work});
 function at(t){return (t*T).toPrecision(7)+' s'}
 function check(s,t){
  if(s.travelViolation)return s.travelViolation.message+' At '+at(t)+'.';
  if(!s.ok)return 'No converged solution at '+at(t)+'. Reduce the motion excursion or sample a different assembly branch.';
  if(s.dof!==drivers.length||s.free!==0)return 'Motion not uniquely constrained at '+at(t)+': '+s.dof+' instantaneous DOF, '+drivers.length+' driver(s), '+s.free+' unsolved DOF. '+(frames.length&&s.rank<frames[0].rank?'Physical Jacobian rank loss (singular configuration); not a missing driver. Strict stop.':'Check independent driver assignments and configuration singularity.');
  if(s.pivot<gContinuationMinPivot)return 'Near-singular driven Jacobian at '+at(t)+' (scaled pivot ratio '+s.pivot.toExponential(2)+').';
  return '';
 }
 function output(s,t,inputs){
  s.inputs=inputs;s.time=t*T;s.progress=t;s.drive=s.time;frames.push(s);
 }
 yield {stage:'kinematics',done:0,total:steps};
 const first=gSolve(m,l,q,lastInputs);work++;
 reason=check(first,0);
 if(reason){if(first.ok)output(first,0,lastInputs);return finish()}
 output(first,0,lastInputs);q=first.q;previous=first;
 yield {stage:'kinematics',done:1,total:steps};
 for(let i=1;i<steps;i++){
  const target=i/(steps-1),breaks=[];
  while(ci<critical.length&&critical[ci]<target-cutEps){if(critical[ci]>lastT+skipEps)breaks.push(critical[ci]);ci++}
  while(ci<critical.length&&critical[ci]<=target+cutEps)ci++;
  breaks.push(target);
  let final=null;
  for(const end of breaks){
   // A stack gives ordered traversal without recursive JS call depth.
   const pending=[end];
   while(pending.length){
    const t=pending.pop(),inputs=targets(t),dx=Math.max(0,...drivers.map(d=>Math.abs(inputs[d.joint]-lastInputs[d.joint])*scale(d.joint)));
    if(++work>30000){reason='Programmed continuation work limit reached. Shorten the schedule or reduce the excursion.';return finish()}
    if(dx>.10){
     if(cannotSplit(lastT,t,1e-12)){reason='Programmed target changes too fast near '+at(t)+'. Widen the motion interval.';return finish()}
     pending.push(t,(lastT+t)/2);continue;
    }
    const s=gSolve(m,l,q,inputs),problem=check(s,t);
    if(problem){
     // A converged singular/rank-deficient pose is a genuine stop, not
     // a license to hop to the other branch and continue.
     if(s.ok||s.travelViolation||cannotSplit(lastT,t,1e-11)){reason=problem;return finish()}
     pending.push(t,(lastT+t)/2);continue;
    }
    if(gMax(s.q.map((v,k)=>v-q[k]))>.40||gCamAngularSteps(m,l,q,s.q)>1){
     if(cannotSplit(lastT,t,1e-11)){reason='Large configuration step at '+at(t)+'. Motion branch cannot be continued safely.';return finish()}
     pending.push(t,(lastT+t)/2);continue;
    }
    const rankCheck=gKinematicIntervalCheck(m,l,targets,check,at,lastT,previous,t,s,rankBudget);if(rankCheck){reason=rankCheck;return finish()}
    const travelCheck=gTravelInteriorCheck(m,l,passiveTravel,targets,check,lastT,q,t,s.q);work+=travelCheck.work;
    if(travelCheck.message){reason=travelCheck.message;return finish()}
    if(work>30000){reason='Programmed continuation work limit reached during intermediate travel checks. Shorten the schedule or reduce the excursion.';return finish()}
    q=s.q;lastT=t;lastInputs=inputs;previous=s;
    if(t===target)final=s;
    if(work%16===0)yield {stage:'kinematics',done:frames.length,total:steps};
   }
  }
  if(!final){reason='Programmed path continuation lost its requested output time.';return finish()}
  output(final,target,lastInputs);
  yield {stage:'kinematics',done:frames.length,total:steps};
 }
 return finish();
}
/* Opt-in geometric continuation of an isolated, simple branch intersection.
   Single prescribed R/P range, independent square driven constraints. This is
   deliberately NOT a regularization of inverse/forward dynamics. The
   incoming tangent predicts the outgoing pose; a determinant sign bracket,
   rank loss, null-space quadratic and matching two-sided tangents are all
   required to locate the event. Both outgoing roots are corrected and a
   per-event explicit choice is required before accepting later samples. An invalid range, fold, unresolved branch or endpoint rank loss
   stops. Never remove constraints or invent forces at singular frames. */
function gBranchEligible(m){
 const ds=gDriveList(m);
 return ds.length===1&&(!ds[0].motion||ds[0].motion.type==='range')&&ds[0].start!==ds[0].end&&
  gActiveGears(m).length===0&&typeof gPhysicsBias==='function'&&typeof gResolvedPhysicsMode==='function'&&gResolvedPhysicsMode(m)==='kinematics';
}
const gBranchDot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const gBranchSub=(a,b)=>a.map((x,i)=>x-b[i]);
const gBranchPredict=(q,v,h)=>q.map((x,i)=>x+h*v[i]);
// Tight square Newton corrector. Near a double root a small closure alone
// does not prove accuracy; the event test below additionally checks rank,
// branch tangents, and second-order compatibility. No normal-equation clamp.
function gBranchCorrect(m,l,seed,inputs){
 let q=seed.slice(),c=gConstraints(m,l,q,inputs),iterations=0;
 for(;iterations<35&&gMax(c.r)>2e-14;iterations++){
  const d=gLinear(c.J,c.r.map(x=>-x));
  if(!d||!d.every(Number.isFinite)||gMax(d)>.15)break;
  let accepted=false;
  for(let k=0;k<12;k++){
   const next=gBranchPredict(q,d,2**-k),cn=gConstraints(m,l,next,inputs);
   if(gNorm(cn.r)<gNorm(c.r)){q=next;c=cn;accepted=true;break}
  }
  if(!accepted)break;
 }
 const base=gConstraints(m,l,q),rank=gRankInfo(base.J,q.length),aug=gRankInfo(c.J,q.length),res=gMax(c.r),
  travelViolation=res<=1e-10?gTravelViolation(m,l,q):null;
 return {q,c,base,rank:rank.rank,aug:aug.rank,pivot:aug.rank===q.length?aug.ratio:0,info:aug,dof:q.length-rank.rank,free:q.length-aug.rank,
  res,iterations,travelViolation,ok:res<=1e-10&&q.every(Number.isFinite)&&!travelViolation};
}
// One-dimensional null spaces from an independent (n-1)-square minor.
// Fix the omitted column/row to one; no arbitrary pseudoinverse multiplier.
function gBranchNullChart(J,info,rhs){
 const n=J.length,R=info.rows,C=info.cols,rm=Array.from({length:n},(_,i)=>i).find(i=>!R.includes(i)),cm=Array.from({length:n},(_,i)=>i).find(i=>!C.includes(i));
 if(info.rank!==n-1||rm===undefined||cm===undefined)return null;
 const M=R.map(i=>C.map(j=>J[i][j])),mt=M[0].map((_,j)=>M.map(r=>r[j]));
 const v=gLinear(M,R.map(i=>rhs[i])),zsub=gLinear(M,R.map(i=>-J[i][cm])),lsub=gLinear(mt,C.map(j=>-J[rm][j]));
 if(!v||!zsub||!lsub)return null;
 const w=Array(n).fill(0),z=w.slice(),left=w.slice();z[cm]=1;left[rm]=1;
 C.forEach((j,i)=>{w[j]=v[i];z[j]=zsub[i]});R.forEach((j,i)=>left[j]=lsub[i]);
 const zn=Math.hypot(...z),ln=Math.hypot(...left),Z=z.map(x=>x/zn),L=left.map(x=>x/ln),
  scale=Math.max(1,...J.map(gMax)),tol=3e-6*scale;
 if(gMax(J.map((row,i)=>gBranchDot(row,w)-rhs[i]))>tol||gMax(J.map(row=>gBranchDot(row,Z)))>tol||
    gMax(J[0].map((_,j)=>gBranchDot(L,J.map(r=>r[j]))))>tol)return null;
 return {w,z:Z,left:L};
}
// Intersect the constraint manifold with the known driver derivative. Fredholm
// compatibility of J q'' = -C'' gives a scalar quadratic in the free tangent
// component. Accept only two distinct real slopes and the same incoming and
// outgoing root. A simple fold or an indeterminate continuum is not a bridge.
function gBranchSecondOrder(m,l,s,driver,va,vb){
 const n=s.q.length,info=gRankInfo(s.c.J,n,2e-7),base=gRankInfo(s.base.J,n,2e-7);
 if(info.rank!==n-1||base.rank!==n-2||s.res>2e-12||s.travelViolation)return null;
 const rhs=s.c.meta.map(tag=>tag===driver+' drive'?1:0),chart=gBranchNullChart(s.c.J,info,rhs);
 if(!chart)return null;
 const {w,z,left}=chart,bias=v=>gBranchDot(left,gPhysicsBias(m,l,s.q,v,s.c.meta)),
  A=bias(z),C=bias(w),B=bias(w.map((x,i)=>x+z[i]))-A-C,scale=Math.max(Math.abs(A),Math.abs(B),Math.abs(C)),D=B*B-4*A*C;
 if(!Number.isFinite(D)||!scale||Math.abs(A)<1e-8*scale||D<=1e-8*scale*scale)return null;
 const a=(-B-Math.sign(B||1)*Math.sqrt(D))/(2*A),b=C/(A*a);
 if(![a,b].every(Number.isFinite))return null;
 const roots=[a,b].map(k=>gBranchPredict(w,z,k)),sep=gMax(gBranchSub(...roots));
 if(sep<1e-5)return null;
 const near=v=>roots.map((r,i)=>({i,d:gMax(gBranchSub(v,r)),tol:Math.min(.12*sep,.08*Math.max(1,gMax(r)))})).filter(r=>r.d<=r.tol);
 const Anear=near(va),Bnear=near(vb);
 if(Anear.length!==1||Bnear.length!==1||Anear[0].i!==Bnear[0].i)return null;
 return {rank:base.rank,aug:info.rank,tangent:roots[Anear[0].i],alternate:roots[1-Anear[0].i],rootSeparation:sep,compatibility:Math.max(...roots.map(r=>Math.abs(bias(r))))};
}
function gBranchSweepStepsFallback(m,why){
 const copy={...m,physics:{...m.physics,singularityPolicy:'strict'}};
 return (function*(){const r=yield* gSweepSteps(copy);r.message+=' Branch continuation unavailable: '+why+' Strict policy used.';return r})();
}
function* gBranchSweepSteps(m,choices=[]){
 const d=gDriveList(m)[0],l=gLayout(m),n=l.q0.length,T=m.physics.duration,steps=m.drive.steps,programmed=gProgrammedMotion(m),
  law=d.motion?.law??m.physics.law,j=m.joints.find(j=>j.id===d.joint),scale=j.type==='R'?GDEG:1/GL,
  delta=(d.end-d.start)*scale,targets=t=>({[d.joint]:d.start+(d.end-d.start)*t}),nodes=[],events=[],frames=[];
 const initial=gSolve(m,l,l.q0,targets(0)),firstC=gConstraints(m,l,initial.q,targets(0));
 if(!initial.ok||initial.dof!==1||initial.free!==0||firstC.J.length!==n||initial.pivot<gContinuationMinPivot)
  return yield* gBranchSweepStepsFallback(m,'a regular, independent, square one-DOF starting configuration is required.');
 let work=0,stop='',current,branchRequest=null;
 const at=t=>targets(t)[d.joint].toPrecision(7)+(j.type==='R'?' deg':' mm');
 const stamp=t=>T*gMotionTime(t,law);
 function tangent(s){
  if(!s.ok||s.aug!==n||s.rank!==n-1||s.pivot<gContinuationMinPivot||!s.info.detSign)return null;
  const rhs=s.c.meta.map(tag=>tag===d.joint+' drive'?1:0),v=gLinear(s.c.J,rhs);
  return v&&v.every(Number.isFinite)&&gMax(s.c.J.map((r,i)=>gBranchDot(r,v)-rhs[i]))<=1e-8*Math.max(1,gMax(v))?v:null;
 }
 function node(t,seed){
  if(++work>30000)return null;
  const s=gBranchCorrect(m,l,seed,targets(t));return {t,s,v:tangent(s)};
 }
 function predict(a,t){return node(t,gBranchPredict(a.s.q,a.v,(t-a.t)*delta))}
 function local(a,b){
  if(!b?.v)return false;
  const dq=gMax(gBranchSub(b.s.q,a.s.q)),pred=gBranchPredict(a.s.q,a.v,(b.t-a.t)*delta);
  return dq<=.12&&gMax(gBranchSub(b.s.q,pred))<=Math.max(2e-7,.18*dq);
 }
 function bridge(a,b){
  if(!local(a,b)||a.s.info.detSign===b.s.info.detSign)return null;
  // Localize a determinant sign reversal on the predicted branch. Use actual
  // closure solves, not an interpolated animation as a substitute for closure.
  let lo=a,hi=b,event=null;
  for(let k=0;k<48;k++){
   const mid=(lo.t+hi.t)/2;if(mid<=lo.t||mid>=hi.t)break;
   const seed=lo.s.q.map((x,i)=>(x+hi.s.q[i])/2),z=node(mid,seed);
   if(!z||!z.s.ok||gMax(gBranchSub(z.s.q,seed))>Math.max(2e-7,.12*gMax(gBranchSub(hi.s.q,lo.s.q))))return null;
   const test=gBranchSecondOrder(m,l,z.s,d.joint,a.v,b.v);
   if(test){event={t:mid,q:z.s.q,state:z.s,...test,residual:z.s.res};break}
   if(z.s.aug!==n||!z.s.info.detSign)return null;
   if(z.s.info.detSign===lo.s.info.detSign)lo=z;else hi=z;
  }
  if(!event)return null;
  // Verify the rank-defect event lies strictly INSIDE the bracket and that
  // both flanks follow the same locally compatible slope. The event estimate
  // is numerical, not a global certificate of the assembly's reachable set.
  const gap=gMax(gBranchSub(b.s.q,a.s.q)),err=gMax(gBranchSub(event.q,gBranchPredict(a.s.q,event.tangent,(event.t-a.t)*delta)));
  if(err>Math.max(2e-6,.12*gap))return null;
  // Verify BOTH outgoing roots, with independent correctors on each side
  // of the probe interval. A local quadratic root by itself is not enough
  // to claim a second feasible assembly. Switch is a position-only path;
  // no claim of continuous velocity or physical dynamics is made.
  const travelJoints=gPassiveTravelJoints(m,[d]),travel=gTravelInteriorCheck(m,l,travelJoints,targets,
    (s)=>s.ok?'':'Unclosed or outside travel limit',a.t,a.s.q,event.t,event.q);
  if(travel.message)return null;
  const probe=(root,t)=>{
   const seed=gBranchPredict(event.q,root,(t-event.t)*delta),z=node(t,seed);
   if(!z?.v)return null;
   const dq=gMax(gBranchSub(z.s.q,event.q)),err=gMax(gBranchSub(z.s.q,seed)),
    slopeErr=gMax(gBranchSub(z.v,root)),tol=Math.min(.12*event.rootSeparation,.08*Math.max(1,gMax(root)));
   return dq<=.12&&err<=Math.max(2e-7,.18*dq)&&slopeErr<=tol?z:null;
  };
  const smooth=b,alt=probe(event.alternate,b.t),mid=(event.t+b.t)/2,
    smoMid=probe(event.tangent,mid),altMid=probe(event.alternate,mid);
  if(!alt||!smoMid||!altMid||gMax(gBranchSub(smooth.s.q,alt.s.q))<2e-7)return null;
  for(const [x,y] of [[smoMid,smooth],[altMid,alt]]){
   if(!regular(x,y))return null;
   if(gTravelInteriorCheck(m,l,travelJoints,targets,(s)=>s.ok?'':'Unclosed or outside travel limit',event.t,event.q,x.t,x.s.q).message)return null;
  }
  function describe(id,root,out){
   return {id,previewInput:targets(out.t)[d.joint],bodies:l.moving.map((body,i)=>({
    id:body.id,name:body.name,x:out.s.q[i*3]*GL,y:out.s.q[i*3+1]*GL,angle:out.s.q[i*3+2]/GDEG,
    dx:root[i*3]*GL*scale,dy:root[i*3+1]*GL*scale,dAngle:root[i*3+2]*scale/GDEG
   }))};
  }
  return {...event,lo:a.t,hi:b.t,input:targets(event.t)[d.joint],time:stamp(event.t),
   driver:d.joint,unit:j.type==='R'?'deg':'mm',id:'event-'+(events.length+1)+'-'+d.joint+'-'+event.t.toPrecision(12),
   options:[describe('smooth',event.tangent,smooth),describe('switch',event.alternate,alt)],
   outgoing:{smooth, switch:alt}};
 }
 const regularProblem=(s,t)=>!s.ok||s.free!==0||s.dof!==1||s.pivot<gContinuationMinPivot?'Unverified regular interval at '+at(t):'';
 function regular(a,b){
  if(!local(a,b)||a.s.info.detSign!==b.s.info.detSign)return false;
  const budget={work:0},why=gKinematicIntervalCheck(m,l,targets,regularProblem,at,a.t,a.s,b.t,b.s,budget);work+=budget.work;
  if(why)return false;
  const travel=gTravelInteriorCheck(m,l,gPassiveTravelJoints(m,[d]),targets,regularProblem,a.t,a.s.q,b.t,b.s.q);work+=travel.work;
  return !travel.message;
 }
 current=node(0,initial.q);
 if(!current?.v)return yield* gBranchSweepStepsFallback(m,'initial tangent is not independently solvable.');
 nodes.push(current);yield {stage:'kinematics',done:0,total:steps};
 while(current.t<1){
  if(work>30000){stop='Branch continuation work limit reached.';break}
  const dt=Math.min(1-current.t,.04/Math.max(Math.abs(delta),1e-15),.04/Math.max(Math.abs(delta)*gMax(current.v),1e-15));
  if(dt<1e-13){stop='Unresolved branch near '+at(current.t)+'.';break}
  let next=null,ev=null;
  // Try a small regular step. A confirmed opposite-side regular flank is
  // required before accepting a bridge. Probe bounded multiples and then
  // reduced steps; never accept a lone singular endpoint.
  for(const factor of [1,2,3,4,.5,.25,.125,.0625,.03125]){
   const tentative=Math.min(1,current.t+dt*factor),t=1-tentative<1e-12?1:tentative;if(t<=current.t)continue;
   const b=predict(current,t);if(!b?.v||!local(current,b))continue;
   if(b.s.info.detSign!==current.s.info.detSign){
    const event=bridge(current,b);
    if(event){next=b;ev=event;break}
   }else if(regular(current,b)){next=b;break}
  }
  if(!next){stop='No verified continuation near '+at(current.t)+'. Rank loss, branch ambiguity or an infeasible motion; no constraints were dropped.';break}
  if(ev){
   const chosen=choices.find(c=>c?.eventId===ev.id)?.choice;
   ev.selected=['smooth','switch'].includes(chosen)?chosen:null;
   events.push(ev);
   // Use two piecewise local segments, not a single chord across a kink.
   // Explicitly preserve the event pose even when no output frame hits it.
   const singular={t:ev.t,s:ev.state,v:null,event:ev};
   delete current.s.base;delete current.s.c;
   nodes.push(singular);
   if(!ev.selected){
    current=singular;branchRequest=ev;stop='Branch decision required at '+at(ev.t)+'. Two locally verified outgoing branches; choose one to proceed.';break
   }
   next=ev.outgoing[ev.selected];next.event=ev;
   delete singular.s.base;delete singular.s.c;
  }else {delete current.s.base;delete current.s.c}
  nodes.push(next);current=next;
  if(nodes.length%8===0)yield {stage:'kinematics',done:Math.min(steps-1,Math.floor(current.t*(steps-1))),total:steps};
 }
 // Emit exactly the requested input/time grid. A verified bridge permits
 // positional output, but all rates are withheld on samples in/straddling
 // the bridge, including singularities between requested output times.
 let cursor=1;
 const requested=Array.from({length:steps},(_,i)=>({time:i/(steps-1),fraction:programmed?gMotionProgress(i/(steps-1),law):i/(steps-1)}));
 for(let i=0;i<steps;i++){
  const {time,fraction:t}=requested[i];if(t>current.t+1e-13)break;
  while(cursor<nodes.length-1&&nodes[cursor].t<t-1e-13)cursor++;
  const a=nodes[Math.max(0,cursor-1)],b=nodes[cursor]||a,f=b.t===a.t?0:(t-a.t)/(b.t-a.t),
   seed=a.s.q.map((x,k)=>x+(b.s.q[k]-x)*f),s=gBranchCorrect(m,l,seed,targets(t));
  if(!s.ok||s.res>2e-12||gMax(gBranchSub(s.q,seed))>Math.max(2e-7,.18*gMax(gBranchSub(b.s.q,a.s.q)))){stop='Output closure or branch correction failed at '+at(t)+'.';break}
  const event=events.find(e=>e.t>=(requested[i-1]?.fraction??t)-1e-13&&e.t<=(requested[i+1]?.fraction??t)+1e-13||t>=e.lo&&t<=e.hi);
  if((s.free!==0||s.dof!==1||s.pivot<gContinuationMinPivot||!b.event&&s.info.detSign!==a.s.info.detSign)&&!event){stop='Unverified rank loss at output '+at(t)+'.';break}
  if(event){s.positionOnly=true;s.status=s.free?'singular-position':'branch-event-neighbour';s.singularityInput=event.input}
  else s.status='regular';
  if(s.free)s.pivot=0;
  // No heavy Jacobian or internal factor is retained on each output frame.
  delete s.c;delete s.base;delete s.info;
  s.inputs=targets(t);s.drive=programmed?time*T:targets(t)[d.joint];
  if(programmed){s.time=time*T;s.progress=time}
  frames.push(s);
 }
 const complete=frames.length===steps&&!stop,message=(complete?'Completed '+frames.length+' / '+steps+' configurations.':stop||'Incomplete branch continuation.')+
  ' '+events.length+' verified simple branch intersection(s). Position-only samples near branch events; rates and loads are not certified there.';
 yield {stage:'kinematics',done:frames.length,total:steps};
 const publicEvent=({q,t,tangent,alternate,state,outgoing,...e})=>e;
 return {l,frames,kind:programmed?'programmed':'sweep',message,complete,continuationSteps:work,singularityPolicy:'branch',singularEvents:events.map(publicEvent),branchRequest:branchRequest?publicEvent(branchRequest):null};
}

function* gSweepSteps(m,choices=[]){
 gCheck(m);gTravelNormalize(m);
 if(m.physics?.singularityPolicy==='branch'&&typeof gResolvedPhysicsMode==='function'&&gResolvedPhysicsMode(m)==='kinematics'){
  if(gBranchEligible(m))return yield* gBranchSweepSteps(m,choices);
  return yield* gBranchSweepStepsFallback(m,'only a single independent monotonic R/P range without ideal transmissions is supported.');
 }const l=gLayout(m),drivers=gDriveList(m),multi=drivers.length>1;
 if(!drivers.length)return {l,frames:[],message:'Assign at least one motion driver.'};
 if(gProgrammedMotion(m))return yield* gProgramSweepSteps(m,l,drivers);
 const frames=[],steps=m.drive.steps,hasCam=gActiveGears(m).some(g=>gTransmissionKind(g)==='cam');let q=l.q0,reason='',work=0;const rankBudget={work:0};
 const targets=t=>Object.fromEntries(drivers.map(d=>[d.joint,d.start+(d.end-d.start)*t])),passiveTravel=gPassiveTravelJoints(m,drivers);
 const input=t=>multi?100*t:targets(t)[drivers[0].joint],atText=t=>input(t).toFixed(4)+(multi?'% path':'');
 function problem(s,t){const at=atText(t);
  if(s.travelViolation)return s.travelViolation.message+' At '+at+'.';
  if(!s.ok)return 'No converged solution at '+at+'. Reduce the range or step size.';
  if(s.dof!==drivers.length||s.free!==0)return 'Motion not uniquely constrained at '+at+': '+s.dof+' instantaneous DOF, '+drivers.length+' driver(s), '+s.free+' unsolved DOF. '+(frames.length&&s.rank<frames[0].rank?'Physical Jacobian rank loss (singular configuration); not a missing driver. Strict stop.':'Check independent driver assignments and configuration singularity.');
  if(s.pivot<gContinuationMinPivot)return 'Near-singular driven Jacobian at '+at+' (scaled pivot ratio '+s.pivot.toExponential(2)+').';
  return '';
 }
 yield {stage:'kinematics',done:0,total:steps};
 for(let i=0;i<steps;i++){
  const t=i/(steps-1),inputs=targets(t),u=input(t),at=atText(t);let s;
  if(i&&hasCam){
   let last=(i-1)/(steps-1),previous=frames.at(-1);const pending=[t];
   while(pending.length){
    const end=pending.pop(),trial=gSolve(m,l,q,targets(end)),failure=problem(trial,end);
    if(++work>30000){reason='Cam continuation work limit reached. Shorten the angular excursion or widen the rise/return profile.';break}
    if((trial.ok||trial.travelViolation)&&failure){reason=failure;break}
    if(!trial.ok||gMax(trial.q.map((v,k)=>v-q[k]))>.40||gCamAngularSteps(m,l,q,trial.q)>1){
     if(end-last<1e-12){reason=failure||'Cam continuation step too small at '+atText(end)+'.';break}
     pending.push(end,(last+end)/2);continue;
    }
    const rankCheck=gKinematicIntervalCheck(m,l,targets,problem,atText,last,previous,end,trial,rankBudget);if(rankCheck){reason=rankCheck;break}
    const travelCheck=gTravelInteriorCheck(m,l,passiveTravel,targets,problem,last,q,end,trial.q);work+=travelCheck.work;
    if(travelCheck.message){reason=travelCheck.message;break}
    if(work>30000){reason='Cam continuation work limit reached during intermediate travel checks. Shorten the excursion.';break}
    q=trial.q;s=trial;previous=trial;last=end;
    if(work%16===0)yield {stage:'kinematics',done:frames.length,total:steps};
   }
   if(reason)break;
  }else{s=gSolve(m,l,q,inputs);reason=problem(s,t);if(reason){if(i===0&&s.ok){s.inputs=inputs;s.drive=u;frames.push(s)}break}}
  s.inputs=inputs;s.drive=u;
  if(i&&!hasCam&&gMax(s.q.map((v,k)=>v-q[k]))>0.65){reason='Large configuration step at '+at+'. Increase sample count.';break}
  if(i&&!hasCam){const rankCheck=gKinematicIntervalCheck(m,l,targets,problem,atText,(i-1)/(steps-1),frames.at(-1),t,s,rankBudget);if(rankCheck){reason=rankCheck;break}const travelCheck=gTravelInteriorCheck(m,l,passiveTravel,targets,problem,(i-1)/(steps-1),q,t,s.q);work+=travelCheck.work;if(travelCheck.message){reason=travelCheck.message;break}}
  frames.push(s);q=s.q;yield {stage:'kinematics',done:frames.length,total:steps};
 }
 return {l,frames,message:reason||('Completed '+frames.length+' / '+steps+' configurations.'),complete:frames.length===steps&&!reason,continuationSteps:work+rankBudget.work};
}
/* Constrained mouse drag. Project a point target onto the tangent space of the
   closed mechanism, then correct geometric closure after each trial step.
   No force or dynamic integration is implied. */
function gTangentRows(J,n){
 const remaining=J.map(r=>r.slice()),basis=[];
 for(let k=0;k<Math.min(J.length,n);k++){
  let index=-1,largest=0;
  for(let i=0;i<remaining.length;i++){const norm=gNorm(remaining[i]);if(norm>largest){largest=norm;index=i}}
  if(index<0||largest<1e-16)break;
  const v=remaining.splice(index,1)[0].map(x=>x/Math.sqrt(largest));basis.push(v);
  for(const r of remaining){const a=r.reduce((s,x,i)=>s+x*v[i],0);for(let i=0;i<n;i++)r[i]-=a*v[i]}
 }
 return basis;
}
function gProjectTangent(v,basis){
 const p=v.slice();for(const r of basis){const a=p.reduce((s,x,i)=>s+x*r[i],0);for(let i=0;i<p.length;i++)p[i]-=a*r[i]}return p;
}
function gDragPosition(m,l,q0,id,local,target,iterations=10){
 const idx=l.map.get(id);if(idx===undefined)return {q:q0.slice(),ok:false,reason:'Ground is fixed.'};
 const base=gConstraints(m,l,q0);
 let q=q0.slice(),moved=false;
 const position=q=>gWorld(gPose(l,q,id),...local),error=q=>{const p=position(q);return [target[0]/GL-p[0],target[1]/GL-p[1]]};
 // q is always an assembled configuration; every accepted trial is projected back onto the constraints.
 if(gTravelViolation(m,l,q))return {q:q0.slice(),ok:false,reason:'Initial slider is outside its travel limit.'};
 if(gMax(base.r)>1e-8){const initial=gSolve(m,l,q,null);if(!initial.ok)return {q:q0.slice(),ok:false,reason:'Assemble the model first.'};q=initial.q}
 const rank=gRank(gConstraints(m,l,q).J,q.length);
 for(let k=0;k<iterations;k++){
  const e=error(q),err=gNorm(e);if(err<1e-14)break;
  const c=gConstraints(m,l,q),basis=gTangentRows(c.J,q.length),a=gPose(l,q,id),p=position(q),rx=p[0]-a[0],ry=p[1]-a[1],kx=Array(q.length).fill(0),ky=kx.slice();
  kx[idx]=1;kx[idx+2]=-ry;ky[idx+1]=1;ky[idx+2]=rx;
  const px=gProjectTangent(kx,basis),py=gProjectTangent(ky,basis),xx=gNorm(px),yy=gNorm(py),xy=px.reduce((s,x,i)=>s+x*py[i],0);
  if(xx+yy<1e-12)break; // fully constrained point
  const lam=1e-5,det=(xx+lam)*(yy+lam)-xy*xy,u=((yy+lam)*e[0]-xy*e[1])/det,v=((xx+lam)*e[1]-xy*e[0])/det;
  const step=px.map((x,i)=>x*u+py[i]*v),limit=Math.min(1,.18/Math.max(1e-12,gMax(step)));let accepted=false;
  for(let h=0;h<7;h++){
   const f=limit*Math.pow(.5,h),trial=q.map((x,i)=>x+step[i]*f),s=gSolve(m,l,trial,null);
   if(s.ok&&s.rank===rank&&gMax(s.q.map((x,i)=>x-q[i]))<.4&&gNorm(error(s.q))<err-1e-14){
    const mid=gSolve(m,l,q.map((x,i)=>(x+s.q[i])/2),null);
    if(!mid.ok||mid.rank!==rank||gContinuationPoseRisk(q,mid.q,s.q)||gContinuationRankRisk([q,mid.q,s.q].map(x=>gContinuationSample(m,l,x,null)),rank))continue;
    q=s.q;accepted=true;moved=true;break
   }
  }
  if(!accepted)break;
 }
 const c=gConstraints(m,l,q);return {q,ok:gMax(c.r)<=1e-8,moved,res:gMax(c.r),dof:q.length-gRank(c.J,q.length),distance:GL*Math.sqrt(gNorm(error(q))),reason:moved?'':'Point cannot move in that direction.'};
}
