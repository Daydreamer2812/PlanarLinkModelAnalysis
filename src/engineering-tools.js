"use strict";
/* Engineering toolbox. All model changes are validated on a clone and committed
   through the shared history. Controls are sampled parameter edits, not an
   interactive slider feedback loop inside the integrator. The separate PD servo is evaluated by the solver. */
let gEngineeringDraftSnapshot='',gEngineeringDialog=null,gEngineeringTab='motion',gEngineeringControls=null,gEngineeringDraftTimer=0,gEngineeringDraftPending=false,gEngineeringRunSnapshot='',gEngineeringVectors='none',gEngineeringVectorScope='selected';
const gEngineeringDraftKey='mw-workspace-draft-v16';
const gEngOpt=(value,label,selected=false)=>`<option value="${gEsc(value)}"${selected?' selected':''}>${gEsc(label)}</option>`;
const gEngNum=(id,label,value,min='',step='any')=>`<label class="mw-eng-field"><span>${gEsc(label)}</span><input type="number" id="${id}" value="${gEsc(value)}" ${min!==''?`min="${min}"`:''} step="${step}" required></label>`;
const gEngSelect=(id,label,opts)=>`<label class="mw-eng-field"><span>${gEsc(label)}</span><select id="${id}">${opts}</select></label>`;
const gEngJointOptions=(id='')=>gActiveJoints(gm).filter(j=>j.type==='P'||j.type==='R').map(j=>gEngOpt(j.id,j.name+' · '+j.type,j.id===id)).join('');
const gEngBodyOptions=(id='',ground=false)=>gActiveBodies(gm).filter(b=>ground||b.id!=='G').map(b=>gEngOpt(b.id,b.name,b.id===id)).join('');
const gEngDefaultRef=kind=>String(gSelected||'').startsWith(kind+':')?gSelected.slice(kind.length+1):'';
function gEngNumber(id){const el=ge(id),v=Number(el?.value);if(!el||el.value.trim()===''||!Number.isFinite(v)||Math.abs(v)>1e12)throw Error('Enter a valid finite number for '+(el?.closest('label')?.innerText||id)+'.');return v}
function gEngCommit(mutator,message){
 const next=gCopy(gm);mutator(next);gCheck(next);gPhysicsCheck(next);gm=gNormalize(next);gInvalidate(message);gEngScheduleDraft();return next;
}
function gEngStatus(msg,error=false){const el=ge('mwEngStatus');if(el){if(typeof gNoticeInline==='function')gNoticeInline(el,msg,error?'error':'','engineering');else el.textContent=msg;el.classList.toggle('mw-eng-error',error)}}
function gEngRunAction(action){try{if(gEngineeringDialog?.open&&gEngineeringDialog.hasAttribute?.('data-mw-dock-dialog')&&gEngineeringDraftSnapshot!==gModelSnapshot())throw Error('Model changed. Reopen this settings section to reload its fields.');action();if(typeof gModelSnapshot==='function')gEngineeringDraftSnapshot=gModelSnapshot();gEngStatus('Applied. Run to calculate the updated model.')}catch(e){gEngStatus(e.message,true)}}
function gEngActivateDynamics(m){if(m.physics.mode==='kinematics')m.physics.mode='auto'}
function gEngInitialCoord(id){const l=gLayout(gm),j=gm.joints.find(j=>j.id===id);return j?gDriveAt(l.q0,l,j):0}
function gEngList(title,rows,empty='None defined.'){return `<div class="mw-eng-list"><h4>${gEsc(title)}</h4>${rows.length?rows.join(''):`<p class="mw-eng-note">${gEsc(empty)}</p>`}</div>`}
function gEngRow(ref,title,subtitle,suppressed){return `<div class="mw-eng-row"><button class="mw-eng-item" data-eng-edit="${gEsc(ref)}"><b>${gEsc(title)}</b><small>${gEsc(subtitle)}${suppressed?' · Suppressed':''}</small></button><button data-eng-toggle="${gEsc(ref)}" title="${suppressed?'Restore':'Suppress'}">${suppressed?'Restore':'Suppress'}</button><button data-eng-delete="${gEsc(ref)}" title="Delete">×</button></div>`}
function gEngSpringFields(id){const j=gm.joints.find(j=>j.id===id),s=gm.physics.springs?.find(s=>s.joint===id),d=gm.physics.resistances?.find(r=>r.joint===id);if(!j)return '<p class="mw-eng-note">Create a revolute or prismatic joint first.</p>';return `<div class="mw-eng-grid">${gEngNum('mwEngK','Stiffness ('+(j.type==='R'?'N·m/rad':'N/m')+')',s?.stiffness??(j.type==='R'?1:1000),0)}${gEngNum('mwEngRest','Rest coordinate ('+(j.type==='R'?'deg':'mm')+')',s?.rest??gEngInitialCoord(id))}${gEngNum('mwEngDamping','Viscous damping ('+(j.type==='R'?'N·m·s/rad':'N·s/m')+')',d?.viscous??0,0)}</div><p class="mw-eng-note">Rest coordinate is absolute. Damping opposes joint velocity. ${d?.suppressed?'Existing resistance is suppressed; restore it from the tree to activate damping.':''}</p><button class="primary" id="mwEngApplySpring">${s?'Update spring':'Add spring'}</button>`}
function gEngConnectorAnchorOptions(bodyId,x,y){
 const anchors=[{id:'origin',name:'Body origin',x:0,y:0},...(gm.bodies.find(b=>b.id===bodyId)?.markers||[]).map(p=>({...p,id:'marker:'+p.id}))],selected=anchors.find(p=>p.x===x&&p.y===y)?.id||'custom';
 return gEngOpt('custom','Custom coordinates',selected==='custom')+anchors.map(p=>gEngOpt(p.id,p.name||p.id,p.id===selected)).join('');
}
function gEngConnectorFields(c){
 const bodies=gActiveBodies(gm),A=c?.A??'G',B=c?.B??(gEngDefaultRef('body')!=='G'&&bodies.some(b=>b.id===gEngDefaultRef('body'))?gEngDefaultRef('body'):bodies.find(b=>b.id!=='G')?.id??'');
 // Include suppressed bodies when editing so a hidden dependency cannot
 // silently change attachment on Apply. Choosing it keeps element inactive.
 const opts=id=>gm.bodies.map(b=>gEngOpt(b.id,b.name+(gIsSuppressed(gm,'body:'+b.id)?' · suppressed':''),b.id===id)).join('');
 const type=c?.type||'spring';
 return gEngSelect('mwEngConnectorType','Element type',gEngOpt('spring','Spring-damper (tension & compression)',type==='spring')+gEngOpt('cable','Elastic cable (tension only)',type==='cable'))+
 `<div class="mw-eng-grid">${gEngSelect('mwEngA','End A / reference',opts(A))}${gEngSelect('mwEngB','End B',opts(B))}
 ${gEngSelect('mwEngAMarker','Anchor A',gEngConnectorAnchorOptions(A,c?.ax??0,c?.ay??0))}${gEngSelect('mwEngBMarker','Anchor B',gEngConnectorAnchorOptions(B,c?.bx??0,c?.by??0))}
 ${gEngNum('mwEngAX','A local X (mm)',c?.ax??0)}${gEngNum('mwEngBX','B local X (mm)',c?.bx??0)}
 ${gEngNum('mwEngAY','A local Y (mm)',c?.ay??0)}${gEngNum('mwEngBY','B local Y (mm)',c?.by??0)}
 ${gEngNum('mwEngCK','Stiffness (N/m)',c?.stiffness??1000,0)}${gEngNum('mwEngCD','Damping (N·s/m)',c?.damping??10,0)}
 ${gEngNum('mwEngCR','Unstretched length (mm)',c?.rest??100,0)}</div>
 <p id="mwEngConnectorPreview" class="mw-eng-note" aria-live="polite"></p>
 <div class="mw-eng-actions"><button id="mwEngRestNow">Use initial length</button><button class="primary" id="mwEngApplyConnector" ${bodies.length<2?'disabled':''}>${c?'Update connector':'Add connector'}</button></div>
 <p class="mw-eng-note" id="mwEngConnectorHelp"></p>`;
}
function gEngConnectorInitialLength(){
 const l=gLayout(gm),point=k=>gWorld(gPose(l,l.q0,ge('mwEng'+k).value),gEngNumber('mwEng'+k+'X'),gEngNumber('mwEng'+k+'Y')),a=point('A'),b=point('B');
 const len=Math.hypot(b[0]-a[0],b[1]-a[1])*GL;if(!Number.isFinite(len))throw Error('Choose two defined attachment bodies.');return len;
}
function gEngBindConnectorFields(){
 const refresh=()=>{
  const isCable=ge('mwEngConnectorType').value==='cable',help=ge('mwEngConnectorHelp'),preview=ge('mwEngConnectorPreview');
  help.textContent=isCable?'Compliant straight cable: tension only; no force when slack. A shorter unstretched length sets elastic pretension. Not an inextensible rope, pulley or geometric constraint.':'Bilateral axial spring-damper between two body-local points. Positive effort is compression; negative is tension. Does not constrain motion.';
  try{if(ge('mwEngA').value===ge('mwEngB').value)throw Error('Choose two distinct bodies.');const len=gEngConnectorInitialLength(),stretch=len-gEngNumber('mwEngCR'),force=gEngNumber('mwEngCK')*stretch/1000;
   preview.textContent='Initial span: '+gFmt(len,3)+' mm · '+(isCable?(stretch<=0?'Slack: '+gFmt(-stretch,3)+' mm':'Elastic pretension: '+gFmt(Math.max(0,force),3)+' N'):'Initial elastic effort: '+gFmt(-force,3)+' N');}
  catch(e){preview.textContent=e.message}
 };
 for(const side of ['A','B']){
  const body=ge('mwEng'+side),marker=ge('mwEng'+side+'Marker'),x=ge('mwEng'+side+'X'),y=ge('mwEng'+side+'Y');
  body.onchange=()=>{x.value='0';y.value='0';marker.innerHTML=gEngConnectorAnchorOptions(body.value,0,0);refresh()};
  marker.onchange=()=>{const pos=marker.value==='origin'?{x:0,y:0}:gm.bodies.find(b=>b.id===body.value)?.markers?.find(p=>'marker:'+p.id===marker.value);if(pos){x.value=pos.x;y.value=pos.y}refresh()};
  x.oninput=y.oninput=()=>{marker.value='custom';refresh()};
 }
 for(const id of ['mwEngConnectorType','mwEngCK','mwEngCR'])ge(id).oninput=refresh;
 ge('mwEngRestNow').onclick=()=>{try{ge('mwEngCR').value=gEngConnectorInitialLength().toFixed(6);refresh();gEngStatus('Unstretched length filled. Apply to commit.')}catch(e){gEngStatus(e.message,true)}};
 refresh();
}
function gEngLoadOptions(target=''){const p=gm.physics;return [...p.loads.map(l=>[l,'load:'+l.id,l.id+' · '+(gm.bodies.find(b=>b.id===l.body)?.name||l.body)]),...p.efforts.map(l=>[l,'effort:'+l.joint,'Effort · '+(gm.joints.find(j=>j.id===l.joint)?.name||l.joint)])].map(([l,id,label])=>gEngOpt(id,label,id===target)).join('')}
function gEngLoad(ref,m=gm){const [kind,id]=String(ref).split(':');return kind==='load'?m.physics.loads.find(l=>l.id===id):kind==='effort'?m.physics.efforts.find(l=>l.joint===id):null}
function gEngProfileFields(ref){const l=gEngLoad(ref);if(!l)return '<p class="mw-eng-note">Create a body force, torque or joint effort first.</p>';const p=l.profile||{type:'constant'};return `${gEngSelect('mwEngProfileType','Time law',['constant','ramp','harmonic'].map(v=>gEngOpt(v,v[0].toUpperCase()+v.slice(1),p.type===v)).join(''))}<div id="mwEngRamp" class="mw-eng-grid" ${p.type!=='ramp'?'hidden':''}>${gEngNum('mwEngStartScale','Scale at t = 0',p.startScale??0)}${gEngNum('mwEngEndScale','Scale at end',p.endScale??1)}</div><div id="mwEngHarmonic" class="mw-eng-grid" ${p.type!=='harmonic'?'hidden':''}>${gEngNum('mwEngBias','Bias scale',p.bias??0)}${gEngNum('mwEngAmp','Amplitude scale',p.amplitude??1)}${gEngNum('mwEngFreq','Frequency (Hz)',p.frequency??1,0)}${gEngNum('mwEngPhase','Phase (°)',p.phase??0)}</div><p class="mw-eng-note">The multiplier scales all components of the signed load (feedforward only for a PD servo); harmonic = bias + amplitude × sin(2πft + phase).</p><button class="primary" id="mwEngApplyProfile">Apply profile</button>`}
function gEngControlDefinitions(m){return gStudyDefinitions(m).filter(d=>!d.id.endsWith(':scale'))}
function gEngControlFields(){const defs=gEngControlDefinitions(gm);return `${gEngSelect('mwEngControlParam','Parameter',defs.map(d=>gEngOpt(d.id,d.label+' ('+d.unit+')')).join(''))}<div class="mw-eng-grid">${gEngNum('mwEngMin','Minimum',0)}${gEngNum('mwEngMax','Maximum',100)}</div><label class="mw-eng-check"><input type="checkbox" id="mwEngAutoRun"> Recalculate after slider release</label><button class="primary" id="mwEngAddControl" ${defs.length?'':'disabled'}>Create slider on canvas</button><p class="mw-eng-note">A slider changes one model input with an undoable edit. It does not alter forces within an in-progress solve.</p>`}
function gEngEnsureDialog(){if(gEngineeringDialog)return gEngineeringDialog;const dlg=document.createElement('dialog');dlg.id='mwEngineering';dlg.className='mw-eng-dialog';dlg.innerHTML='<header><div><h2 id="mwEngTitle">Model settings</h2><p>Configure the selected engineering element.</p></div><button type="button" class="mw-eng-close" aria-label="Close">×</button></header><nav id="mwEngTabs" aria-label="Engineering tools"></nav><div id="mwEngContent" class="mw-eng-content"></div><footer><span id="mwEngStatus" role="status"></span><button type="button" class="mw-eng-close-bottom">Close</button></footer>';document.body.appendChild(dlg);dlg.querySelector('.mw-eng-close').onclick=dlg.querySelector('.mw-eng-close-bottom').onclick=()=>dlg.close();dlg.addEventListener('keydown',e=>e.stopPropagation());dlg.addEventListener('keyup',e=>e.stopPropagation());gEngineeringDialog=dlg;return dlg}
function gEngOpen(tab='motion',target=''){if(tab==='gear'&&typeof gSpecialOpen==='function'){const item=gm.physics.gears?.find(x=>x.id===target);gSpecialOpen(item?.kind||'gear',target);return}gStop();const dlg=gEngEnsureDialog();gEngineeringTab=tab;gEngRender(tab,target);if(typeof gDockDialogOpen==='function'&&gDockDialogOpen(dlg,ge('mwEngTitle')?.textContent||'Model settings'))return;if(!dlg.open)dlg.showModal()}
/* Motion programs use bounded numeric data, never user JavaScript. Keyframe
   time is a fraction of the common run duration, with C² segment interpolation. */
