"use strict";
/* V8 workbench integration. Model-level load/measurement data are independent
   from geometry constraints. All edits participate in the existing history. */
let gp=null,gResetSnapshot='',gShowLoads=true,gPlayElapsed=0;
function gResetModel(){
 if(!gResetSnapshot)return;gStop();if(gDrag)gCancelPointer();
 const baseline=gNormalize(JSON.parse(gResetSnapshot)),changed=gModelSnapshot()!==JSON.stringify(baseline);
 gm=baseline;gr=null;ga=null;gp=null;gi=0;gSelected='model';gBounds=null;gZoom=1;gPan=[0,0];gLastPickClick=null;
 gEditorMode('select',false);if(changed)gRecord();gDirty=false;
 gSetResults(false);if(typeof gPlotResetSeries==='function')gPlotResetSeries();gTell('Ready',changed?'Model reset to last loaded/saved definition. Ctrl+Z restores edits.':'Simulation and view reset.');gRender();
}
function gSetProbePoint(id,local){
 if(!gm.bodies.some(b=>b.id===id)||!Array.isArray(local)||local.length!==2||!local.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e7))return;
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
 try{gp=gPhysicsSweep(gm,gr)}catch(e){gp={frames:[],complete:false,message:'Physics analysis: '+e.message}}
}
function gPhysicsChanged(msg){
 gStop();gNormalize(gm);gDirty=true;gRecord();gRefreshPhysics();gTree();gPhysicsUI();gFrameUI();if(gPlot==='table')gTable();gTell('Edited',msg+(gr?.frames.length?' · '+(gp?.message||'Results updated.'):' · Run motion to update results.'));
}
function gCreateBodyLoad(id,local,kind='force'){
 const b=gm.bodies.find(x=>x.id===id&&id!=='G');if(!b||gm.physics.loads.length>=100){gTell('Failed','Choose a moving body (maximum 100 loads).');return}
 let n=1;while(gm.physics.loads.some(v=>v.id==='L'+n))n++;
 const l={id:'L'+n,body:id,x:local[0],y:local[1],fx:0,fy:kind==='force'?-100:0,torque:kind==='torque'?1:0,frame:'global'};
 gm.physics.loads.push(l);if(gm.physics.mode==='kinematics')gm.physics.mode='inverse';
 gSelect('body:'+id);gSetSidebar('properties');const panel=ge('gPhysicsPanel');if(panel)panel.open=true;
 gPhysicsChanged('Added '+(kind==='torque'?'body torque':'point force')+' '+l.id+'; edit the signed magnitude in Loads. Values are illustrative.');
}
function gCreateJointLoad(id){
 const j=gm.joints.find(x=>x.id===id&&x.type!=='F');if(!j){gTell('Failed','Select a revolute or prismatic joint.');return}
 if(!gm.physics.efforts.some(v=>v.joint===id))gm.physics.efforts.push({joint:id,effort:j.type==='R'?1:100});
 if(gm.physics.mode==='kinematics')gm.physics.mode='inverse';
 gSelect('joint:'+id);gSetSidebar('properties');const panel=ge('gPhysicsPanel');if(panel)panel.open=true;gPhysicsChanged('Joint effort added at '+j.name+'; positive acts in B relative to A.');
}
function gPhysicsBodyInspector(b){
 if(!b||b.id==='G')return '';
 return '<details class="g-mass-properties"><summary class="g-section-title">Mass properties (SI)</summary><div class="g-fields">'+
 gInputField('Mass (kg)','mass',b.mass)+gInputField('Inertia at COM (kg·m²)','inertia',b.inertia)+gInputField('COM local X (mm)','comX',b.comX)+gInputField('COM local Y (mm)','comY',b.comY)+'</div><p>Illustrative defaults, not CAD mass properties. Set actual mass, center of mass and centroidal Izz before reporting loads.</p></details>';
}
const gLoadInput=(caption,key,value,id)=>'<label><span>'+caption+'</span><input type="number" step="any" data-load-id="'+gEsc(id)+'" data-load-key="'+key+'" value="'+gEsc(value)+'" aria-label="'+caption+'"></label>';
function gPhysicsUI(){
 const p=gm.physics;if(!p)return;
 for(const [id,v] of [['gPhysicsMode',p.mode],['gDuration',p.duration],['gGravityX',p.gravity[0]],['gGravityY',p.gravity[1]],['gMotionLaw',p.law]]){const el=ge(id);if(el)el.value=v}
 const sync=ge('gLoadVisibility');if(sync)sync.setAttribute('aria-pressed',String(gShowLoads));
 const summary=ge('gPhysicsSummary');if(summary)summary.textContent=gp?.message||((p.mode==='kinematics'?'Kinematic motion only.':p.mode==='quasistatic'?'Static equilibrium at each solved pose; inertia omitted.':'Prescribed motion → actuator loads and joint reactions.')+' · '+(p.loads.length+p.efforts.length)+' applied loads');
 const box=ge('gLoadList');if(!box)return;
 box.innerHTML=(p.loads.length||p.efforts.length?'':'<p class="g-load-empty">No applied loads. Pick Force, Torque, or Joint load on the toolbar.</p>')+p.loads.map(l=>{
 const b=gm.bodies.find(b=>b.id===l.body);return '<details class="g-load-item" open><summary><strong>'+gEsc(l.id)+' · '+gEsc(b?.name||l.body)+'</strong><button type="button" title="Delete load" data-delete-load="'+gEsc(l.id)+'">×</button></summary><div class="g-load-form">'+gLoadInput('Local X (mm)','x',l.x,l.id)+gLoadInput('Local Y (mm)','y',l.y,l.id)+gLoadInput('Fx (N)','fx',l.fx,l.id)+gLoadInput('Fy (N)','fy',l.fy,l.id)+gLoadInput('Mz (N·m)','torque',l.torque,l.id)+'<label><span>Force frame</span><select data-load-id="'+gEsc(l.id)+'" data-load-key="frame"><option value="global"'+(l.frame==='global'?' selected':'')+'>World XY</option><option value="local"'+(l.frame==='local'?' selected':'')+'>Body XY</option></select></label></div></details>'}).join('')+
 p.efforts.map(l=>{const j=gm.joints.find(x=>x.id===l.joint);return '<div class="g-load-item"><div class="g-load-row"><strong>'+gEsc(j?.name||l.joint)+' · joint effort</strong><button type="button" data-delete-effort="'+gEsc(l.joint)+'" title="Delete effort">×</button></div><label><span>Effort ('+(j?.type==='R'?'N·m':'N')+')</span><input type="number" step="any" value="'+l.effort+'" data-joint-effort="'+gEsc(l.joint)+'"></label></div>'}).join('');
 box.querySelectorAll('[data-load-key]').forEach(el=>el.onchange=()=>{
  const l=p.loads.find(x=>x.id===el.dataset.loadId),k=el.dataset.loadKey;if(!l)return;const v=k==='frame'?el.value:Number(el.value);
  if(k==='frame'?!['global','local'].includes(v):(!el.value||!Number.isFinite(v)||Math.abs(v)>1e7)){el.value=l[k];gTell('Failed','Enter a valid finite load coordinate or magnitude.');return}
  l[k]=v;gPhysicsChanged('Updated load '+l.id+'.');
 });
 box.querySelectorAll('[data-joint-effort]').forEach(el=>el.onchange=()=>{const l=p.efforts.find(x=>x.joint===el.dataset.jointEffort),v=Number(el.value);if(!l)return;if(!el.value||!Number.isFinite(v)||Math.abs(v)>1e7){el.value=l.effort;return}l.effort=v;gPhysicsChanged('Updated joint applied effort.')});
 box.querySelectorAll('[data-delete-load]').forEach(e=>e.onclick=()=>{p.loads=p.loads.filter(l=>l.id!==e.dataset.deleteLoad);gPhysicsChanged('Removed applied body load.')});
 box.querySelectorAll('[data-delete-effort]').forEach(e=>e.onclick=()=>{p.efforts=p.efforts.filter(l=>l.joint!==e.dataset.deleteEffort);gPhysicsChanged('Removed applied joint effort.')});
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
 for(const z of gm.physics.loads){const b=gPose(l,q,z.body),a=project(gWorld(b,z.x,z.y)),c=Math.cos(b[2]),s=Math.sin(b[2]),fx=z.frame==='local'?c*z.fx-s*z.fy:z.fx,fy=z.frame==='local'?s*z.fx+c*z.fy:z.fy;svg+=arrow(a,[fx,fy],z.id+' '+gFmt(Math.hypot(fx,fy),1)+' N')+moment(a,z.torque,z.id+' '+gFmt(z.torque,2)+' N·m');}
 for(const e of gm.physics.efforts){const j=gm.joints.find(x=>x.id===e.joint);if(!j)continue;const A=gPose(l,q,j.A),B=gPose(l,q,j.B),a=project(gWorld(B,j.bx,j.by)),t=A[2]+j.axis*GDEG;svg+=j.type==='P'?arrow(a,[Math.cos(t)*e.effort,Math.sin(t)*e.effort],j.id+' '+gFmt(e.effort,1)+' N',accent):moment(a,e.effort,j.id+' '+gFmt(e.effort,2)+' N·m');}
 return '<g pointer-events="none">'+svg+'</g>';
}
function gBindV8(){
 const reset=ge('gReset');if(reset)reset.onclick=gResetModel;
 const ref=ge('gReferenceStudy');if(ref)ref.onclick=()=>{const a=document.createElement('a');a.href='./reference/offset-slider-crank.html';a.download='Offset_Slider_Crank_Reference_Study.html';a.click()};
 const settings=[['gPhysicsMode','mode',null],['gMotionLaw','law',null],['gDuration','duration',null],['gGravityX','gravity',0],['gGravityY','gravity',1]];
 for(const [id,k,i] of settings){const el=ge(id);if(!el)continue;el.onchange=()=>{
  const p=gm.physics,v=k==='mode'||k==='law'?el.value:Number(el.value),ok=k==='mode'?['kinematics','inverse','quasistatic'].includes(v):k==='law'?['linear','smooth'].includes(v):el.value!==''&&Number.isFinite(v)&&(k==='duration'?v>=.01&&v<=1e4:Math.abs(v)<=1e4);
  if(!ok){el.value=i===null?p[k]:p[k][i];gTell('Failed','Invalid analysis setting.');return}
  if(i===null)p[k]=v;else p[k][i]=v;gPhysicsChanged('Updated analysis settings.');
 }}
 const loads=ge('gLoadVisibility');if(loads)loads.onclick=()=>{gShowLoads=!gShowLoads;loads.setAttribute('aria-pressed',String(gShowLoads));gDraw()};
 if(typeof gBindAdvancedPlot==='function')gBindAdvancedPlot();
}
// Interpolate frame index at elapsed physical time; preserve monotonic frame ordering.
function gTimeFrame(seconds){const F=gr?.frames||[],P=gp?.frames||[];if(!F.length)return 0;if(P.length!==F.length)return Math.max(0,Math.min(F.length-1,Math.round(seconds/(gm.physics?.duration||5)*(F.length-1))));let a=0,b=F.length-1;while(a<b){const mid=(a+b)>>1;if(P[mid].time<seconds)a=mid+1;else b=mid}return a>0&&Math.abs(P[a-1].time-seconds)<Math.abs(P[a].time-seconds)?a-1:a;}
