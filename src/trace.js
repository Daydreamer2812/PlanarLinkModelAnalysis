"use strict";
/* View definitions store a body-local point; all displayed samples derive
   from an emitted, finite configuration or a separately solved driver grid.
   Coordinates in mm. A convex hull is only a sampled envelope, not proof of
   reachability of its interior. No changes to the dynamical solver. */
const gTracePalette=['#187D75','#A25E2A','#395D94','#805C92','#5D7840','#A34D54'];
const gTraceLimit=12;
const gTraceFinitePoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
function gTraceValidateModel(m){
 if(m.traces===undefined)return;
 if(!Array.isArray(m.traces)||m.traces.length>gTraceLimit)throw Error('At most '+gTraceLimit+' trajectory definitions are supported.');
 const keys=new Set(),ids=new Set();
 for(const t of m.traces){
  if(!t||typeof t.body!=='string'||!m.bodies.some(b=>b.id===t.body)||!gTraceFinitePoint(t.local)||t.local.some(v=>Math.abs(v)>1e7)||typeof t.visible!=='boolean'||typeof t.envelope!=='boolean')throw Error('Invalid trajectory definition.');
  if(t.id!==undefined&&(typeof t.id!=='string'||!/^TR[1-9]\d{0,8}$/.test(t.id)||ids.has(t.id)))throw Error('Invalid or duplicate trace ID.');if(t.id)ids.add(t.id);
  if(t.name!==undefined&&(typeof t.name!=='string'||!t.name.trim()||t.name.length>100))throw Error('Invalid trace name.');
  const key=gTraceKey(t);if(keys.has(key))throw Error('Duplicate trajectory point.');keys.add(key);
 }
}
function gNormalizeTraces(m){
 if(!Array.isArray(m.traces))return;
 m.traces=m.traces.filter(t=>m.bodies.some(b=>b.id===t.body));
 const ids=new Set(m.traces.map(t=>t.id).filter(Boolean));let next=1;
 for(const t of m.traces){if(!t.id){while(ids.has('TR'+next))next++;t.id='TR'+next++;ids.add(t.id)}}
}
const gTraceRef=t=>'trace:'+t.id;
const gTraceColor=t=>gTracePalette[(Math.max(1,Number(t.id?.slice(2))||1)-1)%gTracePalette.length];
const gIsTraceRef=k=>typeof k==='string'&&k.startsWith('trace:');
const gTraceByRef=(m,k)=>gIsTraceRef(k)?gTraceDefs(m).find(t=>gTraceRef(t)===k):null;
function gTraceName(t,m=gm){
 if(t.name)return t.name;
 const b=m.bodies.find(b=>b.id===t.body),marker=b?.markers?.find(p=>Math.hypot(p.x-t.local[0],p.y-t.local[1])<1e-6);
 return (b?.name||t.body)+' · '+(marker?'Trace '+marker.id:Math.hypot(...t.local)<1e-6?'Origin trace':'Point '+t.id.slice(2));
}
function gTraceNewId(m){let n=1;const ids=new Set(gTraceDefs(m).map(t=>t.id));while(ids.has('TR'+n))n++;return 'TR'+n}
function gTraceBodyActive(m,t){return !!t&&gActiveBodies(m).some(b=>b.id===t.body)}