function gEngParseKeyframes(raw){
 const rows=String(raw).trim().split(/\r?\n/).filter(v=>v.trim());
 return rows.map((line,i)=>{
  const cells=line.trim().split(/\s*[,;\t]\s*/);
  if(cells.length!==2||cells.some(c=>c.trim()===''||!Number.isFinite(Number(c))))throw Error('Keyframe '+(i+1)+': enter normalized time, coordinate.');
  return {t:Number(cells[0]),value:Number(cells[1])};
 });
}
function gEngMotionEditor(tab){
 const id=ge('mwEngJoint').value,j=gm.joints.find(j=>j.id===id),d=gAllDrives(gm).find(d=>d.joint===id),p=gm.physics,box=ge('mwEngMotionFields');
 if(!j){box.innerHTML='<p>Create a revolute or prismatic joint first.</p>';return}
 const u=j.type==='R'?'deg':'mm',s=gEngInitialCoord(id),span=j.type==='R'?30:50,profile=d?.motion,type=profile?.type||'legacy',start=d?.start??s,end=d?.end??s+(j.type==='R'?360:100);
 const openWorkspace=()=>{if(typeof gDockDialogClose==='function')gDockDialogClose(gEngineeringDialog);if(gEngineeringDialog?.open)gEngineeringDialog.close();gOpenMotionWorkspace('joint:'+id)};
 if(type==='sequence'){
  let desc;try{const c=gCompileMotionSequence(profile,gm,id);desc='Program: '+gFmt(c.duration,3)+' s · '+gFmt(profile.start,3)+' → '+gFmt(c.points.at(-1).value,3)+' '+u+'. Absolute seconds; held after completion.'}catch(e){desc=e.message}
  box.innerHTML='<div class="mw-eng-note"><b>Motion sequence · '+profile.stages.length+' stages</b><br>'+gEsc(desc)+'</div><button type="button" class="primary" id="mwEngFullMotion">Open Motion sequence editor</button>';
  ge('mwEngFullMotion').onclick=openWorkspace;return;
 }
 const law=profile?.law||p.law,lawOptions=()=>gPhysicsLaws.map(l=>gEngOpt(l,({smooth:'Quintic smooth',linear:'Linear',cycloidal:'Cycloidal',cosine:'Half-cosine'})[l]||l,law===l)).join('');
 box.innerHTML='<button type="button" id="mwEngFullMotion">Open Motion workspace · sequences & coordination</button>'+gEngSelect('mwEngMotionType','Motion definition',[['legacy','Start → end (shared default)'],['range','Start → end (individual law)'],['sinusoidal','Sinusoidal / reciprocating'],['keyframes','Keyframes (time, coordinate)']].map(([a,b])=>gEngOpt(a,b,type===a)).join(''))+
  '<div class="mw-eng-grid">'+gEngNum('mwEngDuration','Duration for all drivers (s)',p.duration,.000001)+gEngNum('mwEngSamples','Output samples',gm.drive.steps,2,1)+'</div>'+
  '<div id="mwEngRangeFields"><div class="mw-eng-grid">'+gEngNum('mwEngMotionStart','Start ('+u+')',start)+gEngNum('mwEngMotionEnd','End ('+u+')',end)+'</div>'+gEngSelect('mwEngLaw','Time profile',lawOptions())+'</div>'+
  '<div id="mwEngSinFields" class="mw-eng-grid">'+gEngNum('mwEngOffset','Offset ('+u+')',profile?.offset??s)+gEngNum('mwEngAmpMotion','Amplitude ('+u+')',profile?.amplitude??span)+gEngNum('mwEngCycles','Cycles per run',profile?.cycles??1,.000001)+gEngNum('mwEngPhaseMotion','Phase (deg)',profile?.phase??0)+'</div>'+
  '<div id="mwEngKeyFields"><label class="mw-eng-field"><span>One keyframe per line: normalized time 0–1, coordinate ('+u+')</span><textarea id="mwEngKeys" rows="5" spellcheck="false">'+gEsc((profile?.points||[{t:0,value:s},{t:.5,value:s+span},{t:1,value:s}]).map(v=>v.t+', '+v.value).join('\n'))+'</textarea></label><p class="mw-eng-note">Smooth quintic interpolation; velocity and acceleration are zero at each keyframe. Enter 0 and 1 as first and last times.</p></div>'+
  '<div id="mwEngMotionPreview" class="mw-motion-preview" aria-live="polite"></div><div class="mw-eng-actions"><button id="mwEngMotionCurrent">Start = initial coordinate</button><button class="primary" id="mwEngMotionApply">'+(d?'Update motion':'Add motion')+'</button>'+(d?'<button id="mwEngMotionRemove">Remove motion</button>':'')+'</div>';
 const make=()=>{
  const type=ge('mwEngMotionType').value,duration=gEngNumber('mwEngDuration'),steps=gEngNumber('mwEngSamples');
  if(!Number.isInteger(steps)||steps<2||steps>2001||duration<1e-6||duration>1e8)throw Error('Use 2–2001 output samples and a valid positive duration.');
  const record={joint:id,start:0,end:0,suppressed:false},law=ge('mwEngLaw').value;
  if(type==='legacy'||type==='range'){
   record.start=gEngNumber('mwEngMotionStart');record.end=gEngNumber('mwEngMotionEnd');if(type==='range')record.motion={type,law};
  }else if(type==='sinusoidal'){
   const offset=gEngNumber('mwEngOffset'),amplitude=gEngNumber('mwEngAmpMotion'),cycles=gEngNumber('mwEngCycles'),phase=gEngNumber('mwEngPhaseMotion');
   if(cycles<=0||cycles>100)throw Error('Cycles per run must be greater than zero and at most 100.');
   record.motion={type,offset,amplitude,cycles,phase};record.start=offset+amplitude*Math.sin(phase*GDEG);record.end=offset+amplitude*Math.sin(2*Math.PI*cycles+phase*GDEG);
  }else{
   const points=gEngParseKeyframes(ge('mwEngKeys').value);
   if(points.length<2||points.length>200||points[0].t!==0||points.at(-1).t!==1||points.some((p,i)=>i>0&&p.t-points[i-1].t<1e-6))throw Error('Use 2–200 keyframes from 0 to 1, strictly increasing time.');
   record.motion={type:'keyframes',points};record.start=points[0].value;record.end=points.at(-1).value;
  }
  return {record,duration,steps,law,type};
 };
 const preview=()=>{
  const el=ge('mwEngMotionPreview');
  try{
   const {record,duration,law,type}=make(),model={...gm,physics:{...p,duration,law:type==='legacy'?law:p.law}},n=type==='sinusoidal'?Math.min(801,Math.max(121,Math.ceil(record.motion.cycles*12))):121;
   const values=Array.from({length:n},(_,i)=>gDriveProfileAt(model,record,i/(n-1)).value),[mn,mx]=gDriverRange(model,record);
   if(!values.every(Number.isFinite)||!Number.isFinite(mn)||!Number.isFinite(mx))throw Error('Nonfinite motion profile.');
   const scale=Math.max(1e-10,mx-mn),pts=values.map((v,i)=>(18+304*i/(n-1)).toFixed(2)+','+(66-48*(v-mn)/scale).toFixed(2)).join(' ');
   el.innerHTML='<div class="mw-motion-summary"><b>Coordinate preview ('+u+')</b><span>'+gEsc(gFmt(mn,2)+' … '+gFmt(mx,2))+'</span></div><svg viewBox="0 0 340 84" role="img" aria-label="Prescribed motion preview"><path d="M18 12V66H322" fill="none" stroke="currentColor" opacity=".35"/><path d="M18 18H322M18 42H322" fill="none" stroke="currentColor" opacity=".14"/><polyline points="'+pts+'" fill="none" stroke="#287b80" stroke-width="2"/><text x="18" y="80" font-size="10" fill="currentColor">0</text><text x="322" y="80" text-anchor="end" font-size="10" fill="currentColor">'+gEsc(gFmt(duration,3))+' s</text></svg><p class="mw-eng-note">Initial '+u+': '+gFmt(s,3)+' · Program start: '+gFmt(record.start,3)+(Math.abs(record.start-s)>1e-5?' · Check assembly at start.':'')+'</p>';
  }catch(e){el.textContent=e.message}
 };
 const toggle=()=>{const t=ge('mwEngMotionType').value;ge('mwEngRangeFields').hidden=t!=='range'&&t!=='legacy';ge('mwEngSinFields').hidden=t!=='sinusoidal';ge('mwEngKeyFields').hidden=t!=='keyframes';preview()};
 ge('mwEngMotionType').onchange=toggle;
 for(const k of ['mwEngMotionStart','mwEngMotionEnd','mwEngLaw','mwEngDuration','mwEngSamples','mwEngOffset','mwEngAmpMotion','mwEngCycles','mwEngPhaseMotion','mwEngKeys'])ge(k).oninput=preview;
 ge('mwEngMotionCurrent').onclick=()=>{
  try{const {record,type}=make();if(type==='sinusoidal')ge('mwEngOffset').value=record.motion.offset+s-record.start;else if(type==='keyframes'){const pts=record.motion.points;pts[0].value=s;ge('mwEngKeys').value=pts.map(v=>v.t+', '+v.value).join('\n')}else ge('mwEngMotionStart').value=s;preview()}catch(e){gEngStatus(e.message,true)}
 };
 ge('mwEngMotionApply').onclick=()=>gEngRunAction(()=>gEngCommit(m=>{
  const {record,duration,steps,law,type}=make(),old=gAllDrives(m).find(d=>d.joint===id);
  if(old){delete old.motion;Object.assign(old,record)}else if(!m.drive.joint){delete m.drive.motion;Object.assign(m.drive,record)}else(m.drives??=[]).push(record);
  m.drive.steps=steps;m.physics.duration=duration;if(type==='legacy')m.physics.law=law;
 },'Updated prescribed motion program.'));
 if(d)ge('mwEngMotionRemove').onclick=()=>gEngRunAction(()=>{gEngCommit(m=>{if(m.drive.joint===id){m.drive.joint='';delete m.drive.suppressed;delete m.drive.motion}else m.drives=m.drives.filter(d=>d.joint!==id)},'Removed prescribed motion.');gEngRender(tab,id)});
 ge('mwEngFullMotion').onclick=openWorkspace;
 toggle();
}
function gEngServoFields(box){
 const id=ge('mwEngServoJoint').value,j=gActiveJoints(gm).find(j=>j.id===id&&j.type!=='F'),e=gm.physics.efforts.find(e=>e.joint===id),c=e?.controller;
 if(!j){box.innerHTML='<p>Create a revolute or prismatic joint first.</p>';return}
 const R=j.type==='R',u=R?'deg':'mm',unit=R?'N·m':'N',initial=gEngInitialCoord(id),driven=gDriveList(gm).some(d=>d.joint===id);
 box.innerHTML='<div class="mw-eng-grid">'+gEngNum('mwServoTarget','Target ('+u+')',c?.target??initial)+gEngNum('mwServoLimit','Effort limit ('+unit+')',c?.maxEffort??(R?10:200),1e-12)+gEngNum('mwServoKp','Kp ('+(R?'N·m/rad':'N/m')+')',c?.kp??(R?1:80),0)+gEngNum('mwServoKd','Kd ('+(R?'N·m·s/rad':'N·s/m')+')',c?.kd??(R?.1:12),0)+'</div>'+
  '<details class="mw-settings-advanced" '+(c?.amplitude||e?.effort?'open':'')+'><summary>Advanced · tracking reference and feedforward</summary><div class="mw-eng-grid">'+gEngNum('mwServoAmplitude','Sinusoidal amplitude ('+u+')',c?.amplitude??0)+gEngNum('mwServoFrequency','Frequency (Hz)',c?.frequency??0,0)+gEngNum('mwServoPhase','Phase (deg)',c?.phase??0)+gEngNum('mwServoFF','Feedforward ('+unit+')',e?.effort??0)+'</div></details>'+
  '<p class="mw-eng-note">PD: proportional position error + derivative velocity error, limited to the specified effort. Set a target and gains for closed-loop motion. This is an effort controller, not a prescribed-motion constraint.</p>'+
  (driven?'<p class="mw-eng-note"><b>Prescribed motion is active on this joint.</b> It still imposes its coordinate independently of the bounded effort. Suppress that motion for free feedback-controlled response; an inverse/mixed solve will report any additional prescribed effort.</p>':'')+
  '<div class="mw-eng-actions"><button type="button" id="mwServoUseInitial">Target = initial coordinate</button><button id="mwServoApply" class="primary">'+(c?'Update servo':'Add servo')+'</button>'+(c?'<button id="mwServoRemove">Remove feedback (keep feedforward)</button>':'')+'</div>';
 ge('mwServoUseInitial').onclick=()=>{ge('mwServoTarget').value=initial;ge('mwServoAmplitude').value=0};
 ge('mwServoApply').onclick=()=>gEngRunAction(()=>{gEngCommit(m=>{
  const old=m.physics.efforts.find(x=>x.joint===id),record={joint:id,suppressed:false,effort:gEngNumber('mwServoFF'),controller:{type:'pd',target:gEngNumber('mwServoTarget'),amplitude:gEngNumber('mwServoAmplitude'),frequency:gEngNumber('mwServoFrequency'),phase:gEngNumber('mwServoPhase'),kp:gEngNumber('mwServoKp'),kd:gEngNumber('mwServoKd'),maxEffort:gEngNumber('mwServoLimit')}};
  if(old)Object.assign(old,record);else m.physics.efforts.push(record);gEngActivateDynamics(m);
 },'PD joint servo updated.');gEngRender('servo',id)});
 if(c)ge('mwServoRemove').onclick=()=>gEngRunAction(()=>{gEngCommit(m=>{delete m.physics.efforts.find(x=>x.joint===id).controller},'Removed PD feedback; feedforward effort retained.');gEngRender('servo',id)});
}
function gEngRender(tab,target=''){
 if(tab==='gear'&&typeof gSpecialOpen==='function'){gEngineeringDialog?.close();gEngOpen(tab,target);return}
 gEngineeringTab=tab;const groups=[['Actuation',[['motion','Prescribed motion'],['servo','PD servo'],['profile','Load profiles']]],['Mechanical elements',[['spring','Joint springs'],['connector','Spring / cable'],['stop','Travel limits'],['gear','Transmission editor…']]],['Analysis & workspace',[['initial','Initial velocities'],['control','Parameter sliders'],['vectors','Vector overlays'],['workspace','Workspace recovery']]]];const heading=ge('mwEngTitle'),nav=ge('mwEngTabs'),section=groups.flatMap(g=>g[1]).find(([k])=>k===tab)?.[1]||'Model settings';
 if(heading)heading.textContent=section;gEngineeringDialog?.setAttribute?.('aria-label',section);
 if(typeof gModelSnapshot==='function')gEngineeringDraftSnapshot=gModelSnapshot();
 if(typeof gManagerReady!=='undefined'&&gManagerReady){
  nav.innerHTML='<label class="mw-settings-section" for="mwEngSection"><span>Tool</span><select id="mwEngSection">'+groups.map(([name,tabs])=>'<optgroup label="'+gEsc(name)+'">'+tabs.map(([k,n])=>gEngOpt(k,n,k===tab)).join('')+'</optgroup>').join('')+'</select></label>';
  ge('mwEngSection').onchange=e=>gEngRender(e.target.value);gManagerSync();
 }else nav.innerHTML=groups.map(([name,tabs])=>`<section class="mw-eng-navgroup"><h3>${name}</h3>${tabs.map(([k,n])=>`<button type="button" data-eng-tab="${k}" aria-pressed="${k===tab}">${n}</button>`).join('')}</section>`).join('');ge('mwEngTabs').querySelectorAll('button').forEach(b=>b.onclick=()=>gEngRender(b.dataset.engTab));const box=ge('mwEngContent'),p=gm.physics;gEngStatus('');
 if(tab==='motion'){
  const j=target||gEngDefaultRef('joint')||gDrive()?.id||gActiveJoints(gm).find(j=>j.type!=='F')?.id||'';
  box.innerHTML=`<h3>Prescribe a joint coordinate</h3>${gEngSelect('mwEngJoint','Joint',gEngJointOptions(j))}<div id="mwEngMotionFields"></div><p class="mw-eng-note">Use prescribed motion for kinematics and inverse dynamics. Use a force / torque for free dynamic response.</p>`;
  const refresh=()=>gEngMotionEditor(tab);
  ge('mwEngJoint').onchange=refresh;refresh();
 }else if(tab==='servo'){
  const id=target||gEngDefaultRef('joint')||gEngDefaultRef('effort')||gActiveJoints(gm).find(j=>j.type!=='F')?.id||'';
  box.innerHTML='<h3>Closed-loop joint actuator</h3>'+gEngSelect('mwEngServoJoint','Joint',gEngJointOptions(id))+'<div id="mwEngServoFields"></div>'+gEngList('Active and suppressed servos',p.efforts.filter(e=>e.controller).map(e=>gEngRow('servo:'+e.joint,gm.joints.find(j=>j.id===e.joint)?.name||e.joint,'PD · limit '+e.controller.maxEffort,e.suppressed)));
  const refresh=()=>gEngServoFields(ge('mwEngServoFields'));ge('mwEngServoJoint').onchange=refresh;refresh();
 }else if(tab==='spring'){
  const id=target||gEngDefaultRef('joint');box.innerHTML=`<h3>Joint elasticity</h3>${gEngSelect('mwEngJoint','Joint',gEngJointOptions(id))}<div id="mwEngSpringFields"></div>`+gEngList('Existing springs',(p.springs||[]).map(s=>gEngRow('spring:'+s.joint,gm.joints.find(j=>j.id===s.joint)?.name||s.joint,'k = '+s.stiffness+' · rest = '+s.rest,s.suppressed)));
  const refresh=()=>{const id=ge('mwEngJoint').value;ge('mwEngSpringFields').innerHTML=gEngSpringFields(id);if(ge('mwEngApplySpring'))ge('mwEngApplySpring').onclick=()=>gEngRunAction(()=>{gEngCommit(m=>{const old=m.physics.springs.find(s=>s.joint===id),v={joint:id,stiffness:gEngNumber('mwEngK'),rest:gEngNumber('mwEngRest'),suppressed:false};if(old)Object.assign(old,v);else m.physics.springs.push(v);if(ge('mwEngDamping')){const damping=gEngNumber('mwEngDamping'),r=m.physics.resistances.find(r=>r.joint===id);if(r)r.viscous=damping;else if(damping>0)m.physics.resistances.push({joint:id,coulomb:0,viscous:damping})}gEngActivateDynamics(m)},'Joint spring updated.');gEngRender(tab,id)})};ge('mwEngJoint').onchange=refresh;refresh();
 }else if(tab==='stop'){
  const id=target||gEngDefaultRef('joint');box.innerHTML=`<h3>Compliant joint travel limits</h3>${gEngSelect('mwEngJoint','Joint',gEngJointOptions(id))}<div id="mwEngStopFields"></div><p class="mw-eng-note">Unilateral spring-damper end stops resist penetration beyond the configured limits. Finite penetration is expected; not a rigid collision or hard geometric stop.</p>`+gEngList('Existing limits',(p.stops||[]).map(s=>gEngRow('stop:'+s.joint,gm.joints.find(j=>j.id===s.joint)?.name||s.joint,s.min+' to '+s.max,s.suppressed)));
  const refresh=()=>{const id=ge('mwEngJoint').value,j=gm.joints.find(j=>j.id===id);if(!j){ge('mwEngStopFields').innerHTML='<p>Create a non-fixed joint first.</p>';return}const s=p.stops?.find(s=>s.joint===id),R=j.type==='R',u=R?'deg':'mm',x=gEngInitialCoord(id);ge('mwEngStopFields').innerHTML=`<div class="mw-eng-grid">${gEngNum('mwEngStopMin','Minimum ('+u+')',s?.min??x-50)}${gEngNum('mwEngStopMax','Maximum ('+u+')',s?.max??x+50)}${gEngNum('mwEngStopK','Stiffness ('+(R?'N·m/rad':'N/m')+')',s?.stiffness??(R?10:10000),0)}${gEngNum('mwEngStopD','Damping ('+(R?'N·m·s/rad':'N·s/m')+')',s?.damping??(R?.1:20),0)}</div><button class="primary" id="mwEngStopApply">${s?'Update travel limits':'Add travel limits'}</button>`;ge('mwEngStopApply').onclick=()=>gEngRunAction(()=>{gEngCommit(m=>{const old=m.physics.stops.find(s=>s.joint===id),rec={joint:id,min:gEngNumber('mwEngStopMin'),max:gEngNumber('mwEngStopMax'),stiffness:gEngNumber('mwEngStopK'),damping:gEngNumber('mwEngStopD'),suppressed:false};if(old)Object.assign(old,rec);else m.physics.stops.push(rec);gEngActivateDynamics(m)},'Compliant travel limits updated.');gEngRender(tab,id)})};ge('mwEngJoint').onchange=refresh;refresh();
 }else if(tab==='gear'){
  const gears=(p.gears||[]).filter(x=>!x.kind||x.kind==='gear'),g=gears.find(x=>x.id===target),joints=gActiveJoints(gm).filter(j=>j.type==='R'),A=g?.jointA||gEngDefaultRef('joint')||joints[0]?.id,B=g?.jointB||joints.find(j=>j.id!==A)?.id,opts=id=>joints.map(j=>gEngOpt(j.id,j.name,id===j.id)).join('');box.innerHTML=`<h3>Ideal rotary gear coupling</h3><div class="mw-eng-grid">${gEngSelect('mwEngGearA','Revolute A',opts(A))}${gEngSelect('mwEngGearB','Revolute B',opts(B))}${gEngNum('mwEngGearRatio','Signed ratio θB / θA',g?.ratio??-2)}${gEngNum('mwEngGearPhase','Phase offset (deg)',g?.phase??((B?gEngInitialCoord(B):0)+2*(A?gEngInitialCoord(A):0)))}</div><div class="mw-eng-actions"><button id="mwEngGearPhaseNow">Use initial phase</button><button class="primary" id="mwEngGearApply" ${joints.length<2?'disabled':''}>${g?'Update gear coupling':'Add gear coupling'}</button>${g?'<button id="mwEngNewGear">New coupling</button>':''}</div><p class="mw-eng-note">Enforces θB = ratio × θA + phase on the unwrapped relative joint angles. Negative ratios reverse direction. This is an ideal transmission constraint, not tooth contact or center-distance geometry.</p>`+gEngList('Gear couplings',gears.map(g=>gEngRow('gear:'+g.id,g.name||g.id,g.jointA+' → '+g.jointB+' · ratio '+g.ratio,g.suppressed)));ge('mwEngGearPhaseNow').onclick=()=>{try{ge('mwEngGearPhase').value=gEngInitialCoord(ge('mwEngGearB').value)-gEngNumber('mwEngGearRatio')*gEngInitialCoord(ge('mwEngGearA').value);gEngStatus('Initial phase filled. Apply to commit.')}catch(e){gEngStatus(e.message,true)}};if(g)ge('mwEngNewGear').onclick=()=>gEngRender(tab);ge('mwEngGearApply').onclick=()=>gEngRunAction(()=>{let id=g?.id;gEngCommit(m=>{let n=1;while(m.physics.gears.some(x=>x.id==='GC'+n)||(typeof gInstrumentReservedIDs==='function'&&gInstrumentReservedIDs(m,'gear').has('GC'+n)))n++;id=id||'GC'+n;const rec={id,name:g?.name||'Gear coupling '+n,jointA:ge('mwEngGearA').value,jointB:ge('mwEngGearB').value,ratio:gEngNumber('mwEngGearRatio'),phase:gEngNumber('mwEngGearPhase'),suppressed:false};const old=m.physics.gears.find(x=>x.id===id);if(old)Object.assign(old,rec);else m.physics.gears.push(rec)},'Ideal gear coupling updated. Check independent motion drivers.');gEngRender(tab,id)});
 }else if(tab==='connector'){
  const c=(p.connectors||[]).find(c=>c.id===target);box.innerHTML=`<h3>${c?'Edit axial connector':'Connect two points'}</h3>`+gEngConnectorFields(c)+gEngList('Existing connectors',(p.connectors||[]).map(c=>gEngRow('connector:'+c.id,c.name||c.id,(c.type==='cable'?'Cable':'Spring-damper')+' · '+c.A+' ↔ '+c.B,c.suppressed)))+(c?'<button id="mwEngNewConnector">New connector</button>':'');
  if(c)ge('mwEngNewConnector').onclick=()=>gEngRender(tab);gEngBindConnectorFields();
  ge('mwEngApplyConnector').onclick=()=>gEngRunAction(()=>{let id=c?.id;gEngCommit(m=>{let n=1;while(m.physics.connectors.some(c=>c.id==='C'+n)||(typeof gInstrumentReservedIDs==='function'&&gInstrumentReservedIDs(m,'connector').has('C'+n)))n++;id=id||'C'+n;
   const type=ge('mwEngConnectorType').value,record={id,type,name:c?.name||((type==='cable'?'Elastic cable ':'Spring-damper ')+n),A:ge('mwEngA').value,B:ge('mwEngB').value,ax:gEngNumber('mwEngAX'),ay:gEngNumber('mwEngAY'),bx:gEngNumber('mwEngBX'),by:gEngNumber('mwEngBY'),stiffness:gEngNumber('mwEngCK'),damping:gEngNumber('mwEngCD'),rest:gEngNumber('mwEngCR'),suppressed:c?.suppressed??false};
   const old=m.physics.connectors.find(x=>x.id===id);if(old)Object.assign(old,record);else m.physics.connectors.push(record);gEngActivateDynamics(m)},'Axial connector updated.');gEngRender(tab,id)});
 }else if(tab==='initial'){
  box.innerHTML=`<h3>Initial body velocity</h3>${gEngSelect('mwEngBody','Body',gEngBodyOptions(target||gEngDefaultRef('body')))}<div id="mwEngInitialFields"></div><p class="mw-eng-note">Global COM velocity, SI units. The forward solver projects the requested velocities onto the joint and prescribed-motion constraints.</p>`;const refresh=()=>{const id=ge('mwEngBody').value,b=gm.bodies.find(b=>b.id===id);if(!b)return;ge('mwEngInitialFields').innerHTML=`<div class="mw-eng-grid">${gEngNum('mwEngVX','Vx (m/s)',b.vx0??0)}${gEngNum('mwEngVY','Vy (m/s)',b.vy0??0)}${gEngNum('mwEngOmega','Angular velocity (rad/s)',b.omega0??0)}</div><div class="mw-eng-actions"><button id="mwEngZero">Zero velocity</button><button id="mwEngApplyInitial" class="primary">Apply initial state</button></div>`;ge('mwEngZero').onclick=()=>['mwEngVX','mwEngVY','mwEngOmega'].forEach(id=>ge(id).value=0);ge('mwEngApplyInitial').onclick=()=>gEngRunAction(()=>gEngCommit(m=>{Object.assign(m.bodies.find(b=>b.id===id),{vx0:gEngNumber('mwEngVX'),vy0:gEngNumber('mwEngVY'),omega0:gEngNumber('mwEngOmega')});gEngActivateDynamics(m)},'Initial velocity updated.'))};ge('mwEngBody').onchange=refresh;refresh();
 }else if(tab==='profile'){
  box.innerHTML=`<h3>Time-dependent force or torque</h3>${gEngSelect('mwEngLoad','Load',gEngLoadOptions(target||gSelected))}<div id="mwEngProfileFields"></div>`;const refresh=()=>{const ref=ge('mwEngLoad').value;ge('mwEngProfileFields').innerHTML=gEngProfileFields(ref);const type=ge('mwEngProfileType');if(!type)return;type.onchange=()=>{ge('mwEngRamp').hidden=type.value!=='ramp';ge('mwEngHarmonic').hidden=type.value!=='harmonic'};ge('mwEngApplyProfile').onclick=()=>gEngRunAction(()=>gEngCommit(m=>{const type=ge('mwEngProfileType').value;gEngLoad(ref,m).profile=type==='ramp'?{type,startScale:gEngNumber('mwEngStartScale'),endScale:gEngNumber('mwEngEndScale')}:type==='harmonic'?{type,bias:gEngNumber('mwEngBias'),amplitude:gEngNumber('mwEngAmp'),frequency:gEngNumber('mwEngFreq'),phase:gEngNumber('mwEngPhase')}:{type};gEngActivateDynamics(m)},'Load profile updated.'))};ge('mwEngLoad').onchange=refresh;refresh();
 }else if(tab==='control'){
  box.innerHTML='<h3>On-canvas parameter control</h3>'+gEngControlFields();const refresh=()=>{const d=gEngControlDefinitions(gm).find(d=>d.id===ge('mwEngControlParam').value);if(!d)return;const delta=Math.max(Math.abs(d.value)*.5,0.01);ge('mwEngMin').value=Math.max(d.min,d.value-delta);ge('mwEngMax').value=Math.min(d.max,d.value+delta)};ge('mwEngControlParam').onchange=refresh;refresh();ge('mwEngAddControl').onclick=()=>gEngRunAction(()=>{const id=ge('mwEngControlParam').value,d=gEngControlDefinitions(gm).find(d=>d.id===id),min=gEngNumber('mwEngMin'),max=gEngNumber('mwEngMax');if(!d||min>=max||min<d.min||max>d.max)throw Error('Choose a valid parameter range.');gEngAddControl({id,min,max,auto:ge('mwEngAutoRun').checked});gEngineeringDialog.close()});
 }else if(tab==='vectors'){
  box.innerHTML='<h3>Vector overlays</h3>'+gEngSelect('mwEngVectorType','Vector',[['none','Off'],['velocity','COM velocity (m/s)'],['acceleration','COM acceleration (m/s²)'],['force','Applied force resultant (N)'],['reaction','Ideal joint reaction (N)'],['jointwrench','Total transmitted joint force (N)']].map(([a,b])=>gEngOpt(a,b,a===gEngineeringVectors)).join(''))+gEngSelect('mwEngVectorScope','Scope',[['selected','Selected body / joint'],['all','All bodies / joints']].map(([a,b])=>gEngOpt(a,b,a===gEngineeringVectorScope)).join(''))+'<p class="mw-eng-note">Uses only valid calculated frames; normalized arrow lengths in each frame, annotated with actual magnitude and units.</p><button class="primary" id="mwEngVectorApply">Show vectors</button>';ge('mwEngVectorApply').onclick=()=>{gEngineeringVectors=ge('mwEngVectorType').value;gEngineeringVectorScope=ge('mwEngVectorScope').value;gEngineeringDialog.close();gDraw()};
 }else{
  let d=gEngGetDraft();box.innerHTML='<h3>Local workspace recovery</h3><p class="mw-eng-note">Edits are automatically saved in this browser only. Recover a draft or save a durable JSON file. No server storage.</p><div class="mw-eng-actions"><button id="mwEngSaveDraft">Save draft now</button><button id="mwEngRestoreDraft" '+(!d?'disabled':'')+'>Recover draft</button><button id="mwEngDownload">Download JSON</button></div><p class="mw-eng-note">'+(d?'Saved draft: '+gEsc(d.model.name)+' · '+new Date(d.time).toLocaleString():'No draft found.')+'</p><h3>Model baseline</h3><button id="mwEngRevert">Revert to last loaded / saved model</button><p class="mw-eng-note">Revert changes the model definition. The playback Reset command only returns to frame 1.</p>';ge('mwEngSaveDraft').onclick=()=>gEngRunAction(()=>{gEngSaveDraft();gEngRender('workspace')});ge('mwEngRestoreDraft').onclick=()=>gEngRunAction(()=>{const draft=gEngGetDraft();if(!draft)throw Error('No valid draft available.');if(gDirty&&!confirm('Replace the current assembly with the saved draft?'))return;gLoad(draft.model,true);gEngineeringDialog.close();gTell('Ready','Local workspace draft recovered.')});ge('mwEngDownload').onclick=()=>ge('gSave').click();ge('mwEngRevert').onclick=()=>{if(confirm('Revert to the last loaded or saved model? Undo restores edits.')){gResetModel();gEngineeringDialog.close()}};
 }
 box.querySelectorAll('[data-eng-edit]').forEach(b=>b.onclick=()=>{const [tab,id]=b.dataset.engEdit.split(':');gEngRender(tab,id)});for(const mode of ['toggle','delete'])box.querySelectorAll('[data-eng-'+mode+']').forEach(b=>b.onclick=()=>gEngRunAction(()=>{const [tab,id]=b.dataset['eng'+mode[0].toUpperCase()+mode.slice(1)].split(':'),key=tab==='servo'?'efforts':tab==='spring'?'springs':tab==='stop'?'stops':tab==='gear'?'gears':'connectors',match=x=>(tab==='connector'||tab==='gear'?x.id:x.joint)===id;gEngCommit(m=>{if(mode==='delete')m.physics[key]=m.physics[key].filter(x=>!match(x));else{const v=m.physics[key].find(match);v.suppressed=!v.suppressed}},mode==='delete'?'Removed elastic element.':'Updated elastic element activation.');gEngRender(tab)}));
}
function gEngAddControl(config){
 const view=ge('gDrawing').parentElement;if(!gEngineeringControls){const panel=document.createElement('section');panel.className='mw-control-panel';panel.id='mwControlPanel';panel.innerHTML='<header><b>Parameter controls</b><button type="button" aria-label="Close controls">×</button></header><div id="mwControlList"></div>';view.appendChild(panel);panel.querySelector('header button').onclick=()=>panel.hidden=true;gEngineeringControls=panel}
 gEngineeringControls.hidden=false;const holder=ge('mwControlList'),d=gEngControlDefinitions(gm).find(d=>d.id===config.id);if(!d)return;const row=document.createElement('div');row.className='mw-control-row';row.innerHTML='<div><b>'+gEsc(d.label)+'</b><button type="button" aria-label="Remove parameter control">×</button></div><label><input type="range" min="'+config.min+'" max="'+config.max+'" step="any" value="'+Math.max(config.min,Math.min(config.max,d.value))+'"><input type="number" step="any" min="'+config.min+'" max="'+config.max+'" value="'+d.value+'" aria-label="Parameter value"><span>'+gEsc(d.unit)+'</span></label>';holder.appendChild(row);row.querySelector('button').onclick=()=>{row.remove();if(!holder.children.length)gEngineeringControls.hidden=true};const range=row.querySelector('[type=range]'),num=row.querySelector('[type=number]');range.oninput=()=>num.value=Number(range.value).toPrecision(7);const apply=()=>{try{const v=Number(num.value);if(num.value===''||!Number.isFinite(v)||v<config.min||v>config.max)throw Error('Parameter value is outside its range.');gEngCommit(m=>{const current=gEngControlDefinitions(m).find(d=>d.id===config.id);if(!current)throw Error('Parameter no longer exists.');if(v<current.min||v>current.max)throw Error('Parameter is invalid.');current.set(v)},'Parameter control updated.');range.value=v;if(config.auto&&!ge('gRun').disabled)ge('gRun').click()}catch(e){gTell('Failed',e.message)}};range.onchange=apply;num.onchange=apply;row.dataset.parameter=config.id;
}
function gEngRefreshControls(){if(!gEngineeringControls||!ge('mwControlList'))return;const defs=gEngControlDefinitions(gm);for(const row of ge('mwControlList').children){const d=defs.find(d=>d.id===row.dataset.parameter);for(const input of row.querySelectorAll('input')){input.disabled=!d;if(d&&input!==document.activeElement)input.value=d.value}row.classList.toggle('mw-control-unavailable',!d);row.title=d?'':'Parameter unavailable in the current assembly.'}}
function gEngGetDraft(){try{const d=JSON.parse(localStorage.getItem(gEngineeringDraftKey)||'null');if(!d?.model||!Number.isFinite(d.time))return null;gCheck(d.model);gPhysicsCheck(d.model);return d}catch{return null}}
function gEngSaveDraft(){globalThis.clearTimeout?.(gEngineeringDraftTimer);gEngineeringDraftPending=false;const model=gCopy(gm);gCheck(model);gPhysicsCheck(model);localStorage.setItem(gEngineeringDraftKey,JSON.stringify({time:Date.now(),model}));}
function gEngScheduleDraft(){if(typeof globalThis.setTimeout!=='function'||typeof globalThis.localStorage==='undefined')return;gEngineeringDraftPending=true;globalThis.clearTimeout?.(gEngineeringDraftTimer);gEngineeringDraftTimer=globalThis.setTimeout(()=>{try{gEngSaveDraft()}catch{}},400)}
function gEngResetPlayback(){gStop();if(gr?.frames.length)gSeek(0);else if(ga){ga=null;gRender()}gTell('Ready','Returned to the initial simulation frame. Model definition unchanged.')}
function gEngRunInteraction(){if(gPlaying){gStop();return}if(typeof gRunInlineCommit==='function'&&!gRunInlineCommit())return;if(gr?.frames.length>1&&gEngineeringRunSnapshot===gModelSnapshot()){ge('gPlay').click();return}gStartRun(true)}
/* Report sampled envelopes, never interpolated extrema. Signed component
   direction is preserved for peak absolute couples; unknown values stay blank. */
