"use strict";
/* Object-first signal selection. Bind explicit immutable channel definitions;
 * this editor never changes the model probe, geometry, or solver settings. */
function gPlotSourceCatalog(m){
 const catalog=[{ref:'model',name:'Simulation / environment',group:'Model'}];
 const add=(ref,name,group)=>catalog.push({ref,name,group});
 const active=(kind,list,idKey='id')=>(list||[]).filter(o=>!gIsSuppressed(m,kind+':'+o[idKey]));
 const jointName=id=>m.joints.find(j=>j.id===id)?.name||id;
 for(const t of gMeasureDefs(m))if(gMeasureActive(m,t))add('measure:'+t.id,gMeasureName(t,m)+' · '+t.id,'Measurements');
 for(const b of gActiveBodies(m))add('body:'+b.id,(b.name||b.id)+' · '+b.id,'Bodies');
 for(const t of gTraceDefs(m))if(gTraceBodyActive(m,t))add('trace:'+t.id,gTraceName(t,m)+' · '+t.id,'Point traces');
 for(const j of gActiveJoints(m))add('joint:'+j.id,(j.name||j.id)+' · '+j.id+' ('+j.type+')','Joints');
 for(const d of gDriveList(m))add('drive:'+d.joint,(d.name||jointName(d.joint)+' motion')+' · '+d.joint,'Motion');
 const p=m.physics||{};
 for(const [kind,key,title] of [['load','loads','Applied load'],['effort','efforts','Joint effort'],['resistance','resistances','Resistance'],['spring','springs','Joint spring'],['stop','stops','Travel stop'],['connector','connectors','Connector'],['contact','contacts','Contact'],['gear','gears','Transmission']]){
  const byJoint=['effort','resistance','spring','stop'].includes(kind),idKey=byJoint?'joint':'id';
  for(const o of active(kind,p[key],idKey)){
   const id=o[idKey];add(kind+':'+id,(o.name||title+(byJoint?' · '+jointName(id):''))+' · '+id,kind==='gear'?'Transmissions':'Loads & elements');
  }
 }
 return catalog;
}
function gPlotCanonicalSource(ref){return ref==='physics'||ref==='drive'? 'model':ref||'model'}
function gPlotSignalKey(s){
 if(!s)return '';
 if(s.kind==='derived')return s.key;
 return JSON.stringify([s.quantity,s.id||'',s.kind==='body'&&!gAdvBodyWideChannels.includes(s.quantity)?s.local||[0,0]:null]);
}
function gPlotSourceSignals(m,ref,local=null){
 ref=gPlotCanonicalSource(ref);
 if(!gPlotSourceCatalog(m).some(o=>o.ref===ref))return [];
 const [kind,id]=ref.split(':'),groups=[],seen=new Set();
 const isBody=kind==='body'||kind==='trace';
 const trace=kind==='trace'?gTraceByRef(m,ref):null;
 const bodyId=trace?.body||id;
 const point=trace?.local||(Array.isArray(local)&&local.length===2&&local.every(Number.isFinite)?local:[0,0]);
 const add=(group,s)=>{
  if(!s)return;
  // Do not list properties of elements that have not been created. Forces and
  // diagnostics remain available for the appropriate analysis mode.
  if(s.kind==='joint'&&['joint','drive'].includes(kind)){
   const q=s.quantity,p=m.physics||{},has=(key,k)=>p[key]?.some(o=>o.joint===s.id&&!gIsSuppressed(m,k+':'+s.id));
   if(q.startsWith('controller')&&!p.efforts?.some(o=>o.joint===s.id&&o.controller&&!gIsSuppressed(m,'effort:'+s.id)))return;
   if(q.startsWith('spring')&&!has('springs','spring')||q.startsWith('stop')&&!has('stops','stop')||q.startsWith('resistance')&&!has('resistances','resistance')||q==='appliedJointEffort'&&!has('efforts','effort'))return;
  }
  // Body-wide quantities have no point-dependent identity. Origin is the
  // canonical location for them, even if a saved marker is selected.
  if(isBody&&s.kind==='body')s=gAdvBoundSpec(m,s.quantity,bodyId,gAdvBodyWideChannels.includes(s.quantity)?[0,0]:point);
  if(!gAdvResolvedSpec(m,s))return;
  const key=gPlotSignalKey(s);if(seen.has(key))return;seen.add(key);groups.push({group,spec:s});
 };
 if(kind==='model')for(const q of ['sampleTime','sampleInput','sampleFrame'])add('Sample coordinates',gAdvBoundSpec(m,q));
 // Keep the existing curated, engineering-specific groups and then add any
 // registered compatible channels not present in the older Measure menu.
 for(const [group,specs] of gMeasureDirectGroups(ref,m))for(const s of specs)add(group,s);
 const allKinds=kind==='model'?['model']:kind==='body'||kind==='trace'?['body']:kind==='joint'||kind==='drive'?['joint','driver']:['gear','connector','contact','load'].includes(kind)?[kind]:[];
 for(const [q,info] of Object.entries(gAdvChannels)){
  const targetKind=info[2],targetId=targetKind==='body'?bodyId:id;
  if(!allKinds.includes(targetKind))continue;
  if(targetKind!=='model'&&!gAdvPickerTargets(m,q).some(o=>o.id===targetId))continue;
  // A circular-pair contact has a second contact moment; a plane contact does not.
  if(q==='contactTorqueB'&&m.physics?.contacts?.find(o=>o.id===id)?.type!=='circle-circle')continue;
  add('Other results',gAdvBoundSpec(m,q,targetKind==='model'?'':targetId,isBody?point:null));
 }
 return groups;
}
function gPlotAssign(axis,raw){
 gAdvSyncModel();
 const s=raw&&gAdvResolvedSpec(gm,raw);
 if(!s||!['x','y'].includes(axis)||axis==='x'&&s.quantity==='xy')return false;
 if(axis==='x'){
  // Standard clocks preserve existing CSV column conventions; everything else
  // uses the same sampled scalar stream as a Y curve.
  const mode={sampleTime:'time',sampleInput:'input',sampleFrame:'frame'}[s.quantity];
  if(mode){gAdvXAxisSpec=null;ge('gPlotX').value=mode;gPlotRefresh()}
  else if(!gAdvSetXSpec(s,true))return false;
 }else{
  if(gAdvPinned.length>=12||gAdvPinned.some(p=>gPlotSignalKey(p)===gPlotSignalKey(s)))return false;
  gAdvPinned.push(JSON.parse(JSON.stringify(s)));gAdvExplicitY=true;gPlotRefresh();
 }
 return true;
}
let gPlotSourceRef='model',gPlotSourceLocal=[0,0],gPlotSourceModel=null,gPlotSignalRows=[],gPlotSignalHTML='',gPlotCatalogHTML='';
function gPlotSourceReset(ref=gSelected){
 gPlotSourceModel=gm;gPlotSourceRef=gPlotCanonicalSource(ref);gPlotSourceLocal=[0,0];
 const search=ge('gPlotSignalSearch');if(search)search.value='';const list=ge('gPlotSignalList');if(list)list.scrollTop=0;
 gPlotSignalHTML='';gPlotCatalogHTML='';
 const feedback=ge('gPlotSignalFeedback');if(feedback)feedback.textContent='Set X or add a Y curve. Units are shown beside each signal.';
}
function gPlotSourceOpen(){return !!ge('gResultDock')?.classList?.contains('g-results-config-open')&&(!ge('gResultDock').hidden)}
function gPlotSourceChoose(ref){
 ref=gPlotCanonicalSource(ref);
 if(!gPlotSourceCatalog(gm).some(o=>o.ref===ref))return false;
 if(gPlotSourceModel!==gm||gPlotSourceRef!==ref){
  gPlotSourceReset(ref);gPlotSourceSync();
 }else gPlotSourceSync();
 return true;
}
function gPlotAcceptSelection(ref){
 // Object selection remains an inspection action. Only the open builder
 // follows selections; already assigned X/Y channels do not change.
 if(gPlotSourceOpen()&&!ge('gResultDock').classList.contains('g-popup-minimized'))gPlotSourceChoose(ref);
}
function gPlotOpenObject(ref){
 if(!gPlotSourceCatalog(gm).some(o=>o.ref===gPlotCanonicalSource(ref)))return false;
 if(!gPopupIsOpen('plot')){
  if(!gOpenPlotSetup(ref))return false;
 }else{
  gPopupOpen('plot');gPlotShowSetup(true);
 }
 return gPlotSourceChoose(ref);
}
function gPlotSourceSync(){
 const el=ge('gPlotSource'),list=ge('gPlotSignalList'),summary=ge('gPlotAxisSummary');
 if(!el||!list||!summary||!gPlotSourceOpen())return;
 if(gPlotSourceModel!==gm)gPlotSourceReset(gSelected);
 const catalog=gPlotSourceCatalog(gm);
 if(!catalog.some(o=>o.ref===gPlotSourceRef)){gPlotSourceRef='model';gPlotSourceLocal=[0,0]}
 const groupMap=new Map();
 for(const o of catalog){if(!groupMap.has(o.group))groupMap.set(o.group,[]);groupMap.get(o.group).push(o)}
 const options=[...groupMap].map(([group,items])=>'<optgroup label="'+gEsc(group)+'">'+items.map(o=>'<option value="'+gEsc(o.ref)+'">'+gEsc(o.name)+'</option>').join('')+'</optgroup>').join('');
 if(gPlotCatalogHTML!==options){el.innerHTML=options;gPlotCatalogHTML=options}
 if(el.value!==gPlotSourceRef)el.value=gPlotSourceRef;
 const selected=ge('gPlotSelectedSource');if(selected)selected.disabled=!catalog.some(o=>o.ref===gPlotCanonicalSource(gSelected))||gPlotCanonicalSource(gSelected)===gPlotSourceRef;
 const field=ge('gPlotSourcePointField'),point=ge('gPlotSourcePoint'),body=gPlotSourceRef.startsWith('body:');
 if(field)field.hidden=!body;
 if(body&&point){
  const id=gPlotSourceRef.slice(5),choices=gAdvXAxisPointChoices(gm,id);
  if(!choices.some(p=>JSON.stringify(p.local)===JSON.stringify(gPlotSourceLocal)))gPlotSourceLocal=[0,0];
  gAdvPickerOptions(point,choices.map(p=>({value:JSON.stringify(p.local),label:p.name})),JSON.stringify(gPlotSourceLocal));
 }
 const mode=gAdvXMode(),s=gAdvXAxisSpec,axis=mode==='channel'?(gAdvResolvedSpec(gm,s)||s):gAdvBoundSpec(gm,{time:'sampleTime',input:'sampleInput',frame:'sampleFrame'}[mode]);
 const label=axis?axis.label+' ['+axis.unit+']'+(mode==='channel'&&!gAdvResolvedSpec(gm,s)?' · unavailable':''):'Time [s]';
 summary.textContent=label;summary.title=label;
 const time=ge('gPlotTimeX');if(time)time.disabled=mode==='time';
 const search=(ge('gPlotSignalSearch')?.value||'').trim().toLowerCase(),words=search.split(/\s+/).filter(Boolean);
 const rows=gPlotSourceSignals(gm,gPlotSourceRef,body?gPlotSourceLocal:null);
 gPlotSignalRows=rows.filter(({group,spec:s})=>words.every(w=>(group+' '+s.label+' '+s.unit+' '+s.quantity+' '+(gAdvChannels[s.quantity]?.[0]||'')).toLowerCase().includes(w)));
 const ykeys=new Set(gAdvPinned.map(gPlotSignalKey)),xkey=gPlotSignalKey(axis);
 let last='',html='';
 for(const [i,{group,spec:s}] of gPlotSignalRows.entries()){
  const key=gPlotSignalKey(s),name=gAdvChannels[s.quantity]?.[0]||s.label,isX=key===xkey,hasY=ykeys.has(key),xDisabled=s.quantity==='xy'||isX,yDisabled=hasY||gAdvPinned.length>=12;
  if(group!==last){last=group;html+='<div class="g-signal-group">'+gEsc(group)+'</div>'}
  html+='<div class="g-signal-row"><span class="g-signal-name" title="'+gEsc(s.label)+'">'+gEsc(name)+'</span><small>'+gEsc(s.unit)+'</small><button type="button" data-plot-signal="'+i+'" data-axis="x" aria-label="'+gEsc('Set X: '+name+' ['+s.unit+']')+'" title="'+gEsc(s.quantity==='xy'?'Spatial trajectory is an XY pair, not a scalar':isX?'Already the X axis':'Set horizontal axis')+'" '+(xDisabled?'disabled':'')+(isX?' class="g-signal-assigned" aria-pressed="true"':'')+'>X'+(isX?' ✓':'')+'</button><button type="button" data-plot-signal="'+i+'" data-axis="y" aria-label="'+gEsc('Add Y: '+name+' ['+s.unit+']')+'" title="'+gEsc(hasY?'Already a Y curve':gAdvPinned.length>=12?'12 curve limit':'Add vertical curve')+'" '+(yDisabled?'disabled':'')+(hasY?' class="g-signal-assigned" aria-pressed="true"':'')+'>'+(hasY?'Y ✓':'+ Y')+'</button></div>';
 }
 if(!html)html='<p class="g-signal-empty">'+(rows.length?'No matching signals. Try a different search.':'No compatible signals for this object.')+'</p>';
 if(gPlotSignalHTML!==html){
  const scroll=list.scrollTop,focused=list.contains?.(document.activeElement)?document.activeElement:null,idx=focused?.dataset?.plotSignal,side=focused?.dataset?.axis;
  list.innerHTML=html;gPlotSignalHTML=html;list.scrollTop=scroll;
  if(idx!==undefined&&side)list.querySelector?.('[data-plot-signal="'+idx+'"][data-axis="'+side+'"]:not(:disabled)')?.focus({preventScroll:true});
 }
 const count=ge('gPlotSignalCount');if(count)count.textContent=gPlotSignalRows.length+' / '+rows.length;
}
function gBindPlotSourcePicker(){
 const el=ge('gPlotSource'),list=ge('gPlotSignalList');if(!el||!list||el._gPlotBound)return;el._gPlotBound=true;
 el.onchange=()=>gPlotSourceChoose(el.value);
 ge('gPlotSelectedSource').onclick=()=>gPlotSourceChoose(gSelected);
 ge('gPlotSourcePoint').onchange=e=>{try{gPlotSourceLocal=JSON.parse(e.target.value);gPlotSourceSync()}catch(_){}};
 ge('gPlotSignalSearch').oninput=()=>{gPlotSignalHTML='';list.scrollTop=0;gPlotSourceSync()};
 ge('gPlotTimeX').onclick=()=>gPlotAssign('x',gAdvBoundSpec(gm,'sampleTime'));
 list.onclick=e=>{
  const b=e.target.closest?.('[data-plot-signal]');if(!b||b.disabled)return;
  const s=gPlotSignalRows[Number(b.dataset.plotSignal)]?.spec,axis=b.dataset.axis;
  if(gPlotAssign(axis,s))ge('gPlotSignalFeedback').textContent=(axis==='x'?'X axis: ':'Added Y: ')+s.label+' ['+s.unit+']';
 };
}
