"use strict";
/* Motion setup: a non-modal editor of the existing joint-coordinate programs.
   The preview and commit both use the numerical model/profile API. Drafts,
   target selection and preview are UI state, not part of assembly history. */
const gMotionWindowId='motion-setup';
let gMotionWindow=null,gMotionDraft=null,gMotionPicking=false;
const gMotionLaws=[['linear','Constant rate'],['smooth','Smooth quintic'],['cycloidal','Cycloidal'],['cosine','Half-cosine']];
const gMotionKinds=[['range','Start → end'],['sequence','Motion sequence · timed stages'],['sinusoidal','Oscillate / reciprocate'],['keyframes','Keyframe sequence'],['legacy','Start → end · shared law']];
const gMotionStageKinds=[['move','Move in duration'],['rate','Move to target at mean speed'],['timedRate','Move at mean rate for duration'],['hold','Hold position']];
const gMotionStageDefault=()=>({mode:'hold',basis:'relative',target:0,duration:1,speed:1});
const gMotionSeconds=v=>Math.abs(v)>0&&Math.abs(v)<.001?Number(v).toPrecision(4):gFmt(v,3);
function gMotionEligible(m=gm){
 return m.joints.filter(j=>j.type!=='F'&&(!gIsSuppressed(m,'joint:'+j.id)||gAllDrives(m).some(d=>d.joint===j.id)));
}
function gMotionTargetFromRef(ref,m=gm){
 const s=String(ref||''),[kind,id]=s.includes(':')?s.split(':'):['joint',s],joints=gMotionEligible(m);
 if(kind==='joint'||kind==='drive')return joints.find(j=>j.id===id)?.id||'';
 if(kind!=='body'||id==='G')return '';
 const incident=joints.filter(j=>j.A===id||j.B===id);
 if(incident.length===1)return incident[0].id;
 const active=incident.filter(j=>gDriveList(m).some(d=>d.joint===j.id));
 return active.length===1?active[0].id:'';
}
function gMotionDefaultTarget(m=gm,ref=''){
 return gMotionTargetFromRef(ref,m)||gDriveList(m)[0]?.joint||gAllDrives(m)[0]?.joint||gMotionEligible(m)[0]?.id||'';
}
function gMotionInitialCoord(m,id){
 const l=gLayout(m),j=m.joints.find(j=>j.id===id);
 return j?gDriveAt(l.q0,l,j):NaN;
}
function gMotionDefaultFields(m,id){
 const j=gMotionEligible(m).find(j=>j.id===id);
 if(!j)return null;
 const d=gAllDrives(m).find(d=>d.joint===id),p=d?.motion,x=gMotionInitialCoord(m,id),span=j.type==='R'?30:Math.max(0,Math.min(50,x-gTravelSpan(m,j)[0],gTravelSpan(m,j)[1]-x)),
  start=d?.start??x,end=d?.end??gTravelSuggestedEnd(m,j,x,j.type==='R'?360:100);
 return {type:d?(p?.type||'legacy'):'range',start,end,
  law:p?.law||m.physics.law,duration:m.physics.duration,steps:m.drive.steps,
  offset:p?.offset??x,amplitude:p?.amplitude??span,cycles:p?.cycles??1,phase:p?.phase??0,
  sequenceStart:p?.type==='sequence'?p.start:start,
  stages:p?.type==='sequence'?p.stages.map(s=>({...gMotionStageDefault(),...s})):[{...gMotionStageDefault(),mode:'move',basis:'absolute',target:end,duration:m.physics.duration}],
  keys:(p?.points||[{t:0,value:x},{t:.5,value:x+span},{t:1,value:x}]).map(v=>v.t+', '+v.value).join('\n')};
}
function gMotionValue(value,label,max=1e7){
 const n=Number(value);
 if(value===null||value===undefined||String(value).trim()===''||!Number.isFinite(n)||Math.abs(n)>max)throw Error('Enter a finite '+label+' (magnitude ≤ '+max.toLocaleString('en-US')+').');
 return n;
}
// Validate only the visible/meaningful fields of a stage; the editor can
// retain raw values while switching modes without leaking them into JSON.
function gMotionSequenceFromValues(v){
 if(!Array.isArray(v.stages)||v.stages.length<1||v.stages.length>100)throw Error('Use 1–100 motion stages.');
 const start=gMotionValue(v.sequenceStart,'sequence start');
 const stages=v.stages.map((row,i)=>{
  const mode=row?.mode,s={mode},label='stage '+(i+1);
  if(!gMotionStageKinds.some(k=>k[0]===mode))throw Error('Select a valid mode for '+label+'.');
  if(mode==='move'||mode==='rate'){
   if(!['absolute','relative'].includes(row.basis))throw Error('Select the coordinate basis for '+label+'.');
   s.basis=row.basis;s.target=gMotionValue(row.target,label+' target');
  }
  if(mode==='move'||mode==='timedRate'||mode==='hold')s.duration=gMotionValue(row.duration,label+' duration',1e8);
  if(mode==='rate'||mode==='timedRate')s.speed=gMotionValue(row.speed,label+' mean speed/rate');
  return s;
 });
 const profile={type:'sequence',start,stages};
 return {profile,compiled:gCompileMotionSequence(profile)};
}
function gMotionDraftFromValues(m,id,v){
 const j=gMotionEligible(m).find(j=>j.id===id);
 if(!j)throw Error('Select an active revolute or prismatic joint.');
 const type=v.type,law=['range','legacy'].includes(type)?v.law:m.physics.law;
 if(!gMotionKinds.some(k=>k[0]===type))throw Error('Select a valid motion definition.');
 if(!gMotionLaws.some(l=>l[0]===law))throw Error('Select a valid time profile.');
 const duration=gMotionValue(v.duration,'duration',1e8),steps=gMotionValue(v.steps,'sample count',2001);
 if(duration<1e-6)throw Error('Duration must be positive and at least 0.000001 s.');
 if(!Number.isInteger(steps)||steps<2)throw Error('Use 2–2001 whole output samples.');
 const old=gAllDrives(m).find(d=>d.joint===id),record={joint:id,start:0,end:0};
 if(old?.suppressed!==undefined)record.suppressed=old.suppressed;
 if(old?.name!==undefined)record.name=old.name;
 const num=k=>gMotionValue(v[k],k);
 if(type==='range'||type==='legacy'){
  record.start=num('start');record.end=num('end');if(type==='range')record.motion={type,law};
 }else if(type==='sequence'){
  const {profile,compiled}=gMotionSequenceFromValues(v);
  record.motion=profile;record.start=compiled.points[0].value;record.end=compiled.points.at(-1).value;
 }else if(type==='sinusoidal'){
  const offset=num('offset'),amplitude=num('amplitude'),cycles=gMotionValue(v.cycles,'cycles',100),phase=num('phase');
  if(cycles<=0)throw Error('Cycles must be greater than zero and at most 100.');
  if(Math.abs(offset)+Math.abs(amplitude)>1e7)throw Error('Combined offset and amplitude magnitude exceeds 10,000,000.');
  record.motion={type,offset,amplitude,cycles,phase};
  record.start=gDriveProfileAt(m,record,0).value;record.end=gDriveProfileAt(m,record,1).value;
 }else{
  const points=gEngParseKeyframes(v.keys);
  if(points.length<2||points.length>200||points[0].t!==0||points.at(-1).t!==1||points.some((p,i)=>Math.abs(p.value)>1e7||p.t<0||p.t>1||i&&p.t-points[i-1].t<1e-6))throw Error('Use 2–200 keyframes, finite coordinates, first time 0, last time 1, increasing times separated by at least 0.000001.');
  record.motion={type,points};record.start=points[0].value;record.end=points.at(-1).value;
 }
 const travelError=gTravelDriverError({...m,physics:{...m.physics,duration}},record);if(travelError)throw Error(travelError);
 return {record,type,law,duration,steps};
}
function gMotionWriteDraft(m,id,draft){
 const old=gAllDrives(m).find(d=>d.joint===id);
 if(!gMotionEligible(m).some(j=>j.id===id))throw Error('This joint no longer accepts motion.');
 if(old){delete old.motion;Object.assign(old,draft.record)}
 else if(!m.drive.joint){delete m.drive.motion;delete m.drive.name;Object.assign(m.drive,draft.record)}
 else (m.drives??=[]).push(draft.record);
 m.drive.steps=draft.steps;m.physics.duration=draft.duration;
 if(draft.type==='legacy')m.physics.law=draft.law;
 return m;
}
function gMotionRemoveRecord(m,id){
 if(!gAllDrives(m).some(d=>d.joint===id))throw Error('No motion is defined for this joint.');
 // Primary metadata (including old name/suppression) must not leak to the
 // next promoted motion. Preserve the global output sample count.
 if(m.drive.joint===id){
  const steps=m.drive.steps; m.drive={joint:'',start:0,end:0,steps};
 }else m.drives=m.drives.filter(d=>d.joint!==id);
 return gNormalize(m);
}
function gMotionPreviewData(m,draft){
 const {record,type,law,duration}=draft,model={...m,physics:{...m.physics,duration,law:type==='legacy'?law:m.physics.law}};
 // Include exact knots/turning points in addition to the uniform grid. A
 // narrow keyframed excursion therefore cannot disappear in the preview.
 const n=type==='sinusoidal'?Math.min(1201,Math.max(121,Math.ceil(record.motion.cycles*12)+1)):121;
 const ts=[...new Set([...Array.from({length:n},(_,i)=>i/(n-1)),...gDriverCriticalTimes(record,model)])].sort((a,b)=>a-b);
 const values=ts.map(t=>gDriveProfileAt(model,record,t).value);
 const [min,max]=gDriverRange(model,record),initial=gMotionInitialCoord(m,record.joint);
 if(!values.every(Number.isFinite)||![min,max,initial].every(Number.isFinite))throw Error('Nonfinite motion profile.');
 return {ts,values,min,max,initial,start:values[0],end:values.at(-1),duration,sequenceDuration:type==='sequence'?gCompileMotionSequence(record.motion).duration:null};
}
function gMotionPreviewMarkup(m,draft,unit){
 const p=gMotionPreviewData(m,draft),range=p.max-p.min,flat=range<1e-10,y=v=>flat?36:9+53*(p.max-v)/range;
 const pts=p.values.map((v,i)=>(8+308*p.ts[i]).toFixed(2)+','+y(v).toFixed(2)).join(' ');
 const startAligned=Math.abs(p.start-p.initial)<1e-6;
 const programNote=p.sequenceDuration===null?'':p.sequenceDuration>p.duration+1e-9?
  '<div class="mw-motion-preview-note mw-motion-warning">Stop time cuts this program before its final stage ('+gEsc(gMotionSeconds(p.sequenceDuration))+' s). Extend the run to finish it.</div>':
  p.sequenceDuration<p.duration-1e-9?'<div class="mw-motion-preview-note">Program ends at '+gEsc(gMotionSeconds(p.sequenceDuration))+' s; holds final coordinate until Stop time.</div>':'<div class="mw-motion-preview-note">Program ends at Stop time.</div>';
 return '<div class="mw-motion-range"><strong>Coordinate preview · run</strong><span>'+gEsc(gFmt(p.min,2)+' … '+gFmt(p.max,2)+' '+unit)+'</span></div>'+
 '<svg viewBox="0 0 324 84" role="img" aria-label="Prescribed joint coordinate versus time"><path d="M8 9V62H316M8 9H316M8 35.5H316" stroke="currentColor" stroke-width=".7" opacity=".25" fill="none"/><polyline points="'+pts+'" stroke="var(--accent)" stroke-width="1.8" fill="none"/><circle cx="8" cy="'+y(p.start).toFixed(2)+'" r="2.3" fill="var(--accent)"/><text x="8" y="77" fill="currentColor">0 s</text><text x="316" y="77" text-anchor="end" fill="currentColor">'+gEsc(gFmt(p.duration,3))+' s</text></svg>'+
 '<div class="mw-motion-preview-note'+(startAligned?'':' mw-motion-warning')+'">'+(startAligned?'Start matches initial coordinate.':'Start differs from initial '+gEsc(gFmt(p.initial,3)+' '+unit)+'. Check assembly or use Initial pose.')+'</div>'+programNote;
}
function gMotionField(k,label,value,attrs=''){
 return '<label class="mw-motion-field"><span>'+gEsc(label)+'</span><input type="number" id="mwMotion_'+k+'" value="'+gEsc(value)+'" step="any" '+attrs+'></label>';
}
function gMotionChoice(k,label,choices,value){
 return '<label class="mw-motion-field"><span>'+gEsc(label)+'</span><select id="mwMotion_'+k+'">'+choices.map(([a,b])=>gEngOpt(a,b,a===value)).join('')+'</select></label>';
}
function gMotionTargetOptions(m,id){
 const choices=gMotionEligible(m).map(j=>{
  const d=gAllDrives(m).find(d=>d.joint===j.id),note=gIsSuppressed(m,'joint:'+j.id)?' · inactive joint':d?.suppressed?' · suppressed':d?' · motion defined':'';
  return gEngOpt(j.id,j.name+' ['+j.id+'] · '+(j.type==='R'?'R':'P')+note,j.id===id);
 });
 return choices.length?choices.join(''):'<option value="">No revolute / prismatic joint</option>';
}
const gMotionKeys=['type','start','end','law','duration','steps','offset','amplitude','cycles','phase','keys','sequenceStart'];
function gMotionReadValues(){
 return {...Object.fromEntries(gMotionKeys.map(k=>[k,ge('mwMotion_'+k)?.value])),stages:gMotionDraft?.stages?.map(s=>({...s}))};
}
function gMotionSequenceSummary(points,index,unit){
 const a=points?.[index],b=points?.[index+1];if(!a||!b)return 'Check stage values';
 const delta=b.value-a.value,direction=delta===0?'Hold':unit==='°'?(delta>0?'CCW':'CW'):(delta>0?'+ axis':'− axis');
 return gMotionSeconds(a.t)+'–'+gMotionSeconds(b.t)+' s · '+gFmt(a.value,2)+' → '+gFmt(b.value,2)+' '+unit+' · '+direction;
}
function gMotionStageEditor(){
 const editor=ge('mwMotionStageEditor'),draft=gMotionDraft;
 if(!editor||!draft?.stages?.length)return;
 const j=gm.joints.find(j=>j.id===draft.id);if(!j){editor.textContent='Joint removed. Reload fields.';return;}
 const index=draft.stageIndex,row=draft.stages[index],unit=j.type==='R'?'°':'mm',
  coord=row.mode==='move'||row.mode==='rate',timed=row.mode==='move'||row.mode==='timedRate'||row.mode==='hold',speed=row.mode==='rate'||row.mode==='timedRate';
 editor.innerHTML='<h4>Stage '+(index+1)+'</h4>'+gMotionChoice('stage_mode','Action',gMotionStageKinds,row.mode)+
 (coord?gMotionChoice('stage_basis','Target coordinate',[['absolute','Absolute coordinate'],['relative','Relative displacement']],row.basis)+gMotionField('stage_target',(row.basis==='relative'?'Displacement':'Target')+' ('+unit+')',row.target):'')+
 '<div class="mw-motion-grid">'+(timed?gMotionField('stage_duration','Duration (s)',row.duration,'min="0.000001" max="100000000"'):'')+
 (speed?gMotionField('stage_speed',(row.mode==='timedRate'?'Signed mean rate':'Mean speed magnitude')+' ('+unit+'/s)',row.speed,row.mode==='rate'?'min="0.000001"':''):'')+'</div>'+
 '<p class="mw-motion-note">'+(row.mode==='hold'?'Keep the previous endpoint fixed for this duration.':row.mode==='rate'?'Duration = absolute displacement ÷ positive mean speed. Direction follows the target.':row.mode==='timedRate'?'Displacement = signed mean rate × duration.':'Move smoothly from the previous endpoint to this target.')+'</p>';
 for(const k of ['mode','basis','target','duration','speed']){
  const el=ge('mwMotion_stage_'+k);if(!el)continue;
  if(k==='mode'||k==='basis')el.onchange=()=>{row[k]=el.value;gMotionStageEditor();gMotionRefreshPreview(true);ge('mwMotion_stage_'+k)?.focus()};
  else el.oninput=()=>{row[k]=el.value;gMotionRefreshPreview(true);};
 }
}
// Stages are draft-only. Reordering a stage moves its definition, not an
// already resolved endpoint; relative targets are recalculated in new order.
function gMotionStageEdit(action){
 const draft=gMotionDraft;if(!draft?.stages?.length)return;
 const rows=draft.stages,i=draft.stageIndex;
 if(action==='add'&&rows.length<100){rows.splice(i+1,0,gMotionStageDefault());draft.stageIndex=i+1;}
 else if(action==='duplicate'&&rows.length<100){rows.splice(i+1,0,{...rows[i]});draft.stageIndex=i+1;}
 else if(action==='up'&&i>0){[rows[i-1],rows[i]]=[rows[i],rows[i-1]];draft.stageIndex=i-1;}
 else if(action==='down'&&i<rows.length-1){[rows[i+1],rows[i]]=[rows[i],rows[i+1]];draft.stageIndex=i+1;}
 else if(action==='remove'&&rows.length>1){rows.splice(i,1);draft.stageIndex=Math.min(i,rows.length-1);}
 else return;
 gMotionStageEditor();gMotionRefreshPreview(true);
}
function gMotionSequenceRefresh(){
 const draft=gMotionDraft,box=ge('mwMotionStageList');
 if(!box||!draft?.stages?.length)return;
 const j=gm.joints.find(j=>j.id===draft.id);if(!j){box.textContent='Joint removed. Reload fields.';return;}
 const unit=j.type==='R'?'°':'mm';
 let compiled=null;
 try{compiled=gMotionSequenceFromValues(gMotionReadValues()).compiled}catch(_){}
 box.innerHTML=draft.stages.map((s,i)=>'<button type="button" data-motion-stage="'+i+'" aria-pressed="'+String(i===draft.stageIndex)+'" class="mw-motion-stage-item"><span class="mw-motion-stage-number">'+(i+1)+'</span><span><b>'+gEsc(gMotionStageKinds.find(k=>k[0]===s.mode)?.[1]||'Invalid stage')+'</b><small>'+gEsc(gMotionSequenceSummary(compiled?.points,i,unit))+'</small></span></button>').join('');
 for(const b of box.querySelectorAll('[data-motion-stage]'))b.onclick=()=>{draft.stageIndex=Number(b.dataset.motionStage);gMotionStageEditor();gMotionSequenceRefresh();box.querySelector('[data-motion-stage="'+draft.stageIndex+'"]')?.focus()};
 for(const [id,disabled] of [['Add',draft.stages.length>=100],['Duplicate',draft.stages.length>=100],['Up',draft.stageIndex===0],['Down',draft.stageIndex===draft.stages.length-1],['Remove',draft.stages.length<=1]])ge('mwMotionStage'+id).disabled=disabled;
 const total=ge('mwMotionSequenceTotal');total.textContent=draft.stages.length+' stage'+(draft.stages.length===1?'':'s')+(compiled?' · '+gMotionSeconds(compiled.duration)+' s total':' · Check stage values');
}
// Each lane shares seconds horizontally. Coordinate values/ranges stay in
// each driver's own unit; no misleading common vertical scale for deg/mm.
function gMotionTimelineData(m,draft,id,runDuration){
 const model={...m,physics:{...m.physics,duration:runDuration,law:draft?.type==='legacy'?draft.law:m.physics.law}};
 const records=gAllDrives(m).map(d=>d.joint===id&&draft?draft.record:d);
 if(draft&&!records.some(d=>d.joint===id))records.push(draft.record);
 if(!draft&&!records.some(d=>d.joint===id)&&id)records.push({joint:id});
 let longest=0,horizon=runDuration;
 const tracks=records.map(d=>{
  const j=m.joints.find(j=>j.id===d.joint),unit=j?.type==='R'?'°':'mm',
   state=gIsSuppressed(m,'joint:'+d.joint)?'Inactive joint/body':d.suppressed?'Suppressed':d.joint===id&&draft?'Draft':'Active',
   label=(j?.name||d.joint)+' ['+d.joint+']';
  if(d.joint===id&&!draft)return {id:d.joint,label,unit,state:'Draft invalid',error:'Correct current draft to preview this driver.',segments:[]};
  try{
   let points,sequenceDuration=null;
   if(d.motion?.type==='sequence'){
    const seq=gCompileMotionSequence(d.motion);points=seq.points;sequenceDuration=seq.duration;
    horizon=Math.max(horizon,seq.duration);
    if(state==='Active'||state==='Draft')longest=Math.max(longest,seq.duration);
   }
   const [min,max]=gDriverRange(model,d),segments=points?points.slice(1).map((b,i)=>{
    const a=points[i],delta=b.value-a.value;
    return {from:a.t,to:b.t,direction:delta===0?'hold':delta>0?'positive':'negative',label:gMotionSequenceSummary(points,i,unit)};
   }):[{from:0,to:runDuration,direction:'profile',label:gMotionKinds.find(k=>k[0]===(d.motion?.type||'legacy'))?.[1]||'Motion profile'}];
   if(sequenceDuration!==null&&sequenceDuration<runDuration)segments.push({from:sequenceDuration,to:runDuration,direction:'hold',label:'Hold final coordinate after sequence'});
   return {id:d.joint,label,unit,state,min,max,sequenceDuration,segments};
  }catch(e){return {id:d.joint,label,unit,state,error:e.message,segments:[]};}
 });
 return {tracks,longest,horizon,runDuration};
}
function gMotionTimelineMarkup(data){
 const pct=t=>Math.max(0,Math.min(100,100*t/data.horizon)).toFixed(6),stop=pct(data.runDuration),truncated=data.longest>data.runDuration,extended=data.horizon>data.runDuration;
 const line='<span class="mw-motion-timeline-stop" style="left:'+stop+'%" title="Stop time '+gEsc(gMotionSeconds(data.runDuration))+' s"></span>';
 return '<div class="mw-motion-timeline-caption"><span>0 s</span><span>'+gEsc(gMotionSeconds(data.horizon))+' s</span></div>'+
 data.tracks.map(t=>'<div class="mw-motion-lane'+(t.state==='Inactive joint/body'||t.state==='Suppressed'?' mw-motion-lane-inactive':'')+'"><div class="mw-motion-lane-name"><b title="'+gEsc(t.label)+'">'+gEsc(t.label)+'</b><small>'+gEsc(t.state)+'</small></div>'+
 (t.error?'<p class="mw-motion-note mw-motion-warning">'+gEsc(t.error)+'</p>':'<div class="mw-motion-lane-range">'+gEsc(gFmt(t.min,2)+' … '+gFmt(t.max,2)+' '+t.unit+' · during run')+'</div><div class="mw-motion-lane-bar" role="img" aria-label="'+gEsc(t.segments.map(s=>gMotionSeconds(s.from)+' to '+gMotionSeconds(s.to)+' s: '+s.label).join('; '))+'">'+
 t.segments.map(s=>'<span class="mw-motion-segment mw-motion-segment-'+s.direction+'" style="left:'+pct(s.from)+'%;width:'+pct(s.to-s.from)+'%" title="'+gEsc(s.label)+'"></span>').join('')+line+'</div>')+'</div>').join('')+
 '<p class="mw-motion-note">'+(extended?'Dashed marker: Stop time '+gEsc(gMotionSeconds(data.runDuration))+' s. '+(truncated?'Active sequences continue beyond it.':'Only inactive or suppressed sequences continue beyond it.'):'All lanes share the same absolute run time.')+'</p><div class="mw-motion-timeline-legend"><span><i class="mw-motion-segment-positive"></i> Positive</span><span><i class="mw-motion-segment-negative"></i> Negative</span><span><i class="mw-motion-segment-hold"></i> Hold</span><span><i class="mw-motion-segment-profile"></i> Other law</span></div>';
}
function gMotionRefreshTimeline(draft){
 const box=ge('mwMotionTimeline'),fit=ge('mwMotionFitTime');if(!box||!fit)return;
 const requested=Number(ge('mwMotion_duration')?.value),runDuration=Number.isFinite(requested)&&requested>=1e-6&&requested<=1e8?requested:gm.physics.duration,
  data=gMotionTimelineData(gm,draft,gMotionDraft.id,runDuration);
 box.innerHTML=gMotionTimelineMarkup(data);
 fit.disabled=!draft||!(data.longest>runDuration);
 fit.onclick=()=>{if(fit.disabled)return;ge('mwMotion_duration').value=data.longest;gMotionRefreshPreview(true);gMotionStatus('Stop time extended in draft. Apply to update the shared run.','warning')};
}
function gMotionStatus(message,severity=''){
 const node=ge('mwMotionStatus');if(!node)return;
 if(typeof gNoticeInline==='function')gNoticeInline(node,message,severity,'engineering');else{node.textContent=message;node.dataset.state=severity;}
}
function gMotionCurrent(){
 if(!gMotionDraft)return false;
 if(gMotionDraft.model!==gModelSnapshot()){gMotionStatus('Assembly changed. Reload fields before applying.','warning');return false;}
 return true;
}
function gMotionDirty(){return !!gMotionDraft&&gMotionDraft.dirty===true;}
function gMotionCancelPicking(restore=false){
 const wasPicking=gMotionPicking;gMotionPicking=false;
 const b=ge('mwMotionPick');if(b){b.setAttribute('aria-pressed','false');b.textContent='Pick joint';}
 const title=ge('mwMotionHandle')?.querySelector('span');if(title)title.textContent='Motion setup';
 if(restore&&wasPicking&&gPopupIsOpen(gMotionWindowId))gPopupOpen(gMotionWindowId);
}
function gMotionSetPicking(){
 if(gMotionPicking){gMotionCancelPicking(true);gMotionStatus('');return;}
 if(gMotionDirty()){gMotionStatus('Apply or reload the draft before picking another joint.','warning');return;}
 // Leave pending sketch/drag modes before the user's next primary click.
 if(gTool!=='select')gEditorMode('select',false);
 if(gPlaying)gStop();
 if(typeof gLoadCancelPick==='function')gLoadCancelPick();
 gMotionPicking=true;
 const b=ge('mwMotionPick');if(b){b.setAttribute('aria-pressed','true');b.textContent='Cancel pick';}
 gMotionStatus('Click an R/P joint or its existing motion on the drawing or tree.');
 const title=ge('mwMotionHandle')?.querySelector('span');if(title)title.textContent='Motion setup · Pick joint';
 gTell('Ready','Pick a revolute or prismatic joint in the drawing or tree. Escape cancels.');
 // Uncover the mechanism before picking; one valid selection restores panel.
 if(gPopupIsOpen(gMotionWindowId))gPopupMinimize(gMotionWindowId);
}
function gMotionAdoptTarget(id){
 if(id===gMotionDraft?.id){gMotionCancelPicking(true);if(!gMotionDirty()&&gMotionDraft.model!==gModelSnapshot())gMotionRender(id,'Joint selected.');else gMotionStatus('Joint selected.');return true;}
 if(gMotionDirty()){const el=ge('mwMotionTarget');if(el)el.value=gMotionDraft.id;gMotionStatus('Apply or reload your changes before selecting another joint.','warning');return false;}
 if(!gMotionEligible(gm).some(j=>j.id===id)){gMotionStatus('Select a valid revolute or prismatic joint.','warning');return false;}
 gMotionCancelPicking(true);gMotionRender(id);return true;
}
function gMotionAcceptSelection(ref){
 // Explicit opt-in; ordinary inspection never replaces a pending form.
 if(!gMotionPicking||!gPopupIsOpen(gMotionWindowId))return false;
 const id=gMotionTargetFromRef(ref);
 if(!id){gMotionStatus('Pick an R/P joint (or an unambiguous body) to continue.','warning');gTell('Ready','Choose a revolute or prismatic joint, or press Escape to cancel.');return false;}
 return gMotionAdoptTarget(id);
}
function gMotionRefreshPreview(markDirty=false){
 if(markDirty&&gMotionDraft)gMotionDraft.dirty=true;
 const type=ge('mwMotion_type')?.value,preview=ge('mwMotionPreview'),button=ge('mwMotionApply');
 if(!preview||!button||!gMotionDraft?.id)return;
 if(!gMotionEligible(gm).some(j=>j.id===gMotionDraft.id)){
  preview.textContent='Joint is no longer available. Reload fields.';button.disabled=true;ge('mwMotionFitTime').disabled=true;return;
 }
 for(const [key,visible] of [['mwMotionRange',type==='range'||type==='legacy'],['mwMotionSin',type==='sinusoidal'],['mwMotionKeys',type==='keyframes'],['mwMotionSequence',type==='sequence']]){const el=ge(key);if(el)el.hidden=!visible;}
 if(type==='sequence')gMotionSequenceRefresh();
 let draft=null;
 try{
  draft=gMotionDraftFromValues(gm,gMotionDraft.id,gMotionReadValues());const j=gm.joints.find(j=>j.id===gMotionDraft.id),unit=j.type==='R'?'°':'mm';
  preview.innerHTML=gMotionPreviewMarkup(gm,draft,unit);
  button.disabled=false;
 }catch(e){preview.textContent=e.message;button.disabled=true;}
 gMotionRefreshTimeline(draft);
}
function gMotionInitialAction(kind){
 try{
  const id=gMotionDraft.id,j=gm.joints.find(j=>j.id===id),initial=gMotionInitialCoord(gm,id),type=ge('mwMotion_type').value;
  if(kind==='positive'||kind==='negative'){
   ge('mwMotion_start').value=initial;ge('mwMotion_end').value=gTravelSuggestedEnd(gm,j,initial,(j.type==='R'?360:100)*(kind==='positive'?1:-1));
  }else if(type==='sinusoidal'){
   const amp=gMotionValue(ge('mwMotion_amplitude').value,'amplitude'),phase=gMotionValue(ge('mwMotion_phase').value,'phase');
   ge('mwMotion_offset').value=initial-amp*Math.sin(phase*GDEG);
  }else if(type==='sequence'){
   ge('mwMotion_sequenceStart').value=initial;
  }else if(type==='keyframes'){
   const points=gEngParseKeyframes(ge('mwMotion_keys').value);if(!points.length||points[0].t!==0)throw Error('Set first keyframe time to 0 first.');
   points[0].value=initial;ge('mwMotion_keys').value=points.map(p=>p.t+', '+p.value).join('\n');
  }else ge('mwMotion_start').value=initial;
  gMotionRefreshPreview(true);gMotionStatus('Draft updated. Apply to save.');
 }catch(e){gMotionStatus(e.message,'error');}
}
function gMotionEquivalent(m,id,draft){
 const old=gAllDrives(m).find(d=>d.joint===id),r=draft.record;
 const canonical=v=>v===undefined?'undefined':v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
 return !!old&&old.start===r.start&&old.end===r.end&&canonical(old.motion)===canonical(r.motion)&&m.drive.steps===draft.steps&&m.physics.duration===draft.duration&&(draft.type!=='legacy'||m.physics.law===draft.law);
}
function gMotionApply(){
 if(!gMotionCurrent())return false;
 try{
  const id=gMotionDraft.id,draft=gMotionDraftFromValues(gm,id,gMotionReadValues()),next=gMotionWriteDraft(gCopy(gm),id,draft);
  gCheck(next);gPhysicsCheck(next);
  // Apply once; a no-op never invalidates solved results.
  if(!gMotionEquivalent(gm,id,draft))
   gEngCommit(m=>gMotionWriteDraft(m,id,draft),'Updated motion for '+gm.joints.find(j=>j.id===id).name+'.');
  gMotionRender(id,'Motion saved. Run to calculate the assembly.');return true;
 }catch(e){gMotionStatus(e.message,'error');return false;}
}
function gMotionChange(action){
 if(!gMotionCurrent())return;
 if(gMotionDirty()){gMotionStatus('Apply or reload the draft before changing the motion state.','warning');return;}
 const id=gMotionDraft.id;
 try{
  if(action==='remove')gEngCommit(m=>gMotionRemoveRecord(m,id),'Removed prescribed motion. Ctrl+Z restores.');
  if(action==='toggle')gEngCommit(m=>{const d=gAllDrives(m).find(d=>d.joint===id);if(!d)throw Error('No motion is defined.');d.suppressed=!d.suppressed;},'Updated motion activation.');
  gMotionRender(id,action==='remove'?'Motion removed.':'Motion activation updated.');
 }catch(e){gMotionStatus(e.message,'error');}
}
function gMotionOpenPlot(id){
 const specs=typeof gMeasureDirectGroups==='function'?gMeasureDirectGroups('joint:'+id).flatMap(g=>g[1]):[];
 const s=specs.find(v=>v.quantity==='jointPosition');
 if(!s){gMotionStatus('No coordinate channel is available for this joint.','warning');return;}
 if(typeof gPinCanvasPlot==='function')gPinCanvasPlot({specs:[s],title:s.label,xmode:'time',display:'graph'});
 // Creating an instrument may update model persistence, so keep the clean
 // form on the new canonical snapshot without bypassing a dirty draft.
 if(!gMotionDirty())gMotionDraft.model=gModelSnapshot();
}
function gMotionRender(id='',message=''){
 const box=ge('mwMotionFields');if(!box)return;
 const target=ge('mwMotionTarget');id=id||gMotionDefaultTarget(gm,gSelected);
 const j=gMotionEligible(gm).find(j=>j.id===id),values=gMotionDefaultFields(gm,id),d=gAllDrives(gm).find(d=>d.joint===id);
 target.innerHTML=gMotionTargetOptions(gm,id);target.value=j?id:'';target.disabled=!j;
 const count=ge('mwMotionCount');if(count)count.textContent=gDriveList(gm).length+' active / '+gAllDrives(gm).length+' defined';
 ge('mwMotionPick').disabled=!gMotionEligible(gm).length;
 ge('mwMotionUseSelection').disabled=!gMotionEligible(gm).length;
 gMotionCancelPicking();
 gMotionDraft={id:j?id:'',model:gModelSnapshot(),dirty:false,stageIndex:0,stages:values?.stages?.map(s=>({...s}))||[]};
 const apply=ge('mwMotionApply');
 if(!j||!values){box.innerHTML='<p class="mw-motion-note">Create a revolute or prismatic joint to prescribe motion. A fixed joint has no free coordinate.</p>';apply.disabled=true;apply.textContent='Add motion';ge('mwMotionReload').disabled=true;gMotionStatus(message);return;}
 const rotation=j.type==='R',unit=rotation?'°':'mm',label=rotation?'Angular coordinate':'Linear coordinate',
  inactive=gIsSuppressed(gm,'joint:'+id),state=inactive?'Inactive joint / body':d?.suppressed?'Suppressed':d?'Motion defined':'No motion';
 apply.disabled=false;apply.textContent=d?'Update motion':'Add motion';ge('mwMotionReload').disabled=false;
 box.innerHTML='<div class="mw-motion-meta"><strong>'+gEsc(label+' · '+unit)+'</strong><span class="mw-motion-state'+(inactive||d?.suppressed?' mw-motion-inactive':'')+'">'+gEsc(state)+'</span></div>'+
 '<p class="mw-motion-note">'+(rotation?'Relative rotation of B about A: positive CCW, negative CW.':'Positive signed travel of B along A. Limits: '+gTravelSpan(gm,j).map(v=>gFmt(v,3)).join(' … ')+' mm.')+' Initial: <b>'+gEsc(gFmt(gMotionInitialCoord(gm,id),3)+' '+unit)+'</b>.</p>'+
 (d?'<div class="mw-motion-actions"><button type="button" id="mwMotionToggle" '+(inactive?'disabled':'')+'>'+(d.suppressed?'Restore':'Suppress')+'</button><button type="button" id="mwMotionRemove">Remove motion</button><button type="button" id="mwMotionPlot">Plot coordinate</button></div>':'')+
 '<div class="mw-motion-group"><h3>Coordinate program</h3>'+gMotionChoice('type','Definition',gMotionKinds,values.type)+
 '<div id="mwMotionRange"><div class="mw-motion-grid">'+gMotionField('start','Start ('+unit+')',values.start)+gMotionField('end','End ('+unit+')',values.end)+'</div>'+
 '<div class="mw-motion-actions"><button type="button" id="mwMotionPositive">'+(rotation?'+1 turn':'+100 mm')+'</button><button type="button" id="mwMotionNegative">'+(rotation?'−1 turn':'−100 mm')+'</button></div>'+
 gMotionChoice('law','Time profile',gMotionLaws,values.law)+'<p class="mw-motion-note" id="mwMotionLawNote">The shared law applies to all legacy drivers.</p></div>'+
 '<div id="mwMotionSin" class="mw-motion-grid" hidden>'+gMotionField('offset','Offset ('+unit+')',values.offset)+gMotionField('amplitude','Amplitude ('+unit+')',values.amplitude)+gMotionField('cycles','Cycles per run',values.cycles,'min="0.000001" max="100"')+gMotionField('phase','Phase (°)',values.phase)+'</div>'+
 '<div id="mwMotionKeys" hidden><label class="mw-motion-field"><span>Normalized time 0–1, coordinate ('+unit+')</span><textarea id="mwMotion_keys" rows="4" spellcheck="false">'+gEsc(values.keys)+'</textarea></label><p class="mw-motion-note">Enter one pair per line; quintic interpolation starts and stops at each knot.</p></div>'+
 '<div id="mwMotionSequence" class="mw-motion-sequence" hidden>'+gMotionField('sequenceStart','Sequence start ('+unit+')',values.sequenceStart)+
 '<div class="mw-motion-stage-header"><b>Ordered stages</b><small id="mwMotionSequenceTotal"></small></div><div id="mwMotionStageList" class="mw-motion-stage-list" aria-label="Motion stages"></div>'+
 '<div class="mw-motion-stage-actions"><button type="button" id="mwMotionStageAdd">+ Stage</button><button type="button" id="mwMotionStageDuplicate" title="Duplicate selected stage">Duplicate</button><button type="button" id="mwMotionStageUp" aria-label="Move stage up" title="Move stage up">↑</button><button type="button" id="mwMotionStageDown" aria-label="Move stage down" title="Move stage down">↓</button><button type="button" id="mwMotionStageRemove" title="Remove selected stage">Remove</button></div>'+
 '<div id="mwMotionStageEditor" class="mw-motion-stage-editor"></div><p class="mw-motion-note">Stages execute in order, in real seconds. Each movement is smooth quintic, starting and ending at rest. Mean speeds specify distance/time, not peak or constant speed. After the final stage, hold position.</p></div>'+
 '<button type="button" id="mwMotionInitial" class="mw-motion-initial">Start at initial pose</button></div>'+
 '<div class="mw-motion-group"><h3>Run interval <small>· shared by all motions</small></h3><div class="mw-motion-grid">'+gMotionField('duration','Stop time (s)',values.duration,'min="0.000001"')+gMotionField('steps','Output samples',values.steps,'min="2" max="2001"')+'</div><button type="button" id="mwMotionFitTime" class="mw-motion-initial">Extend to longest active sequence</button><p class="mw-motion-note">Changing Stop time rescales range, sinusoidal and normalized keyframe laws. Timed stages retain their seconds.</p></div>'+
 '<div class="mw-motion-group"><div id="mwMotionPreview" class="mw-motion-preview" aria-live="polite"></div></div>'+
 '<div class="mw-motion-group"><h3>Coordinated motion <small>· shared clock</small></h3><div id="mwMotionTimeline" class="mw-motion-timeline" aria-label="Coordinated driver timeline"></div><p class="mw-motion-note">Apply this driver, then select another R/P joint to edit its program. Use initial holds to offset start times. Drivers must be independently feasible.</p></div>'+
 '<p class="mw-motion-note">Prescribed motion enforces a coordinate; it does not apply a force. Run checks assembly feasibility and independent drivers. For effort-driven motion use Force analysis or PD servo.</p>';
 for(const k of gMotionKeys){
  const el=ge('mwMotion_'+k);if(!el)continue;
  const update=()=>{ge('mwMotionLawNote').hidden=ge('mwMotion_type').value!=='legacy';gMotionRefreshPreview(true);};
  el.oninput=update;if(k==='type'||k==='law')el.onchange=update;
 }
 ge('mwMotionLawNote').hidden=values.type!=='legacy';
 ge('mwMotionPositive').onclick=()=>gMotionInitialAction('positive');
 ge('mwMotionNegative').onclick=()=>gMotionInitialAction('negative');
 ge('mwMotionInitial').onclick=()=>gMotionInitialAction('initial');
 for(const [id,action] of [['Add','add'],['Duplicate','duplicate'],['Up','up'],['Down','down'],['Remove','remove']])ge('mwMotionStage'+id).onclick=()=>gMotionStageEdit(action);
 gMotionStageEditor();
 if(d){
  ge('mwMotionToggle').onclick=()=>gMotionChange('toggle');ge('mwMotionRemove').onclick=()=>gMotionChange('remove');
  ge('mwMotionPlot').onclick=()=>{if(gMotionCurrent()&&!gMotionDirty())gMotionOpenPlot(id);else if(gMotionDirty())gMotionStatus('Apply or reload the draft before plotting.','warning');};
 }
 gMotionRefreshPreview();gMotionStatus(message);
}
function gMotionEnsure(){
 if(gMotionWindow)return gMotionWindow;
 if(typeof gPopupRegister!=='function')return null;
 const panel=document.createElement('section');panel.id='mwMotionWindow';panel.className='mw-motion-window';panel.setAttribute('role','region');panel.setAttribute('aria-label','Motion setup');
 panel.innerHTML='<header class="g-popup-header"><button type="button" class="g-popup-handle" id="mwMotionHandle" title="Drag to move; arrow keys reposition"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 6h10M5 10h10M5 14h10"/></svg><span>Motion setup</span></button><div class="g-popup-actions"><button type="button" id="mwMotionMinimize" class="g-window-min" aria-label="Minimize">−</button><button type="button" id="mwMotionClose" class="g-window-close" aria-label="Close motion setup">×</button></div></header>'+
 '<div class="g-popup-body mw-motion-content"><div class="mw-motion-target"><label class="mw-motion-field"><span class="mw-motion-target-caption">Joint coordinate <small id="mwMotionCount"></small></span><select id="mwMotionTarget"></select></label><div class="mw-motion-actions"><button type="button" id="mwMotionPick" aria-pressed="false"><span>Pick joint</span></button><button type="button" id="mwMotionUseSelection">Use selection</button></div></div><div id="mwMotionFields"></div></div>'+
 '<footer class="mw-motion-footer"><div id="mwMotionStatus" role="status" aria-live="polite"></div><div class="mw-motion-footer-actions"><button id="mwMotionReload" type="button">Reload fields</button><button class="primary" id="mwMotionApply" type="button">Add motion</button></div></footer><button id="mwMotionResize" type="button" class="g-popup-resize" aria-label="Resize motion setup" title="Drag to resize"></button>';
 const find=id=>panel.querySelector('#'+id),w=gPopupRegister({id:gMotionWindowId,element:panel,header:panel.firstElementChild,handle:find('mwMotionHandle'),minimize:find('mwMotionMinimize'),close:find('mwMotionClose'),resize:find('mwMotionResize'),width:382,height:620,minWidth:306,minHeight:228,placement:'cascade',onVisibility:open=>{
  ge('gMotionSetup')?.setAttribute('aria-pressed',String(open));if(!open){gMotionCancelPicking();gMotionDraft=null;}
 }});
 if(!w)return null;gMotionWindow=panel;
 find('mwMotionTarget').onchange=e=>gMotionAdoptTarget(e.target.value);
 find('mwMotionPick').onclick=gMotionSetPicking;
 find('mwMotionUseSelection').onclick=()=>{const id=gMotionTargetFromRef(gSelected);if(id)gMotionAdoptTarget(id);else gMotionStatus('Select a specific R/P joint on the canvas or tree.','warning');};
 find('mwMotionApply').onclick=gMotionApply;
 find('mwMotionReload').onclick=()=>gMotionRender(gMotionEligible(gm).some(j=>j.id===gMotionDraft?.id)?gMotionDraft.id:'','Fields reloaded.');
 return panel;
}
function gOpenMotionWorkspace(target=''){
 if(!gMotionEnsure())return false;
 const ref=target||gSelected,id=gMotionDefaultTarget(gm,ref);
 gPopupOpen(gMotionWindowId);
 if(gMotionDirty()){if(id!==gMotionDraft.id)gMotionStatus('Apply or reload the current draft before changing joints.','warning');return true;}
 gMotionRender(id,ref&&String(ref).includes(':')&&!gMotionTargetFromRef(ref)?'Choose a specific joint from the target list or pick in the drawing.':'');
 return true;
}
function gMotionWorkspaceModelLoaded(){
 if(gMotionWindow&&gPopupIsOpen(gMotionWindowId))gPopupClose(gMotionWindowId);
 gMotionCancelPicking();gMotionDraft=null;
}
function gBindMotionWorkspace(){
 const b=ge('gMotionSetup');if(b){b.setAttribute('aria-pressed','false');b.onclick=()=>gPopupIsForeground(gMotionWindowId)?gPopupClose(gMotionWindowId):gOpenMotionWorkspace();}
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&gMotionPicking){gMotionCancelPicking(true);gMotionStatus('Selection canceled.');}});
}