function gJointLoadEnvelope(m,r,p){
 const frames=r?.frames||[],pf=p?.frames||[],active=gActiveJoints(m),out=[];
 for(const j of active){
  const row={id:j.id,name:j.name,A:j.A,B:j.B,type:j.type,frames:frames.length,solved:0,forceSamples:0,momentSamples:0,pressureSamples:0,shearSamples:0,peakForce:null,peakCouple:null,peakPressure:null,peakShear:null};
  for(let i=0;i<frames.length;i++){
   const f=frames[i],x=pf[i];if(!f?.ok||!x?.ok||x.mode==='kinematics'||p.mode==='kinematics')continue;
   const v=gAdvJointWrench(m,r,f,x,j.id),time=Number.isFinite(x.time)?x.time:gAdvFrameTimes(m,r,p)[i];
   row.solved++;
   for(const [field,key,counter] of [['peakForce','resultant','forceSamples'],['peakCouple','couple','momentSamples'],['peakPressure','bearingPressure','pressureSamples'],['peakShear','pinShearStress','shearSamples']]){
    if(!Number.isFinite(v[key]))continue;row[counter]++;
    if(row[field]===null||Math.abs(v[key])>Math.abs(row[field].value))row[field]={value:v[key],time,frame:i};
   }
  }
  out.push(row);
 }
 return out;
}
function gJointLoadReportCSV(rows){
 const esc=x=>{if(x==null)return '';if(typeof x==='number')return Number.isFinite(x)?String(x):'';let s=String(x);if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'},
  fields=['peakForce','peakCouple','peakPressure','peakShear'],
  head=['joint_id','joint_name','type','body_A','body_B','attempted_samples','valid_dynamic_samples','force_samples','moment_samples','pressure_samples','shear_samples','peak_force_N','force_time_s','force_frame','peak_abs_couple_signed_Nm','couple_time_s','couple_frame','peak_nominal_pressure_MPa','pressure_time_s','pressure_frame','peak_nominal_pin_shear_MPa','shear_time_s','shear_frame'];
 return [head,...rows.map(r=>[r.id,r.name,r.type,r.A,r.B,r.frames,r.solved,r.forceSamples,r.momentSamples,r.pressureSamples,r.shearSamples,...fields.flatMap(k=>[r[k]?.value,r[k]?.time,r[k]?r[k].frame+1:null])])].map(row=>row.map(esc).join(',')).join('\r\n');
}
function gOpenJointLoadReport(){
 gStop();
 let dlg=ge('mwJointLoadReport');
 if(!dlg){dlg=document.createElement('dialog');dlg.id='mwJointLoadReport';dlg.className='mw-eng-dialog mw-joint-report';dlg.innerHTML='<header><div><h2>Joint load report</h2><p>Sampled transmitted load envelope · force and couple on body B</p></div><button type="button" id="mwJointLoadClose" aria-label="Close">×</button></header><div class="mw-eng-content" id="mwJointLoadContent"></div><footer><span id="mwJointLoadStatus" role="status"></span><button id="mwJointLoadCSV">Export CSV</button><button id="mwJointLoadDone">Close</button></footer>';document.body.appendChild(dlg);ge('mwJointLoadClose').onclick=ge('mwJointLoadDone').onclick=()=>dlg.close();dlg.addEventListener('keydown',e=>e.stopPropagation());dlg.addEventListener('keyup',e=>e.stopPropagation())}
 const rows=gJointLoadEnvelope(gm,gr,gp),fmt=v=>v==null?'—':gFmt(v.value,4),peak=(v,id,c)=>v==null?'<span class="mw-joint-gap">—</span>':'<button title="'+gEsc('Go to frame '+(v.frame+1)+' · '+gFmt(v.time,4)+' s')+'" class="mw-joint-peak" data-joint="'+gEsc(id)+'" data-frame="'+v.frame+'" data-field="'+c+'">'+gEsc(fmt(v))+'</button>',coverage=r=>r.forceSamples+'/'+r.frames;
 ge('mwJointLoadContent').innerHTML='<p class="mw-eng-note">Run a loaded model using inverse, quasi-static or forward dynamics. Values are extrema at available solution samples, not continuous-time bounds. Click a value to inspect its frame. Unidentifiable constraint forces and unset pin dimensions remain blank.</p><div class="mw-joint-table-wrap"><table class="mw-joint-table"><thead><tr><th>Joint</th><th>Force (N)</th><th>Couple (N·m)</th><th>Pin pressure (MPa)</th><th>Pin shear (MPa)</th><th>Force samples</th></tr></thead><tbody>'+rows.slice().sort((a,b)=>(b.peakForce?.value??-1)-(a.peakForce?.value??-1)).map(r=>'<tr><td><b>'+gEsc(r.name)+'</b><small>'+gEsc(r.id+' · '+r.A+' → '+r.B+' · '+r.type)+'</small></td><td>'+peak(r.peakForce,r.id,'force')+'</td><td>'+peak(r.peakCouple,r.id,'couple')+'</td><td>'+peak(r.peakPressure,r.id,'pressure')+'</td><td>'+peak(r.peakShear,r.id,'shear')+'</td><td>'+gEsc(coverage(r))+'</td></tr>').join('')+'</tbody></table></div><p class="mw-eng-note">Pin pressure = F/(dL); direct pin shear = 4F/(nπd²). Edit revolute joint bearing dimensions to enable these nominal average estimates. Neither is a Hertz contact, fatigue, or structural FEA result; couple is not included in direct shear.</p>';
 ge('mwJointLoadStatus').textContent=rows.some(r=>r.forceSamples)?'Click a peak to seek the frame.':'No valid dynamic reaction data — configure loads and Run.';
 ge('mwJointLoadCSV').disabled=!rows.length;ge('mwJointLoadCSV').onclick=()=>gDownload('joint-load-envelope.csv',gJointLoadReportCSV(rows),'text/csv;charset=utf-8');
 ge('mwJointLoadContent').querySelectorAll('[data-frame]').forEach(b=>b.onclick=()=>{dlg.close();gSelect('joint:'+b.dataset.joint);gSeek(Number(b.dataset.frame));gTell('Ready','Inspecting peak joint '+b.dataset.field+' at frame '+(Number(b.dataset.frame)+1)+'.')});
 if(!dlg.open)dlg.showModal();
}
function gEngBind(){
 const jointReport=ge('gJointLoadReport');if(jointReport)jointReport.onclick=gOpenJointLoadReport;
 const engineering=ge('gEngineeringTools');if(engineering)engineering.onclick=()=>gEngOpen(gSelected.startsWith('joint:')?'motion':gSelected.startsWith('body:')?'initial':'motion');const draft=ge('gWorkspaceSave');if(draft)draft.onclick=()=>gEngOpen('workspace');
 ge('gReset').onclick=gEngResetPlayback;ge('gReset').title='Return to initial simulation frame; does not revert model edits';ge('gRun').onclick=gEngRunInteraction;
 for(const [id,delta] of [['mwStepBack',-1],['mwStepForward',1]]){const b=ge(id);if(b)b.onclick=()=>{if(!gr?.frames.length)return;gStop();gSeek(gi+delta)}}
 const oldPlayback=gPlaybackIcon;gPlaybackIcon=function(playing){oldPlayback(playing);const btn=ge('gRun');if(btn){btn.innerHTML=playing?'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4v12m6-12v12" stroke-width="3"/></svg>Pause':'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4l10 6-10 6z" fill="currentColor"/></svg>Run';btn.setAttribute('aria-label',playing?'Pause simulation':'Run simulation');btn.title=playing?'Pause playback':'Calculate or replay motion'}};
 const oldRender=gRender;gRender=function(){oldRender();gEngRefreshControls()};const oldFrame=gFrameUI;gFrameUI=function(){oldFrame();if(ge('mwStepBack'))ge('mwStepBack').disabled=!gr?.frames.length||gi===0;if(ge('mwStepForward'))ge('mwStepForward').disabled=!gr?.frames.length||gi===gr.frames.length-1};
 const oldRecord=gRecord;gRecord=function(){const before=gLastModel;oldRecord();if(gLastModel!==before)gEngScheduleDraft()};const oldUndo=gUndoRedo;gUndoRedo=function(redo){oldUndo(redo);gEngScheduleDraft()};const oldLoad=gLoad;gLoad=function(...args){if(gEngineeringDraftPending)try{gEngSaveDraft()}catch{};const r=oldLoad(...args);gEngineeringRunSnapshot='';if(gEngineeringControls){ge('mwControlList').replaceChildren();gEngineeringControls.hidden=true}return r};
 globalThis.addEventListener?.('pagehide',()=>{if(gEngineeringDraftPending)try{gEngSaveDraft()}catch{}});
 const cmd=ge('gCommandSearch');if(cmd)cmd.onclick=gEngCommandSearch;document.addEventListener('keydown',e=>{if(e.ctrlKey&&e.key.toLowerCase()==='k'){e.preventDefault();e.stopImmediatePropagation();if(!gRunJob&&!document.querySelector?.('dialog[open]:not([data-mw-dock-dialog])'))gEngCommandSearch()}if(!e.defaultPrevented&&!e.target?.closest?.('input,textarea,select,[contenteditable],dialog,.g-popup-window,#gManagerDivider,#gResultsMenu')&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&!gRunJob&&gTool==='select'&&gr?.frames.length&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();gStop();gSeek(gi+(e.key==='ArrowLeft'?-1:1))}},true);
 const draftInfo=gEngGetDraft();if(draftInfo&&draft)draft.title='Recover local draft: '+draftInfo.model.name;
}
function gFindCommandMatches(items,query){
 const normalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d');
 const q=normalize(query).trim(),words=q.split(/\s+/).filter(Boolean);
 return items.map((item,index)=>{
  const [label,action,group,aliases]=item,name=normalize(label),all=normalize([label,group,aliases].join(' '));
  if(!words.every(word=>all.includes(word)))return null;
  const score=q?(name===q?100:name.startsWith(q)?80:name.includes(q)?60:words.filter(w=>name.includes(w)).length*10):0;
  return {item,index,score};
 }).filter(Boolean).sort((a,b)=>b.score-a.score||a.index-b.index).map(r=>r.item);
}
function gEngCommandSearch(){
 let dlg=ge('mwCommandSearch');if(!dlg){dlg=document.createElement('dialog');dlg.id='mwCommandSearch';dlg.className='mw-eng-dialog mw-command-dialog';dlg.innerHTML='<header><h2>Find command</h2><button aria-label="Close">×</button></header><div class="mw-eng-content"><input id="mwCommandQuery" type="search" placeholder="Search tools, actions and commands…" aria-label="Find command" autocomplete="off"><div class="mw-command-status" id="mwCommandStatus" aria-live="polite"></div><div id="mwCommandList"></div><p class="mw-command-shortcuts">↑ ↓ Navigate · Enter Run command · Esc Close</p></div>';document.body.appendChild(dlg);dlg.querySelector('header button').onclick=()=>dlg.close();dlg.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();dlg.close()}});dlg.addEventListener('keyup',e=>e.stopPropagation())}
 const groups=[
  ['File & exchange',[
   ['New assembly','gNew','blank reset model'],['Open assembly','gOpen','import file'],['Save JSON','gSave','export model'],['Examples','gExamples','gallery mechanisms library assets'],['JSON import and AI prompt','gJsonTool','paste'],['CAD DXF exchange','gCadExchange','import export drawing'],['Workspace recovery',()=>gEngOpen('workspace'),'restore'],['Revert model',()=>gEngOpen('workspace'),'restore undo']]],
  ['Geometry & constraints',[
   ['Select','gSelectTool','pick'],['Link','gBody','draw sketch line'],['Smart Dimension & construction constraints','gSmartDimension','parallel perpendicular horizontal vertical angle equal length ratio song song vuong goc kich thuoc align'],['Show link and rail dimensions','gDimsToggle','dims annotations'],['Block','gBlock'],['Rectangle profile','gRectBody'],['Circle profile','gCircleBody'],['Draw profile','gProfile'],['Edit body appearance / link asset',()=>gBodyAssetOpen(gSelected)],['Ground marker','gGround'],['Body marker','gMarker'],['Drag mechanism','gDragTool'],['Layout move','gMoveTool'],['Revolute joint','gRev','pin hinge'],['Prismatic joint','gPris','slider travel rail limits'],['Coordinate slider mate','gSliderMate','exact rail endpoints XY coordinate prismatic joint mate toa do ray truot'],['Fixed joint','gFixed']]],
  ['Simulation & loads',[
   ['Assemble','gSolve','solve closure'],['Run / pause','gRun','simulate'],['Simulation settings','gRunSettings','stop time duration samples solver'],['Reset playback','gReset'],['Check model','gModelCheck','dof residual validity singularity'],['Design study','gStudy','parameter sweep'],['Joint motion','gMotionSetup','driver input sequence stages schedule coordination reverse dwell clockwise rotate slider time angle chuoi chuyen dong doi chieu'],['Force setup','gLoadSetup'],['Point force','gAddForce'],['Torque','gAddTorque'],['Joint effort','gAddJointLoad'],['PD joint servo',()=>gEngOpen('servo')],['Joint spring',()=>gEngOpen('spring')],['Compliant travel limits',()=>gEngOpen('stop'),'end stop contact spring'],['Gear pair','gGearSetup'],['Belt drive','gBeltTool'],['Cam & follower','gCamTool'],['Elastic cable','gCableTool'],['Compliant contact','gContactTool'],['Spring-damper / cable',()=>gEngOpen('connector')],['Initial velocity',()=>gEngOpen('initial')],['Time-dependent loads',()=>gEngOpen('profile')],['Parameter slider',()=>gEngOpen('control')]]],
  ['Results & inspection',[
   ['Plots workspace',()=>gTileCanvasPlots(),'plot chart instrument dashboard tile grid focus graph'],['New plot',()=>ge('gResultsMenu')?.querySelector('[data-result=newplot]')?.click(),'create chart graph meter'],['Current plot setup',()=>gResult('plot'),'channels series axis graph'],['Solution table',()=>gResult('table'),'results data export csv'],['Solver diagnostics',()=>gResult('diagnostics'),'jacobian residual rank singularity'],['Compare simulation curves',()=>gOpenComparison(),'run comparison freeze'],['Force analysis','gForceAnalysis'],['Clearance and interference','gClearanceTool'],['Joint load report','gJointLoadReport'],['Trace point','gTracePick','trajectory'],['Measure','gMeasureTool','distance angle'],['Fit canvas','gFit','zoom extents'],['Vector overlay',()=>gEngOpen('vectors')],['Messages and diagnostic history',()=>ge('gMessages')?.click(),'solver log warning error']]]
 ];
 const items=groups.flatMap(([group,rows])=>rows.map(([label,action,aliases=''])=>[label,action,group,aliases])).filter(([,action])=>typeof action==='function'||ge(action)&&!ge(action).disabled);
 const inp=ge('mwCommandQuery'),list=ge('mwCommandList'),status=ge('mwCommandStatus');
 const focusItem=(button,delta)=>{const buttons=[...list.querySelectorAll('button')],i=buttons.indexOf(button),next=buttons[i+delta];(next||inp)?.focus()};
 const render=()=>{const q=inp.value.trim(),matches=gFindCommandMatches(items,q);list.replaceChildren();status.textContent=matches.length?matches.length+' command'+(matches.length===1?'':'s')+' available':'No commands match. Try a simpler keyword.';let last='';
  for(const [label,action,group] of matches){if(!q&&last!==group){const heading=document.createElement('div');heading.className='mw-command-group';heading.textContent=group;list.appendChild(heading);last=group}
   const b=document.createElement('button'),name=document.createElement('span'),meta=document.createElement('small');b.type='button';name.textContent=label;meta.textContent=group;b.append(name,meta);b.title=label;b.onkeydown=e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();focusItem(b,e.key==='ArrowDown'?1:-1)}};b.onclick=()=>{dlg.close();if(typeof action==='function')action();else ge(action)?.click()};list.appendChild(b)
  }
 };
 inp.value='';inp.oninput=render;inp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();list.querySelector('button')?.click()}else if(e.key==='ArrowDown'){e.preventDefault();list.querySelector('button')?.focus()}};render();if(!dlg.open)dlg.showModal();inp.focus();
}
/* Elastic symbols and measured vectors share the actual solver pose. Arrow
   lengths are display-normalized; magnitudes retain physical units. */
