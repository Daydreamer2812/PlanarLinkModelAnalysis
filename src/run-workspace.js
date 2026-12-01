"use strict";
/* Run lifecycle: one immutable input snapshot, no model edits until a complete
   job has returned. A canceled or superseded job cannot publish late frames. */
let gRunJob=null;
const gRunStages={
 prepare:'Preparing model',
 kinematics:'Solving position constraints',
 analysis:'Evaluating motion and loads',
 integration:'Integrating forward dynamics',
 render:'Preparing results'
};
function gRunProgress(job,p){
 if(gRunJob!==job)return;
 const label=gRunStages[p.stage]||'Calculating',bar=ge('gCalculationProgress');
 ge('gCalculationStage').textContent=label;
 const measurable=Number.isFinite(p.done)&&Number.isFinite(p.total)&&p.total>0;
 if(measurable){
  bar.max=p.total;bar.value=Math.min(p.total,p.done);
  ge('gCalculationCount').textContent=p.done+' / '+p.total+' samples · '+Math.floor(100*p.done/p.total)+'%';
 }else{bar.removeAttribute('value');ge('gCalculationCount').textContent='Please wait…'}
 ge('gCalculationElapsed').textContent=((performance.now()-job.started)/1000).toFixed(1)+' s';
}
function gReleaseRunWorker(job){
 job.worker?.terminate();job.worker=null;
 if(job.workerURL){URL.revokeObjectURL(job.workerURL);job.workerURL=null}
}
function gEndRun(job){
 if(gRunJob!==job)return false;
 gReleaseRunWorker(job);if(job.timer!==null)clearTimeout(job.timer);
 gRunJob=null;const overlay=ge('gCalculation'),workspace=ge('generalWorkspace');
 overlay.hidden=true;workspace.inert=false;workspace.removeAttribute('aria-busy');ge('gRun').disabled=false;
 (job.focus?.isConnected?job.focus:ge('gRun')).focus?.({preventScroll:true});return true;
}
function gCancelRun(){
 const job=gRunJob;if(!job)return;
 if(gEndRun(job))gTell('Canceled','Calculation canceled. Previous model and results retained.','solver');
}
function gFailRun(job,message){
 if(gEndRun(job))gTell('Failed',message||'Calculation failed.','solver');
}
function gPublishRun(job,payload){
 if(gRunJob!==job)return;
 if(gModelSnapshot()!==job.snapshot){gFailRun(job,'Model changed during calculation. Run again.');return}
 gRunProgress(job,{stage:'render'});ge('gCalculationCancel').disabled=true;
 // Let the final stage paint before the chart/scene updates on the main thread.
 job.timer=setTimeout(()=>{
  if(gRunJob!==job)return;
  if(gModelSnapshot()!==job.snapshot){gFailRun(job,'Model changed during calculation. Run again.');return}
  try{gAcceptRun(payload);gEndRun(job);if(typeof gEngineeringRunSnapshot!=='undefined')gEngineeringRunSnapshot=gModelSnapshot();
   if(payload.result.branchRequest){if(gr.frames.length)gSeek(gr.frames.length-1);gShowBranchChoice(job,payload.result.branchRequest)}
   else if(job.autoplay&&gPlaybackCanRepeat())ge('gPlay').click();
  }catch(e){if(gRunJob===job)gFailRun(job,e.message);else gTell('Failed',e.message,'solver')}
 },0);
}
function gRunLocally(job,model){
 if(gRunJob!==job)return;
 gReleaseRunWorker(job);
 ge('gCalculationEngine').textContent='Local calculation · cooperative mode';
 const iterator=gRunCalculation(model,job.choices);
 // Budget each UI turn. Numerical evaluations are unchanged; individual
 // solver steps remain atomic and progress never estimates completed samples.
 function pump(){
  if(gRunJob!==job)return;
  try{
   const until=performance.now()+12;let next,last=null,n=0;
   do{
    next=iterator.next();if(next.done){if(last)gRunProgress(job,last);gPublishRun(job,next.value);return}
    last=next.value;
   }while(++n<32&&performance.now()<until);
   if(last)gRunProgress(job,last);
   job.timer=setTimeout(pump,0);
  }catch(e){gFailRun(job,e.message)}
 }
 job.timer=setTimeout(pump,0);
}
function gStartRun(autoplay=false,choices=[]){
 if(gRunJob)return;
 gEditorMode('select',false);gStop();
 // Commit any focused input before capturing the model, then lock editing.
 const snapshot=gModelSnapshot(),model=JSON.parse(snapshot),job={snapshot,choices:Array.isArray(choices)?choices.slice():[],autoplay:autoplay===true,worker:null,workerURL:null,timer:null,started:performance.now(),focus:document.activeElement};
 gRunJob=job;gSpaceHeld=false;gSpaceUsed=false;
 const workspace=ge('generalWorkspace');workspace.inert=true;workspace.setAttribute('aria-busy','true');ge('gRun').disabled=true;
 ge('gCalculationModel').textContent=model.name;
 ge('gCalculationEngine').textContent='Background solver';
 ge('gCalculationCancel').disabled=false;ge('gCalculation').hidden=false;
 gRunProgress(job,{stage:'prepare'});ge('gCalculationCancel').focus?.({preventScroll:true});
 gTell('Calculating','Solving '+model.name+'…','solver');
 // A real worker leaves the viewport responsive even for expensive solves.
 // A portable HTML packs worker source from its already-inline scripts;
 // source-tree file:// cannot reliably load external workers. Both fall back
 // to the exact same cooperative iterator when Worker / Blob URLs fail.
 job.timer=setTimeout(()=>{
  if(gRunJob!==job)return;
  const packed=typeof gPortableSolverSource==='function';
  if(typeof Worker!=='function'||typeof location==='undefined'||(location.protocol==='file:'&&!packed)){gRunLocally(job,model);return}
  try{
   const url=packed?(job.workerURL=URL.createObjectURL(new Blob([gPortableSolverSource()],{type:'text/javascript'}))):'./src/solver-worker.js?v=plma-20261201-19';
   const worker=new Worker(url);
   job.worker=worker;
   worker.onmessage=({data})=>{
    if(gRunJob!==job||job.worker!==worker)return;
    if(data.type==='progress')gRunProgress(job,data.progress);
    else if(data.type==='result')gPublishRun(job,data.result);
    else if(data.type==='error')gFailRun(job,data.message);
   };
   worker.onerror=e=>{e.preventDefault?.();if(gRunJob===job&&job.worker===worker)gRunLocally(job,model)};
   worker.postMessage({type:'run',model,choices:job.choices});
  }catch(e){gRunLocally(job,model)}
 },0);
}
// Each decision belongs to this exact immutable model snapshot and run.
 // Re-solve from the initial assembly with explicit event choices; a fresh
 // Run never silently reuses decisions and the model JSON is unchanged.
