"use strict";
/* V8 workbench integration. Model-level load/measurement data are independent
   from geometry constraints. All edits participate in the existing history. */
let gp=null,gResetSnapshot='',gShowLoads=true,gPlayElapsed=0;
function gPhysicsLabel(mode){return ({kinematics:'Kinematics',inverse:'Inverse dynamics',forward:'Forward dynamics',quasistatic:'Quasi-static'})[mode]||'Auto'}
function gPhysicsSummaryText(m){
 const mode=gResolvedPhysicsMode(m),desc={kinematics:'Prescribed motion; no load equilibrium calculation.',inverse:'Motion prescribed; solver calculates actuator effort and reaction loads.',forward:'Motion determined by forces and inertia. Starts at rest; all motions must be suppressed.',quasistatic:'Equilibrium at each prescribed pose; inertia omitted.'};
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
 if(!gActiveBodies(gm).some(b=>b.id===id)||!Array.isArray(local)||local.length!==2||!local.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e7))return;
 gm.probe=id;gm.probeLocal=local.slice();gm.probeMarker='';gDirty=true;gRecord();
 gDriverUI();gUpdateProbeReadout();gSetResults(true);gChart();if(gPlot==='table')gTable();gDraw();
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
 gRecord();gRefreshPhysics();gTree();gDriverUI();gPhysicsUI();gFrameUI();if(gPlot==='table')gTable();gTell('Edited',msg+(gr?.frames.length?' · '+(gp?.message||'Results updated.'):' · Run analysis to update results.'));
}
function gCreateBodyLoad(id,local,kind='force'){
 const b=gActiveBodies(gm).find(x=>x.id===id&&id!=='G');if(!b||gm.physics.loads.length>=100){gTell('Failed','Choose a moving body (maximum 100 loads).');return}
 let n=1;while(gm.physics.loads.some(v=>v.id==='L'+n))n++;
 const l={id:'L'+n,body:id,x:local[0],y:local[1],fx:0,fy:kind==='force'?-100:0,torque:kind==='torque'?1:0,frame:'global'};
 gm.physics.loads.push(l);if(gm.physics.mode==='kinematics')gm.physics.mode='auto';
 gSelect('body:'+id);gSetSidebar('properties');const panel=ge('gPhysicsPanel');if(panel)panel.open=true;
 gPhysicsChanged('Added '+(kind==='torque'?'body torque':'point force')+' '+l.id+'; edit the signed magnitude in Loads. Values are illustrative.');
}
function gCreateJointLoad(id){
 const j=gActiveJoints(gm).find(x=>x.id===id&&x.type!=='F');if(!j){gTell('Failed','Select a revolute or prismatic joint.');return}
 if(!gm.physics.efforts.some(v=>v.joint===id))gm.physics.efforts.push({joint:id,effort:j.type==='R'?1:100});
 if(gm.physics.mode==='kinematics')gm.physics.mode='auto';
 gSelect('joint:'+id);gSetSidebar('properties');const panel=ge('gPhysicsPanel');if(panel)panel.open=true;gPhysicsChanged('Joint effort added at '+j.name+'; positive acts in B relative to A.');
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
 if(p.resistances.some(r=>r.joint===id)){gTell('Ready','Resistance already defined on '+j.name+'.');return}
 p.resistances.push({joint:id,coulomb:j.type==='R'?.1:10,viscous:0,suppressed:false});
 if(p.mode==='kinematics')p.mode='auto';
 gSelect('physics');gSetSidebar('properties');ge('gPhysicsPanel').open=true;
 gPhysicsChanged('Added joint resistance at '+j.name+'. Magnitudes are illustrative; edit in Resistance.');
}
function gPhysicsUI(){
 const p=gm.physics;if(!p)return;
 const mode=gResolvedPhysicsMode(gm);
 for(const [id,v] of [['gPhysicsMode',p.mode],['gDuration',p.duration],['gGravityX',p.gravity[0]],['gGravityY',p.gravity[1]],['gMotionLaw',p.law]]){const el=ge(id);if(el)el.value=v}
 const badge=ge('gAnalysisModeBadge');if(badge){badge.textContent=(p.mode==='auto'?'AUTO · ':'')+gPhysicsLabel(mode);badge.title=gPhysicsSummaryText(gm);badge.dataset.mode=mode;}
 const sync=ge('gLoadVisibility');if(sync)sync.setAttribute('aria-pressed',String(gShowLoads));
 const summary=ge('gPhysicsSummary');if(summary)summary.textContent=gPhysicsSummaryText(gm)+(gp?.message?' · '+gp.message:'');
 const motion=ge('gMotionLaw');if(motion)motion.disabled=mode==='forward';
 const run=ge('gRun');if(run){run.disabled=mode==='forward'?false:!gDriveList(gm).length;run.title=mode==='forward'?'Integrate free motion (no prescribed drivers)':'Solve prescribed motion and calculate requested analysis';}
 const box=ge('gLoadList');if(!box)return;
 const activeJoints=gActiveJoints(gm).filter(j=>j.type!=='F'),res=p.resistances||[];
 const opts=activeJoints.filter(j=>!res.some(r=>r.joint===j.id));
 const oldChoice=ge('gResistanceJoint')?.value;
 const flag=(l,ref)=>l.suppressed?'Suppressed':gIsSuppressed(gm,ref)?'Inactive dependency':'Active';
 const controls=(type,id,l,ref)=>'<div class="g-load-actions"><button type="button" data-suppress-'+type+'="'+gEsc(id)+'" aria-pressed="'+String(!l.suppressed)+'" title="'+gEsc(l.suppressed?'Restore '+type:'Suppress '+type)+'">'+(l.suppressed?'Restore':'Suppress')+'</button><button type="button" data-delete-'+type+'="'+gEsc(id)+'" aria-label="Delete '+type+'" title="Delete '+type+'">×</button></div>';
 const jointName=id=>gm.joints.find(j=>j.id===id)?.name||id;
 const partName=id=>gm.bodies.find(b=>b.id===id)?.name||id;
 const cls=(l,ref)=>flag(l,ref)==='Active'?'':' g-suppressed';
 const selector='<div class="g-load-create"><label for="gResistanceJoint">Joint resistance</label><div><select id="gResistanceJoint" '+(!opts.length?'disabled':'')+'>'+opts.map(j=>'<option value="'+gEsc(j.id)+'">'+gEsc(j.name)+' ('+j.type+')</option>').join('')+'</select><button type="button" id="gAddResistance" '+(!opts.length?'disabled':'')+'>Add</button></div><small>Coulomb and viscous resistance oppose the signed relative motion. No contact or static friction model.</small></div>';
 box.innerHTML=selector+(p.loads.length||p.efforts.length||res.length?'':'<p class="g-load-empty">No applied loads or resistance. Use Force, Torque or Joint load on the toolbar.</p>')+
 p.loads.map(l=>{
  const ref='body:'+l.body;return '<details class="g-load-item'+cls(l,ref)+'" open><summary><strong>'+gEsc(l.id)+' · '+gEsc(partName(l.body))+'</strong><small>'+flag(l,ref)+'</small></summary>'+controls('load',l.id,l,ref)+'<div class="g-load-form">'+gLoadInput('Local X (mm)','x',l.x,l.id)+gLoadInput('Local Y (mm)','y',l.y,l.id)+gLoadInput('Fx (N)','fx',l.fx,l.id)+gLoadInput('Fy (N)','fy',l.fy,l.id)+gLoadInput('Mz (N·m)','torque',l.torque,l.id)+'<label><span>Force frame</span><select data-load-id="'+gEsc(l.id)+'" data-load-key="frame"><option value="global"'+(l.frame==='global'?' selected':'')+'>World XY</option><option value="local"'+(l.frame==='local'?' selected':'')+'>Body XY</option></select></label></div></details>'
 }).join('')+
 p.efforts.map(l=>{const j=gm.joints.find(x=>x.id===l.joint),ref='joint:'+l.joint;return '<div class="g-load-item'+cls(l,ref)+'"><div class="g-load-row"><strong>'+gEsc(jointName(l.joint))+' · joint effort</strong><small>'+flag(l,ref)+'</small></div>'+controls('effort',l.joint,l,ref)+'<label><span>Effort ('+(j?.type==='R'?'N·m':'N')+')</span><input type="number" step="any" value="'+l.effort+'" data-joint-effort="'+gEsc(l.joint)+'"></label></div>'}).join('')+
 res.map(l=>{const j=gm.joints.find(x=>x.id===l.joint),ref='joint:'+l.joint,R=j?.type==='R';return '<div class="g-load-item'+cls(l,ref)+'"><div class="g-load-row"><strong>'+gEsc(jointName(l.joint))+' · resistance</strong><small>'+flag(l,ref)+'</small></div>'+controls('resistance',l.joint,l,ref)+'<div class="g-load-form"><label><span>Coulomb ('+(R?'N·m':'N')+')</span><input type="number" min="0" step="any" data-resistance-id="'+gEsc(l.joint)+'" data-resistance-key="coulomb" value="'+l.coulomb+'"></label><label><span>Viscous ('+(R?'N·m·s/rad':'N·s/m')+')</span><input type="number" min="0" step="any" data-resistance-id="'+gEsc(l.joint)+'" data-resistance-key="viscous" value="'+l.viscous+'"></label></div></div>'}).join('');
 const rj=ge('gResistanceJoint');if(rj&&opts.some(j=>j.id===oldChoice))rj.value=oldChoice;
 if(ge('gAddResistance'))ge('gAddResistance').onclick=()=>gCreateResistance(rj.value);
 const finite=(el,nonnegative=false)=>el.value!==''&&Number.isFinite(Number(el.value))&&Math.abs(Number(el.value))<=1e7&&(!nonnegative||Number(el.value)>=0);
 box.querySelectorAll('[data-load-key]').forEach(el=>el.onchange=()=>{
  const l=p.loads.find(x=>x.id===el.dataset.loadId),k=el.dataset.loadKey;if(!l)return;
  const v=k==='frame'?el.value:Number(el.value);
  if(k==='frame'?!['global','local'].includes(v):!finite(el)){el.value=l[k];gTell('Failed','Enter a valid finite load coordinate or magnitude.');return}
  l[k]=v;gPhysicsChanged('Updated load '+l.id+'.');
 });
 box.querySelectorAll('[data-joint-effort]').forEach(el=>el.onchange=()=>{const l=p.efforts.find(x=>x.joint===el.dataset.jointEffort);if(!l)return;if(!finite(el)){el.value=l.effort;return}l.effort=Number(el.value);gPhysicsChanged('Updated joint applied effort.')});
 box.querySelectorAll('[data-resistance-key]').forEach(el=>el.onchange=()=>{const l=res.find(x=>x.joint===el.dataset.resistanceId),k=el.dataset.resistanceKey;if(!l)return;if(!finite(el,true)){el.value=l[k];gTell('Failed','Resistance coefficient must be finite and nonnegative.');return}l[k]=Number(el.value);gPhysicsChanged('Updated joint resistance.')});
 for(const [type,list,key] of [['load','loads','id'],['effort','efforts','joint'],['resistance','resistances','joint']]){
  box.querySelectorAll('[data-suppress-'+type+']').forEach(el=>el.onclick=()=>{const l=p[list].find(x=>x[key]===el.getAttribute('data-suppress-'+type));if(!l)return;l.suppressed=!l.suppressed;gPhysicsChanged((l.suppressed?'Suppressed ':'Restored ')+type+'.')});
  box.querySelectorAll('[data-delete-'+type+']').forEach(el=>el.onclick=()=>{p[list]=p[list].filter(x=>x[key]!==el.getAttribute('data-delete-'+type));gPhysicsChanged('Removed '+type+'.')});
 }
}
// Glyph lengths are in CSS pixels (constant legibility; not force-scaled).
function gPhysicsOverlay(l,q,project,css=1){
 if(!gShowLoads||!gm.physics)return '';
 const k=1/css,ink='#9a3935',accent='#ad6432',arrow=(a,d,caption,col=ink)=>{
  const n=Math.hypot(d[0],d[1]);if(n<1e-12)return '';
  const u=[d[0]/n,-d[1]/n],b=[a[0]+u[0]*48*k,a[1]+u[1]*48*k],p=[-u[1],u[0]];
  const c=[b[0]-u[0]*8*k+p[0]*4*k,b[1]-u[1]*8*k+p[1]*4*k],e=[b[0]-u[0]*8*k-p[0]*4*k,b[1]-u[1]*8*k-p[1]*4*k];
  return gSvgLine(a,b,col,1.6*k)+ '<polygon points="'+[b,c,e].map(x=>x.join(',')).join(' ')+'" fill="'+col+'"/>'+gSvgText([b[0]+5*k,b[1]-5*k],caption,col,10*k,'paint-order="stroke fill" stroke="white" stroke-width="'+2*k+'"');
 };
 const moment=(a,v,label,col=accent)=>{if(!v)return '';const r=15*k,s=v>0?-1:1,x=a[0],y=a[1],start=[x+r,y],end=[x-r,y],tip=[end[0]+5*k,end[1]-s*7*k];
  return '<path d="M'+start.join(' ')+'A'+r+' '+r+' 0 1 '+(s>0?1:0)+' '+end.join(' ')+'" fill="none" stroke="'+col+'" stroke-width="'+1.5*k+'"/>'+gSvgLine(end,tip,col,1.5*k)+gSvgText([x+r+5*k,y-10*k],label,col,10*k);
 };
 let svg='';
 for(const z of gm.physics.loads){if(z.suppressed||gIsSuppressed(gm,'body:'+z.body))continue;const b=gPose(l,q,z.body),a=project(gWorld(b,z.x,z.y)),c=Math.cos(b[2]),s=Math.sin(b[2]),fx=z.frame==='local'?c*z.fx-s*z.fy:z.fx,fy=z.frame==='local'?s*z.fx+c*z.fy:z.fy;svg+=arrow(a,[fx,fy],z.id+' '+gFmt(Math.hypot(fx,fy),1)+' N')+moment(a,z.torque,z.id+' '+gFmt(z.torque,2)+' N·m');}
 for(const e of gm.physics.efforts){if(e.suppressed||gIsSuppressed(gm,'joint:'+e.joint))continue;const j=gm.joints.find(x=>x.id===e.joint);if(!j)continue;const A=gPose(l,q,j.A),B=gPose(l,q,j.B),a=project(gWorld(B,j.bx,j.by)),t=A[2]+j.axis*GDEG;svg+=j.type==='P'?arrow(a,[Math.cos(t)*e.effort,Math.sin(t)*e.effort],j.id+' '+gFmt(e.effort,1)+' N',accent):moment(a,e.effort,j.id+' '+gFmt(e.effort,2)+' N·m');}
 return '<g pointer-events="none">'+svg+'</g>';
}
function gBindV8(){
 const reset=ge('gReset');if(reset)reset.onclick=gResetModel;
 const ref=ge('gReferenceStudy');if(ref)ref.onclick=()=>{const a=document.createElement('a');a.href='./reference/offset-slider-crank.html';a.download='Offset_Slider_Crank_Reference_Study.html';a.click()};
 const settings=[['gPhysicsMode','mode',null],['gMotionLaw','law',null],['gDuration','duration',null],['gGravityX','gravity',0],['gGravityY','gravity',1]];
 for(const [id,k,i] of settings){const el=ge(id);if(!el)continue;el.onchange=()=>{
  const p=gm.physics,v=k==='mode'||k==='law'?el.value:Number(el.value),ok=k==='mode'?['auto','kinematics','inverse','quasistatic','forward'].includes(v):k==='law'?['linear','smooth'].includes(v):el.value!==''&&Number.isFinite(v)&&(k==='duration'?v>=.01&&v<=1e4:Math.abs(v)<=1e4);
  if(!ok){el.value=i===null?p[k]:p[k][i];gTell('Failed','Invalid analysis setting.');return}
  if(i===null)p[k]=v;else p[k][i]=v;gPhysicsChanged('Updated analysis settings.');
 }}
 const resistance=ge('gResistance');if(resistance)resistance.onclick=()=>{const id=gSelected.startsWith('joint:')?gSelected.slice(6):'';if(id&&gActiveJoints(gm).some(j=>j.id===id&&j.type!=='F'))gCreateResistance(id);else{gSelect('physics');gSetSidebar('properties');ge('gPhysicsPanel').open=true;ge('gResistanceJoint')?.focus?.()}};
 const loads=ge('gLoadVisibility');if(loads)loads.onclick=()=>{gShowLoads=!gShowLoads;loads.setAttribute('aria-pressed',String(gShowLoads));gDraw()};
 if(typeof gBindAdvancedPlot==='function')gBindAdvancedPlot();
}
// Interpolate frame index at elapsed physical time; preserve monotonic frame ordering.
function gTimeFrame(seconds){const F=gr?.frames||[],P=gp?.frames||[];if(!F.length)return 0;if(P.length!==F.length)return Math.max(0,Math.min(F.length-1,Math.round(seconds/(gm.physics?.duration||5)*(F.length-1))));let a=0,b=F.length-1;while(a<b){const mid=(a+b)>>1;if(P[mid].time<seconds)a=mid+1;else b=mid}return a>0&&Math.abs(P[a-1].time-seconds)<Math.abs(P[a].time-seconds)?a-1:a;}