function gConnectorBounds(m,l,q){
 const points=[];for(const c of m.physics?.connectors||[]){if(gIsSuppressed(m,'connector:'+c.id))continue;for(const [id,x,y] of [[c.A,c.ax,c.ay],[c.B,c.bx,c.by]]){const p=gWorld(gPose(l,q,id),x,y).map(z=>z*GL);if(p.every(Number.isFinite))points.push(p)}}return points;
}
function gConnectorOverlay(m,l,q,project,css,record=false,frame=null,labels=true){
 const k=1/Math.max(.001,css),hit=record?gHitIndex:null;let svg='';
 for(const c of m.physics?.connectors||[]){
  if(gIsSuppressed(m,'connector:'+c.id))continue;
  const wa=gWorld(gPose(l,q,c.A),c.ax,c.ay),wb=gWorld(gPose(l,q,c.B),c.bx,c.by),a=project(wa),b=project(wb),len=gDistance(a,b),cable=c.type==='cable',ref='connector:'+c.id;
  if(!Number.isFinite(len))continue;
  const span=gDistance(wa,wb)*GL,stats=frame?.ok?frame.connector?.[c.id]:null,slack=cable&&(span<=c.rest||stats?.loaded===0);
  const kind=cable?(slack?'cable-slack':'cable-taut'):c.stiffness>0?(c.damping>0?'spring-damper':'spring'):c.damping>0?'damper':'inactive';
  const ink=cable?gCableInk:kind==='damper'?gDamperInk:gPassiveInk;
  const initialA=gWorld(gPose(l,l.q0,c.A),c.ax,c.ay),initialB=gWorld(gPose(l,l.q0,c.B),c.bx,c.by),reference=Math.max(35*k,gDistance(project(initialA),project(initialB)));
  let shape=cable?gMechanicalLine(ref,[a,b],k,ink,hit,3,slack?6*k+' '+4*k:''):gAxialSymbol(ref,kind,a,b,k,hit,reference);
  shape+=gMechanicalCircle(ref,a,3*k,k,ink,hit,'#fff',1.3)+gMechanicalCircle(ref,b,3*k,k,ink,hit,'#fff',1.3);
  const title=(cable?(slack?'Cable · slack':'Cable · taut'):kind==='spring'?'Spring':kind==='damper'?'Damper':kind==='inactive'?'Inactive connector':'Spring + damper')+' '+c.id+(cable&&stats?' · '+gMechanicalFormat(stats.tension,2)+' N':'')+(!cable&&kind!=='inactive'?' · ΔL='+gMechanicalFormat(span-c.rest,1)+' mm':'');
  if(labels)shape+=gMechanicalCaption(ref,a,b,title,k,ink,hit,kind==='spring-damper'?37:kind==='cable-slack'||kind==='cable-taut'?9:20);
  svg+=gGlyphGroup(ref,kind,shape);
 }
 return svg;
}
function gEngPhysicsOverlay(l,q,project,css){
 const k=1/Math.max(.001,css),labels=typeof gShowLabels==='undefined'||gShowLabels;let svg='';
 const current=typeof gCurrent==='function'?gCurrent():null,solved=current?.ok&&current.q===q&&!gDraggingPose?gp?.frames?.[gi]:null;
 svg+=gConnectorOverlay(gm,l,q,project,css,true,solved,labels);
 for(const kind of ['spring','stop'])for(const s of gm.physics[kind==='spring'?'springs':'stops']||[]){
  if(gIsSuppressed(gm,kind+':'+s.joint))continue;const j=gm.joints.find(j=>j.id===s.joint);
  if(j)svg+=gPassiveJointGlyph(kind,j,l,q,project,k,gHitIndex,labels,s);
 }
 if(typeof gTransmissionOverlay==='function')svg+=gTransmissionOverlay(gm,l,q,project,css,true,labels);
 if(typeof gContactOverlay==='function')svg+=gContactOverlay(l,q,project,css);
 const f=solved;if(gEngineeringVectors==='none'||!f?.ok)return '<g pointer-events="none">'+svg+'</g>';
 const vectors=[],scoped=ref=>gEngineeringVectorScope==='all'||gSelected===ref;
 if(gEngineeringVectors==='reaction'||gEngineeringVectors==='jointwrench')for(const j of gActiveJoints(gm)){
  const r=f.joint?.[j.id],total=gEngineeringVectors==='jointwrench',v=total?[r?.totalFx,r?.totalFy]:[r?.fx,r?.fy],ref='joint:'+j.id;
  if(!scoped(ref)||!v.every(Number.isFinite))continue;
  vectors.push([project(gWorld(gPose(l,q,j.B),j.bx,j.by)),v,ref,(total?'Ftot':'R')+' · '+j.id,'N']);
 }else for(const b of gActiveBodies(gm)){
  const ref='body:'+b.id;if(b.id==='G'||!scoped(ref))continue;const r=f.body?.[b.id];if(!r)continue;
  const V=gEngineeringVectors==='velocity'?[r.comVx,r.comVy,'m/s','v']:gEngineeringVectors==='acceleration'?[r.comAx,r.comAy,'m/s²','a']:[r.forceX,r.forceY,'N','Fknown'];
  if(!V.slice(0,2).every(Number.isFinite))continue;vectors.push([project(gWorld(gPose(l,q,b.id),b.comX,b.comY)),V.slice(0,2),ref,V[3]+' · '+b.id,V[2]]);
 }
 const max=Math.max(0,...vectors.map(v=>Math.hypot(...v[1])));
 if(max>0)for(const [a,v,ref,id,unit] of vectors){
  const n=Math.hypot(...v),len=65*n/max;if(!n||!Number.isFinite(len))continue;
  const sh=gGlyphArrow(ref,a,[v[0]/n,-v[1]/n],len,k,gResultInk,gHitIndex,{dash:2*k+' '+2*k,width:1.8,priority:3});
  svg+=gGlyphGroup(ref,'result',sh.html+(labels?gGlyphCaption(ref,sh.tip,id+'  '+gFmt(n,3)+' '+unit,k,gResultInk,gHitIndex,{priority:13}):''));
 }
 return '<g pointer-events="none">'+svg+'</g>';
}