function gShowBranchChoice(job,event){
 const dialog=ge('gBranchChoice'),summary=ge('gBranchChoiceSummary'),list=ge('gBranchChoiceOptions');
 if(!dialog||!summary||!list)throw Error('Branch choice dialog unavailable. Motion stopped safely.');
 const input=gm.joints.find(j=>j.id===event.driver),fmt=x=>gFmt(Math.abs(x)<1e-10?0:x,5);
 summary.textContent=(input?.name||event.driver)+' · '+fmt(event.input)+' '+event.unit+' · '+fmt(event.time)+' s. Two distinct locally verified outgoing branches. Choose one to continue the positional solve.';
 list.replaceChildren();
 const a=event.options[0],b=event.options[1],ranked=a.bodies.map((v,i)=>({i,d:Math.max(Math.abs(v.dAngle-b.bodies[i].dAngle),Math.hypot(v.dx-b.bodies[i].dx,v.dy-b.bodies[i].dy))})).sort((p,q)=>q.d-p.d).slice(0,4).filter(v=>v.d>1e-8);
 for(const option of event.options){
  const button=document.createElement('button');button.type='button';button.className='g-branch-option';
  const title=document.createElement('strong');title.textContent=option.id==='smooth'?'A — Continue incoming tangent':'B — Switch to the other tangent';
  const desc=document.createElement('span');desc.textContent=option.id==='smooth'?'Locally continuous slope along the incoming motion.':'Different outgoing slope. At nonzero input speed, velocity can jump; positions only.';
  const details=document.createElement('span');details.className='g-branch-slopes';details.textContent='At input '+fmt(option.previewInput)+' '+event.unit+':';
  for(const {i} of ranked){
   const v=option.bodies[i],line=document.createElement('span');
   line.textContent=(v.name||v.id)+' · θ '+fmt(v.angle)+'° · dθ/du '+fmt(v.dAngle)+' °/'+event.unit+' · dx/du '+fmt(v.dx)+' mm/'+event.unit+' · dy/du '+fmt(v.dy)+' mm/'+event.unit;
   details.append(document.createElement('br'),line);
  }
  button.append(title,desc,details);
  button.onclick=()=>{
   if(gRunJob)return;
   if(gModelSnapshot()!==job.snapshot){dialog.close();gTell('Stopped','Model changed. Run again to resolve branches for the new geometry.','solver');return}
   dialog.close();gStartRun(job.autoplay,[...job.choices.filter(c=>c.eventId!==event.id),{eventId:event.id,choice:option.id}]);
  };
  list.append(button);
 }
 if(!dialog.open)dialog.showModal();ge('gBranchChoiceStop').focus();
}
function gBindBranchChoice(){
 const d=ge('gBranchChoice');if(!d)return;
 ge('gBranchChoiceStop').onclick=()=>d.close();ge('gBranchChoiceClose').onclick=()=>d.close();
 d.addEventListener('keydown',e=>e.stopPropagation());d.addEventListener('keyup',e=>e.stopPropagation());
}
function gBindRunWorkspace(){
 ge('gRun').onclick=gStartRun;
 gBindRunConfig();gBindBranchChoice();
 ge('gCalculationCancel').onclick=gCancelRun;
 // Keep all global workbench shortcuts and model edits out of the modal.
 document.addEventListener('keydown',e=>{
  if(!gRunJob)return;
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation?.();if(!ge('gCalculationCancel').disabled)gCancelRun();return}
  if(e.key==='Tab'){e.preventDefault();e.stopImmediatePropagation?.();ge('gCalculationCancel').focus?.();return}
  if(e.target!==ge('gCalculationCancel')){e.preventDefault();e.stopImmediatePropagation?.()}
 },true);
}

