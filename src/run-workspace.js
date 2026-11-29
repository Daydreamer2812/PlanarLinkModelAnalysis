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
  try{gAcceptRun(payload);gEndRun(job);if(typeof gEngineeringRunSnapshot!=='undefined'){gEngineeringRunSnapshot=gModelSnapshot();if(job.autoplay&&gPlaybackCanRepeat())ge('gPlay').click()}}catch(e){gFailRun(job,e.message)}
 },0);
}
function gRunLocally(job,model){
 if(gRunJob!==job)return;
 gReleaseRunWorker(job);
 ge('gCalculationEngine').textContent='Local calculation · cooperative mode';
 const iterator=gRunCalculation(model);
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
function gStartRun(autoplay=false){
 if(gRunJob)return;
 gEditorMode('select',false);gStop();
 // Commit any focused input before capturing the model, then lock editing.
 const snapshot=gModelSnapshot(),model=JSON.parse(snapshot),job={snapshot,autoplay:autoplay===true,worker:null,workerURL:null,timer:null,started:performance.now(),focus:document.activeElement};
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
   const url=packed?(job.workerURL=URL.createObjectURL(new Blob([gPortableSolverSource()],{type:'text/javascript'}))):'./src/solver-worker.js?v=1.0.0';
   const worker=new Worker(url);
   job.worker=worker;
   worker.onmessage=({data})=>{
    if(gRunJob!==job||job.worker!==worker)return;
    if(data.type==='progress')gRunProgress(job,data.progress);
    else if(data.type==='result')gPublishRun(job,data.result);
    else if(data.type==='error')gFailRun(job,data.message);
   };
   worker.onerror=e=>{e.preventDefault?.();if(gRunJob===job&&job.worker===worker)gRunLocally(job,model)};
   worker.postMessage({type:'run',model});
  }catch(e){gRunLocally(job,model)}
 },0);
}
function gBindRunWorkspace(){
 ge('gRun').onclick=gStartRun;
 ge('gCalculationCancel').onclick=gCancelRun;
 // Keep all global workbench shortcuts and model edits out of the modal.
 document.addEventListener('keydown',e=>{
  if(!gRunJob)return;
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation?.();if(!ge('gCalculationCancel').disabled)gCancelRun();return}
  if(e.key==='Tab'){e.preventDefault();e.stopImmediatePropagation?.();ge('gCalculationCancel').focus?.();return}
  if(e.target!==ge('gCalculationCancel')){e.preventDefault();e.stopImmediatePropagation?.()}
 },true);
}