const gTraceKey=t=>JSON.stringify([t.body,...t.local]);
const gTraceDefs=m=>m.traces||[];
function gTracePoint(m,l,q,t){
 if(!Array.isArray(q)||q.length!==l.q0.length||!q.every(Number.isFinite)||!gActiveBodies(m).some(b=>b.id===t.body))return null;
 const p=gWorld(gPose(l,q,t.body),t.local[0],t.local[1]).map(v=>v*GL);return gTraceFinitePoint(p)?p:null;
}
function gTraceHull(points){
 const sorted=points.filter(gTraceFinitePoint).map(p=>p.slice()).sort((a,b)=>a[0]-b[0]||a[1]-b[1]),p=sorted.filter((v,i)=>!i||v[0]!==sorted[i-1][0]||v[1]!==sorted[i-1][1]);
 if(p.length<3)return p;
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),half=list=>{const h=[];for(const v of list){while(h.length>1&&cross(h.at(-2),h.at(-1),v)<=0)h.pop();h.push(v)}return h};
 const a=half(p),b=half(p.slice().reverse());return a.slice(0,-1).concat(b.slice(0,-1));
}
function gTraceArea(h){if(h.length<3)return 0;const a=h[0];return Math.abs(h.reduce((s,p,i)=>{const q=h[(i+1)%h.length];return s+(p[0]-a[0])*(q[1]-a[1])-(q[0]-a[0])*(p[1]-a[1])},0))/2}
const gTraceResultCache=new WeakMap();
function gTraceData(m,r,t){
 if(!r?.l||!r.frames?.length)return {points:[],hull:[],area:0,length:0,count:0,complete:false};
 let c=gTraceResultCache.get(r);if(!c||c.model!==m||c.source!==r.frames){c={model:m,source:r.frames,items:new Map()};gTraceResultCache.set(r,c)}
 const key=gTraceKey(t);if(c.items.has(key))return c.items.get(key);
 const points=r.frames.map(f=>f.ok!==false&&Number.isFinite(f.res)&&f.res<=1e-8?gTracePoint(m,r.l,f.q,t):null),valid=points.filter(gTraceFinitePoint),hull=gTraceHull(valid);
 let length=0;for(let i=1;i<points.length;i++)if(points[i]&&points[i-1])length+=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
 const out={points,hull,area:gTraceArea(hull),length,count:valid.length,complete:r.complete===true&&valid.length===r.frames.length};c.items.set(key,out);return out;
}
function gTraceGridConfig(m,resolution=17){
 const ds=gDriveList(m);if(ds.length<1||ds.length>2)throw Error('Workspace map needs one or two active prescribed drivers.');
 if(!Number.isInteger(resolution)||resolution<3||resolution>31)throw Error('Grid resolution must be 3–31.');
 return {ds,resolution,total:resolution**ds.length};
}
/* Serpentine continuation across an independently sampled driver grid.
   No fictitious samples for unsolved or ill-conditioned configurations. */
