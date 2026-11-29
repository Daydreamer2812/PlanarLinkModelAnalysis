"use strict";
/* Draft-first, modeless editor for ordinary body and joint loads. A point
   picked on a displayed pose is converted to local coordinates by interaction.js.
   Opening, previewing, choosing, changing units/frame, and Cancel are read-only.
   Apply is one validated transaction through the shared model history. */
const gLoadWindowId='load-setup';
const gLoadKinds=[['force','Point force'],['torque','Body torque'],['effort','Joint effort'],['resistance','Resistance']];
let gLoadWindow=null,gLoadDraft=null,gLoadStartSnapshot='',gLoadPickAction='';
const gLoadIsBodyKind=kind=>kind==='force'||kind==='torque';
const gLoadKindLabel=kind=>gLoadKinds.find(v=>v[0]===kind)?.[1]||'Load';
function gLoadDraftRecord(m,ref){
 const [kind,id]=String(ref||'').split(':');
 return kind==='load'?m.physics.loads.find(l=>l.id===id):kind==='effort'?m.physics.efforts.find(l=>l.joint===id):kind==='resistance'?m.physics.resistances.find(l=>l.joint===id):null;
}
function gLoadTargets(m,kind,edit=''){
 const body=gLoadIsBodyKind(kind),old=gLoadDraftRecord(m,edit),keep=body?old?.body:old?.joint;
 return (body?m.bodies.filter(b=>b.id!=='G'):m.joints.filter(j=>['R','P'].includes(j.type))).filter(o=>o.id===keep||!gIsSuppressed(m,(body?'body:':'joint:')+o.id)).map(o=>({
   id:o.id,name:o.name||o.id,label:(o.name||o.id)+' ['+o.id+(o.type?' · '+o.type:'')+']'+(gIsSuppressed(m,(body?'body:':'joint:')+o.id)?' · inactive':''),type:o.type,
   disabled:!body&&kind==='effort'&&!!m.physics.efforts.find(e=>e.joint===o.id)?.controller
 }));
}
function gLoadDraftCreate(m,kind,target='',local=null,ref=''){
 if(!gLoadKinds.some(x=>x[0]===kind))throw Error('Choose a supported load type.');
 const body=gLoadIsBodyKind(kind),list=gLoadTargets(m,kind,ref);
 const id=String(target||'').replace(/^(body|joint):/,'');
 const selected=list.find(o=>o.id===id&&!o.disabled)||list.find(o=>!o.disabled),t=selected?.id||'';
 // A requested unavailable target must not silently attach to another object.
 if(id&&id!==t)throw Error('Choose an active '+(body?'moving body':'revolute or prismatic joint')+'.');
 const old=ref?gLoadDraftRecord(m,ref):!body&&t?gLoadDraftRecord(m,kind+':'+t):null;
 if(old?.controller)throw Error('This joint has a position servo. Edit it in the Servo panel.');
 if(ref&&!old)throw Error('The selected load no longer exists.');
 const b=body?m.bodies.find(x=>x.id===t):null,j=body?null:m.joints.find(x=>x.id===t);
 const polar=old&&body?gForcePolar(old):{magnitude:100,angle:-90};
 const p=old?.profile?gCopy(old.profile):null;
 const x=old?.x??local?.[0]??b?.comX??0,y=old?.y??local?.[1]??b?.comY??0;
 const d={kind,target:t,ref:old?(body?'load:'+old.id:kind+':'+old.joint):'',magnitude:polar.magnitude,angle:polar.angle,x,y,
   frame:old?.frame??'global',torque:old?.torque??(kind==='torque'?1:0),effort:old?.effort??(j?.type==='R'?1:100),
   coulomb:old?.coulomb??(j?.type==='R'?.1:10),viscous:old?.viscous??0,profile:p,profileType:p?.type||'constant',
   startScale:p?.startScale??0,endScale:p?.endScale??1,bias:p?.bias??0,amplitude:p?.amplitude??1,frequency:p?.frequency??1,phase:p?.phase??0,
   original:old?gCopy(old):null};
 return d;
}
function gLoadDraftFromRef(m,ref){
 const old=gLoadDraftRecord(m,ref);if(!old||old.controller)return null;
 const kind=ref.startsWith('load:')?gLoadType(old):ref.split(':')[0];
 return gLoadDraftCreate(m,kind,old.body||old.joint,null,ref);
}
function gLoadFinite(v,label,nonnegative=false){
 if(v===null||v===undefined||typeof v==='string'&&!v.trim()||!Number.isFinite(Number(v))||Math.abs(Number(v))>1e12||nonnegative&&Number(v)<0)throw Error(label+' must be '+(nonnegative?'nonnegative and ':'')+'finite.');
 return Number(v);
}
function gLoadDraftProfile(d){
 const t=d.profileType,old=d.profile;
 if(t==='constant')return old?.type==='constant'?gCopy(old):undefined;
 if(!['ramp','harmonic'].includes(t))throw Error('Choose a valid load-time law.');
 const spec=t==='ramp'?[['startScale',0,'Start multiplier'],['endScale',1,'End multiplier']]:[['bias',0,'Bias'],['amplitude',1,'Amplitude'],['frequency',1,'Frequency',true],['phase',0,'Phase']];
 const out=old?.type===t?gCopy(old):{type:t};
 for(const [k,def,l,nonnegative] of spec){const val=gLoadFinite(d[k],l,nonnegative);if(old?.type!==t||val!==(old[k]??def))out[k]=val}
 return out;
}
/* Mutates only the private candidate passed by gEngCommit. A new draft
   cannot overwrite an existing joint effort or resistance unexpectedly. */
