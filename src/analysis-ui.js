"use strict";
/* V8 workbench integration. Model-level load/measurement data are independent
   from geometry constraints. All edits participate in the existing history. */
let gp=null,gResetSnapshot='',gShowLoads=true,gPlayElapsed=0;
// Optional UI metadata preserves load type and zero-force direction in saved models.
// Legacy models without it are inferred from their signed wrench; vectors remain authoritative.
const gTorqueLoadHints=new WeakSet(),gZeroForceDirections=new WeakMap();
let gShownPhysicsModel=null,gShownPhysicsLoad=null;
const gDirActive=(actual,target)=>Math.abs(((actual-target+180)%360+360)%360-180)<1e-6;
function gLoadType(l){return !l.fx&&!l.fy&&(l.kind==='torque'||l.kind!=='force'&&(l.torque!==0||gTorqueLoadHints.has(l)))?'torque':'force'}
function gForcePolar(l){const magnitude=Math.hypot(l.fx,l.fy);return {magnitude,angle:magnitude?Math.atan2(l.fy,l.fx)/GDEG:gZeroForceDirections.get(l)??(Number.isFinite(l.directionHint)?l.directionHint:-90)}}
function gSetForcePolar(l,magnitude,angle){
 if(!Number.isFinite(magnitude)||magnitude<0||magnitude>1e7||!Number.isFinite(angle)||Math.abs(angle)>1e7)return false;
 const a=(angle%360)*GDEG,clean=x=>Math.abs(x)<1e-15?0:x;
 l.fx=magnitude*clean(Math.cos(a));l.fy=magnitude*clean(Math.sin(a));gZeroForceDirections.set(l,angle%360);l.directionHint=angle%360;return true;
}
function gFocusLoad(ref){gOpenSettings(ref);return ref}
function gLoadFocusRef(){
 const k=String(gSelected||'');
 if(k.startsWith('load:')&&gm.physics.loads.some(l=>'load:'+l.id===k))return k;
 if(k.startsWith('effort:')&&gm.physics.efforts.some(l=>'effort:'+l.joint===k))return k;
 if(k.startsWith('resistance:')&&gm.physics.resistances.some(l=>'resistance:'+l.joint===k))return k;
 return '';
}
function gPhysicsLabel(mode){return ({kinematics:'Kinematics',inverse:'Inverse dynamics',forward:'Forward dynamics',quasistatic:'Quasi-static'})[mode]||'Auto'}
function gPhysicsSummaryText(m){
 const mode=gResolvedPhysicsMode(m),desc={kinematics:'Prescribed motion; no load equilibrium calculation.',inverse:'Motion prescribed; solver calculates actuator effort and reaction loads.',forward:gDriveList(m).length?'Mixed motion: independent prescribed joints follow their commands; loads and inertia determine the free coordinates.':'Motion determined by forces, inertia and projected initial velocities.',quasistatic:'Equilibrium at each prescribed pose; inertia omitted.'};
 return (m.physics.mode==='auto'?'Auto → ':'')+gPhysicsLabel(mode)+' · '+desc[mode];
}
function gResetModel(){
 if(!gResetSnapshot)return;gStop();if(gDrag)gCancelPointer();
 const baseline=gNormalize(JSON.parse(gResetSnapshot)),changed=gModelSnapshot()!==JSON.stringify(baseline);
 gm=baseline;gr=null;ga=null;gp=null;gi=0;gSelected='model';gBounds=null;gZoom=1;gPan=[0,0];gLastPickClick=null;
 gEditorMode('select',false);if(changed)gRecord();gDirty=false;
 gSetResults(false);if(typeof gPlotResetSeries==='function')gPlotResetSeries();gTell('Ready',changed?'Model reset to last loaded/saved definition. Ctrl+Z restores edits.':'Simulation and view reset.');gRender();
}
function gSetProbePoint(id,local){
 if(typeof gTracePickPending!=='undefined'&&gTracePickPending){gTraceAdd(id,local);return}
 if(!gActiveBodies(gm).some(b=>b.id===id)||!Array.isArray(local)||local.length!==2||!local.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e7))return;
 gm.probe=id;gm.probeLocal=local.slice();gm.probeMarker='';gDirty=true;gRecord();
 gDriverUI();gUpdateProbeReadout();gChart();if((typeof gResultIsOpen==='function'?gResultIsOpen('table'):gPlot==='table'))gTable();gDraw();
 gTell('Ready','Point probe on '+gm.bodies.find(b=>b.id===id).name+' · local ('+gFmt(local[0],2)+', '+gFmt(local[1],2)+') mm. '+(gr?.frames.length?'Results updated.':'Run motion to generate a trajectory.'));
}
function gUpdateProbeReadout(){
 const el=ge('gProbeLocalReadout');if(!el)return;
 const b=gm.bodies.find(b=>b.id===gm.probe),p=Array.isArray(gm.probeLocal)?gm.probeLocal:b?.markers?.find(v=>v.id===gm.probeMarker);
 const local=Array.isArray(p)?p:p?[p.x,p.y]:[0,0];
 el.textContent=b?(gm.probeLocal?'Picked point':'Local point')+' · '+gFmt(local[0],2)+', '+gFmt(local[1],2)+' mm':'No body selected';
}
function gRefreshPhysics(){
 gp=null;if(!gr?.frames.length)return;
 if(gr.kind==='forward'){gp=gr.physics;return}
 try{gp=gPhysicsSweep(gm,gr)}catch(e){gp={frames:[],complete:false,message:'Physics analysis: '+e.message}}
}
function gPhysicsChanged(msg){
 gStop();gNormalize(gm);gDirty=true;
 if(gr?.kind==='forward'||gResolvedPhysicsMode(gm)==='forward'){gInvalidate(msg+' · Run analysis to integrate the updated model.');return}
 gRecord();gRefreshPhysics();gTree();gDriverUI();gPhysicsUI();gFrameUI();if((typeof gResultIsOpen==='function'?gResultIsOpen('table'):gPlot==='table'))gTable();gTell('Edited',msg+(gr?.frames.length?' · '+(gp?.message||'Results updated.'):' · Run analysis to update results.'));
}
function gCreateBodyLoad(id,local,kind='force'){
 const b=gActiveBodies(gm).find(x=>x.id===id&&id!=='G');if(!b||gm.physics.loads.length>=100){gTell('Failed','Choose a moving body (maximum 100 loads).');return}
 let n=1;while(gm.physics.loads.some(v=>v.id==='L'+n))n++;
 const l={id:'L'+n,kind,body:id,x:local[0],y:local[1],fx:0,fy:kind==='force'?-100:0,torque:kind==='torque'?1:0,frame:'global'};
 if(kind==='torque')gTorqueLoadHints.add(l);
 gm.physics.loads.push(l);if(gm.physics.mode==='kinematics')gm.physics.mode='auto';
 const ref=gFocusLoad('load:'+l.id);
 gPhysicsChanged('Added '+(kind==='torque'?'torque':'force')+' at '+b.name+' · edit the value.');return ref;
}
function gCreateJointLoad(id){
 const j=gActiveJoints(gm).find(x=>x.id===id&&x.type!=='F');if(!j){gTell('Failed','Select a revolute or prismatic joint.');return}
 if(!gm.physics.efforts.some(v=>v.joint===id))gm.physics.efforts.push({joint:id,effort:j.type==='R'?1:100});
 if(gm.physics.mode==='kinematics')gm.physics.mode='auto';
 const ref=gFocusLoad('effort:'+id);gPhysicsChanged('Joint effort at '+j.name+' · edit the signed value.');return ref;
}
function gPhysicsBodyInspector(b){
 if(!b||b.id==='G')return '';
 return '<details class="g-mass-properties"><summary class="g-section-title">Mass properties (SI)</summary><div class="g-fields">'+
 gInputField('Mass (kg)','mass',b.mass)+gInputField('Inertia at COM (kg·m²)','inertia',b.inertia)+gInputField('COM local X (mm)','comX',b.comX)+gInputField('COM local Y (mm)','comY',b.comY)+'</div><p>Illustrative defaults, not CAD mass properties. Set actual mass, center of mass and centroidal Izz before reporting loads.</p></details>';
}
const gLoadInput=(caption,key,value,id)=>'<label><span>'+caption+'</span><input type="number" step="any" data-load-id="'+gEsc(id)+'" data-load-key="'+key+'" value="'+gEsc(value)+'" aria-label="'+caption+'"></label>';
function gCreateResistance(id){
 const j=gActiveJoints(gm).find(j=>j.id===id&&j.type!=='F');if(!j){gTell('Failed','Select a revolute or prismatic joint.');return}
 const p=gm.physics;p.resistances??=[];
 if(p.resistances.some(r=>r.joint===id)){gTell('Ready','Resistance already defined on '+j.name+'.');return gFocusLoad('resistance:'+id)}
 p.resistances.push({joint:id,coulomb:j.type==='R'?.1:10,viscous:0,suppressed:false});
 if(p.mode==='kinematics')p.mode='auto';
 const ref=gFocusLoad('resistance:'+id);
 gPhysicsChanged('Added resistance at '+j.name+' · edit the coefficients.');return ref;
}
// Keep input and button nodes stable for ordinary property changes. Replacing the
// form during a blur/change can steal the subsequent click or Tab navigation.
function gRefreshLoadFields(box,o){
 const fmt=x=>String(+Number(x).toPrecision(10)),v=gForcePolar(o);
 for(const el of box.querySelectorAll('[data-load-key]'))el.value=o[el.dataset.loadKey];
 for(const el of box.querySelectorAll('[data-load-polar]'))el.value=fmt(v[el.dataset.loadPolar]);
 for(const el of box.querySelectorAll('[data-load-direction]')){
  el.setAttribute('aria-pressed',String(gDirActive(v.angle,Number(el.dataset.loadDirection))));
  el.title=el.getAttribute('aria-label')+' in '+(o.frame==='local'?'body':'world')+' axes';
 }
 for(const el of box.querySelectorAll('[data-load-frame-note]'))el.textContent='Angle from +X, counterclockwise · '+(o.frame==='local'?'Body XY':'World XY');
 for(const el of box.querySelectorAll('[data-load-point]'))el.textContent='Local point: X '+gFmt(o.x,2)+' · Y '+gFmt(o.y,2)+' mm';
 for(const el of box.querySelectorAll('[data-joint-effort]'))el.value=o.effort;
 for(const el of box.querySelectorAll('[data-resistance-key]'))el.value=o[el.dataset.resistanceKey];
}
function gPhysicsUI(){
 const p=gm.physics;if(!p)return;
 const mode=gResolvedPhysicsMode(gm),focus=gLoadFocusRef(),fmt=x=>String(+Number(x).toPrecision(10));
 for(const [id,v] of [['gPhysicsMode',p.mode],['gDuration',p.duration],['gGravityX',p.gravity[0]],['gGravityY',p.gravity[1]],['gMotionLaw',p.law]]){const el=ge(id);if(el)el.value=v}
 const gravity=ge('gGravityPreset');if(gravity)gravity.value=p.gravity[0]===0&&p.gravity[1]===0?'off':p.gravity[0]===0&&p.gravity[1]===-9.80665?'earth':'custom';
 const badge=ge('gAnalysisModeBadge');if(badge){badge.textContent=(p.mode==='auto'?'AUTO · ':'')+gPhysicsLabel(mode);badge.title=gPhysicsSummaryText(gm);badge.dataset.mode=mode;}
 const sync=ge('gLoadVisibility');if(sync)sync.setAttribute('aria-pressed',String(gShowLoads));
 const summary=ge('gPhysicsSummary');if(summary){summary.textContent=gPhysicsSummaryText(gm);summary.title=gp?.message||''}
 const motion=ge('gMotionLaw');if(motion)motion.disabled=mode==='forward'&&!gDriveList(gm).length;
 const run=ge('gRun');if(run){run.disabled=mode==='forward'?false:!gDriveList(gm).length;run.title=mode==='forward'?'Integrate passive coordinates and enforce any independent motion drivers':'Solve prescribed motion and calculate requested analysis';}
 ge('gPhysicsCommon')?.classList.toggle('hidden',!!focus);
 const heading=ge('gPhysicsTitle');if(heading)heading.textContent=focus?'Selected load':'Analysis setup';
 const box=ge('gLoadList');if(!box)return;
 // Preserve the open Advanced section when an edit regenerates its form.
 const advanced=box.querySelector('[data-load-advanced]');
 const advancedRef=advanced?.open?advanced.dataset.loadAdvanced:'';
 const resistanceCreateOpen=box.querySelector('#gResistanceCreate')?.open;
 const activeJoints=gActiveJoints(gm).filter(j=>j.type!=='F'),res=p.resistances||[];
 const opts=activeJoints.filter(j=>!res.some(r=>r.joint===j.id));
 const oldChoice=ge('gResistanceJoint')?.value;
 const flag=(l,ref)=>l.suppressed?'Suppressed':gIsSuppressed(gm,ref)?'Inactive':'Active';
 const controls=(type,id,l)=>'<div class="g-load-actions"><button type="button" data-suppress-'+type+'="'+gEsc(id)+'" aria-pressed="'+String(!l.suppressed)+'" title="'+gEsc(l.suppressed?'Restore '+type:'Suppress '+type)+'">'+(l.suppressed?'Restore':'Suppress')+'</button><button type="button" data-delete-'+type+'="'+gEsc(id)+'" aria-label="Delete '+type+'" title="Delete '+type+'">×</button></div>';
 const jointName=id=>gm.joints.find(j=>j.id===id)?.name||id;
 const partName=id=>gm.bodies.find(b=>b.id===id)?.name||id;
 const cls=(l,ref)=>flag(l,ref)==='Active'?'':' g-suppressed';
 const focusObject=focus?(focus.startsWith('load:')?p.loads.find(l=>'load:'+l.id===focus):focus.startsWith('effort:')?p.efforts.find(l=>'effort:'+l.joint===focus):res.find(l=>'resistance:'+l.joint===focus)):null;
 const formKey=focusObject?JSON.stringify([focus,flag(focusObject,focus),focus.startsWith('load:')?gLoadType(focusObject):gm.joints.find(j=>j.id===focusObject.joint)?.type,focusObject.body?partName(focusObject.body):jointName(focusObject.joint)]):'';
 if(focusObject&&gShownPhysicsModel===gm&&gShownPhysicsLoad===focusObject&&box.dataset.formKey===formKey&&box.querySelector('.g-load-focused')){
  gRefreshLoadFields(box,focusObject);return;
 }
 box.dataset.formKey=formKey;gShownPhysicsModel=gm;gShownPhysicsLoad=focusObject;
 const label=(type,name)=>'<span class="g-load-choice-name">'+gEsc(type)+'</span><span class="g-load-choice-target">'+gEsc(name)+'</span>';
 const row=(ref,type,name,value,l)=>'<button type="button" class="g-load-choice'+cls(l,ref)+'" data-focus-load="'+gEsc(ref)+'"><span>'+label(type,name)+'</span><small>'+gEsc(flag(l,ref)==='Active'?value:flag(l,ref))+' →</small></button>';
 const section=(ref,type,name,edit,l)=>'<section class="g-load-item g-load-focused'+cls(l,ref)+'"><div class="g-load-row"><strong>'+label(type,name)+'</strong><small>'+flag(l,ref)+'</small></div>'+edit+'</section>';
 const selector='<details class="g-config-advanced g-load-create" id="gResistanceCreate"'+(resistanceCreateOpen?' open':'')+'><summary>Add resistance by joint</summary><div><select id="gResistanceJoint" aria-label="Joint for resistance" '+(!opts.length?'disabled':'')+'>'+opts.map(j=>'<option value="'+gEsc(j.id)+'">'+gEsc(j.name)+' ('+j.type+')</option>').join('')+'</select><button type="button" id="gAddResistance" '+(!opts.length?'disabled':'')+'>Add</button></div></details>';
 const details=(ref,content)=>'<details class="g-config-advanced g-load-advanced" data-load-advanced="'+gEsc(ref)+'"'+(advancedRef===ref?' open':'')+'><summary>Advanced</summary><div class="g-load-form">'+content+'</div></details>';
 const polar=(caption,key,v,l,extra='')=>'<label><span>'+caption+'</span><input type="number" step="any" '+extra+' data-load-polar="'+key+'" data-load-id="'+gEsc(l.id)+'" value="'+fmt(v)+'" aria-label="'+caption+'"></label>';
 const bodyLoad=l=>{
  const ref='load:'+l.id,torque=gLoadType(l)==='torque',type=torque?'Torque':'Force',name=l.id+' · '+partName(l.body),v=gForcePolar(l);
  if(focus&&focus!==ref)return '';
  if(!focus)return row(ref,type,name,torque?gFmt(l.torque,2)+' N·m':gFmt(v.magnitude,2)+' N',l);
  const point='<label class="g-load-frame"><span>Direction relative to</span><select data-load-id="'+gEsc(l.id)+'" data-load-key="frame"><option value="global"'+(l.frame==='global'?' selected':'')+'>World XY</option><option value="local"'+(l.frame==='local'?' selected':'')+'>Body XY</option></select></label>';
  const extra=gLoadInput('Local X (mm)','x',l.x,l.id)+gLoadInput('Local Y (mm)','y',l.y,l.id)+gLoadInput('Fx (N)','fx',l.fx,l.id)+gLoadInput('Fy (N)','fy',l.fy,l.id)+(torque?'':gLoadInput('Extra moment (N·m)','torque',l.torque,l.id))+point;
  const basic=torque?'<div class="g-load-form g-load-single">'+gLoadInput('Torque (N·m)','torque',l.torque,l.id)+'</div><p class="g-load-note">Positive torque rotates counterclockwise.</p>':
   '<div class="g-load-form">'+polar('Magnitude (N)','magnitude',v.magnitude,l,'min="0"')+polar('Direction (°)','angle',v.angle,l)+'</div><div class="g-force-directions" role="group" aria-label="Quick force direction">'+[['180','←','Left'],['90','↑','Up'],['-90','↓','Down'],['0','→','Right']].map(([a,s,n])=>'<button type="button" title="'+n+' in '+(l.frame==='local'?'body':'world')+' axes" aria-label="'+n+'" data-load-direction="'+a+'" aria-pressed="'+String(gDirActive(v.angle,Number(a)))+'" data-load-id="'+gEsc(l.id)+'">'+s+'</button>').join('')+'</div><p class="g-load-note" data-load-frame-note>Angle from +X, counterclockwise · '+(l.frame==='local'?'Body XY':'World XY')+'</p>';
  return section(ref,type,name,basic+'<p class="g-load-note g-load-point" data-load-point>Local point: X '+gFmt(l.x,2)+' · Y '+gFmt(l.y,2)+' mm</p>'+details(ref,extra)+controls('load',l.id,l),l);
 };
 const efforts=l=>{
  const ref='effort:'+l.joint,j=gm.joints.find(x=>x.id===l.joint),R=j?.type==='R',type=l.controller?'PD servo':R?'Joint torque':'Joint force',name=jointName(l.joint);
  if(focus&&focus!==ref)return '';if(!focus)return row(ref,type,name,l.controller?'limit '+gFmt(l.controller.maxEffort,2)+' '+(R?'N·m':'N'):gFmt(l.effort,2)+' '+(R?'N·m':'N'),l);
  return section(ref,type,name,'<div class="g-load-form g-load-single"><label><span>'+(l.controller?'Feedforward':'Effort')+' ('+(R?'N·m':'N')+')</span><input type="number" step="any" value="'+l.effort+'" data-joint-effort="'+gEsc(l.joint)+'"></label></div><p class="g-load-note">Positive acts on body B relative to A.</p>'+(l.controller?'<button type="button" class="g-action" data-edit-servo="'+gEsc(l.joint)+'">Edit feedback gains and target</button>':'')+controls('effort',l.joint,l),l);
 };
 const resistance=l=>{
  const ref='resistance:'+l.joint,j=gm.joints.find(x=>x.id===l.joint),R=j?.type==='R',name=jointName(l.joint),type='Resistance';
  if(focus&&focus!==ref)return '';if(!focus)return row(ref,type,name,'Edit',l);
  return section(ref,type,name,'<div class="g-load-form"><label><span>Coulomb ('+(R?'N·m':'N')+')</span><input type="number" min="0" step="any" data-resistance-id="'+gEsc(l.joint)+'" data-resistance-key="coulomb" value="'+l.coulomb+'"></label><label><span>Viscous ('+(R?'N·m·s/rad':'N·s/m')+')</span><input type="number" min="0" step="any" data-resistance-id="'+gEsc(l.joint)+'" data-resistance-key="viscous" value="'+l.viscous+'"></label></div><p class="g-load-note">Opposes relative motion; no contact/static friction.</p>'+controls('resistance',l.joint,l),l);
 };
 box.innerHTML=(focus?'<button type="button" class="g-action g-all-loads" data-all-loads>← Analysis &amp; all loads</button>':'')+
 (p.loads.length||p.efforts.length||res.length?'':'<p class="g-load-empty">Use Force, Torque or Joint load, then click the mechanism.</p>')+
 p.loads.map(bodyLoad).join('')+p.efforts.map(efforts).join('')+res.map(resistance).join('')+(!focus?selector:'');
 const rj=ge('gResistanceJoint');if(rj&&opts.some(j=>j.id===oldChoice))rj.value=oldChoice;
 if(ge('gAddResistance'))ge('gAddResistance').onclick=()=>gCreateResistance(rj.value);
 box.querySelectorAll('[data-edit-servo]').forEach(el=>el.onclick=()=>gEngOpen('servo',el.dataset.editServo));
 box.querySelectorAll('[data-focus-load]').forEach(el=>el.onclick=()=>gFocusLoad(el.dataset.focusLoad));
 box.querySelectorAll('[data-all-loads]').forEach(el=>el.onclick=()=>gOpenSettings('physics'));
 const finite=(el,nonnegative=false)=>el.value!==''&&Number.isFinite(Number(el.value))&&Math.abs(Number(el.value))<=1e7&&(!nonnegative||Number(el.value)>=0);
 box.querySelectorAll('[data-load-key]').forEach(el=>el.onchange=()=>{
  const l=p.loads.find(x=>x.id===el.dataset.loadId),k=el.dataset.loadKey;if(!l)return;
  const v=k==='frame'?el.value:Number(el.value);
  if(k==='frame'?!['global','local'].includes(v):!finite(el)){el.value=l[k];gTell('Failed','Enter a valid finite value.');return}
  if(k==='torque'&&gLoadType(l)==='torque'){gTorqueLoadHints.add(l);l.kind='torque';}
  l[k]=v;gPhysicsChanged('Updated load '+l.id+'.');
 });
 box.querySelectorAll('[data-load-polar]').forEach(el=>el.onchange=()=>{
  const l=p.loads.find(x=>x.id===el.dataset.loadId);if(!l)return;
  const v=gForcePolar(l),mag=el.dataset.loadPolar==='magnitude',n=Number(el.value);
  if(!finite(el,mag)||!gSetForcePolar(l,mag?n:v.magnitude,mag?v.angle:n)){el.value=fmt(mag?v.magnitude:v.angle);gTell('Failed','Enter a nonnegative magnitude and finite direction.');return}
  gPhysicsChanged('Updated force '+l.id+'.');
 });
 box.querySelectorAll('[data-load-direction]').forEach(el=>el.onclick=()=>{
  const l=p.loads.find(x=>x.id===el.dataset.loadId);if(!l)return;
  if(gSetForcePolar(l,gForcePolar(l).magnitude,Number(el.dataset.loadDirection)))gPhysicsChanged('Updated force '+l.id+' direction.');
 });
 box.querySelectorAll('[data-joint-effort]').forEach(el=>el.onchange=()=>{const l=p.efforts.find(x=>x.joint===el.dataset.jointEffort);if(!l)return;if(!finite(el)){el.value=l.effort;return}l.effort=Number(el.value);gPhysicsChanged('Updated joint applied effort.')});
 box.querySelectorAll('[data-resistance-key]').forEach(el=>el.onchange=()=>{const l=res.find(x=>x.joint===el.dataset.resistanceId),k=el.dataset.resistanceKey;if(!l)return;if(!finite(el,true)){el.value=l[k];gTell('Failed','Resistance coefficient must be finite and nonnegative.');return}l[k]=Number(el.value);gPhysicsChanged('Updated joint resistance.')});
 for(const [type,list,key] of [['load','loads','id'],['effort','efforts','joint'],['resistance','resistances','joint']]){
  box.querySelectorAll('[data-suppress-'+type+']').forEach(el=>el.onclick=()=>{const l=p[list].find(x=>x[key]===el.getAttribute('data-suppress-'+type));if(!l)return;l.suppressed=!l.suppressed;gPhysicsChanged((l.suppressed?'Suppressed ':'Restored ')+type+'.')});
  box.querySelectorAll('[data-delete-'+type+']').forEach(el=>el.onclick=()=>{const id=el.getAttribute('data-delete-'+type);p[list]=p[list].filter(x=>x[key]!==id);gOpenSettings('physics');gPhysicsChanged('Removed '+type+'.')});
 }
}
// Glyph lengths are CSS pixels (not a physical force-length scale). The same
// projected segments used to draw each glyph form its geometry-based hit map.
function gPhysicsOverlay(l,q,project,css=1){
 if(!gShowLoads||!gm.physics)return '';
 const k=1/Math.max(.001,css),ink='#8C5B22',accent='#8C5B22',dragInk='#756447';
 const group=(ref,html)=>'<g class="g-object g-load-object" data-gpick="'+gEsc(ref)+'" pointer-events="none">'+html+'</g>';
 const segment=(ref,a,b)=>gHitIndex.push({key:ref,kind:'segment',a,b,r:3.5*k,priority:1});
 const anchor=(ref,a,col)=>{gHitIndex.push({key:ref,kind:'point',p:a,r:3*k,priority:2});return gSvgCircle(a,3.1*k,'white',col,1.5*k,'class="g-load-anchor"')};
 const caption=(a,label,col)=>gSvgText(a,label,col,10*k,'class="g-load-label" paint-order="stroke fill" stroke="white" stroke-width="'+3*k+'"');
 const arrow=(ref,a,d,label,col=ink)=>{
  const n=Math.hypot(...d);if(!n)return caption([a[0]+7*k,a[1]-7*k],label,col);
  const u=[d[0]/n,-d[1]/n],b=[a[0]+u[0]*48*k,a[1]+u[1]*48*k],p=[-u[1],u[0]],base=[b[0]-u[0]*9*k,b[1]-u[1]*9*k];
  const c=[base[0]+p[0]*4*k,base[1]+p[1]*4*k],e=[base[0]-p[0]*4*k,base[1]-p[1]*4*k];
  segment(ref,a,b);return gSvgLine(a,base,col,1.9*k,'class="g-load-stroke"')+'<polygon class="g-load-fill" points="'+[b,c,e].map(x=>x.join(',')).join(' ')+'" fill="'+col+'"/>'+caption([b[0]+5*k,b[1]-6*k],label,col);
 };
 const moment=(ref,a,v,label,col=accent)=>{
  if(!v)return caption([a[0]+7*k,a[1]-7*k],label,col);
  const r=17*k,sign=v>0?-1:1,angles=Array.from({length:19},(_,i)=>-.15+sign*i*(1.48*Math.PI)/18),pts=angles.map(t=>[a[0]+r*Math.cos(t),a[1]+r*Math.sin(t)]),start=pts[0],end=pts.at(-1);
  const t=angles.at(-1),u=[-sign*Math.sin(t),sign*Math.cos(t)],base=[end[0]-u[0]*8*k,end[1]-u[1]*8*k],p=[-u[1],u[0]],c=[base[0]+p[0]*3.5*k,base[1]+p[1]*3.5*k],e=[base[0]-p[0]*3.5*k,base[1]-p[1]*3.5*k];
  for(let i=1;i<pts.length;i++)segment(ref,pts[i-1],pts[i]);
  return '<path class="g-load-stroke" d="M'+start.join(' ')+'A'+r+' '+r+' 0 1 '+(sign>0?1:0)+' '+end.join(' ')+'" fill="none" stroke="'+col+'" stroke-width="'+1.8*k+'"/><polygon class="g-load-fill" points="'+[end,c,e].map(x=>x.join(',')).join(' ')+'" fill="'+col+'"/>'+caption([a[0]+r+4*k,a[1]-r],label,col);
 };
 let svg='';
 for(const z of gm.physics.loads){
  const ref='load:'+z.id;if(gIsSuppressed(gm,ref)||gIsSuppressed(gm,'body:'+z.body))continue;
  const mult=typeof gLoadMultiplier==='function'?gLoadMultiplier(z.profile,gp?.frames?.[gi]?.time??0,gm.physics.duration):1,b=gPose(l,q,z.body),a=project(gWorld(b,z.x,z.y)),c=Math.cos(b[2]),s=Math.sin(b[2]),fx=mult*(z.frame==='local'?c*z.fx-s*z.fy:z.fx),fy=mult*(z.frame==='local'?s*z.fx+c*z.fy:z.fy);
  const pureTorque=gLoadType(z)==='torque',magnitude=Math.hypot(fx,fy);
  svg+=group(ref,anchor(ref,a,pureTorque?accent:ink)+(pureTorque?'':arrow(ref,a,[fx,fy],z.id+' '+gFmt(magnitude,2)+' N'))+(pureTorque||z.torque?moment(ref,a,z.torque*mult,z.id+' '+gFmt(z.torque*mult,2)+' N·m'):''));
 }
 for(const e of gm.physics.efforts){
  const ref='effort:'+e.joint;if(gIsSuppressed(gm,ref)||gIsSuppressed(gm,'joint:'+e.joint))continue;
  const j=gm.joints.find(x=>x.id===e.joint);if(!j)continue;
  const A=gPose(l,q,j.A),B=gPose(l,q,j.B),a=project(gWorld(B,j.bx,j.by)),t=A[2]+j.axis*GDEG,ev=e.controller?(gp?.frames?.[gi]?.ok?gp.frames[gi].joint?.[j.id]?.controllerEffort:null):e.effort*(typeof gLoadMultiplier==='function'?gLoadMultiplier(e.profile,gp?.frames?.[gi]?.time??0,gm.physics.duration):1);
  if(e.controller&&!Number.isFinite(ev)){svg+=group(ref,anchor(ref,a,accent)+caption([a[0]+12*k,a[1]-14*k],j.id+' servo · run',accent));continue}
  svg+=group(ref,anchor(ref,a,accent)+(j.type==='P'?arrow(ref,a,[Math.cos(t)*ev,Math.sin(t)*ev],j.id+' '+gFmt(ev,2)+' N',accent):moment(ref,a,ev,j.id+' '+gFmt(ev,2)+' N·m')));
 }
 for(const r of gm.physics.resistances||[]){
  const ref='resistance:'+r.joint;if(gIsSuppressed(gm,ref)||gIsSuppressed(gm,'joint:'+r.joint))continue;
  const j=gm.joints.find(x=>x.id===r.joint);if(!j)continue;
  const a=project(gWorld(gPose(l,q,j.B),j.bx,j.by)),radius=12*k,rr=gm.physics.efforts.some(e=>e.joint===j.id&&!e.suppressed)?26*k:radius;
  const pts=Array.from({length:25},(_,i)=>[a[0]+rr*Math.cos(i*Math.PI/12),a[1]+rr*Math.sin(i*Math.PI/12)]);
  for(let i=1;i<pts.length;i++)segment(ref,pts[i-1],pts[i]);
  svg+=group(ref,gSvgCircle(a,rr,'none',dragInk,1.6*k,'class="g-load-stroke" stroke-dasharray="'+3*k+' '+2.5*k+'"')+caption([a[0]+rr+4*k,a[1]+rr+5*k],j.id+' resistance',dragInk));
 }
 return '<g pointer-events="none">'+svg+'</g>'+(typeof gEngPhysicsOverlay==='function'?gEngPhysicsOverlay(l,q,project,css):'');
}
function gBindV8(){
 const reset=ge('gReset');if(reset)reset.onclick=gResetModel;
 const ref=ge('gReferenceStudy');if(ref)ref.onclick=()=>{const a=document.createElement('a');a.href='./reference/offset-slider-crank.html';a.download='Offset_Slider_Crank_Reference_Study.html';a.click()};
 const settings=[['gPhysicsMode','mode',null],['gMotionLaw','law',null],['gDuration','duration',null],['gGravityX','gravity',0],['gGravityY','gravity',1]];
 for(const [id,k,i] of settings){const el=ge(id);if(!el)continue;el.onchange=()=>{
  const p=gm.physics,v=k==='mode'||k==='law'?el.value:Number(el.value),ok=k==='mode'?['auto','kinematics','inverse','quasistatic','forward'].includes(v):k==='law'?gPhysicsLaws.includes(v):el.value!==''&&Number.isFinite(v)&&(k==='duration'?v>=.01&&v<=1e4:Math.abs(v)<=1e4);
  if(!ok){el.value=i===null?p[k]:p[k][i];gTell('Failed','Invalid analysis setting.');return}
  if(i===null)p[k]=v;else p[k][i]=v;gPhysicsChanged('Updated analysis settings.');
 }}
 const gravity=ge('gGravityPreset');if(gravity)gravity.onchange=()=>{
  if(gravity.value==='custom'){if(ge('gAnalysisAdvanced'))ge('gAnalysisAdvanced').open=true;ge('gGravityY')?.focus?.();return}
  gm.physics.gravity=gravity.value==='earth'?[0,-9.80665]:[0,0];gPhysicsChanged('Updated gravity.');
 };
 const resistance=ge('gResistance');if(resistance)resistance.onclick=()=>{const id=gSelected.startsWith('joint:')?gSelected.slice(6):'';if(id&&gActiveJoints(gm).some(j=>j.id===id&&j.type!=='F'))gCreateResistance(id);else{gOpenSettings('physics');if(ge('gResistanceCreate'))ge('gResistanceCreate').open=true;ge('gResistanceJoint')?.focus?.()}};
 const loads=ge('gLoadVisibility');if(loads)loads.onclick=()=>{gShowLoads=!gShowLoads;loads.setAttribute('aria-pressed',String(gShowLoads));gDraw()};
 if(typeof gBindAdvancedPlot==='function')gBindAdvancedPlot();
}
// Interpolate frame index at elapsed physical time; preserve monotonic frame ordering.
function gTimeFrame(seconds){const F=gr?.frames||[],P=gp?.frames||[];if(!F.length)return 0;if(P.length!==F.length)return Math.max(0,Math.min(F.length-1,Math.round(seconds/(gm.physics?.duration||5)*(F.length-1))));let a=0,b=F.length-1;while(a<b){const mid=(a+b)>>1;if(P[mid].time<seconds)a=mid+1;else b=mid}return a>0&&Math.abs(P[a-1].time-seconds)<Math.abs(P[a].time-seconds)?a-1:a;}
