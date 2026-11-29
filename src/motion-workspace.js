"use strict";
/* Motion setup: a non-modal editor of the existing joint-coordinate programs.
   The preview and commit both use the numerical model/profile API. Drafts,
   target selection and preview are UI state, not part of assembly history. */
const gMotionWindowId='motion-setup';
let gMotionWindow=null,gMotionDraft=null,gMotionPicking=false;
const gMotionLaws=[['linear','Constant rate'],['smooth','Smooth quintic'],['cycloidal','Cycloidal'],['cosine','Half-cosine']];
const gMotionKinds=[['range','Start → end'],['sinusoidal','Oscillate / reciprocate'],['keyframes','Keyframe sequence'],['legacy','Start → end · shared law']];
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
 const d=gAllDrives(m).find(d=>d.joint===id),p=d?.motion,x=gMotionInitialCoord(m,id),span=j.type==='R'?30:Math.max(0,Math.min(50,x-gTravelSpan(m,j)[0],gTravelSpan(m,j)[1]-x));
 return {type:d?(p?.type||'legacy'):'range',start:d?.start??x,end:d?.end??gTravelSuggestedEnd(m,j,x,j.type==='R'?360:100),
  law:p?.law||m.physics.law,duration:m.physics.duration,steps:m.drive.steps,
  offset:p?.offset??x,amplitude:p?.amplitude??span,cycles:p?.cycles??1,phase:p?.phase??0,
  keys:(p?.points||[{t:0,value:x},{t:.5,value:x+span},{t:1,value:x}]).map(v=>v.t+', '+v.value).join('\n')};
}
function gMotionValue(value,label,max=1e7){
 const n=Number(value);
 if(value===null||value===undefined||String(value).trim()===''||!Number.isFinite(n)||Math.abs(n)>max)throw Error('Enter a finite '+label+' (magnitude ≤ '+max.toLocaleString('en-US')+').');
 return n;
}
function gMotionDraftFromValues(m,id,v){
 const j=gMotionEligible(m).find(j=>j.id===id);
 if(!j)throw Error('Select an active revolute or prismatic joint.');
 const type=v.type,law=v.law;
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
 const travelError=gTravelDriverError(m,record);if(travelError)throw Error(travelError);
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
 const ts=[...new Set([...Array.from({length:n},(_,i)=>i/(n-1)),...gDriverCriticalTimes(record)])].sort((a,b)=>a-b);
 const values=ts.map(t=>gDriveProfileAt(model,record,t).value);
 const [min,max]=gDriverRange(model,record),initial=gMotionInitialCoord(m,record.joint);
 if(!values.every(Number.isFinite)||![min,max,initial].every(Number.isFinite))throw Error('Nonfinite motion profile.');
 return {ts,values,min,max,initial,start:values[0],end:values.at(-1),duration};
}
function gMotionPreviewMarkup(m,draft,unit){
 const p=gMotionPreviewData(m,draft),range=p.max-p.min,flat=range<1e-10,y=v=>flat?36:9+53*(p.max-v)/range;
 const pts=p.values.map((v,i)=>(8+308*p.ts[i]).toFixed(2)+','+y(v).toFixed(2)).join(' ');
 const startAligned=Math.abs(p.start-p.initial)<1e-6;
 return '<div class="mw-motion-range"><strong>Coordinate preview</strong><span>'+gEsc(gFmt(p.min,2)+' … '+gFmt(p.max,2)+' '+unit)+'</span></div>'+
 '<svg viewBox="0 0 324 84" role="img" aria-label="Prescribed joint coordinate versus time"><path d="M8 9V62H316M8 9H316M8 35.5H316" stroke="currentColor" stroke-width=".7" opacity=".25" fill="none"/><polyline points="'+pts+'" stroke="var(--accent)" stroke-width="1.8" fill="none"/><circle cx="8" cy="'+y(p.start).toFixed(2)+'" r="2.3" fill="var(--accent)"/><text x="8" y="77" fill="currentColor">0 s</text><text x="316" y="77" text-anchor="end" fill="currentColor">'+gEsc(gFmt(p.duration,3))+' s</text></svg>'+
 '<div class="mw-motion-preview-note'+(startAligned?'':' mw-motion-warning')+'">'+(startAligned?'Start matches initial coordinate.':'Start differs from initial '+gEsc(gFmt(p.initial,3)+' '+unit)+'. Check assembly or use Initial pose.')+'</div>';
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
const gMotionKeys=['type','start','end','law','duration','steps','offset','amplitude','cycles','phase','keys'];
function gMotionReadValues(){
 return Object.fromEntries(gMotionKeys.map(k=>[k,ge('mwMotion_'+k)?.value]));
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
 for(const [key,visible] of [['mwMotionRange',type==='range'||type==='legacy'],['mwMotionSin',type==='sinusoidal'],['mwMotionKeys',type==='keyframes']]){const el=ge(key);if(el)el.hidden=!visible;}
 try{
  const draft=gMotionDraftFromValues(gm,gMotionDraft.id,gMotionReadValues()),j=gm.joints.find(j=>j.id===gMotionDraft.id),unit=j.type==='R'?'°':'mm';
  preview.innerHTML=gMotionPreviewMarkup(gm,draft,unit);
  button.disabled=false;
 }catch(e){preview.textContent=e.message;button.disabled=true;}
}
function gMotionInitialAction(kind){
 try{
  const id=gMotionDraft.id,j=gm.joints.find(j=>j.id===id),initial=gMotionInitialCoord(gm,id),type=ge('mwMotion_type').value;
  if(kind==='positive'||kind==='negative'){
   ge('mwMotion_start').value=initial;ge('mwMotion_end').value=gTravelSuggestedEnd(gm,j,initial,(j.type==='R'?360:100)*(kind==='positive'?1:-1));
  }else if(type==='sinusoidal'){
   const amp=gMotionValue(ge('mwMotion_amplitude').value,'amplitude'),phase=gMotionValue(ge('mwMotion_phase').value,'phase');
   ge('mwMotion_offset').value=initial-amp*Math.sin(phase*GDEG);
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
 gMotionDraft={id:j?id:'',model:gModelSnapshot(),dirty:false};
 const apply=ge('mwMotionApply');
 if(!j||!values){box.innerHTML='<p class="mw-motion-note">Create a revolute or prismatic joint to prescribe motion. A fixed joint has no free coordinate.</p>';apply.disabled=true;apply.textContent='Add motion';ge('mwMotionReload').disabled=true;gMotionStatus(message);return;}
 const rotation=j.type==='R',unit=rotation?'°':'mm',label=rotation?'Angular coordinate':'Linear coordinate',
  inactive=gIsSuppressed(gm,'joint:'+id),state=inactive?'Inactive joint / body':d?.suppressed?'Suppressed':d?'Motion defined':'No motion';
 apply.disabled=false;apply.textContent=d?'Update motion':'Add motion';ge('mwMotionReload').disabled=false;
 box.innerHTML='<div class="mw-motion-meta"><strong>'+gEsc(label+' · '+unit)+'</strong><span class="mw-motion-state'+(inactive||d?.suppressed?' mw-motion-inactive':'')+'">'+gEsc(state)+'</span></div>'+
 '<p class="mw-motion-note">'+(rotation?'Positive relative rotation of B about A (CCW).':'Positive signed travel of B along A. Limits: '+gTravelSpan(gm,j).map(v=>gFmt(v,3)).join(' … ')+' mm.')+' Initial: <b>'+gEsc(gFmt(gMotionInitialCoord(gm,id),3)+' '+unit)+'</b>.</p>'+
 (d?'<div class="mw-motion-actions"><button type="button" id="mwMotionToggle" '+(inactive?'disabled':'')+'>'+(d.suppressed?'Restore':'Suppress')+'</button><button type="button" id="mwMotionRemove">Remove motion</button><button type="button" id="mwMotionPlot">Plot coordinate</button></div>':'')+
 '<div class="mw-motion-group"><h3>Coordinate program</h3>'+gMotionChoice('type','Definition',gMotionKinds,values.type)+
 '<div id="mwMotionRange"><div class="mw-motion-grid">'+gMotionField('start','Start ('+unit+')',values.start)+gMotionField('end','End ('+unit+')',values.end)+'</div>'+
 '<div class="mw-motion-actions"><button type="button" id="mwMotionPositive">'+(rotation?'+1 turn':'+100 mm')+'</button><button type="button" id="mwMotionNegative">'+(rotation?'−1 turn':'−100 mm')+'</button></div>'+
 gMotionChoice('law','Time profile',gMotionLaws,values.law)+'<p class="mw-motion-note" id="mwMotionLawNote">The shared law applies to all legacy drivers.</p></div>'+
 '<div id="mwMotionSin" class="mw-motion-grid" hidden>'+gMotionField('offset','Offset ('+unit+')',values.offset)+gMotionField('amplitude','Amplitude ('+unit+')',values.amplitude)+gMotionField('cycles','Cycles per run',values.cycles,'min="0.000001" max="100"')+gMotionField('phase','Phase (°)',values.phase)+'</div>'+
 '<div id="mwMotionKeys" hidden><label class="mw-motion-field"><span>Normalized time 0–1, coordinate ('+unit+')</span><textarea id="mwMotion_keys" rows="4" spellcheck="false">'+gEsc(values.keys)+'</textarea></label><p class="mw-motion-note">Enter one pair per line; quintic interpolation starts and stops at each knot.</p></div>'+
 '<button type="button" id="mwMotionInitial" class="mw-motion-initial">Start at initial pose</button></div>'+
 '<div class="mw-motion-group"><h3>Run interval <small>· shared by all motions</small></h3><div class="mw-motion-grid">'+gMotionField('duration','Duration (s)',values.duration,'min="0.000001"')+gMotionField('steps','Output samples',values.steps,'min="2" max="2001"')+'</div></div>'+
 '<div class="mw-motion-group"><div id="mwMotionPreview" class="mw-motion-preview" aria-live="polite"></div></div>'+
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