function* gTraceGrid(m,t,resolution=17){
 const {ds}=gTraceGridConfig(m,resolution),l=gLayout(m);
 const ranges=ds.map(d=>d.motion&&typeof gDriverRange==='function'?gDriverRange(m,d):[d.start,d.end]);
 const base=gSolve(m,l,l.q0);if(!base.ok||base.dof!==ds.length)throw Error('Workspace map requires a closed mechanism with exactly one independent prescribed driver per free DOF.');
 // Seed from the actual assembled configuration, not an arbitrary first
 // grid coordinate that may already lie on the other side of a singularity.
 const seedInputs=Object.fromEntries(ds.map(d=>{
  const j=m.joints.find(j=>j.id===d.joint),A=gPose(l,base.q,j.A),B=gPose(l,base.q,j.B);
  return [j.id,j.type==='R'?(B[2]-A[2])/GDEG:gTravelCoordinate(l,base.q,j)];
 }));
 const seed=gSolve(m,l,base.q,seedInputs);
 if(!seed.ok||seed.free!==0||seed.pivot<gContinuationMinPivot)throw Error('Workspace map requires a regular, independently driven starting configuration.');
 let q=seed.q,previous=seed,previousInputs=seedInputs;const budget={work:0};
 for(let row=0;row<(ds.length===2?resolution:1);row++){
  for(let k=0;k<resolution;k++){
   const i=row%2?resolution-1-k:k,indices=[i,row],inputs=Object.fromEntries(ds.map((d,j)=>[d.joint,ranges[j][0]+(ranges[j][1]-ranges[j][0])*indices[j]/(resolution-1)]));
   const s=gSolve(m,l,q,inputs);
   let point=null,reason='';
   const problem=trial=>!trial.ok?'Unclosed constraints':trial.dof!==ds.length||trial.free!==0?'Non-unique motion':trial.pivot<gContinuationMinPivot?'Near-singular driven Jacobian':'';
   if(!(reason=problem(s))&&gMax(s.q.map((v,j)=>v-q[j]))<=.65){
    {
     const targets=u=>Object.fromEntries(ds.map(d=>[d.joint,previousInputs[d.joint]+u*(inputs[d.joint]-previousInputs[d.joint])]));
     reason=gKinematicIntervalCheck(m,l,targets,problem,u=>Math.round(u*10000)/100+'% grid interval',0,previous,1,s,budget);
    }
    if(!reason){point=gTracePoint(m,l,s.q,t);if(point){q=s.q;previous=s;previousInputs=inputs}}
   }else if(!reason)reason='Large configuration step';
   yield {inputs,point,reason};
  }
 }
}
function gTraceWorkspace(m,t,resolution=17){const config=gTraceGridConfig(m,resolution),samples=[...gTraceGrid(m,t,resolution)],points=samples.map(s=>s.point).filter(gTraceFinitePoint),hull=gTraceHull(points);return {samples,points,hull,area:gTraceArea(hull),total:config.total,count:points.length};}
const gTraceGeometryKey=m=>JSON.stringify([m.bodies,m.joints,m.drive,m.drives,m.physics?.gears||[]]);
let gTracePickPending=false,gTraceMaps=new Map(),gTraceMapModel=null,gTraceMapSignature='',gTraceJob=null;
function gTraceMapSync(m){const signature=gTraceGeometryKey(m);if(gTraceMapModel!==m||gTraceMapSignature!==signature){gTraceMaps.clear();gTraceMapModel=m;gTraceMapSignature=signature;gTraceJob=null}}
function gTraceBounds(m,r){
 if(!gTraceDefs(m).length)return [];
 gTraceMapSync(m);const points=[];
 for(const t of gTraceDefs(m))if(t.visible&&gActiveBodies(m).some(b=>b.id===t.body)){
  points.push(...gTraceData(m,r,t).hull);
  points.push(...(gTraceMaps.get(gTraceKey(t))?.hull||[]));
 }
 return points;
}
function gTraceSceneOverlay(m,l,q,project,options={},hit=[]){
 const defs=gTraceDefs(m);if(!defs.length)return '';
 gTraceMapSync(m);let svg='';
 const projectMm=p=>project(p.map(v=>v/GL)),xy=p=>projectMm(p).map(v=>Number(v.toFixed(3))).join(',');
 const result=typeof gr!=='undefined'?gr:null;
 defs.forEach((t,i)=>{
  if(!t.visible||!gActiveBodies(m).some(b=>b.id===t.body))return;
  const d=gTraceData(m,result,t),map=gTraceMaps.get(gTraceKey(t)),c=gTraceColor(t);
  const hull=map?map.hull:d.hull,key=gTraceRef(t);svg+='<g class="g-trace-object" data-gpick="'+gEsc(key)+'">';
  if(t.envelope&&hull.length>=3)svg+='<polygon points="'+hull.map(xy).join(' ')+'" fill="'+c+'" fill-opacity=".07" stroke="'+c+'" stroke-opacity=".68" stroke-width="1" stroke-dasharray="5 4"/>';
  if(map){for(const p of map.points)svg+='<circle cx="'+projectMm(p)[0].toFixed(3)+'" cy="'+projectMm(p)[1].toFixed(3)+'" r="1.85" fill="'+c+'" fill-opacity=".50"/>';}
  let path='',last=null;for(const p of d.points){if(!p){last=null;continue}const a=projectMm(p);path+=(last?'L':'M')+a.map(v=>Number(v.toFixed(3))).join(',');if(last)hit.push({key,kind:'segment',a:last,b:a,r:1.5,priority:9});last=a}
  if(path)svg+='<path d="'+path+'" fill="none" stroke="'+c+'" stroke-width="1.8" class="g-trace-path" stroke-linejoin="round" stroke-linecap="round"/>';
  svg+='</g>';
 });
 return '<g class="g-trajectory-overlay" pointer-events="none" aria-hidden="true">'+svg+'</g>';
}
function gTraceCurrentOverlay(m,l,q,project,hit=[]){
 let svg='';
 gTraceDefs(m).forEach((t,i)=>{if(!t.visible)return;const c=gTraceColor(t),key=gTraceRef(t);
  const p=gTracePoint(m,l,q,t);if(p){const a=project(p.map(v=>v/GL)),x=a[0].toFixed(3),y=a[1].toFixed(3);
   // Only the actual moving measuring point is a high-priority pick. It
   // remains distinct from the swept path and does not become a joint anchor.
   hit.push({key,kind:'point',p:a,r:5.8,priority:-7});
   svg+='<g class="g-trace-object g-trace-point" data-gpick="'+gEsc(key)+'" aria-hidden="true"><circle class="g-trace-select-ring" cx="'+x+'" cy="'+y+'" r="9" fill="none"/><circle class="g-trace-dot" cx="'+x+'" cy="'+y+'" r="5.2" stroke="'+c+'" stroke-width="1.7" fill="white"/><circle class="g-trace-core" cx="'+x+'" cy="'+y+'" r="2" fill="'+c+'"/></g>';
  }
 });
 return svg?'<g class="g-trajectory-marker" pointer-events="none" aria-hidden="true">'+svg+'</g>':'';
}
function gTraceToolChanged(tool,committing=false){
 if(!committing)gTracePickPending=false;
 ge('gTracePick')?.setAttribute('aria-pressed',String(gTracePickPending&&tool==='probe'));
}
function gTraceBegin(){
 if(gTracePickPending&&gTool==='probe'){gEditorMode('select',false);return}
 gEditorMode('probe',false);gTracePickPending=true;ge('gTracePick')?.setAttribute('aria-pressed','true');gTaskUI();
 const cmd=ge('gCommand');if(cmd)cmd.innerHTML='<b>Trace point</b><span>Pick a point on a body · paths appear after Run · Esc to cancel</span>';
 const panel=ge('gTracePanel');if(typeof gPopupRegistered==='function'&&gPopupRegistered('trace'))gPopupClose('trace');else if(panel)panel.hidden=true;gTraceRefreshUI();
 gTell('Ready','Pick any point on a body for a persistent trajectory overlay.');
}
function gTraceAdd(id,local){
 gTracePickPending=false;gTraceToolChanged('select');if(!gTraceFinitePoint(local)||local.some(v=>Math.abs(v)>1e7)||!gActiveBodies(gm).some(b=>b.id===id))return;
 gm.traces??=[];gNormalizeTraces(gm);const t={id:gTraceNewId(gm),body:id,local:local.slice(),visible:true,envelope:false},key=gTraceKey(t),old=gm.traces.find(v=>gTraceKey(v)===key);
 if(!old&&gm.traces.length>=gTraceLimit){gTell('Ready','Trajectory limit reached; remove a trace first.');return}
 if(old)old.visible=true;else gm.traces.push(t);
 gDirty=true;gRecord();gTraceRefreshViews();gSelect(gTraceRef(old||t));gTell('Ready','Trace point on '+gm.bodies.find(b=>b.id===id).name+(gr?.frames.length?' · trajectory shown on canvas.':' · Run motion to generate its path.'));
}
function gTraceCSV(m,r,t,map=null){
 const esc=v=>v==null?'':typeof v==='number'?(Number.isFinite(v)?String(v):''):'"'+String(v).replace(/"/g,'""')+'"';
 const d=gTraceData(m,r,t),drivers=gDriveList(m),head=['kind','sample','body','local_x_mm','local_y_mm','valid','time_s',(r?.kind==='programmed'||r?.kind==='forward')?'input_s':'input',...drivers.map(v=>v.joint+'_command_'+(m.joints.find(j=>j.id===v.joint)?.type==='R'?'deg':'mm')),'x_mm','y_mm'];
 const rows=d.points.map((p,i)=>['trace',i+1,t.body,...t.local,!!p,r.frames[i].time??(typeof gp!=='undefined'&&typeof gr!=='undefined'&&r===gr?gp?.frames[i]?.time:null),r.frames[i].drive,...drivers.map(x=>r.frames[i].inputs?.[x.joint]),p?.[0],p?.[1]]);
 for(const [i,s] of (map?.samples||[]).entries())rows.push(['workspace',i+1,t.body,...t.local,!!s.point,null,null,...drivers.map(d=>s.inputs[d.joint]),s.point?.[0],s.point?.[1]]);
 return [head,...rows].map(row=>row.map(esc).join(',')).join('\r\n');
}
function gTraceRefreshUI(){
 const toggle=ge('gTraceToggle'),panel=ge('gTracePanel'),list=ge('gTraceList');if(!toggle||!panel||!list)return;
 const defs=gTraceDefs(gm);toggle.textContent='Traces'+(defs.length?' ('+defs.length+')':'')+' ▾';toggle.setAttribute('aria-expanded',String(!panel.hidden));
 gTraceMapSync(gm);const cancel=ge('gTraceCancelMap');if(cancel)cancel.hidden=!gTraceJob;
 if(panel.hidden)return;
 const esc=gEsc,fmt=x=>Number.isFinite(x)?Number(x.toPrecision(5)).toString():'—';
 list.innerHTML=defs.length?defs.map((t,i)=>{
  const b=gm.bodies.find(b=>b.id===t.body),d=gTraceData(gm,gr,t),map=gTraceMaps.get(gTraceKey(t)),active=gActiveBodies(gm).some(b=>b.id===t.body),c=gTraceColor(t);
  return '<div class="g-trace-item" data-trace-ref="'+gEsc(gTraceRef(t))+'"><div class="g-trace-item-head"><span class="g-trace-swatch" style="background:'+c+'"></span><button type="button" class="g-trace-select" data-trace-action="select" aria-pressed="'+String(gSelected===gTraceRef(t))+'">'+esc(gTraceName(t))+'</button><button type="button" data-trace-action="remove" title="Remove trajectory" aria-label="Remove trajectory '+(i+1)+'">×</button></div><small>Local '+fmt(t.local[0])+', '+fmt(t.local[1])+' mm · '+(!active?'Suppressed':d.count?d.count+' samples'+(d.complete?'':' · partial'):'Run motion')+'</small><div class="g-trace-options"><label><input type="checkbox" data-trace-action="visible" '+(t.visible?'checked':'')+'> Show</label><label><input type="checkbox" data-trace-action="envelope" '+(t.envelope?'checked':'')+'> Hull</label><button type="button" data-trace-action="map" '+(!active?'disabled':'')+'>'+ (map?'Clear map':'Map range')+'</button><button type="button" data-trace-action="csv" '+(!d.count&&!map?'disabled':'')+'>CSV</button></div><small>'+(map?'Grid '+map.count+' / '+map.total+' valid · hull '+fmt(map.area)+' mm²':d.count?'Path '+fmt(d.length)+' mm · hull '+fmt(d.area)+' mm²':'No solved trajectory')+'</small></div>';
 }).join(''):'<p class="g-trace-empty">Use Pick point or Add probe to create an overlay.</p>';
 const note=ge('gTraceMapStatus');if(note)note.textContent=gTraceJob?'Mapping driver range · '+gTraceJob.index+' / '+gTraceJob.total+' · click Cancel map to stop':'';
}
function gTraceInspector(t){
 const box=ge('gInspector');if(!t){box.innerHTML='<p>Select a trace.</p>';return}
 const ref=gTraceRef(t),b=gm.bodies.find(b=>b.id===t.body),d=gTraceData(gm,gr,t),active=gTraceBodyActive(gm,t);
 ge('gSelectionType').textContent='Trace point';
 box.innerHTML='<div class="g-section-title">Trace '+gEsc(t.id)+'</div><div class="g-fields">'+gInputField('Name','name',gTraceName(t),'text','class="g-fill"')+gInputField('Local X (mm)','localX',t.local[0])+gInputField('Local Y (mm)','localY',t.local[1])+'</div><p>Attached to <b>'+gEsc(b?.name||t.body)+'</b> · '+gEsc(t.body)+(active?'':' · inactive body')+'. Coordinates follow the rigid body.</p><div class="g-quick-actions"><button id="gTracePropPlot" '+(!active?'disabled':'')+'>Plot point</button><button id="gTracePropVis">'+(t.visible?'Hide':'Show')+' trace</button><button id="gTracePropHull">'+(t.envelope?'Hide':'Show')+' hull</button></div><div class="g-quick-actions"><button id="gTracePropMap" '+(!active?'disabled':'')+'>'+(gTraceMaps.has(gTraceKey(t))?'Clear map':'Map range')+'</button><button id="gTracePropCSV" '+(!d.count&&!gTraceMaps.has(gTraceKey(t))?'disabled':'')+'>Export CSV</button></div><p>'+d.count+' valid trajectory samples · '+gFmt(d.length,2)+' mm path length.</p><button class="g-remove" id="gRemove">Delete trace</button>';
 for(const field of ['name','localX','localY']){const e=ge('gf_'+field);if(e)e.onchange=()=>gTraceEdit(ref,field,e.value)}
 for(const [id,act,val] of [['gTracePropPlot','plot'],['gTracePropVis','visible',!t.visible],['gTracePropHull','envelope',!t.envelope],['gTracePropMap','map'],['gTracePropCSV','csv'],['gRemove','remove']]){const e=ge(id);if(e)e.onclick=()=>gTraceEdit(ref,act,val)}
}
function gTraceRefreshViews(){
 gLastPickClick=null;gTree();gEditInspector();gSelectionInfo();gTraceRefreshUI();gDraw();
}
function gTraceEdit(ref,action,checked){
 const i=typeof ref==='number'?ref:gTraceDefs(gm).findIndex(t=>gTraceRef(t)===ref),t=gm.traces?.[i];if(!t)return;
 const key=gTraceRef(t);
 if(action==='select'){gSelect(key);return}
 if(action==='properties'){gSelect(key);gSetSidebar('properties');return}
 if(action==='plot'){if(gTraceBodyActive(gm,t)){
  const spec={quantity:'xy',kind:'body',id:t.body,local:t.local.slice(),unit:'mm',label:gTraceName(t),key:JSON.stringify(['xy',t.body,t.local])};
  gPinCanvasPlot({specs:[spec],title:gTraceName(t),xmode:'time',style:'line'});
 }return}

 if(action==='csv'){gTraceMapSync(gm);gDownload('trajectory_'+t.body+'.csv',gTraceCSV(gm,gr,t,gTraceMaps.get(gTraceKey(t))),'text/csv;charset=utf-8');return}
 if(action==='map'){gTraceMapRange(t);return}
 if(action==='remove'){gTraceMaps.delete(gTraceKey(t));gm.traces.splice(i,1);if(gSelected===key)gSelected='model';if(gTreeHovered===key)gTreeHovered=null;if(gHoveredPick===key)gHoveredPick=null}
 else if(action==='visible'||action==='envelope'){if(t[action]===!!checked)return;t[action]=!!checked}
 else if(action==='name'){const name=String(checked||'').trim();if(!name||name.length>100){gTell('Failed','Enter a trace name (1–100 characters).');gEditInspector();return}if(name===t.name)return;t.name=name}
 else if(action==='localX'||action==='localY'){const val=Number(checked),local=t.local.slice();if(String(checked).trim()===''||!Number.isFinite(val)||Math.abs(val)>1e7){gTell('Failed','Enter a finite local coordinate in mm.');gEditInspector();return}local[action==='localX'?0:1]=val;if(gTraceDefs(gm).some(x=>x!==t&&x.body===t.body&&x.local[0]===local[0]&&x.local[1]===local[1])){gTell('Failed','A trace already exists at that body-local point.');gEditInspector();return}if(local[0]===t.local[0]&&local[1]===t.local[1])return;gTraceMaps.delete(gTraceKey(t));t.local=local}
 else return;
 gDirty=true;gRecord();gTraceRefreshViews();
}
function gTraceMapRange(t){
 gTraceMapSync(gm);const key=gTraceKey(t);
 if(gTraceMaps.delete(key)){gTraceRefreshViews();return}
 if(gTraceJob){gTraceJob=null;gTraceRefreshUI();gTell('Ready','Workspace mapping canceled.');return}
 try{
  const m=JSON.parse(JSON.stringify(gm)),config=gTraceGridConfig(m,17),iterator=gTraceGrid(m,t,17),job={model:gm,signature:gTraceGeometryKey(gm),key,index:0,total:config.total,samples:[]};
  gTraceJob=job;gTraceRefreshUI();const cancel=ge('gTraceCancelMap');if(cancel)cancel.hidden=false;
  const tick=()=>{
   if(gTraceJob!==job||gm!==job.model||gTraceGeometryKey(gm)!==job.signature||!gTraceDefs(gm).some(x=>gTraceKey(x)===job.key)){if(gTraceJob===job)gTraceJob=null;if(cancel)cancel.hidden=!gTraceJob;gTraceRefreshUI();return}
   try{
    const start=performance.now();let next;
    do{next=iterator.next();if(next.done)break;job.samples.push(next.value);job.index++}while(performance.now()-start<12);
    if(!next.done){const note=ge('gTraceMapStatus');if(note)note.textContent='Mapping driver range · '+job.index+' / '+job.total;setTimeout(tick,8);return}
    const points=job.samples.map(s=>s.point).filter(gTraceFinitePoint),hull=gTraceHull(points);gTraceMaps.set(key,{samples:job.samples,points,hull,count:points.length,total:job.total,area:gTraceArea(hull)});gTraceJob=null;
    if(cancel)cancel.hidden=true;gTraceRefreshViews();gTell('Ready','Workspace samples: '+points.length+' / '+job.total+' valid. Sampled kinematic map, not a reachability certification.');
   }catch(err){gTraceJob=null;if(cancel)cancel.hidden=true;gTraceRefreshUI();gTell('Failed',err.message)}
  };
  setTimeout(tick,0);
 }catch(e){gTell('Failed',e.message)}
}
function gBindTrace(){
 const pick=ge('gTracePick'),toggle=ge('gTraceToggle'),panel=ge('gTracePanel'),list=ge('gTraceList');if(!pick||!toggle||!panel||!list)return;
 pick.onclick=gTraceBegin;
 toggle.onclick=()=>{if(typeof gPopupRegistered==='function'&&gPopupRegistered('trace'))gPopupToggle('trace');else{panel.hidden=!panel.hidden;gTraceRefreshUI()}};
 ge('gTraceClose').onclick=()=>{if(typeof gPopupRegistered==='function'&&gPopupRegistered('trace'))gPopupClose('trace');else{panel.hidden=true;gTraceRefreshUI()}toggle.focus?.()};
 ge('gTraceAddProbe').onclick=()=>{const b=gm.bodies.find(b=>b.id===gm.probe),p=gm.probeLocal||b?.markers?.find(v=>v.id===gm.probeMarker);if(b)gTraceAdd(b.id,Array.isArray(p)?p:p?[p.x,p.y]:[0,0]);};
 ge('gTracePickAnother').onclick=gTraceBegin;
 ge('gTraceCancelMap').onclick=()=>{gTraceJob=null;ge('gTraceCancelMap').hidden=true;gTraceRefreshUI();gTell('Ready','Workspace mapping canceled.')};
 list.onclick=e=>{const b=e.target.closest?.('button[data-trace-action]');if(b)gTraceEdit(b.closest('[data-trace-ref]').dataset.traceRef,b.dataset.traceAction)};
 list.onchange=e=>{const b=e.target.closest?.('input[data-trace-action]');if(b)gTraceEdit(b.closest('[data-trace-ref]').dataset.traceRef,b.dataset.traceAction,b.checked)};
 panel.addEventListener?.('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){if(typeof gPopupRegistered==='function'&&gPopupRegistered('trace'))gPopupClose('trace');else{panel.hidden=true;gTraceRefreshUI()}toggle.focus?.()}});
 gTraceRefreshUI();
}
