"use strict";
/* V20: dedicated force-analysis task window. This is a non-modal view of the
   existing model, solver, plot and report APIs, not a second force solver. */
const gForceWindowId='force-analysis';
let gForceWindow=null,gForceView='setup',gForceSetupRef='',gForceResultRef='',gForceCache=null,gForceFollow=true;
const gForceModes=[
 ['auto','Automatic','Prescribed motion with loads → inverse dynamics; free coordinates → forward dynamics.'],
 ['kinematics','Kinematics','Motion only. No equilibrium loads or reaction solution.'],
 ['quasistatic','Quasi-static','Balance forces at prescribed configurations; inertia omitted.'],
 ['inverse','Inverse dynamics','Prescribe motion; calculate required actuator effort and reaction loads.'],
 ['forward','Forward dynamics','Integrate acceleration from loads and mass, enforcing independent prescribed motions.']
];
function gForceTargets(m,setup=false){
 const body=gActiveBodies(m).filter(b=>b.id!=='G').map(b=>({ref:'body:'+b.id,name:b.name,group:'Moving bodies'}));
 const joint=gActiveJoints(m).filter(j=>!setup||j.type!=='F').map(j=>({ref:'joint:'+j.id,name:j.name+' · '+j.type,group:'Joints'}));
 if(setup)return [...body,...joint];
 const p=m.physics||{},name=(id,kind)=>((kind==='joint'?m.joints:m.bodies).find(x=>x.id===id)?.name||id),list=(key,kind,group,label,idKey='id')=>(p[key]||[]).filter(v=>!gIsSuppressed(m,kind+':'+v[idKey])).map(v=>({ref:kind+':'+v[idKey],name:label(v),group}));
 return [...joint,...body,...gDriveList(m).map(d=>({ref:'drive:'+d.joint,name:name(d.joint,'joint')+' · motion',group:'Prescribed actuators'})),
 ...list('loads','load','Applied loads',v=>(v.name||v.id)+' · '+name(v.body,'body')),
 ...list('efforts','effort','Applied / feedback actuators',v=>name(v.joint,'joint')+(v.controller?' · PD servo':' · effort'),'joint'),
 ...list('resistances','resistance','Joint resistance',v=>name(v.joint,'joint')+' · resistance','joint'),
 ...list('springs','spring','Joint springs',v=>name(v.joint,'joint')+' · spring','joint'),
 ...list('stops','stop','Travel stops',v=>name(v.joint,'joint')+' · stop','joint'),
 ...list('connectors','connector','Axial elements',v=>v.name||v.id),
 ...list('gears','gear','Ideal transmissions',v=>v.name||v.id),
 ...list('contacts','contact','Compliant contact',v=>v.name||v.id),
 {ref:'model',name:'Energy & power',group:'Assembly'}];
}
function gForceOptions(targets){
 const groups=new Map();
 for(const t of targets){if(!groups.has(t.group))groups.set(t.group,[]);groups.get(t.group).push(t)}
 return [...groups].map(([group,items])=>'<optgroup label="'+gEsc(group)+'">'+items.map(t=>'<option value="'+gEsc(t.ref)+'">'+gEsc(t.name)+'</option>').join('')+'</optgroup>').join('');
}
function gForceSpecifications(m,ref){
 const [kind,id]=String(ref).split(':'),j=m.joints.find(j=>j.id===id),bind=(q,target=id)=>gAdvBoundSpec(m,q,target);
 const entries=(rows)=>rows.map(([q,label,target])=>({spec:bind(q,target??id),label})).filter(v=>v.spec&&gAdvResolvedSpec(m,v.spec));
 switch(kind){
 case 'joint':
  return entries([['jointTotalF','Transmitted resultant'],['jointTotalFx','Transmitted X · world'],['jointTotalFy','Transmitted Y · world'],['jointF','Ideal reaction resultant'],['jointTotalCouple','Transmitted couple'],...(j?.type==='P'?[['jointAxial','Guide axial force'],['jointTransverse','Guide normal force']]:j?.type==='R'&&j.bearing?[['jointBearingPressure','Nominal pin pressure'],['jointPinShearStress','Nominal pin shear']]:[]),...(gDriveList(m).some(d=>d.joint===id)?[['driverEffort','Additional drive effort'],['driverTotalEffort','Total drive effort']]:[])]);
 case 'body':return entries([['forceMag','Known force resultant'],['forceX','Known force X'],['forceY','Known force Y'],['torque','Known moment · origin'],['netForceMagnitude','Net inertial force'],['netMomentCOM','Net inertial moment · COM']]);
 case 'drive':return entries([['driverEffort','Additional prescribed effort'],['driverTotalEffort','Total drive effort'],['driverPower','Prescribed drive power']]);
 case 'load':return entries([['loadForce','Applied force magnitude'],['loadFx','Applied X · world'],['loadFy','Applied Y · world'],['loadTorque','Applied torque']]);
 case 'effort':return entries([['appliedJointEffort','Applied effort'],...((m.physics.efforts||[]).find(e=>e.joint===id)?.controller?[['controllerEffort','Delivered PD effort'],['controllerCommand','Requested PD effort'],['controllerError','Position error'],['controllerPower','PD power'],['controllerSaturation','Servo saturation']]:[])]);
 case 'resistance':return entries([['resistanceEffort','Resistance effort'],['resistancePower','Dissipative power']]);
 case 'spring':return entries([['springEffort','Spring effort'],['springPotential','Stored energy'],['springPower','Spring power']]);
 case 'stop':return entries([['stopEffort','Stop effort'],['stopPenetration','Penetration'],['stopPotential','Stored energy'],['stopDampingPower','Damping power']]);
 case 'connector':return entries([['connectorEffort','Signed axial effort'],['connectorTension','Tension'],['connectorFx','Force X on B'],['connectorFy','Force Y on B'],['connectorPower','Connector power'],['connectorPotential','Stored energy']]);
 case 'contact':return entries([['contactNormalForce','Normal force'],['contactFrictionForce','Tangential force'],['contactResultant','Resultant on A'],['contactPenetration','Penetration'],['contactPower','Contact power'],['contactFrictionPower','Friction power']]);
 case 'gear':{
  // The transmission-specific measurement registry is authoritative. This
  // accommodates R/R gear & belt couplings and an R/P cam with distinct units.
  const k=m.physics.gears.find(c=>c.id===id)?.kind||'gear';
  const groups=typeof gMeasureDirectGroups==='function'?gMeasureDirectGroups(ref,m):[];
  const channels=groups.flatMap(g=>g[1]).filter(s=>s.kind==='gear'&&['N','N·m','W'].includes(s.unit)&&!(k==='cam'&&s.quantity==='gearTorqueB'));
  if(channels.length)return channels.map(spec=>({spec,label:gAdvChannels[spec.quantity]?.[0]||spec.label}));
  return entries([['gearTorqueA','Shaft A torque'],...(k==='cam'?[]:[['gearTorqueB','Shaft B torque']]),['gearPowerA','Power at A'],['gearPowerB','Power at B']]);
 }
 case 'model':return entries([['powerDriver','Drive power',''],['powerExternal','Known external power',''],['powerResistance','Resistance power',''],['powerBalance','Power balance error',''],['kinetic','Kinetic energy',''],['potential','Potential energy',''],['energyTotal','Mechanical energy','']]);
 default:return [];
 }
}
function gForceResultData(m,r,p,items){
 const frames=r?.frames||[],n=frames.length,pf=p?.frames||[],valid=frames.map((f,i)=>!!(f?.ok&&pf[i]?.ok&&(pf[i].mode||p.mode)!=='kinematics'&&p.mode!=='kinematics')),solved=valid.filter(Boolean).length;
 let records=[];
 if(solved&&items.length)records=gAdvData(m,r,p,items.map(v=>v.spec),'time').records;
 const rows=items.map((v,index)=>{
  const record=records[index],values=frames.map((_,i)=>valid[i]&&Number.isFinite(record?.values[i])?record.values[i]:NaN);
  let peak=null,count=0;
  for(let i=0;i<n;i++)if(Number.isFinite(values[i])){count++;if(!peak||Math.abs(values[i])>Math.abs(peak.value))peak={value:values[i],frame:i}}
  return {...v,note:record?.note||'',values,peak,count};
 });
 return {n,solved,rows,mode:p?.mode,partial:r?.complete===false||p?.complete===false||solved<n};
}
function gForceModeNote(m){
 const mode=gResolvedPhysicsMode(m),desc=gForceModes.find(v=>v[0]===mode)?.[2]||'';
 return (m.physics.mode==='auto'?'Auto → '+gPhysicsLabel(mode)+'. ':'')+desc;
}
function gForceSummary(data){
 if(!data.n)return 'Not calculated. Configure the model and Run.';
 if(data.mode==='kinematics')return 'Kinematics only. Select a force-analysis mode and Run.';
 if(!data.solved)return 'No valid dynamic equilibrium samples. Review solver messages.';
 const usable=data.rows.some(row=>row.count>0);
 return data.solved+' / '+data.n+' valid force frames'+(data.partial?' · partial result':'')+'. '+(usable?'Missing or non-unique values stay blank.':'No identifiable channel for this target.');
}
function gForceFormat(v){return Number.isFinite(v)?gAdvFormat(v):'—'}
function gForceClose(){gPopupClose(gForceWindowId)}
function gForceMessage(text,error=false){
 const el=ge('mwForceInline');if(!el)return;
 if(typeof gNoticeInline==='function')gNoticeInline(el,text,error?'error':'','force');else el.textContent=text;
}
function gForceTry(fn){try{fn();gForceMessage('')}catch(e){gForceMessage(e.message,true)}}
function gForceEdit(mutator,note){gEngCommit(mutator,note);gForceRefresh()}
function gForceSelection(ref){
 const id=String(ref).split(':')[1],kind=ref.split(':')[0];
 return kind==='body'?gActiveBodies(gm).find(b=>b.id===id&&id!=='G'):kind==='joint'?gActiveJoints(gm).find(j=>j.id===id):null;
}
function gForceChangeTab(tab){
 gForceView=tab;ge('mwForceSetup').hidden=tab!=='setup';ge('mwForceResults').hidden=tab!=='results';
 ge('mwForceSetupTab').setAttribute('aria-pressed',String(tab==='setup'));ge('mwForceResultsTab').setAttribute('aria-pressed',String(tab==='results'));
 gForceSyncFollow();gForceRefresh();
}
function gForceSetOptions(el,targets,previous,prefer=''){
 const key=JSON.stringify(targets);
 if(el.dataset.forceKey!==key){el.innerHTML=gForceOptions(targets);el.dataset.forceKey=key}
 const next=targets.some(v=>v.ref===prefer)?prefer:targets.some(v=>v.ref===previous)?previous:targets[0]?.ref||'';
 el.value=next;el.disabled=!next;return next;
}
function gForceUpdateSetup(){
 const p=gm.physics,el=ge('mwForceMode');if(el.value!==p.mode)el.value=p.mode;
 ge('mwForceModeNote').textContent=gForceModeNote(gm);
 ge('mwForceGravity').value=p.gravity[0]===0&&p.gravity[1]===-9.80665?'earth':p.gravity[0]===0&&p.gravity[1]===0?'off':'custom';
 ge('mwForceGravityValue').textContent='X '+gForceFormat(p.gravity[0])+' · Y '+gForceFormat(p.gravity[1])+' m/s²';
 gForceSetupRef=gForceSetOptions(ge('mwForceSetupTarget'),gForceTargets(gm,true),gForceSetupRef);
 const o=gForceSelection(gForceSetupRef),isBody=gForceSetupRef.startsWith('body:')&&!!o,isJoint=gForceSetupRef.startsWith('joint:')&&!!o;
 ge('mwForceBodyActions').hidden=!isBody;ge('mwForceJointActions').hidden=!isJoint;ge('mwForceEmptyTarget').hidden=!!o;
 ge('mwForceTargetInfo').textContent=isBody?'Mass '+gForceFormat(o.mass)+' kg · Izz '+gForceFormat(o.inertia)+' kg·m²':isJoint?'R: moment (N·m) · P: axial force (N).':'Add a body or joint in the assembly.';
 const count=(arr,kind,id='id')=>(arr||[]).filter(x=>!gIsSuppressed(gm,kind+':'+x[id])).length;
 const loads=count(p.loads,'load'),efforts=count(p.efforts,'effort','joint'),res=count(p.resistances,'resistance','joint');
 const passive=count(p.springs,'spring','joint')+count(p.connectors,'connector')+count(p.stops,'stop','joint')+count(p.contacts,'contact');
 ge('mwForceInputSummary').textContent=loads+' body loads · '+efforts+' joint efforts · '+res+' resistances · '+passive+' passive elements';
 ge('mwForceRun').disabled=typeof gRunJob!=='undefined'&&!!gRunJob;
}
function gForceRefreshResults(full=true){
 const stale=!gForceCache||gForceCache.m!==gm||gForceCache.r!==gr||gForceCache.p!==gp||gForceCache.ref!==gForceResultRef;
 if(full||stale){
 gForceResultRef=gForceSetOptions(ge('mwForceResultTarget'),gForceTargets(gm),gForceResultRef);
 const items=gForceSpecifications(gm,gForceResultRef),signature=items.map(v=>v.spec.key).join(';');
 if(stale||gForceCache.signature!==signature){
  const data=gForceResultData(gm,gr,gp,items);gForceCache={m:gm,r:gr,p:gp,ref:gForceResultRef,signature,data};
  const tbody=ge('mwForceResultRows');
  tbody.innerHTML=data.rows.length?data.rows.map((row,i)=>'<tr><th scope="row" title="'+gEsc(row.note)+'">'+gEsc(row.label)+' <small>'+gEsc(row.spec.unit)+'</small></th><td data-force-current="'+i+'">—</td><td>'+(row.peak?'<button class="mw-force-peak" type="button" data-force-peak="'+row.peak.frame+'" title="Seek frame '+(row.peak.frame+1)+' · '+row.count+' valid samples">'+gEsc(gForceFormat(row.peak.value))+'</button>':'—')+'</td><td class="mw-force-plotcell"><button type="button" data-force-plot="'+i+'" title="Create a graph of '+gEsc(row.label)+'" '+(!row.count?'disabled':'')+' aria-label="Plot '+gEsc(row.label)+'"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2v12h12M3.5 10l3-3 3 2 4-5"/></svg></button></td></tr>').join(''):'<tr><td class="mw-force-empty" colspan="4">No applicable force channels.</td></tr>';
  ge('mwForceResultNote').textContent=gForceSummary(data);
  ge('mwForcePlotAll').disabled=ge('mwForceMeterAll').disabled=!data.rows.some(v=>v.count);
  const joint=gForceResultRef.startsWith('joint:')?gForceSelection(gForceResultRef):null;
  ge('mwForceBearing').hidden=joint?.type!=='R';ge('mwForceBearing').textContent=joint?.bearing?'Edit pin dimensions':'Set pin dimensions';
  ge('mwForceBearingNote').hidden=joint?.type!=='R';ge('mwForceBearingNote').textContent=joint?.bearing?'Pin pressure and shear are nominal averages, not contact stress or FEA.':'Specify pin diameter, engagement length and shear planes for pressure/shear estimates.';
 }
 }
 const data=gForceCache.data;
 ge('mwForceFrameLabel').textContent=data.n?'Frame '+(gi+1)+' / '+data.n:'No result frames';
 for(const el of ge('mwForceResultRows').querySelectorAll('[data-force-current]')){
  const v=data.rows[Number(el.dataset.forceCurrent)]?.values[gi];el.textContent=gForceFormat(v);
 }
 ge('mwForceOverlay').value=gEngineeringVectors==='reaction'||gEngineeringVectors==='jointwrench'||gEngineeringVectors==='force'?gEngineeringVectors:'none';
 ge('mwForceScope').value=gEngineeringVectorScope;
 ge('mwForceLoads').checked=gShowLoads;
}
function gForceRefresh(full=true){
 if(!gForceWindow||!gPopupIsOpen(gForceWindowId)||!gm?.physics)return;
 // Keep form / target identity stable; no row rebuild during ordinary playback.
 if(full)gForceUpdateSetup();if(gForceView==='results')gForceRefreshResults(full);
}
function gForcePin(index=null,display='graph'){
 gForceRefreshResults();const rows=gForceCache?.data?.rows||[];
 const chosen=index===null?rows.filter(row=>row.count):rows[index]?.count?[rows[index]]:[];
 if(!chosen.length)return;
 const t=gForceTargets(gm).find(t=>t.ref===gForceResultRef);
 const id=gPinCanvasPlot({specs:chosen.map(v=>v.spec),title:(index===null?'Force analysis · '+(t?.name||'Assembly'):chosen[0].spec.label).slice(0,120),xmode:'time',display});
 if(id)gForceClose();
}
function gForceOpenInspector(ref){
 if(!ref)return;gForceClose();gOpenSettings(ref);
 if(ref.startsWith('body:')){const el=ge('gInspector')?.querySelector('.g-mass-properties');if(el){el.open=true;el.scrollIntoView?.({block:'nearest'})}}
 else if(ref.startsWith('joint:')){const e=ge('gBearingDetails');if(e){e.open=true;e.scrollIntoView?.({block:'nearest'})}}
}
function gForceSyncFollow(){
 for(const id of ['mwForceFollowSetup','mwForceFollowResults']){const e=ge(id);if(e)e.checked=gForceFollow}
}
function gForceAcceptSelection(ref){
 if(!gForceFollow||!gForceWindow||!gPopupIsOpen(gForceWindowId)||ref==='model')return;
 const setup=gForceTargets(gm,true),results=gForceTargets(gm);
 let changed=false;
 if(setup.some(v=>v.ref===ref)&&gForceSetupRef!==ref){gForceSetupRef=ref;changed=true}
 if(results.some(v=>v.ref===ref)&&gForceResultRef!==ref){gForceResultRef=ref;gForceCache=null;changed=true}
 if(changed)gForceRefresh();
}
function gForceWorkspaceModelLoaded(){gForceSetupRef='';gForceResultRef='';gForceCache=null;if(gForceWindow)gForceClose()}
function gForceTargetUseSelection(){
 const list=gForceTargets(gm,gForceView==='setup'),ref=gSelected;
 if(!list.some(v=>v.ref===ref)){gForceMessage('Select an active target supported by this view.',true);return}
 if(gForceView==='setup'){gForceSetupRef=ref;gForceResultRef=ref}else gForceResultRef=ref;gForceFollow=true;gForceSyncFollow();gForceCache=null;gForceRefresh();gForceMessage('');
}
function gForceHandleAction(action){
 const ref=gForceSetupRef,o=gForceSelection(ref);
 if(action==='settings'){gForceClose();gOpenSettings('physics');return}
 if(action==='pick'){gForceClose();gEditorMode('force',false);if(ref.startsWith('body:')&&o){gFilter=o.id;gTaskUI()}return}
 if(action==='mass'){if(o)gForceOpenInspector(ref);return}
 if(action==='run'){gForceChangeTab('results');gStartRun(false);return}
 if(action==='profile'){gForceClose();gEngOpen('profile');return}
 if(!o)return;
 gForceClose();
 if(action==='force'){if(typeof gBeginBodyLoad==='function')gBeginBodyLoad(o.id,[o.comX||0,o.comY||0],'force');else gCreateBodyLoad(o.id,[o.comX||0,o.comY||0],'force')}
 if(action==='torque'){if(typeof gBeginBodyLoad==='function')gBeginBodyLoad(o.id,[0,0],'torque');else gCreateBodyLoad(o.id,[0,0],'torque')}
 if(action==='effort'){if(typeof gBeginJointLoad==='function')gBeginJointLoad(o.id,'effort');else gCreateJointLoad(o.id)}
 if(action==='resistance'){if(typeof gBeginJointLoad==='function')gBeginJointLoad(o.id,'resistance');else gCreateResistance(o.id)}
 if(action==='servo')gEngOpen('servo',o.id);
 if(action==='motion')gOpenJointMotion(o.id);
}
function gForceEnsure(){
 if(gForceWindow)return gForceWindow;
 if(typeof gPopupRegister!=='function')return null;
 const panel=document.createElement('section');panel.id='mwForceWindow';panel.className='mw-force-window';panel.setAttribute('role','region');panel.setAttribute('aria-label','Force analysis');
 panel.innerHTML='<header class="g-popup-header"><button type="button" class="g-popup-handle" id="mwForceHandle" title="Drag to move; arrow keys reposition"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 6h10M5 10h10M5 14h10"/></svg><span>Force analysis</span></button><div class="g-popup-actions"><button type="button" id="mwForceMinimize" class="g-window-min" aria-label="Minimize">−</button><button type="button" id="mwForceClose" class="g-window-close" aria-label="Close force analysis">×</button></div></header>'+
 '<nav class="mw-force-nav" aria-label="Force analysis tasks"><button id="mwForceSetupTab" type="button" aria-pressed="true">1 · Set up</button><button id="mwForceResultsTab" type="button" aria-pressed="false">2 · Evaluate results</button></nav>'+
 '<div class="g-popup-body mw-force-content">'+
 '<section id="mwForceSetup"><div class="mw-force-section"><h3>Analysis method</h3><label for="mwForceMode">Mode</label><select id="mwForceMode">'+gForceModes.map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join('')+'</select><p id="mwForceModeNote" class="mw-force-note"></p><div class="mw-force-pair"><label for="mwForceGravity">Gravity</label><select id="mwForceGravity"><option value="off">Off</option><option value="earth">Earth · −Y</option><option value="custom">Custom vector…</option></select></div><small id="mwForceGravityValue" class="mw-force-note"></small></div>'+
 '<div class="mw-force-section"><h3>Apply loading</h3><div class="mw-force-selectline"><label class="mw-force-grow"><span>Target</span><select id="mwForceSetupTarget"></select></label><button type="button" class="mw-force-use" data-force-use>Use selection</button></div><label class="mw-force-check"><input type="checkbox" id="mwForceFollowSetup" checked> Follow canvas / tree selection</label><p class="mw-force-note" id="mwForceTargetInfo"></p><div id="mwForceBodyActions" class="mw-force-actions"><button type="button" data-force-action="pick">Force at point…</button><button type="button" data-force-action="force">Force at COM</button><button type="button" data-force-action="torque">Torque</button><button type="button" data-force-action="mass">Mass properties…</button></div><div id="mwForceJointActions" class="mw-force-actions"><button type="button" data-force-action="effort">Joint effort</button><button type="button" data-force-action="resistance">Resistance</button><button type="button" data-force-action="servo">PD servo…</button><button type="button" data-force-action="motion">Motion…</button></div><p id="mwForceEmptyTarget" class="mw-force-note">Create an active moving body or revolute/prismatic joint first.</p><p class="mw-force-note">Force at a point uses canvas picking; load values open in a dedicated editor; mass properties remain in the body inspector.</p></div>'+
 '<div class="mw-force-section"><h3>Model inputs</h3><p id="mwForceInputSummary" class="mw-force-note"></p><div class="mw-force-actions"><button type="button" data-force-action="settings">All inputs &amp; gravity…</button><button type="button" data-force-action="profile">Load-time profile…</button></div><p class="mw-force-note">Use Motion for prescribed coordinates and Mechanical elements for transmissions. Confirm actual mass, center of mass, inertia and load law before interpreting force results.</p></div><button type="button" id="mwForceRun" class="primary mw-force-run" data-force-action="run">Calculate analysis</button></section>'+
 '<section id="mwForceResults" hidden><div class="mw-force-section"><div class="mw-force-selectline"><label class="mw-force-grow"><span>Result target</span><select id="mwForceResultTarget"></select></label><button type="button" class="mw-force-use" data-force-use>Use selection</button></div><label class="mw-force-check"><input type="checkbox" id="mwForceFollowResults" checked> Follow canvas / tree selection</label><p id="mwForceResultNote" class="mw-force-note"></p><div class="mw-force-reportline"><strong id="mwForceFrameLabel"></strong><button type="button" id="mwForceJointReport">Joint load report…</button></div><div class="mw-force-table-wrap"><table class="mw-force-table"><thead><tr><th scope="col">Channel</th><th scope="col">Current</th><th scope="col" title="Signed value at sample of largest absolute magnitude">Peak |·|</th><th scope="col">Plot</th></tr></thead><tbody id="mwForceResultRows"></tbody></table></div><p class="mw-force-note">Peak shows the signed sample at largest magnitude. Click to seek its frame; not a continuous-time bound.</p><div class="mw-force-actions"><button type="button" id="mwForcePlotAll">Plot available</button><button type="button" id="mwForceMeterAll">Digital meter</button><button type="button" id="mwForceBearing" hidden>Set pin dimensions</button></div><p class="mw-force-note" id="mwForceBearingNote" hidden></p></div>'+
 '<div class="mw-force-section"><h3>Display on canvas</h3><div class="mw-force-pair"><label for="mwForceOverlay">Force vectors</label><select id="mwForceOverlay"><option value="none">Off</option><option value="jointwrench">Total joint force</option><option value="reaction">Ideal reactions</option><option value="force">Known body force</option></select></div><div class="mw-force-pair"><label for="mwForceScope">Scope</label><select id="mwForceScope"><option value="selected">Selected object</option><option value="all">All applicable objects</option></select></div><label class="mw-force-check"><input id="mwForceLoads" type="checkbox"> Show defined loads</label><p class="mw-force-note">Joint loads act on B at its anchor. Prescribed drive effort is additional to known input; no tooth stress, contact-pressure distribution or structural FEA.</p></div></section>'+
 '</div><footer class="mw-force-footer" id="mwForceInline" role="status" aria-live="polite"></footer><button id="mwForceResize" type="button" class="g-popup-resize" aria-label="Resize force analysis" title="Drag to resize"></button>';
 const find=id=>panel.querySelector('#'+id);
 // DOM insertion belongs to the shared window manager, preserving viewport and camera.
 const w=gPopupRegister({id:gForceWindowId,element:panel,header:panel.firstElementChild,handle:find('mwForceHandle'),resize:find('mwForceResize'),minimize:find('mwForceMinimize'),close:find('mwForceClose'),width:448,height:568,minWidth:330,minHeight:245,placement:'top-right',onVisibility:open=>{ge('gForceAnalysis')?.setAttribute('aria-pressed',String(open))}});
 if(!w)return null;gForceWindow=panel;
 panel.onclick=e=>{
  const b=e.target.closest?.('button');if(!b)return;
  if(b.hasAttribute('data-force-use'))gForceTargetUseSelection();
  if(b.dataset.forceAction)gForceTry(()=>gForceHandleAction(b.dataset.forceAction));
  if(b.dataset.forcePlot!==undefined)gForcePin(Number(b.dataset.forcePlot));
  if(b.dataset.forcePeak!==undefined){gStop();gSeek(Number(b.dataset.forcePeak))}
 };
 find('mwForceSetupTab').onclick=()=>gForceChangeTab('setup');find('mwForceResultsTab').onclick=()=>gForceChangeTab('results');
 find('mwForceMode').onchange=()=>gForceTry(()=>{const mode=find('mwForceMode').value;if(gForceModes.some(v=>v[0]===mode)&&mode!==gm.physics.mode)gForceEdit(m=>{m.physics.mode=mode},'Updated force analysis mode.')});
 find('mwForceGravity').onchange=()=>gForceTry(()=>{const v=find('mwForceGravity').value;if(v==='custom'){gForceClose();gOpenSettings('physics');const e=ge('gAnalysisAdvanced');if(e)e.open=true;ge('gGravityY')?.focus?.();return}gForceEdit(m=>{m.physics.gravity=v==='earth'?[0,-9.80665]:[0,0]},'Updated gravity.')});
 for(const id of ['mwForceFollowSetup','mwForceFollowResults'])find(id).onchange=e=>{gForceFollow=e.target.checked;gForceSyncFollow();if(gForceFollow)gForceAcceptSelection(gSelected)};
 find('mwForceSetupTarget').onchange=e=>{gForceFollow=false;gForceSyncFollow();gForceSetupRef=e.target.value;gForceResultRef=gForceSetupRef;gForceCache=null;gForceRefresh()};
 find('mwForceResultTarget').onchange=e=>{gForceFollow=false;gForceSyncFollow();gForceResultRef=e.target.value;gForceCache=null;gForceRefresh()};
 find('mwForcePlotAll').onclick=()=>gForcePin(null,'graph');find('mwForceMeterAll').onclick=()=>gForcePin(null,'digital');
 find('mwForceJointReport').onclick=()=>{gForceClose();gOpenJointLoadReport()};
 find('mwForceBearing').onclick=()=>gForceOpenInspector(gForceResultRef);
 const overlay=()=>{gEngineeringVectors=find('mwForceOverlay').value;gEngineeringVectorScope=find('mwForceScope').value;if(gEngineeringVectorScope==='selected'&&/^(joint|body):/.test(gForceResultRef))gSelect(gForceResultRef);gDraw()};
 find('mwForceOverlay').onchange=overlay;find('mwForceScope').onchange=overlay;find('mwForceLoads').onchange=()=>{gShowLoads=find('mwForceLoads').checked;ge('gLoadVisibility')?.setAttribute('aria-pressed',String(gShowLoads));gDraw()};
 return panel;
}
function gOpenForceWorkspace(ref=gSelected,tab=null){
 if(!gForceEnsure())return false;
 const setup=gForceTargets(gm,true),results=gForceTargets(gm);
 if(setup.some(v=>v.ref===ref))gForceSetupRef=ref;
 if(ref!=='model'&&results.some(v=>v.ref===ref))gForceResultRef=ref;
 // Assembly selection is not a meaningful default when no solve exists.
 if(!gForceResultRef)gForceResultRef=results[0]?.ref||'model';
 gForceCache=null;gPopupOpen(gForceWindowId);
 gForceChangeTab(tab==='setup'||tab==='results'?tab:gr?.frames.length&&gp?.mode!=='kinematics'?'results':'setup');
 return true;
}
function gBindForceWorkspace(){
 const b=ge('gForceAnalysis');if(b)b.onclick=()=>gPopupIsForeground(gForceWindowId)?gForceClose():gOpenForceWorkspace();
 const oldFrame=gFrameUI;gFrameUI=function(...args){const v=oldFrame(...args);gForceRefresh(false);return v};
 const oldPhysics=gPhysicsUI;gPhysicsUI=function(...args){const v=oldPhysics(...args);gForceRefresh();return v};
}