// Run settings share the existing persisted model fields. Never relabel an
// output interval as an integration step; output resolution includes endpoints.
function gRunConfigValues(stop,samples,interval,resolution,mode,singularityPolicy='strict'){
 const number=(v,label)=>{if(String(v).trim()===''||!Number.isFinite(Number(v)))throw Error('Enter a finite '+label+'.');return Number(v)};
 const duration=number(stop,'stop time');
 if(duration<.000001||duration>1e8)throw Error('Stop time must be between 0.000001 and 100000000 s.');
 let steps;
 if(resolution==='interval'){
  const dt=number(interval,'output interval');
  if(dt<=0)throw Error('Output interval must be positive.');
  const ratio=duration/dt;
  steps=Math.max(2,Math.ceil(ratio-1e-12*Math.max(1,ratio))+1);
 }else steps=number(samples,'sample count');
 if(!Number.isInteger(steps)||steps<2||steps>2001)throw Error('Use 2–2001 output samples. Increase the requested interval or shorten the run.');
 if(!['auto','kinematics','inverse','quasistatic','forward'].includes(mode))throw Error('Choose a valid analysis mode.');
 if(!['strict','branch'].includes(singularityPolicy))throw Error('Choose a valid singularity policy.');
 return {duration,steps,mode,singularityPolicy,interval:duration/(steps-1),uniform:resolution==='interval'};
}
// Physical-second schedules are independent of stop time. A deliberate
// shorter run is valid, but the Run settings must not imply all stages execute.
function gRunSequenceSummary(m,T){
 let durations;try{durations=gDriveList(m).filter(d=>d.motion?.type==='sequence').map(d=>gCompileMotionSequence(d.motion,m,d.joint).duration)}catch(e){return ' · Check motion sequence: '+e.message}
 if(!durations.length)return '';
 const longest=Math.max(...durations),n=durations.filter(t=>t>T+1e-12*Math.max(1,t)).length,fmt=gFmt(longest,6);
 return ' · Sequence end '+fmt+' s'+(n?' · '+n+' program'+(n===1?'':'s')+' truncated':' · all stages covered');
}
function gRunSettingsSync(){
 const el=ge('gRunStopTime');if(!el||!gm?.physics)return;
 if(document.activeElement!==el){el.value=gm.physics.duration;delete el.dataset.invalid;el.removeAttribute('aria-invalid')}else if(el.dataset.invalid!=='true')el.value=gm.physics.duration;
 el.title='Stop time (s) · '+gm.drive.steps+' output samples'+gRunSequenceSummary(gm,gm.physics.duration);
}
function gRunConfigCommit(v){
 const convert=v.uniform&&gm.physics.law!=='linear'&&!gProgrammedMotion(gm)&&gDriveList(gm).length>0;
 if(v.duration===gm.physics.duration&&v.steps===gm.drive.steps&&v.mode===gm.physics.mode&&v.singularityPolicy===(gm.physics.singularityPolicy??'strict')&&!convert)return;
 gEngCommit(m=>{
  m.physics.duration=v.duration;m.drive.steps=v.steps;m.physics.mode=v.mode;m.physics.singularityPolicy=v.singularityPolicy;
  // The same physical range law, sampled by time instead of input position.
  // Conversion is opt-in via the requested-interval resolution mode.
  if(convert)for(const d of [m.drive,...(m.drives||[])])if(d.joint&&!d.motion)d.motion={type:'range',law:m.physics.law};
 },'Simulation settings updated. Run to recalculate'+gRunSequenceSummary(gm,v.duration)+'.');
}
function gRunInlineCommit(){
 const el=ge('gRunStopTime');
 try{const v=gRunConfigValues(el.value,gm.drive.steps,null,'samples',gm.physics.mode,gm.physics.singularityPolicy??'strict');delete el.dataset.invalid;el.removeAttribute('aria-invalid');gRunConfigCommit(v);gRunSettingsSync();return true}
 catch(e){el.dataset.invalid='true';el.setAttribute('aria-invalid','true');gTell('Failed',e.message,'solver');return false}
}
function gOpenRunSettings(){
 if(gRunJob)return;gStop();
 const d=ge('gRunConfig');ge('gRunConfigStop').value=gm.physics.duration;ge('gRunConfigSamples').value=gm.drive.steps;ge('gRunConfigInterval').value=gm.physics.duration/(gm.drive.steps-1);ge('gRunConfigResolution').value='samples';ge('gRunConfigMode').value=gm.physics.mode;ge('gRunConfigSingularity').value=gm.physics.singularityPolicy??'strict';
 gRunConfigPreview();if(!d.open)d.showModal();ge('gRunConfigStop').focus();
}
function gRunReadConfig(){return gRunConfigValues(ge('gRunConfigStop').value,ge('gRunConfigSamples').value,ge('gRunConfigInterval').value,ge('gRunConfigResolution').value,ge('gRunConfigMode').value,ge('gRunConfigSingularity').value)}
function gRunConfigPreview(){
 const byInterval=ge('gRunConfigResolution').value==='interval';
 const policy=ge('gRunConfigSingularity'),forceMode=!['auto','kinematics'].includes(ge('gRunConfigMode').value);policy.disabled=forceMode;
 ge('gRunConfigSamplesLabel').hidden=byInterval;ge('gRunConfigIntervalLabel').hidden=!byInterval;
 const err=ge('gRunConfigError'),summary=ge('gRunConfigSummary');
 try{const v=gRunReadConfig();err.hidden=true;summary.textContent='0 → '+v.duration+' s · '+v.steps+' samples · '+(v.uniform||gProgrammedMotion(gm)||gm.physics.law==='linear'||v.mode==='forward'?'Δt = ':'mean Δt = ')+Number(v.interval.toPrecision(6))+' s'+gRunSequenceSummary(gm,v.duration)+(forceMode?' · Strict for load/dynamic analysis':v.singularityPolicy==='branch'?' · Ask at a verified branch intersection (kinematics only)':'');if(byInterval)ge('gRunConfigSamples').value=v.steps;else ge('gRunConfigInterval').value=v.interval;ge('gRunConfigGo').disabled=false;ge('gRunConfigApply').disabled=false}
 catch(e){err.textContent=e.message;err.hidden=false;summary.textContent='';ge('gRunConfigGo').disabled=true;ge('gRunConfigApply').disabled=true}
}
function gBindRunConfig(){
 const d=ge('gRunConfig'),el=ge('gRunStopTime');if(!d||!el)return;
 el.addEventListener('change',gRunInlineCommit);
 el.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();if(gRunInlineCommit())el.blur()}else if(e.key==='Escape'){delete el.dataset.invalid;el.removeAttribute('aria-invalid');el.value=gm.physics.duration;el.blur();e.stopPropagation()}});
 ge('gRunSettings').onclick=gOpenRunSettings;
 const close=()=>d.close();ge('gRunConfigCancel').onclick=close;ge('gRunConfigClose').onclick=close;
 ge('gRunConfigForm').addEventListener('input',gRunConfigPreview);
 ge('gRunConfigForm').addEventListener('change',gRunConfigPreview);
 const apply=run=>{ try{const v=gRunReadConfig();if(run&&gResolvedPhysicsMode({...gm,physics:{...gm.physics,mode:v.mode}})!=='forward'&&!gDriveList(gm).length)throw Error('Assign a motion driver or select Forward dynamics.');delete el.dataset.invalid;el.removeAttribute('aria-invalid');gRunConfigCommit(v);gRunSettingsSync();d.close();if(run)gStartRun(true)}catch(e){const err=ge('gRunConfigError');err.textContent=e.message;err.hidden=false}};
 ge('gRunConfigApply').onclick=()=>apply(false);ge('gRunConfigForm').onsubmit=e=>{e.preventDefault();apply(true)};
 d.addEventListener('keydown',e=>e.stopPropagation());d.addEventListener('keyup',e=>e.stopPropagation());
}