function gLoadWriteDraft(m,d){
 if(!d||!gLoadKinds.some(x=>x[0]===d.kind))throw Error('No load draft.');
 const body=gLoadIsBodyKind(d.kind),list=gLoadTargets(m,d.kind,d.ref),target=list.find(o=>o.id===d.target&&!o.disabled);
 if(!target)throw Error('Choose a valid '+(body?'moving body':'R/P joint')+'.');
 const p=m.physics,old=d.ref?gLoadDraftRecord(m,d.ref):null;
 if(d.ref&&!old)throw Error('Load was removed. Reopen the editor.');
 if(old&&d.target!==(body?old.body:old.joint))throw Error('An existing load retains its attachment. Create another load to change the target.');
 const rec=old?gCopy(old):{suppressed:false};
 let ref='',records=null;
 if(body){
  records=p.loads;rec.body=d.target;
  if(!old){let n=1;while(records.some(x=>x.id==='L'+n))n++;rec.id='L'+n}
  rec.kind=d.kind;rec.x=gLoadFinite(d.x,'Local X');rec.y=gLoadFinite(d.y,'Local Y');rec.torque=gLoadFinite(d.torque,'Torque');
  if(d.kind==='force'){
   const mag=gLoadFinite(d.magnitude,'Force magnitude',true),angle=gLoadFinite(d.angle,'Force angle');
   if(mag>1e7||Math.abs(angle)>1e7)throw Error('Magnitude and angle exceed the supported range.');
   if(!['global','local'].includes(d.frame))throw Error('Choose world or body axes.');
   rec.frame=d.frame;
   const prior=old?gForcePolar(old):null;
   if(!prior||prior.magnitude!==mag||prior.angle!==angle){if(!gSetForcePolar(rec,mag,angle))throw Error('Invalid force vector.')}
   // Preserve exact imported components on an unchanged polar form.
  }else{rec.fx=0;rec.fy=0;rec.frame=old?.frame||'global'}
  ref='load:'+rec.id;
 }else{
  rec.joint=d.target;records=d.kind==='effort'?p.efforts:p.resistances;
  if(!old&&records.some(x=>x.joint===d.target))throw Error('An element already uses that joint. Reopen it to edit.');
  if(d.kind==='effort'){
   if(old?.controller)throw Error('Use the Servo panel for PD control.');
   rec.effort=gLoadFinite(d.effort,'Signed joint effort');
  }else{rec.coulomb=gLoadFinite(d.coulomb,'Kinetic resistance',true);rec.viscous=gLoadFinite(d.viscous,'Viscous resistance',true)}
  ref=d.kind+':'+d.target;
 }
 if(d.kind!=='resistance'){const profile=gLoadDraftProfile(d);if(profile)rec.profile=profile;else delete rec.profile;}
 if(old)records[records.indexOf(old)]=rec;else records.push(rec);
 if(!old&&p.mode==='kinematics')p.mode='auto';
 return ref;
}
function gLoadOpt(value,label,selected=false,disabled=false){return '<option value="'+gEsc(value)+'"'+(selected?' selected':'')+(disabled?' disabled':'')+'>'+gEsc(label)+'</option>'}
function gLoadNum(id,label,value,min=''){return '<label class="mw-load-field"><span>'+gEsc(label)+'</span><input id="mwLoad'+id+'" type="number" step="any" value="'+gEsc(value)+'" '+(min!==''?'min="'+min+'"':'')+'></label>'}
function gLoadSelect(id,label,opts){return '<label class="mw-load-field"><span>'+gEsc(label)+'</span><select id="mwLoad'+id+'">'+opts+'</select></label>'}
function gLoadInfo(msg,error=false){
 const el=ge('mwLoadStatus');if(el){el.textContent=msg;el.dataset.severity=error?'error':'info'}
}
function gLoadMarkerOptions(d){
 const b=gm.bodies.find(b=>b.id===d.target);if(!b)return '';
 const anchors=[{id:'origin',name:'Body origin',x:0,y:0},{id:'com',name:'Center of mass',x:b.comX||0,y:b.comY||0},...(b.markers||[]).map(p=>({...p,id:'marker:'+p.id}))];
 const sel=anchors.find(p=>p.x===Number(d.x)&&p.y===Number(d.y))?.id||'custom';
 return gLoadOpt('custom','Custom local point',sel==='custom')+anchors.map(p=>gLoadOpt(p.id,p.name||p.id,p.id===sel)).join('');
}
function gLoadApplyMarker(){
 const d=gLoadDraft,b=gm.bodies.find(b=>b.id===d.target),v=ge('mwLoadMarker').value;if(!b||v==='custom')return;
 const p=v==='origin'?{x:0,y:0}:v==='com'?{x:b.comX||0,y:b.comY||0}:b.markers?.find(p=>'marker:'+p.id===v);
 if(p){ge('mwLoadX').value=p.x;ge('mwLoadY').value=p.y;gLoadReadForm();gLoadPreview()}
}
function gLoadReadForm(){
 if(!gLoadDraft)return null;const d=gLoadDraft,keys=['magnitude','angle','x','y','frame','torque','effort','coulomb','viscous','profileType','startScale','endScale','bias','amplitude','frequency','phase'];
 for(const key of keys){const el=ge('mwLoad'+key.charAt(0).toUpperCase()+key.slice(1));if(el)d[key]=el.value}
 return d;
}
function gLoadPreview(){
 const d=gLoadDraft,el=ge('mwLoadPreview');if(!d||!el)return;
 try{
  if(d.kind==='force'){
   const f=gLoadFinite(d.magnitude,'Force magnitude',true),a=gLoadFinite(d.angle,'Force angle')*GDEG,fx=f*Math.cos(a),fy=f*Math.sin(a),dx=Math.cos(a),dy=-Math.sin(a),cx=47,cy=39,x=cx+27*dx,y=cy+27*dy;
   const base=[x-7*dx,y-7*dy],pts=[[x,y],[base[0]-4*dy,base[1]+4*dx],[base[0]+4*dy,base[1]-4*dx]].map(p=>p.join(',')).join(' ');
   for(const button of ge('mwLoadContent')?.querySelectorAll('[data-load-direction]')||[])button.setAttribute('aria-pressed',String(gDirActive(Number(d.angle),Number(button.dataset.loadDirection))));
   const svg='<svg viewBox="0 0 96 78" role="img" aria-label="Force direction preview"><path d="M6 39H90M47 74V4" stroke="#9aa3ab" stroke-width="1" stroke-dasharray="3 2"/><circle cx="47" cy="39" r="3" fill="white" stroke="#a05f26"/>'+(f?'<path d="M47 39L'+base.join(' ')+'" fill="none" stroke="#a05f26" stroke-width="2"/><polygon fill="#a05f26" points="'+pts+'"/>':'')+'<text x="86" y="35" fill="currentColor" font-size="10">X</text><text x="51" y="11" fill="currentColor" font-size="10">Y</text></svg>';
   el.innerHTML=svg+'<div><strong>'+gEsc(gFmt(fx,3))+' N · X</strong><strong>'+gEsc(gFmt(fy,3))+' N · Y</strong><small>'+gEsc(d.frame==='local'?'Body axes · rotates with body':'World axes · fixed direction')+'</small></div>';
  }else if(d.kind==='torque'||d.kind==='effort'){
   const j=gm.joints.find(o=>o.id===d.target),rot=d.kind==='torque'||j?.type==='R',v=gLoadFinite(d.kind==='torque'?d.torque:d.effort,'Effort');
   el.textContent=(v===0?'Zero':v>0?'Positive':'Negative')+' · '+(rot?(v<0?'clockwise':'counterclockwise'):(v<0?'opposite joint axis':'along positive joint axis'))+' · '+gFmt(v,3)+(rot?' N·m':' N');
  }else el.textContent='Kinetic resistance opposes relative motion; it is not a static friction lock.';
 }catch(e){el.textContent=e.message}
}
function gLoadRender(){
 if(!gLoadWindow||!gLoadDraft)return;const d=gLoadDraft,body=gLoadIsBodyKind(d.kind),j=gm.joints.find(x=>x.id===d.target),R=j?.type==='R',unit=R?'N·m':'N',content=ge('mwLoadContent'),targets=gLoadTargets(gm,d.kind,d.ref);
 const typePicker=d.ref?'<span class="mw-load-type">'+gEsc(gLoadKindLabel(d.kind))+'</span>':gLoadSelect('Kind','Type',gLoadKinds.map(([v,l])=>gLoadOpt(v,l,v===d.kind)).join(''));
 const tgt=gLoadSelect('Target',body?'Moving body':'R/P joint',(!d.target?gLoadOpt('','Choose a target',true):'')+targets.map(o=>gLoadOpt(o.id,o.label,o.id===d.target,o.disabled)).join(''));
 let fields='';
 if(d.kind==='force'){
  fields='<div class="mw-load-section"><h3>Force vector</h3>'+gLoadSelect('Frame','Direction reference',gLoadOpt('global','World XY',d.frame==='global')+gLoadOpt('local','Body XY',d.frame==='local'))+
   '<div class="mw-load-grid">'+gLoadNum('Magnitude','Magnitude (N)',d.magnitude,0)+gLoadNum('Angle','Angle (deg)',d.angle)+'</div><div class="mw-load-directions" aria-label="Quick force directions">'+[[0,'→ +X'],[90,'↑ +Y'],[180,'← −X'],[-90,'↓ −Y']].map(([a,l])=>'<button type="button" aria-pressed="false" data-load-direction="'+a+'">'+l+'</button>').join('')+'</div><div class="mw-load-preview" id="mwLoadPreview"></div></div>'+
   '<div class="mw-load-section"><h3>Attachment point</h3><div class="mw-load-row">'+gLoadSelect('Marker','Local point',gLoadMarkerOptions(d))+'<button type="button" data-load-action="point" '+(!d.target?'disabled':'')+'>Pick point</button></div><div class="mw-load-grid">'+gLoadNum('X','Local X (mm)',d.x)+gLoadNum('Y','Local Y (mm)',d.y)+'</div><small>Coordinates remain fixed on the body.</small></div>';
 }else if(d.kind==='torque')fields='<div class="mw-load-section"><h3>Applied moment</h3>'+gLoadNum('Torque','Torque (N·m, signed)',d.torque)+'<div id="mwLoadPreview" class="mw-load-note"></div><small>Positive = world counterclockwise. A pure couple has no application-point dependence.</small></div>';
 else if(d.kind==='effort')fields='<div class="mw-load-section"><h3>Applied joint effort</h3>'+gLoadNum('Effort','Effort ('+unit+', signed)',d.effort)+'<div id="mwLoadPreview" class="mw-load-note"></div><small>'+gEsc(R?'Positive = B rotates counterclockwise relative to A.':'Positive = B translates along A’s joint axis.')+'</small></div>';
 else fields='<div class="mw-load-section"><h3>Joint resistance</h3><div class="mw-load-grid">'+gLoadNum('Coulomb','Kinetic ('+unit+')',d.coulomb,0)+gLoadNum('Viscous','Viscous ('+(R?'N·m·s/rad':'N·s/m')+')',d.viscous,0)+'</div><div id="mwLoadPreview" class="mw-load-note"></div></div>';
 const advanced=d.kind==='resistance'?'':'<details class="mw-load-advanced" '+(d.profileType!=='constant'||d.kind==='force'&&Number(d.torque)!==0?'open':'')+'><summary>Advanced · load-time law'+(d.kind==='force'?' / free couple':'')+'</summary><div class="mw-load-section">'+(d.kind==='force'?gLoadNum('Torque','Additional couple (N·m)',d.torque):'')+
  gLoadSelect('ProfileType','Law', [['constant','Constant'],['ramp','Linear ramp'],['harmonic','Harmonic']].map(([v,l])=>gLoadOpt(v,l,v===d.profileType)).join(''))+
  '<div id="mwLoadRamp" class="mw-load-grid" '+(d.profileType!=='ramp'?'hidden':'')+'>'+gLoadNum('StartScale','Scale at start',d.startScale)+gLoadNum('EndScale','Scale at end',d.endScale)+'</div>'+
  '<div id="mwLoadHarmonic" class="mw-load-grid" '+(d.profileType!=='harmonic'?'hidden':'')+'>'+gLoadNum('Bias','Bias',d.bias)+gLoadNum('Amplitude','Amplitude',d.amplitude)+gLoadNum('Frequency','Frequency (Hz)',d.frequency,0)+gLoadNum('Phase','Phase (deg)',d.phase)+'</div><small>Multiplier applies to signed load components.</small></div></details>';
 // Hidden physical anchor for existing pure torque, preserving imported x/y.
 content.innerHTML='<div class="mw-load-section mw-load-target">'+typePicker+'<div class="mw-load-row">'+tgt+(d.ref?'':'<button type="button" data-load-action="target">Pick target</button>')+'</div>'+(d.ref?'<small>Editing '+gEsc(d.ref)+' · existing attachment retained.</small>':'<small>Choose a target from the drawing or model tree.</small>')+'</div>'+fields+advanced+
   '<p class="mw-load-note">'+(d.ref?'Apply updates the existing definition.':'Nothing is added until Apply.')+'</p>';
 const target=ge('mwLoadTarget');target.disabled=!!d.ref;
 ge('mwLoadApply').textContent=d.ref?'Update load':'Add load';ge('mwLoadApply').disabled=!d.target;
 if(ge('mwLoadKind'))ge('mwLoadKind').onchange=e=>gLoadChangeKind(e.target.value);
 target.onchange=()=>gLoadChangeTarget(target.value);
 if(ge('mwLoadMarker'))ge('mwLoadMarker').onchange=gLoadApplyMarker;
 content.querySelectorAll('input,select').forEach(el=>{
  if(['mwLoadKind','mwLoadTarget','mwLoadMarker'].includes(el.id))return;
  el.oninput=()=>{gLoadReadForm();if(el.id==='mwLoadX'||el.id==='mwLoadY')ge('mwLoadMarker').value='custom';if(el.id==='mwLoadProfileType'){ge('mwLoadRamp').hidden=d.profileType!=='ramp';ge('mwLoadHarmonic').hidden=d.profileType!=='harmonic'}gLoadPreview()};
 });
 gLoadPreview();
}
function gLoadChangeKind(kind){
 try{
  const selected=String(gSelected||'').split(':'),use=gLoadIsBodyKind(kind)?'body':'joint',id=selected[0]===use&&gLoadTargets(gm,kind).some(o=>o.id===selected[1]&&!o.disabled)?selected[1]:'';
  gLoadDraft=gLoadDraftCreate(gm,kind,id);gLoadPickAction='';gLoadRender();gLoadInfo('');
 }catch(e){gLoadInfo(e.message,true)}
}
function gLoadChangeTarget(id){
 if(gLoadDraft?.ref)return false;
 try{
  const d=gLoadDraft,old=d.kind=== 'effort'||d.kind==='resistance'?gLoadDraftRecord(gm,d.kind+':'+id):null;
  if(old)gLoadDraft=gLoadDraftCreate(gm,d.kind,id);
  else{
   const target=gLoadTargets(gm,d.kind).find(t=>t.id===id&&!t.disabled);if(!target)throw Error('Choose an active compatible target.');
   gLoadReadForm();d.target=id;
   // Keep the chosen vector and time law when choosing another new body;
   // a new body has different local point coordinates, so use its COM.
   if(gLoadIsBodyKind(d.kind)){const b=gm.bodies.find(x=>x.id===id);d.x=b.comX||0;d.y=b.comY||0}
   else if(d.kind==='effort')d.effort=target.type==='R'?1:100;else{d.coulomb=target.type==='R'?.1:10;d.viscous=0}
  }
  gLoadPickAction='';gLoadRender();gPopupOpen(gLoadWindowId);gLoadInfo('Target selected. Apply to commit.');return true;
 }catch(e){gLoadInfo(e.message,true);return false}
}
function gLoadCancelPick(){gLoadPickAction=''}
function gLoadAcceptSelection(ref){
 if(gLoadPickAction!=='target'||!gLoadDraft||!gPopupIsOpen(gLoadWindowId))return false;
 const [kind,id]=String(ref).split(':');
 if(kind!==(gLoadIsBodyKind(gLoadDraft.kind)?'body':'joint'))return false;
 if(gModelSnapshot()!==gLoadStartSnapshot){gLoadCancelPick();gLoadInfo('Model changed. Reopen load setup to avoid stale edits.',true);return false}
 return gLoadChangeTarget(id);
}
function gLoadAcceptPoint(id,local){
 if(gLoadPickAction!=='point'||!gLoadDraft||!gPopupIsOpen(gLoadWindowId)||gLoadDraft.kind!=='force'||id!==gLoadDraft.target)return false;
 if(gModelSnapshot()!==gLoadStartSnapshot){gLoadCancelPick();gPopupOpen(gLoadWindowId);gLoadInfo('Model changed. Reopen load setup to avoid stale edits.',true);return true}
 if(!Array.isArray(local)||local.length!==2||!local.every(Number.isFinite))return false;
 gLoadDraft.x=local[0];gLoadDraft.y=local[1];gLoadCancelPick();gLoadRender();gPopupOpen(gLoadWindowId);gLoadInfo('Point attached. Apply to commit.');return true;
}
function gLoadPickTarget(){
 if(typeof gMotionCancelPicking==='function')gMotionCancelPicking(false);
 if(gLoadDraft?.ref)return;gLoadReadForm();if(gTool!=='select')gEditorMode('select',false);
 gLoadPickAction='target';gPopupMinimize(gLoadWindowId);
 gTell('Ready','Pick '+(gLoadIsBodyKind(gLoadDraft.kind)?'a moving body':'a revolute or prismatic joint')+' on canvas or tree.','force');
}
function gLoadPickPoint(){
 if(typeof gMotionCancelPicking==='function')gMotionCancelPicking(false);
 if(gLoadDraft?.kind!=='force'||!gLoadDraft.target)return;
 gLoadReadForm();gEditorMode('force',false);gFilter=gLoadDraft.target;gToolRevision++;gTaskUI();gRefreshPreview();gLoadPickAction='point';
 gPopupMinimize(gLoadWindowId);gTell('Ready','Pick a point on '+(gm.bodies.find(b=>b.id===gLoadDraft.target)?.name||gLoadDraft.target)+'.','force');
}
function gLoadApplyDraft(){
 try{
  if(!gLoadDraft||gModelSnapshot()!==gLoadStartSnapshot)throw Error('Model changed while editing. Reopen load setup before applying.');
  if(typeof gRunJob!=='undefined'&&gRunJob)throw Error('Wait for the current calculation to finish.');
  const d=gLoadReadForm();let ref;
  gEngCommit(m=>{ref=gLoadWriteDraft(m,d)},(d.ref?'Updated ':'Added ')+gLoadKindLabel(d.kind).toLowerCase()+'.');
  gLoadCancelPick();gSelect(ref);gPopupClose(gLoadWindowId);return true;
 }catch(e){gLoadInfo(e.message,true);return false}
}
function gLoadWorkspaceEnsure(){
 if(gLoadWindow)return gLoadWindow;
 if(typeof gPopupRegister!=='function')return null;
 const e=document.createElement('section');e.id='mwLoadWindow';e.className='mw-load-window';e.setAttribute('role','region');e.setAttribute('aria-label','Load setup');
 e.innerHTML='<header class="g-popup-header"><button id="mwLoadHandle" type="button" class="g-popup-handle" title="Drag to move; arrow keys reposition"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 6h10M5 10h10M5 14h10"/></svg><span>Load setup</span></button><div class="g-popup-actions"><button type="button" id="mwLoadMin" class="g-window-min" aria-label="Minimize">−</button><button type="button" id="mwLoadClose" class="g-window-close" aria-label="Close load setup">×</button></div></header><div class="g-popup-body mw-load-content" id="mwLoadContent"></div><footer class="mw-load-footer"><span id="mwLoadStatus" role="status" aria-live="polite"></span><div><button type="button" id="mwLoadCancel">Cancel</button><button type="button" id="mwLoadApply" class="primary">Add load</button></div></footer><button id="mwLoadResize" type="button" class="g-popup-resize" aria-label="Resize load setup" title="Drag to resize"></button>';
 const find=id=>e.querySelector('#'+id);
 if(!gPopupRegister({id:gLoadWindowId,element:e,header:e.firstElementChild,handle:find('mwLoadHandle'),minimize:find('mwLoadMin'),close:find('mwLoadClose'),resize:find('mwLoadResize'),width:354,height:540,minWidth:285,minHeight:235,placement:'cascade',onVisibility:open=>{ge('gLoadSetup')?.setAttribute('aria-pressed',String(open));if(!open)gLoadCancelPick()}}))return null;
 gLoadWindow=e;
 find('mwLoadApply').onclick=gLoadApplyDraft;find('mwLoadCancel').onclick=()=>gPopupClose(gLoadWindowId);
 e.onclick=ev=>{
  const b=ev.target.closest?.('button');if(!b)return;
  if(b.dataset.loadDirection!==undefined){ge('mwLoadAngle').value=b.dataset.loadDirection;gLoadReadForm();gLoadPreview()}
  else if(b.dataset.loadAction==='target')gLoadPickTarget();
  else if(b.dataset.loadAction==='point')gLoadPickPoint();
 };
 return e;
}
function gLoadShowDraft(d){
 if(!gLoadWorkspaceEnsure())return false;
 gLoadCancelPick();gStop();gLoadDraft=d;gLoadStartSnapshot=gModelSnapshot();gLoadRender();gPopupOpen(gLoadWindowId);gLoadInfo('');return true;
}
function gOpenLoadWorkspace(ref=gSelected){
 const key=String(ref||'');
 try{
  if(/^(load|effort|resistance):/.test(key)){
   const d=gLoadDraftFromRef(gm,key);return d?gLoadShowDraft(d):false;
  }
  if(key.startsWith('body:')&&key!=='body:G'&&!gIsSuppressed(gm,key))return gBeginBodyLoad(key.slice(5),null,'force');
  if(key.startsWith('joint:')&&gLoadTargets(gm,'effort').some(t=>t.id===key.slice(6)&&!t.disabled))return gBeginJointLoad(key.slice(6),'effort');
  return gLoadShowDraft(gLoadDraftCreate(gm,'force'));
 }catch(e){gTell('Failed',e.message,'force');return false}
}
function gBeginBodyLoad(id,local=null,kind='force'){
 if(kind==='force'&&gLoadAcceptPoint(id,local))return true;
 try{return gLoadShowDraft(gLoadDraftCreate(gm,kind,id,local))}
 catch(e){gTell('Failed',e.message,'force');return false}
}
function gBeginJointLoad(id,kind='effort'){
 if(kind==='jointload')kind='effort';
 const old=gm.physics.efforts.find(x=>x.joint===id);if(kind==='effort'&&old?.controller&&typeof gEngOpen==='function'){gEngOpen('servo',id);return true}
 try{return gLoadShowDraft(gLoadDraftCreate(gm,kind,id))}
 catch(e){gTell('Failed',e.message,'force');return false}
}
function gLoadWorkspaceModelLoaded(){gLoadCancelPick();gLoadDraft=null;gLoadStartSnapshot='';if(gLoadWindow)gPopupClose(gLoadWindowId)}
function gBindLoadWorkspace(){
 const b=ge('gLoadSetup');if(b)b.onclick=()=>gPopupIsOpen(gLoadWindowId)?gPopupOpen(gLoadWindowId):gOpenLoadWorkspace(gSelected);
}
