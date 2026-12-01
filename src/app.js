"use strict";
const ge=id=>document.getElementById(id),gEsc=s=>String(s).replace(/[&<>"']/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[a])),gFmt=(n,d=3)=>Number.isFinite(n)?n.toFixed(d):'—';
let gm=gPreset('slider'),gr=null,ga=null,gi=0,gSelected='model',gPlaying=false,gRAF=0,gTime=null,gDirty=false,gPlot='plot',gZoom=1,gPan=[0,0],gShowGrid=true,gShowLabels=true,gBounds=null,gLogLines=[];
function gTell(state,msg,source='workspace'){
 const raw=String(msg?.message??msg??'');
 if(typeof gNoticePublish==='function')gNoticePublish(state,raw,source);
 else{ge('gStatus').textContent=state;ge('gNotice').textContent=raw;ge('gNotice').title=raw;ge('gStatus').parentElement.className='g-status '+(state==='Complete'?'ok':state==='Failed'?'error':state==='Stopped'||state==='Edited'?'warning':'')}
 // Keep the underlying solver log verbatim, without repeated adjacent lines.
 const line='['+state+'] '+raw;if(gLogLines.at(-1)!==line)gLogLines.push(line);ge('gLog').textContent=gLogLines.slice(-100).join('\n')
}
function gPlaybackIcon(playing){const b=ge('gPlay');b.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true">'+(playing?'<path d="M7 4v12M13 4v12" stroke-width="3"/>':'<path d="m6 4 10 6-10 6Z" fill="currentColor" stroke="none"/>')+'</svg>';b.setAttribute('aria-label',playing?'Pause':'Play')}
// Transport preferences are session-only; neither repeat nor speed modifies gm,
 // model history, published result arrays, or the physical time axis.
let gPlaybackMode='once',gPlaybackDirection=1,gPlaybackEpoch=0,gPlaybackResume=false;
function gStop(){gPlaying=false;gPlaybackEpoch++;cancelAnimationFrame(gRAF);gRAF=0;gTime=null;gPlaybackIcon(false)}
function gPlaybackCanRepeat(){return !!(gr?.complete&&gp?.complete!==false&&gr.frames.length>1)}
function gEffectivePlaybackMode(){return gPlaybackCanRepeat()?gPlaybackMode:'once'}
function gPlaybackModeUI(){
 const control=ge('gPlaybackMode');if(!control)return;
 const incomplete=!!gr&&!gPlaybackCanRepeat();
 control.value=incomplete?'once':gPlaybackMode;control.disabled=incomplete;
 control.title=incomplete?'Incomplete solution: playback once through available samples only. Repeat is restored after a complete solve.':'Playback mode: Once, Loop or Ping-pong. Replays solved samples without re-integrating.';
 control.dataset.mode=control.value;
}
function gInvalidate(msg='Model edited. Assemble or run motion to update results.'){gStop();gLastPickClick=null;gr=null;ga=null;gp=null;gi=0;gDirty=true;gNormalize(gm);gRecord();gSetResults(false);gTell('Edited',msg);gRender()}
function gLoad(p,dirty=true){gCheck(p);gPhysicsCheck(p);if(typeof gManagerModelLoaded==='function')gManagerModelLoaded();if(typeof gMotionWorkspaceModelLoaded==='function')gMotionWorkspaceModelLoaded();if(typeof gLoadWorkspaceModelLoaded==='function')gLoadWorkspaceModelLoaded();if(typeof gForceWorkspaceModelLoaded==='function')gForceWorkspaceModelLoaded();if(typeof gMachineDemoLoaded==='function')gMachineDemoLoaded('');if(typeof gPopupRegistered==='function'&&gPopupRegistered('special-elements'))gPopupClose('special-elements');if(typeof gClearCanvasPlots==='function')gClearCanvasPlots();gStop();if(gDrag)gCancelPointer();gLastPickClick=null;gm=gNormalize(p);gTreeCollapsed.clear();gTreeHovered=null;gr=null;ga=null;gp=null;gi=0;gSelected='model';gClearSelectionGroup();gDirty=dirty;gZoom=1;gPan=[0,0];gBounds=null;gLogLines=[];gEditorMode('select',false);gSetResults(false);gTell('Ready','Loaded '+gm.name+'.');gRender();gHistoryReset();gResetSnapshot=gModelSnapshot()}
function gDrive(){return gm.joints.find(j=>j.id===gDriveList(gm)[0]?.joint)}
function gCurrent(){if(gr&&gr.frames.length)return gr.frames[gi];if(ga)return ga;return null}
function gContext(){if(gDraggingPose)return {l:gDraggingPose.l,q:gDraggingPose.q,s:null};const l=gr?.l||gLayout(gm),s=gCurrent();return {l,q:s?s.q:l.q0,s}}
function gDriveAt(q,l,j=gDrive()){if(!j)return 0;const a=gPose(l,q,j.A),b=gPose(l,q,j.B);if(j.type==='R')return (b[2]-a[2])/GDEG;const pa=gWorld(a,j.ax,j.ay),pb=gWorld(b,j.bx,j.by),t=a[2]+j.axis*GDEG;return GL*((pb[0]-pa[0])*Math.cos(t)+(pb[1]-pa[1])*Math.sin(t))}
const gIsLoadRef=k=>/^(load|effort|resistance|spring|connector|stop|gear|contact):/.test(k||'');
function gSuppressionObject(k){const [type,id]=k.split(':');return type==='body'&&id!=='G'?gm.bodies.find(b=>b.id===id):type==='joint'?gm.joints.find(j=>j.id===id):type==='drive'?gAllDrives(gm).find(d=>d.joint===id):type==='load'?gm.physics.loads.find(d=>d.id===id):type==='effort'?gm.physics.efforts.find(d=>d.joint===id):type==='resistance'?gm.physics.resistances.find(d=>d.joint===id):type==='spring'?gm.physics.springs?.find(d=>d.joint===id):type==='connector'?gm.physics.connectors?.find(d=>d.id===id):type==='stop'?gm.physics.stops?.find(d=>d.joint===id):type==='gear'?gm.physics.gears?.find(d=>d.id===id):type==='contact'?gm.physics.contacts?.find(d=>d.id===id):null}
function gToggleSuppression(k){
 const o=gSuppressionObject(k);if(!o)return;
 if(gDrag)gCancelPointer();
 const was=o.suppressed;o.suppressed=!o.suppressed;
 if(!gIsLoadRef(k)){try{gMotionProfilesCheck(gm)}catch(e){if(was===undefined)delete o.suppressed;else o.suppressed=was;gTell('Failed','Cannot change activation: '+e.message);return}}
 const name=o.name||gm.joints.find(j=>j.id===o.joint)?.name||o.id||o.joint;
 if(gIsLoadRef(k)){gPhysicsChanged((o.suppressed?'Suppressed ':'Restored ')+name+'.');return}
 gEditorMode('select',false);gSelected=k;
 gInvalidate((o.suppressed?'Suppressed ':'Restored ')+name+(k.startsWith('body:')?' · dependent joints, drivers and loads follow body state.':'.'));
}
const gTreeCollapsed=new Set();let gTreeHovered=null;
const gTreeGroup=k=>k.startsWith('measure:')?'measurements':k.startsWith('trace:')?'traces':k.startsWith('body:')?'bodies':k.startsWith('joint:')?'joints':k.startsWith('drive')?'motions':k.startsWith('gear:')?'transmissions':k==='physics'||gIsLoadRef(k)?'loads':null;
const gIsMotionRef=k=>k==='drive'||k.startsWith('drive:');
function gTreeControl(attribute,key){
 return [...ge('gTree').querySelectorAll('[data-'+attribute+']')].find(e=>e.getAttribute('data-'+attribute)===key);
}
function gTreeName(k){
 if(k==='model')return gm.name;
 if(k==='drive')return 'Motion settings';
 if(k==='physics')return 'Physics & loads';
 if(k.startsWith('drive:'))return gSuppressionObject(k)?.name||(gm.joints.find(j=>j.id===k.slice(6))?.name||k.slice(6))+' motion';
 return gPickObjectName(k);
}
function gObjectRecord(k){if(k==='model')return gm;if(k==='body:G')return gm.bodies.find(b=>b.id==='G');if(k.startsWith('trace:'))return gTraceByRef(gm,k);if(k.startsWith('measure:'))return gMeasureByRef(gm,k);return gSuppressionObject(k)}
function gRefreshObjectActions(){const rename=ge('gRenameObject'),del=ge('gDeleteObject'),keys=gSelectionRefs();if(rename)rename.disabled=keys.length>1||!gObjectRecord(gSelected);if(del)del.disabled=!keys.some(gCanDelete)}
function gCanDelete(k){return k!=='body:G'&&k!=='model'&&!!gObjectRecord(k)}
function gObjectRename(k,name){const o=gObjectRecord(k),n=String(name||'').trim();if(!o||!n||n.length>100){gTell('Failed','Enter a name of 1–100 characters.');return false}if(o.name===n)return true;if(k.startsWith('trace:')){gTraceEdit(k,'name',n);return true}if(k.startsWith('measure:'))return gMeasureEdit(k,'name',n);o.name=n;gDirty=true;gRecord();gTree();gEditInspector();gDriverUI();gPhysicsUI();gSelectionInfo();gDraw();if(typeof gResultIsOpen==='function'&&gResultIsOpen('plot'))gPlotRefresh();gTell('Edited','Renamed to '+n+'.');return true}
// Display metadata is saved with the body, but never changes the assembly or run.
function gSetBodyLabelVisibility(k,show){
 const b=k?.startsWith('body:')?gm.bodies.find(b=>b.id===k.slice(5)&&b.id!=='G'):null;
 if(!b||typeof show!=='boolean')return false;
 if((b.showLabel!==false)===show)return true;
 if(show)delete b.showLabel;else b.showLabel=false;
 gDirty=true;gRecord();gLastPickClick=null;
 const field=ge('gBodyShowLabel');if(field&&gSelected===k)field.checked=show;
 gDraw();gTell('Ready',(show?'Enabled':'Hidden')+' canvas name for '+b.name+'.'+(show&&!gShowLabels?' Turn on Labels in View to display it.':''));
 return true;
}
function gRenameSelected(k=gSelected){if(gSelectionRefs().length>1)return;const o=gObjectRecord(k);if(!o)return;gSelect(k);gSetSidebar('properties');const field=ge('gf_name');field?.focus?.({preventScroll:true});field?.select?.()}
function gDeleteObject(k=gSelected){if(!gCanDelete(k))return false;const o=gObjectRecord(k),name=gTreeName(k);if(k.startsWith('trace:')){gTraceEdit(k,'remove');return true}if(k.startsWith('measure:'))return gMeasureEdit(k,'remove');
 const [kind,id]=k.split(':');if(kind==='body'||kind==='joint'){const details=kind==='body'?' and its incident joints, loads, traces and measurements':' and its attached motion and loads';if(!confirm('Delete '+name+details+'? Ctrl+Z restores the edit.'))return false}
 try{gRemoveRefs(gm,[k])}catch(e){gTell('Failed',e.message);return false}
 gSelected='model';gClearSelectionGroup();gTreeHovered=null;gHoveredPick=null;gInvalidate('Deleted '+name+'. Ctrl+Z to restore.');return true
}

// Selection is view state: a primary object keeps the normal inspector contract;
// the additional set never enters the assembly JSON or undo history.
let gSelectionPrimary='model',gSelectionExtra=new Set(),gClipboardAssembly=null,gClipboardPastes=0,gSelectionBox=null;
function gSelectionRefs(){
 if(gSelected!==gSelectionPrimary){gSelectionPrimary=gSelected;gSelectionExtra.clear()}
 for(const k of gSelectionExtra)if(!gCanDelete(k))gSelectionExtra.delete(k);
 return [...(gSelected==='model'||!gObjectRecord(gSelected)?[]:[gSelected]),...gSelectionExtra];
}
function gClearSelectionGroup(){gSelectionPrimary=gSelected;gSelectionExtra.clear();gSelectionBox=null}
function gSelectionContains(k){return gSelectionRefs().includes(k)}
function gSelectionUpdate(keys){
 const unique=[...new Set(keys)].filter(k=>gCanDelete(k)),primary=unique.at(-1)||'model';
 gSelected=primary;gSelectionPrimary=primary;gSelectionExtra=new Set(unique.slice(0,-1));gLastPickClick=null;
 gRefreshObjectActions();gRefreshTreeSelection();gRevealSelected();gEditInspector();gRefreshViewSelection();gSelectionInfo();
}
function gToggleSelected(k){
 if(!gCanDelete(k)){gSelect(k);return}
 const keys=gSelectionRefs().filter(gCanDelete);
 gSelectionUpdate(keys.includes(k)?keys.filter(x=>x!==k):[...keys,k]);
}
function gSelectAll(){
 const keys=[...gm.bodies.filter(b=>b.id!=='G').map(b=>'body:'+b.id),...gm.joints.map(j=>'joint:'+j.id),...gAllDrives(gm).map(d=>'drive:'+d.joint),...(gm.physics.loads||[]).map(d=>'load:'+d.id),...(gm.physics.efforts||[]).map(d=>'effort:'+d.joint),...(gm.physics.resistances||[]).map(d=>'resistance:'+d.joint),...(gm.physics.springs||[]).map(d=>'spring:'+d.joint),...(gm.physics.connectors||[]).map(d=>'connector:'+d.id),...(gm.physics.stops||[]).map(d=>'stop:'+d.joint),...(gm.physics.gears||[]).map(d=>'gear:'+d.id),...(gm.physics.contacts||[]).map(d=>'contact:'+d.id),...gTraceDefs(gm).map(gTraceRef),...gMeasureDefs(gm).map(gMeasureRef)];
 const filter=typeof gPickFilter==='undefined'?'all':gPickFilter;
 gSelectionUpdate(keys.filter(k=>(typeof gPickFilterMatches==='function'?gPickFilterMatches(k,filter):filter==='all'||k.startsWith(filter+':'))&&!gIsSuppressed(gm,k)));
}
function gGroupMarkup(keys){
 const n=keys.length,bodyCount=keys.filter(k=>k.startsWith('body:')&&k!=='body:G').length;
 return '<strong>'+n+' objects selected</strong><p>'+bodyCount+' moving bod'+(bodyCount===1?'y':'ies')+' · Shift/Ctrl-click to add or remove selections.</p><div class="g-quick-actions"><button data-group-action="copy" '+(!bodyCount?'disabled':'')+'>Copy</button><button data-group-action="duplicate" '+(!bodyCount?'disabled':'')+'>Duplicate</button><button data-group-action="mirror" '+(!bodyCount?'disabled':'')+'>Mirror Y</button><button data-group-action="delete" class="g-delete-action">Delete selected</button><button data-group-action="clear">Clear</button></div>'
}
function gBindGroupActions(el){
 for(const b of el.querySelectorAll('[data-group-action]'))b.onclick=()=>({copy:gCopySelection,duplicate:gDuplicateSelection,mirror:gMirrorSelection,delete:gDeleteGroup,clear:()=>gSelect('model')}[b.dataset.groupAction])();
}
function gMultiSelectionInfo(){
 const keys=gSelectionRefs();if(keys.length<2)return false;const el=ge('gSelectionInfo');el.innerHTML=gGroupMarkup(keys);gBindGroupActions(el);return true
}
function gSelectionBoxMarkup(){
 if(!gSelectionBox)return '';const [a,b]=gSelectionBox,x=Math.min(a[0],b[0]),y=Math.min(a[1],b[1]),w=Math.abs(a[0]-b[0]),h=Math.abs(a[1]-b[1]);
 return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="#277a73" fill-opacity=".09" stroke="#277a73" stroke-width="1" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>'
}
// Box selection uses the projected geometry from the same scene pick index,
// not labels, DOM stacking or an unrelated world-space bounding box.
function gSelectBox(a,b){
 const x=Math.min(a[0],b[0]),y=Math.min(a[1],b[1]),u=Math.max(a[0],b[0]),v=Math.max(a[1],b[1]),bounds=new Map(),filter=typeof gPickFilter==='undefined'?'all':gPickFilter;
 for(const o of gHitIndex){
  if(o.labelOnly||!gCanDelete(o.key)||gIsSuppressed(gm,o.key)||filter!=='all'&&!o.key.startsWith(filter+':'))continue;
  let p;if(o.kind==='polygon')p=[Math.min(...o.poly.map(z=>z[0])),Math.min(...o.poly.map(z=>z[1])),Math.max(...o.poly.map(z=>z[0])),Math.max(...o.poly.map(z=>z[1]))];
  else if(o.kind==='point')p=[o.p[0]-o.r,o.p[1]-o.r,o.p[0]+o.r,o.p[1]+o.r];else if(o.kind==='segment')p=[Math.min(o.a[0],o.b[0])-o.r,Math.min(o.a[1],o.b[1])-o.r,Math.max(o.a[0],o.b[0])+o.r,Math.max(o.a[1],o.b[1])+o.r];
  else if(o.kind==='ring'){const r=o.radius+o.r;p=[o.p[0]-r,o.p[1]-r,o.p[0]+r,o.p[1]+r]}
  else if(o.kind==='rect')p=[o.x,o.y,o.x+o.w,o.y+o.h];if(!p)continue;
  const old=bounds.get(o.key);bounds.set(o.key,old?[Math.min(old[0],p[0]),Math.min(old[1],p[1]),Math.max(old[2],p[2]),Math.max(old[3],p[3])]:p)
 }
 const keys=[...bounds].filter(([,p])=>p[0]>=x&&p[1]>=y&&p[2]<=u&&p[3]<=v).map(([k])=>k);
 gSelectionUpdate([...gSelectionRefs(),...keys]);
}
function gRemoveRefs(model,keys){
 const ids=kind=>new Set(keys.filter(k=>k.startsWith(kind+':')).map(k=>k.slice(kind.length+1))),body=ids('body'),joint=ids('joint'),drive=ids('drive'),loads=ids('load'),efforts=ids('effort'),resistances=ids('resistance'),springs=ids('spring'),connectors=ids('connector'),stops=ids('stop'),gears=ids('gear'),contacts=ids('contact'),traces=ids('trace'),measures=ids('measure');
 body.delete('G');
 for(const j of model.joints)if(body.has(j.A)||body.has(j.B))joint.add(j.id);
 const removed=new Set([...joint,...drive]),conflict=gMotionReferenceError(model,removed);
 if(conflict)throw Error(conflict);
 model.bodies=model.bodies.filter(b=>!body.has(b.id));model.joints=model.joints.filter(j=>{const remove=joint.has(j.id)||body.has(j.A)||body.has(j.B);if(remove)joint.add(j.id);return !remove});
 if(joint.has(model.drive.joint)||drive.has(model.drive.joint)){model.drive.joint='';delete model.drive.name;delete model.drive.motion}
 model.drives=(model.drives||[]).filter(d=>!joint.has(d.joint)&&!drive.has(d.joint));
 const p=model.physics;
 p.loads=(p.loads||[]).filter(l=>!loads.has(l.id)&&!body.has(l.body));
 for(const [prop,set] of [['efforts',efforts],['resistances',resistances],['springs',springs],['stops',stops]])if(Array.isArray(p[prop]))p[prop]=p[prop].filter(d=>!joint.has(d.joint)&&!set.has(d.joint));
 if(Array.isArray(p.connectors))p.connectors=p.connectors.filter(d=>!connectors.has(d.id)&&!body.has(d.A)&&!body.has(d.B));
 if(Array.isArray(p.gears))p.gears=p.gears.filter(d=>!gears.has(d.id)&&!joint.has(d.jointA)&&!joint.has(d.jointB));
 if(Array.isArray(p.contacts))p.contacts=p.contacts.filter(d=>!contacts.has(d.id)&&!body.has(d.body)&&!(d.type==='circle-circle'&&body.has(d.bodyB)));
 if(Array.isArray(model.traces))model.traces=model.traces.filter(d=>!traces.has(d.id)&&!body.has(d.body));
 if(Array.isArray(model.measurements))model.measurements=model.measurements.filter(d=>!measures.has(d.id)&&d.points.every(t=>!body.has(t.body)));
 if(body.has(model.probe)){model.probe='';delete model.probeLocal;model.probeMarker=''}
 return model
}
function gDeleteGroup(){
 const keys=gSelectionRefs().filter(gCanDelete);if(!keys.length)return false;if(keys.length===1)return gDeleteObject(keys[0]);
 if(!confirm('Delete '+keys.length+' selected objects and their dependent joints, drivers, loads, traces and measurements? Ctrl+Z restores the edit.'))return false;
 gStop();try{gRemoveRefs(gm,keys)}catch(e){gTell('Failed',e.message);return false}gSelected='model';gClearSelectionGroup();gTreeHovered=null;gHoveredPick=null;gInvalidate('Deleted '+keys.length+' selected objects and dependencies. Ctrl+Z to restore.');return true
}
function gSubassemblySnapshot(m,keys){
 const selected=new Set(keys.filter(k=>k.startsWith('body:')&&k!=='body:G').map(k=>k.slice(5)));
 const internal=(a,b)=>(selected.has(a)||a==='G')&&(selected.has(b)||b==='G')&&(selected.has(a)||selected.has(b));
 const bodies=m.bodies.filter(b=>selected.has(b.id)),joints=m.joints.filter(j=>internal(j.A,j.B)),jointIds=new Set(joints.map(j=>j.id)),p=m.physics||{};
 if(!bodies.length)return null;
 const included=gAllDrives(m).filter(d=>jointIds.has(d.joint)),driveIds=new Set(included.map(d=>d.joint));
 for(const d of included)for(const s of d.motion?.stages||[])if(s.mode==='wait'&&s.condition!=='time'&&!driveIds.has(s.joint))throw Error('Motion '+d.joint+' waits for '+s.joint+' outside the selection. Include both drivers.');
 return gCopy({ground:m.bodies.find(b=>b.id==='G'),bodies,joints,drives:gAllDrives(m).filter(d=>jointIds.has(d.joint)),loads:(p.loads||[]).filter(d=>selected.has(d.body)),efforts:(p.efforts||[]).filter(d=>jointIds.has(d.joint)),resistances:(p.resistances||[]).filter(d=>jointIds.has(d.joint)),springs:(p.springs||[]).filter(d=>jointIds.has(d.joint)),stops:(p.stops||[]).filter(d=>jointIds.has(d.joint)),connectors:(p.connectors||[]).filter(d=>internal(d.A,d.B)),gears:(p.gears||[]).filter(d=>jointIds.has(d.jointA)&&jointIds.has(d.jointB)),contacts:(p.contacts||[]).filter(d=>d.type==='circle-circle'?internal(d.body,d.bodyB):selected.has(d.body)),traces:gTraceDefs(m).filter(d=>selected.has(d.body)),measurements:gMeasureDefs(m).filter(d=>d.points.some(t=>selected.has(t.body))&&d.points.every(t=>t.body==='G'||selected.has(t.body)))})
}
function gCopySelection(){
 let part;try{part=gSubassemblySnapshot(gm,gSelectionRefs())}catch(e){gTell('Failed','Cannot copy: '+e.message);return false}
 if(!part){gTell('Ready','Select one or more moving bodies to copy a subassembly.');return false}
 gClipboardAssembly=part;gClipboardPastes=0;gTell('Ready','Copied '+part.bodies.length+' moving bodies and internal connections. Ctrl+V to paste.');return true
}
function gIdReserved(m,kind,id){return typeof gInstrumentReservedIDs==='function'&&gInstrumentReservedIDs(m,kind).has(id)}
function gCopyName(name){return String(name||'Object').slice(0,92)+' copy'}
function gPasteSubassembly(model,part,dx,dy){
 const m=gCopy(model),p=m.physics,map=new Map([['G','G']]),jointMap=new Map(),newKeys=[];
 const kind={B:'body',J:'joint',L:'load',C:'connector',GE:'gear',CT:'contact',TR:'trace',MS:'measure'};const next=(items,prefix)=>{let n=1;while(items.some(v=>v.id===prefix+n)||gIdReserved(m,kind[prefix],prefix+n))n++;return prefix+n};
 const offsetGround=point=>{
  const a=part.ground,b=m.bodies.find(z=>z.id==='G'),t=a.a*GDEG,c=Math.cos(t),s=Math.sin(t),w=[a.x+c*point[0]-s*point[1]+dx,a.y+s*point[0]+c*point[1]+dy],phi=b.a*GDEG,cb=Math.cos(phi),sb=Math.sin(phi),x=w[0]-b.x,y=w[1]-b.y;
  return [cb*x+sb*y,-sb*x+cb*y]
 };
 for(const b of part.bodies){const z=gCopy(b),old=z.id;z.id=next(m.bodies,'B');z.name=gCopyName(z.name);z.x+=dx;z.y+=dy;m.bodies.push(z);map.set(old,z.id);newKeys.push('body:'+z.id)}
 function remapEnds(z,isJoint=false){
  for(const side of ['A','B']){const k=side.toLowerCase();if(z[side]==='G'){[z[k+'x'],z[k+'y']]=offsetGround([z[k+'x'],z[k+'y']]);delete z[k+'m']}z[side]=map.get(z[side])}
  if(isJoint){
   const delta=part.ground.a-m.bodies.find(z=>z.id==='G').a;
   // Axis is in body A's local frame. Relative angle and R driver are signed.
   if(z.A==='G'){z.axis+=delta;z.rel+=delta}
   if(z.B==='G')z.rel-=delta
  }
  return z
 }
 for(const j of part.joints){const z=remapEnds(gCopy(j),true),old=z.id;z.id=next(m.joints,'J');z.name=gCopyName(z.name);m.joints.push(z);jointMap.set(old,z.id)}
 for(const d of part.drives){const z=gCopy(d),j=part.joints.find(j=>j.id===d.joint);z.joint=jointMap.get(d.joint);delete z.steps;if(z.name)z.name=gCopyName(z.name);
  if(j.type==='R'){const delta=part.ground.a-m.bodies.find(b=>b.id==='G').a,shift=(j.A==='G'?delta:0)-(j.B==='G'?delta:0);z.start+=shift;z.end+=shift;gTransformMotionProfile(z,1,shift)}
  gTransformWaitReferences(z,id=>{const ref=part.joints.find(k=>k.id===id);if(!ref||!jointMap.has(id)||!part.drives.some(k=>k.joint===id))return null;const delta=part.ground.a-m.bodies.find(b=>b.id==='G').a;return {joint:jointMap.get(id),sign:1,shift:ref.type==='R'?(ref.A==='G'?delta:0)-(ref.B==='G'?delta:0):0}});
  if(!m.drive.joint){const steps=m.drive.steps;m.drive={...z,steps}}else (m.drives??=[]).push(z)
 }
 for(const l of part.loads){const z=gCopy(l);z.id=next(p.loads??=[],'L');z.body=map.get(z.body);if(z.name)z.name=gCopyName(z.name);p.loads.push(z)}
 for(const prop of ['efforts','resistances','springs','stops'])for(const d of part[prop]||[]){const z=gCopy(d);z.joint=jointMap.get(d.joint);if(z.name)z.name=gCopyName(z.name);if(prop==='springs'||prop==='stops'||prop==='efforts'&&z.controller){
  const j=part.joints.find(j=>j.id===d.joint);if(j?.type==='R'){const delta=part.ground.a-m.bodies.find(b=>b.id==='G').a;const shift=(j.A==='G'?delta:0)-(j.B==='G'?delta:0);if(prop==='springs')z.rest+=shift;else if(prop==='efforts')z.controller.target+=shift;else{z.min+=shift;z.max+=shift}}
 }(p[prop]??=[]).push(z)}
 for(const d of part.connectors||[]){const z=remapEnds(gCopy(d));z.id=next(p.connectors??=[],'C');if(z.name)z.name=gCopyName(z.name);p.connectors.push(z)}
 // The ground pose may differ between assemblies (including a mirrored
 // temporary ground). Shift the signed relative coordinates consistently:
 // thetaB+deltaB = ratio*(thetaA+deltaA) + phase_new.
 const angleShift=id=>{const j=part.joints.find(j=>j.id===id),delta=part.ground.a-m.bodies.find(b=>b.id==='G').a;return (j.A==='G'?delta:0)-(j.B==='G'?delta:0)};
 for(const d of part.gears||[]){const z=gCopy(d);z.id=next(p.gears??=[],'GE');z.phase+=z.kind==='cam'?angleShift(z.jointA):(angleShift(z.jointB)-z.ratio*angleShift(z.jointA));z.jointA=jointMap.get(z.jointA);z.jointB=jointMap.get(z.jointB);if(z.name)z.name=gCopyName(z.name);p.gears.push(z)}
 // Contacts follow the moving body, not the stationary world plane. A paste
 // can deliberately place another moving body relative to the original floor.
 for(const d of part.contacts||[]){const z=gCopy(d);z.id=next(p.contacts??=[],'CT');z.body=map.get(z.body);if(z.type==='circle-circle'){if(z.bodyB==='G')[z.cxB,z.cyB]=offsetGround([z.cxB,z.cyB]);z.bodyB=map.get(z.bodyB)}if(z.name)z.name=gCopyName(z.name);p.contacts.push(z)}
 for(const d of part.traces){const z=gCopy(d);z.id=next(m.traces??=[],'TR');z.body=map.get(z.body);if(z.name)z.name=gCopyName(z.name);m.traces.push(z)}
 for(const d of part.measurements){const z=gCopy(d);z.id=next(m.measurements??=[],'MS');if(z.name)z.name=gCopyName(z.name);for(const t of z.points){if(t.body==='G')t.local=offsetGround(t.local);t.body=map.get(t.body)}m.measurements.push(z)}
 // Validate the complete candidate before committing. The original model is
 // never partially modified when a body, joint, load or trace limit is reached.
 gCheck(m);gPhysicsCheck(m);if(typeof gContactCheck==='function')gContactCheck(m);gNormalize(m);return {m,keys:newKeys}
}
function gPasteClipboard(){
 if(!gClipboardAssembly){gTell('Ready','Copy a selection before pasting.');return false}
 try{
  if(gDrag)gCancelPointer();
  const dx=Math.max(20,(gSnapStep||5)*4)*(gClipboardPastes+1),result=gPasteSubassembly(gm,gClipboardAssembly,dx,-dx);gm=result.m;gClipboardPastes++;gSelected=result.keys.at(-1);gSelectionPrimary=gSelected;gSelectionExtra=new Set(result.keys.slice(0,-1));gInvalidate('Pasted '+result.keys.length+' moving bodies with internal / ground connections. External moving-body connections omitted.');return true
 }catch(e){gTell('Failed','Cannot paste: '+e.message);return false}
}
function gDuplicateSelection(){return gCopySelection()&&gPasteClipboard()}
// Mirror is a physical reflection about world X=0 (global Y axis), not
// only a visual transform. Reflect local handedness, angular quantities and
// forces consistently. Ground is transformed temporarily; paste re-expresses
// its anchors in the actual destination ground's local coordinate system.
function gReflectPart(part){
 const m=gCopy(part),rotary=new Set(m.joints.filter(j=>j.type==='R').map(j=>j.id)),invert=(o,k)=>{if(Number.isFinite(o[k]))o[k]=-o[k]},reflectBody=b=>{
  invert(b,'x');b.a=180-b.a;invert(b,'comY');invert(b,'vx0');invert(b,'omega0');
  for(const p of b.markers||[])invert(p,'y');for(const p of b.outline||[])p[1]=-p[1];for(const p of gAssetOutline(b)||[])p[1]=-p[1];
 };
 reflectBody(m.ground);for(const b of m.bodies)reflectBody(b);
 for(const j of m.joints){invert(j,'ay');invert(j,'by');invert(j,'axis');invert(j,'rel')}
 for(const d of m.drives){if(rotary.has(d.joint)){invert(d,'start');invert(d,'end');gTransformMotionProfile(d,-1,0)}gTransformWaitReferences(d,id=>({joint:id,sign:rotary.has(id)?-1:1,shift:0}))}
 for(const l of m.loads){invert(l,'y');invert(l,l.frame==='local'?'fy':'fx');invert(l,'torque');if(Number.isFinite(l.directionHint))l.directionHint=l.frame==='local'?-l.directionHint:180-l.directionHint}
 for(const d of m.efforts)if(rotary.has(d.joint)){invert(d,'effort');if(d.controller){invert(d.controller,'target');invert(d.controller,'amplitude')}}
 for(const d of m.springs||[])if(rotary.has(d.joint))invert(d,'rest');
 for(const d of m.stops||[])if(rotary.has(d.joint))[d.min,d.max]=[-d.max,-d.min];
 for(const c of m.connectors||[]){invert(c,'ay');invert(c,'by')}
 for(const d of m.gears||[]){invert(d,'phase');if(d.kind==='cam')d.direction=-(d.direction??1)}
 for(const c of m.contacts||[]){invert(c,'cy');if(c.type==='circle-circle')invert(c,'cyB');else{invert(c,'px');c.normal=180-c.normal}}
 for(const t of m.traces)t.local[1]=-t.local[1];
 for(const ms of m.measurements)for(const t of ms.points)t.local[1]=-t.local[1];
 return m
}
function gMirrorSelection(){
 try{const part=gSubassemblySnapshot(gm,gSelectionRefs());if(!part){gTell('Ready','Select moving bodies to mirror about the global Y axis.');return false}const result=gPasteSubassembly(gm,gReflectPart(part),0,0);gm=result.m;gSelected=result.keys.at(-1);gSelectionPrimary=gSelected;gSelectionExtra=new Set(result.keys.slice(0,-1));gInvalidate('Mirrored '+result.keys.length+' bodies and internal / ground joints about global Y (X=0). External moving-body connections omitted.');return true}
 catch(e){gTell('Failed','Cannot mirror: '+e.message);return false}
}


// Small, neutral engineering glyphs use shape rather than arbitrary badge colours.
function gTreeGlyph(k,icon){
 const paths={
  M:'<path d="m3 6 6-3 6 3v7l-6 3-6-3Z M3 6l6 3 6-3 M9 9v7"/>',
  G:'<path d="M3 12h12M5 12 9 5l4 7M5 13l-2 3m6-3-2 3m6-3-2 3"/>',
  B:'<path d="m4 13 9-9" stroke-width="3.5"/><circle cx="4" cy="13" r="2.5" fill="var(--paper)"/><circle cx="13" cy="4" r="2.5" fill="var(--paper)"/>',
  block:'<rect x="3" y="4" width="12" height="10" rx="1"/><circle cx="9" cy="9" r="2"/>',
  R:'<circle cx="9" cy="9" r="6"/><circle cx="9" cy="9" r="2"/>',
  P:'<path d="M2 5h14M2 13h14M5 5v8m8-8v8"/><path d="M4 9h10" stroke-dasharray="2 2"/>',
  F:'<rect x="3" y="3" width="12" height="12"/><path d="m3 3 12 12m0-12L3 15"/>',
  D:'<path d="M13 5a6 6 0 1 0 1 7M13 2v4h-4"/>',
  force:'<path d="M3 14 15 3M9 3h6v6"/>',
  T:'<path d="M14 6a6 6 0 1 0-1 7M14 2v5H9"/>',
  measure:'<path d="M2 13 13 2m-9 9 3 3m0-6 3 3m0-6 3 3m0-6 3 3"/>',
  trace:'<path d="M2 13c4-1 4-9 10-8" stroke-dasharray="2 2"/><circle cx="12" cy="5" r="3"/><path d="M12 3v4M10 5h4"/>',
  contact:'<circle cx="9" cy="6" r="4" stroke-dasharray="2 1"/><path d="M2 12h14m-11 0-3 4m8-4-3 4m8-4-3 4"/>',
  C:'<path d="M1 9h4m8 0h4M5 4v10m0-8h8v6H5m4-6v6"/>',
  physics:'<path d="m9 2 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>'
 };
 const b=k.startsWith('body:')&&gm.bodies.find(b=>b.id===k.slice(5));
 const shape=k==='physics'?'physics':k.startsWith('load:')&&icon==='F'?'force':b&&b.id!=='G'&&b.kind==='block'?'block':icon;
 return '<svg viewBox="0 0 18 18" aria-hidden="true">'+(paths[shape]||paths.M)+'</svg>';
}
function gNode(k,name,icon,extra='',cls=''){
 const o=gSuppressionObject(k),measure=k.startsWith('measure:')?gMeasureByRef(gm,k):null,trace=k.startsWith('trace:')?gTraceByRef(gm,k):measure,off=measure?!gMeasureActive(gm,measure):trace?!gTraceBodyActive(gm,trace):gIsSuppressed(gm,k),inherited=off&&!o?.suppressed;
 const attr=gEsc(k),selected=gSelected===k||gSelectionContains(k);
 const row='<button type="button" class="g-node '+cls+(selected?' active':'')+'" data-gsel="'+attr+'" aria-pressed="'+selected+'" title="'+gEsc(name+(trace&&!trace.visible?' (hidden)':'')+(off?(inherited?' (inactive dependency)':' (suppressed)'):'')+(extra?' · '+extra:''))+'"><span class="g-node-icon '+gEsc(icon)+'" aria-hidden="true">'+gTreeGlyph(k,icon)+'</span><span class="g-name">'+gEsc(name)+'</span><small>'+gEsc((extra||'')+(off?(extra?' · ':'')+(inherited?'Inactive':'Off'):''))+'</small></button>';
 const toggle=trace?'<button type="button" class="g-node-toggle g-trace-visibility" data-trace-visible="'+attr+'" aria-label="'+gEsc((trace.visible?'Hide ':'Show ')+name)+'" title="'+gEsc((trace.visible?'Hide ':'Show ')+name)+'" aria-pressed="'+String(trace.visible)+'"><svg viewBox="0 0 20 20"><path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5Z"/><circle cx="10" cy="10" r="2"/>'+(trace.visible?'':'<path d="m3 3 14 14"/>')+'</svg></button>':o?'<button type="button" class="g-node-toggle" data-suppress="'+attr+'" aria-label="'+gEsc((o.suppressed?'Restore ':'Suppress ')+name)+'" title="'+gEsc((o.suppressed?'Restore ':'Suppress ')+name)+'" aria-pressed="'+String(!o.suppressed)+'">'+(o.suppressed?'○':'●')+'</button>':'';
 const menu='<button type="button" class="g-node-menu" data-tree-menu="'+attr+'" aria-label="'+gEsc('Actions for '+name)+'" title="'+gEsc('Actions for '+name)+'" aria-haspopup="menu" aria-controls="gPopup" aria-expanded="'+String(gPopupTreeRef===k)+'"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="4" cy="10" r="1.3"/><circle cx="10" cy="10" r="1.3"/><circle cx="16" cy="10" r="1.3"/></svg></button>';
 const del=gCanDelete(k)?'<button type="button" class="g-node-delete" data-delete-object="'+attr+'" title="'+gEsc('Delete '+name+' (Del)')+'" aria-label="'+gEsc('Delete '+name)+'"><svg viewBox="0 0 18 18"><path d="M4 5h10M7 5V3h4v2M6 7l1 8h4l1-8M8 8v5m2-5v5"/></svg></button>':'';
 return '<div class="g-node-wrap'+(trace&&!trace.visible?' g-trace-hidden':'')+(off?' g-suppressed':'')+(inherited?' g-inherited':'')+'">'+row+toggle+del+menu+'</div>';
}
function gTree(){
 gRefreshObjectActions();const tree=ge('gTree'),scroll=tree.scrollTop||0,query=String(ge('gTreeSearch')?.value||'').trim().toLowerCase(),category=ge('gTreeTypeFilter')?.value||'all',filtering=!!query||category!=='all',terms=query.split(/\s+/).filter(Boolean),matches=(name,id,group='')=>terms.every(t=>(name+' '+id+' '+group).toLowerCase().includes(t));
 // Full structure refresh only after model/filter changes. Restore the exact
 // control focus, not the parent page, when a row was replaced.
 const focused=document.activeElement,focusAttr=tree.contains?.(focused)&&['gsel','tree-menu','suppress','tree-group','delete-object','trace-visible'].find(a=>focused.hasAttribute?.('data-'+a)),focusValue=focusAttr?focused.getAttribute('data-'+focusAttr):null;
 const bodies=gActiveBodies(gm),joints=gActiveJoints(gm),ds=gDriveList(gm),all=gAllDrives(gm),p=gm.physics;
 const heading=(id,name,n,t)=>'<button type="button" class="g-tree-title" data-tree-group="'+id+'" aria-expanded="'+String(filtering||!gTreeCollapsed.has(id))+'" '+(filtering?'disabled title="All matching groups are expanded while filtering"':'title="Expand or collapse '+name+'"')+'><svg class="g-tree-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m5 3 5 5-5 5"/></svg><svg class="mw-folder-glyph" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5V3h5l2 2h7v10H2z"/></svg><span>'+name+'</span><span class="g-tree-count">'+n+(n!==t?'/'+t:'')+'</span></button>';
 const loadRows=[...p.loads.map(l=>['load:'+l.id,gPickObjectName('load:'+l.id),gLoadType(l)==='torque'?'T':'F',l.id]),...p.efforts.map(l=>['effort:'+l.joint,gPickObjectName('effort:'+l.joint),'T','E:'+l.joint]),...p.resistances.map(l=>['resistance:'+l.joint,gPickObjectName('resistance:'+l.joint),'C','R:'+l.joint]),...(p.springs||[]).map(l=>['spring:'+l.joint,gPickObjectName('spring:'+l.joint),'C','S:'+l.joint]),...(p.connectors||[]).map(l=>['connector:'+l.id,gPickObjectName('connector:'+l.id),'C',l.id]),...(p.stops||[]).map(l=>['stop:'+l.joint,gPickObjectName('stop:'+l.joint),'C','ST:'+l.joint]),...(p.contacts||[]).map(l=>['contact:'+l.id,gPickObjectName('contact:'+l.id),'contact',l.id])];
 const transmissionRows=(p.gears||[]).map(l=>['gear:'+l.id,gPickObjectName('gear:'+l.id),l.kind==='cam'?'P':'R',l.id+' · '+(l.kind==='cam'?'Cam':l.kind==='belt'?'Belt':'Gear')]);
 const traces=typeof gTraceDefs==='function'?gTraceDefs(gm):[];
 const groups=[
 ['bodies',heading('bodies','Bodies',bodies.length,gm.bodies.length),gm.bodies.filter(b=>matches(b.name,b.id,'Bodies')).map(b=>gNode('body:'+b.id,b.name,b.id==='G'?'G':'B',b.id))],
 ['joints',heading('joints','Joints',joints.length,gm.joints.length),gm.joints.filter(j=>matches(j.name,j.id,'Joints')).map(j=>gNode('joint:'+j.id,j.name,j.type,j.id+(ds.some(d=>d.joint===j.id)?' · M':'')))],
 ['motions',heading('motions','Motions',ds.length,all.length),[...(matches('Motion settings','drive','Motions')?[gNode('drive','Motion settings','D',ds.length?String(ds.length):'None')]:[]),...all.filter(d=>matches(gTreeName('drive:'+d.joint)+' '+(gm.joints.find(j=>j.id===d.joint)?.name||d.joint),d.joint,'Motions')).map(d=>gNode('drive:'+d.joint,gTreeName('drive:'+d.joint),'D','M:'+d.joint))]],
 ['loads',heading('loads','Loads & analysis',loadRows.filter(row=>!gIsSuppressed(gm,row[0])).length,loadRows.length),[...(matches('Physics & loads','physics','Loads & analysis')?[gNode('physics','Physics & loads','F',gPhysicsLabel(gResolvedPhysicsMode(gm)))]:[]),...loadRows.filter(row=>matches(row[1],row[0],'Loads & analysis')).map(row=>gNode(...row))]],
 ...(transmissionRows.length?[['transmissions',heading('transmissions','Transmissions',transmissionRows.filter(row=>!gIsSuppressed(gm,row[0])).length,transmissionRows.length),transmissionRows.filter(row=>matches(row[1],row[0]+' '+row[3],'Transmissions')).map(row=>gNode(...row))]]:[]),
 ['measurements',heading('measurements','Measurements',gMeasureDefs(gm).filter(t=>t.visible&&gMeasureActive(gm,t)).length,gMeasureDefs(gm).length),gMeasureDefs(gm).filter(t=>matches(gMeasureName(t),t.id,'Measurements')).map(t=>gNode(gMeasureRef(t),gMeasureName(t),'measure',t.id))],
 ['traces',heading('traces','Traces',traces.filter(t=>t.visible&&gTraceBodyActive(gm,t)).length,traces.length),traces.filter(t=>matches(gTraceName(t)+' '+(gm.bodies.find(b=>b.id===t.body)?.name||t.body),t.id,'Traces')).map(t=>gNode(gTraceRef(t),gTraceName(t),'trace',t.id))]];
 const shown=groups.filter(([id,,items])=>(category==='all'||category===id)&&(!query||items.length)),n=shown.reduce((total,g)=>total+g[2].length,0);
 tree.innerHTML=gNode('model',gm.name,'M','','root')+shown.map(([id,title,items])=>title+((!filtering&&gTreeCollapsed.has(id))?'':items.join(''))).join('')+(!n&&filtering?'<p class="mw-tree-empty">No matching objects. Try another category or search.</p>':'');
 const count=ge('gTreeFilterCount');if(count)count.textContent=filtering?n+' shown':'';
 for(const id of ['gTreeExpandAll','gTreeCollapseAll']){const button=ge(id);if(button)button.disabled=filtering;}
 tree.scrollTop=scroll;
 if(focusAttr)gTreeControl(focusAttr,focusValue)?.focus({preventScroll:true});
 ge('gCount').textContent=bodies.length+' B / '+joints.length+' J';
 ge('gTitle').textContent=gm.name;
 const {l,q}=gContext(),c=gConstraints(gm,l,q),rank=gRank(c.J,q.length);
 ge('gTopology').innerHTML='<dl><dt>Moving bodies</dt><dd>'+l.moving.length+'</dd><dt>Equations</dt><dd>'+c.r.length+'</dd><dt>Rank</dt><dd>'+rank+'</dd><dt>Free DOF</dt><dd>'+(q.length-rank)+'</dd><dt>Redundant rows</dt><dd>'+(c.r.length-rank)+'</dd><dt>Inactive entities</dt><dd>'+((gm.bodies.length-bodies.length)+(gm.joints.length-joints.length)+(all.length-ds.length))+'</dd></dl>';
}
function gTreeExpandGroups(expand){gTreeCollapsed.clear();if(!expand)for(const id of ['bodies','joints','motions','loads','transmissions','measurements','traces'])gTreeCollapsed.add(id);gTree()}
function gRefreshTreeSelection(){
 const group=gTreeGroup(gSelected);
 const search=ge('gTreeSearch'),filter=ge('gTreeTypeFilter');if(group&&filter&&filter.value&&filter.value!=='all'&&filter.value!==group){filter.value='all';gTree();return}if(group&&gTreeCollapsed.delete(group)){if(search?.value&&!gTreeControl('gsel',gSelected))search.value='';gTree();return}
 // If an active search hides a newly picked canvas object, reveal it.
 if(search?.value&&!gTreeControl('gsel',gSelected)){search.value='';gTree();return}
 for(const row of ge('gTree').querySelectorAll('[data-gsel]')){
  const on=row.dataset.gsel===gSelected||gSelectionContains(row.dataset.gsel);row.classList.toggle('active',on);row.setAttribute('aria-pressed',String(on));
 }
}
function gInputField(label,key,val,kind='number',extra=''){return '<div '+extra+'><label for="gf_'+key+'">'+gEsc(label)+'</label><input id="gf_'+key+'" data-gfield="'+key+'" type="'+kind+'" '+(kind==='number'?'step="any"':'maxlength="100"')+' value="'+gEsc(val)+'"></div>'}
function gSelectField(label,key,val,opts){return '<div class="g-fill"><label for="gf_'+key+'">'+label+'</label><select id="gf_'+key+'" data-gfield="'+key+'">'+opts.map(([v,n])=>'<option value="'+gEsc(v)+'"'+(v===val?' selected':'')+'>'+gEsc(n)+'</option>').join('')+'</select></div>'}
// Direct result actions keep the selected joint as target. Opening motion
// settings is nonmutating; existing primary/secondary driver records survive.
function gJointMotionLabel(id){return gAllDrives(gm).some(d=>d.joint===id)?'Edit motion…':'Prescribe motion…'}
function gOpenJointMotion(id){const j=gActiveJoints(gm).find(j=>j.id===id&&j.type!=='F');if(!j)return false;if(typeof gOpenMotionWorkspace==='function')return gOpenMotionWorkspace('joint:'+id)!==false;if(typeof gEngOpen==='function'){gEngOpen('motion',id);return true}gSetDriver(j);return true}
function gOpenJointWrench(id,anchor=null){if(!gActiveJoints(gm).some(j=>j.id===id)||typeof gOpenDirectMeasure!=='function')return false;gOpenDirectMeasure('joint:'+id,anchor,'Total transmitted wrench');return true}
// Only finite, identifiable total transmitted forces may be reduced to a
// resultant or nominal stress. Do not substitute an ideal reaction or 0 for null.
function gJointLoadState(j){
 if(!j||gIsSuppressed(gm,'joint:'+j.id))return {status:'Inactive joint'};
 if(!gr?.frames[gi]?.ok)return {status:gr?.frames.length?'Invalid pose frame':'Run dynamic or quasi-static analysis'};
 const f=gp?.frames?.[gi];
 if(!f?.ok)return {status:'No valid force solution'};
 if(gp?.mode==='kinematics'||f.mode==='kinematics')return {status:'Kinematics only · forces not calculated'};
 const z=f.joint?.[j.id];if(!z)return {status:'No joint load result'};
 const finite=v=>Number.isFinite(v)?v:null,fx=finite(z.totalFx),fy=finite(z.totalFy),moment=finite(z.totalTorque),force=fx!==null&&fy!==null?Math.hypot(fx,fy):null;
 const b=j.type==='R'?j.bearing:null,pressure=force!==null&&b&&Number.isFinite(b.diameter)&&b.diameter>0&&Number.isFinite(b.length)&&b.length>0?force/(b.diameter*b.length):null,shear=b&&force!==null&&Number.isFinite(b.diameter)&&b.diameter>0&&(b.shearPlanes===1||b.shearPlanes===2)?force/(b.shearPlanes*Math.PI*b.diameter*b.diameter/4):null;
 return {status:force!==null&&moment!==null?'On body B at joint anchor':'Some loads are not uniquely identifiable',fx,fy,force,moment,axial:finite(z.totalAxial),normal:finite(z.totalNormal),pressure,shear}
}
function gJointLoadLine(j){const v=gJointLoadState(j);return !('force' in v)?v.status:'|F| '+gFmt(v.force,2)+' N · M '+gFmt(v.moment,3)+' N·m'}
function gJointReadoutMarkup(j){
 const s=gJointLoadState(j),val=(key,u,d=3)=>gFmt(s[key],d)+' '+u;
 return '<div class="g-section-title">Transmitted loads · current frame</div><p id="gJointLoadStatus">'+gEsc(s.status)+'</p><div class="g-fields"><div><label for="gJointResultForce">Resultant</label><strong id="gJointResultForce">'+val('force','N')+'</strong></div><div><label>Couple</label><strong id="gJointResultMoment">'+val('moment','N·m')+'</strong></div><div><label>Global X</label><strong id="gJointResultFx">'+val('fx','N')+'</strong></div><div><label>Global Y</label><strong id="gJointResultFy">'+val('fy','N')+'</strong></div>'+(j.type==='P'?'<div><label>Guide axial</label><strong id="gJointResultAxial">'+val('axial','N')+'</strong></div><div><label>Guide normal</label><strong id="gJointResultNormal">'+val('normal','N')+'</strong></div>':'')+'</div><button type="button" class="g-action" id="gJointWrench" '+(gIsSuppressed(gm,'joint:'+j.id)?'disabled':'')+'>Plot / meter joint loads</button>';
}
function gJointBearingMarkup(j){
 const b=j.bearing||{},v=k=>gEsc(b[k]??'');return '<details id="gBearingDetails" class="g-geometry-advanced" '+(j.bearing?'open':'')+'><summary>Pin / bearing geometry'+(j.bearing?' · defined':' (optional)')+'</summary><div class="g-fields"><div><label for="gBearingDiameter">Pin diameter (mm)</label><input id="gBearingDiameter" type="number" min="0.000001" step="any" value="'+v('diameter')+'" placeholder="Diameter"></div><div><label for="gBearingLength">Bearing length (mm)</label><input id="gBearingLength" type="number" min="0.000001" step="any" value="'+v('length')+'" placeholder="Length"></div><div class="g-fill"><label for="gBearingPlanes">Shear planes (count)</label><input id="gBearingPlanes" type="number" min="1" max="2" step="1" value="'+v('shearPlanes')+'" placeholder="e.g. 1 or 2"></div></div><div class="g-quick-actions"><button id="gBearingSave">Apply geometry</button>'+(j.bearing?'<button id="gBearingRemove">Clear geometry</button>':'')+'</div><p>Nominal projected bearing pressure F/(d·l) and direct shear F/(n·πd²/4). No bending, stress concentration or FEA.</p>'+(j.bearing?'<div class="g-fields"><div><label>Pressure</label><strong id="gJointPressure">'+gFmt(gJointLoadState(j).pressure,3)+' MPa</strong></div><div><label>Pin shear</label><strong id="gJointShear">'+gFmt(gJointLoadState(j).shear,3)+' MPa</strong></div></div><button type="button" class="g-action" id="gBearingPlot" '+(gIsSuppressed(gm,'joint:'+j.id)?'disabled':'')+'>Plot / meter nominal stress</button>':'')+'</details>';
}
function gSetJointBearing(id,values=null){
 const j=gm.joints.find(j=>j.id===id&&j.type==='R');if(!j)return false;
 if(values&&(!Number.isFinite(values.diameter)||values.diameter<=0||!Number.isFinite(values.length)||values.length<=0||!(values.shearPlanes===1||values.shearPlanes===2))){gTell('Failed','Enter a positive diameter and length, with one or two shear planes.');return false}
 try{
  const m=gCopy(gm),z=m.joints.find(j=>j.id===id);
  if(values)z.bearing={diameter:values.diameter,length:values.length,shearPlanes:values.shearPlanes};else delete z.bearing;
  gCheck(m);gPhysicsCheck(m);if(typeof gContactCheck==='function')gContactCheck(m);
  // Bearing metadata changes derived stress, not the constraints or mass.
  // A new model identity refreshes derived plot caches without rerunning.
  gStop();gm=gNormalize(m);gDirty=true;gRecord();gRender();
  gTell('Edited',values?'Pin / bearing geometry updated · nominal estimates only.':'Pin / bearing geometry cleared.');return true
 }catch(e){gTell('Failed',e.message);return false}
}
function gJointReadout(){
 if(gSelectionRefs().length!==1||!gSelected.startsWith('joint:'))return;
 const j=gm.joints.find(j=>j.id===gSelected.slice(6));if(!j)return;
 const v=gJointLoadState(j),set=(id,text)=>{const el=ge(id);if(el)el.textContent=text},val=(k,u)=>gFmt(v[k],3)+' '+u;
 set('gJointQuickValue',gJointLoadLine(j));set('gJointLoadStatus',v.status);
 for(const [id,key,unit] of [['Force','force','N'],['Moment','moment','N·m'],['Fx','fx','N'],['Fy','fy','N'],['Axial','axial','N'],['Normal','normal','N'],['Pressure','pressure','MPa'],['Shear','shear','MPa']])set(id==='Pressure'||id==='Shear'?'gJoint'+id:'gJointResult'+id,val(key,unit))
}
function gEditInspector(){
 const keys=gSelectionRefs();if(keys.length>1){const dock=ge('gPropertiesDock'),el=ge('gInspector');dock.classList.add('g-object-properties');dock.classList.remove('g-analysis-properties');dock.classList.remove('g-motion-properties');el.innerHTML=gGroupMarkup(keys);gBindGroupActions(el);ge('gSelectionType').textContent='Multiple selection';return}

 ge('gPropertiesDock').classList.toggle('g-object-properties',/^(body|joint|trace|measure):/.test(gSelected));
 ge('gPropertiesDock').classList.toggle('g-analysis-properties',gIsLoadRef(gSelected)||gSelected==='physics');
 ge('gPropertiesDock').classList.toggle('g-motion-properties',gIsMotionRef(gSelected));
 if(gSelected.startsWith('measure:')){const t=gMeasureByRef(gm,gSelected);if(t){gMeasureInspector(t);return}}
 if(gSelected.startsWith('trace:')&&typeof gTraceInspector==='function'){gTraceInspector(gTraceByRef(gm,gSelected));return}
 if(gSelected==='physics'||gIsMotionRef(gSelected)||gIsLoadRef(gSelected)){
  const isLoad=gIsLoadRef(gSelected),isPhysics=gSelected==='physics'||isLoad;
  const ref=gSelected,object=gObjectRecord(ref),elastic=/^(spring|connector|stop|gear|contact):/.test(ref);ge('gInspector').innerHTML='<div class="g-section-title">'+(isLoad?'Load properties':isPhysics?'Analysis setup':'Prescribed motion')+'</div>'+(object?'<div class="g-fields">'+gInputField('Name','name',gTreeName(ref),'text','class="g-fill"')+'</div><button id="gRemove" class="g-remove">Delete '+(isLoad?'load':'motion')+'</button>':'')+(elastic?'<button type="button" id="gEditElastic" class="g-action">Edit element</button>':'')+(!isLoad?'<p>'+(isPhysics?'Choose an analysis and set loads.':'Set the prescribed range and motion driver.')+'</p>':'');
  ge('gSelectionType').textContent=isLoad?'Load':isPhysics?'Analysis':'Motion';if(object){const field=ge('gf_name');if(field)field.onchange=()=>gObjectRename(ref,field.value);const remove=ge('gRemove');if(remove)remove.onclick=()=>gDeleteObject(ref);const elasticEdit=ge('gEditElastic');if(elasticEdit)elasticEdit.onclick=()=>gOpenSettings(ref)}return;
 }
 const [kind,id]=gSelected.split(':'),b=kind==='body'?gm.bodies.find(b=>b.id===id):null,j=kind==='joint'?gm.joints.find(j=>j.id===id):null,o=b||j||gm;
 let h=(gIsSuppressed(gm,gSelected)?'<p class="g-suppression-note">Inactive in analysis. Restore this item or its parent body to include it again.</p>':'')+'<div class="g-section-title">'+(b?'Body '+gEsc(b.id):j?'Joint '+gEsc(j.id):'Assembly definition')+'</div><div class="g-fields">'+gInputField('Name','name',o.name,'text','class="g-fill"');
 if(b&&b.id!=='G')h+='<div class="g-fill"><label title="Show this body name when the global Labels control is on. Analysis and geometry are unchanged."><input id="gBodyShowLabel" type="checkbox" '+(b.showLabel!==false?'checked':'')+'> Show name on canvas</label></div>';
 if(b||j){
  const active=!gIsSuppressed(gm,gSelected);
  h+='</div>'+(active&&(b&&b.id!=='G'||j&&j.type!=='F')?'<div class="g-quick-actions">'+(b?'<button id="gPropertyForce" class="g-quick-primary">+ Force</button><button id="gPropertyTorque">+ Torque</button><button id="gPropertyProbe">Probe</button><button id="gPropertyMeasure">Measure</button>':'<button id="gPropertyJointLoad" class="g-quick-primary">+ Joint load</button><button id="gPropertyResistance">+ Resistance</button><button id="gPropertyMeasure">Measure</button>')+'</div>':'')+'<details class="g-geometry-advanced"><summary>Geometry &amp; coordinates</summary><div class="g-fields">';
 }
 if(b)h+=gInputField('Initial X (mm)','x',b.x)+gInputField('Initial Y (mm)','y',b.y)+gInputField('Initial θ (deg)','a',b.a,'number','class="g-fill"');
 if(j){
  const opts=gm.bodies.map(b=>[b.id,b.name+' ('+b.id+')']);
  h+=gSelectField('Joint type','type',j.type,[['R','Revolute (R)'],['P','Prismatic (P)'],['F','Fixed (F)']])+gSelectField('Body A','A',j.A,opts)+gSelectField('Body B','B',j.B,opts)+gInputField('A local X (mm)','ax',j.ax)+gInputField('A local Y (mm)','ay',j.ay)+gInputField('B local X (mm)','bx',j.bx)+gInputField('B local Y (mm)','by',j.by);
  if(j.type==='P')h+=gInputField('Axis in A (deg)','axis',j.axis);
  if(j.type!=='R')h+=gInputField('Relative θ (deg)','rel',j.rel);
 }
 h+='</div>'+(b||j?'</details>':'');
 if(b)h+='<p>Initial body pose. Local markers and joint anchors move rigidly with the body.'+(b.id==='G'?' Ground remains fixed during simulation.':'')+'</p>'+gMarkerInspector(b);
 if(b&&b.id!=='G')h+=(typeof gBodyAssetMarkup==='function'?gBodyAssetMarkup(b):'')+gPhysicsBodyInspector(b);
 if(j)h+='<div class="g-conn">'+gEsc(gm.bodies.find(b=>b.id===j.A)?.name||j.A)+' → '+gEsc(gm.bodies.find(b=>b.id===j.B)?.name||j.B)+'</div><p>'+(j.type==='R'?'Anchor points coincide. Free relative rotation.':j.type==='P'?'Body B slides along the axis defined in body A. Relative orientation is constrained.':'Anchor points and relative orientation are constrained.')+'</p>';
 if(b&&b.id!=='G'&&gActiveBody(b))h+='<button id="gPropertyRailMate" class="g-action" type="button">Mate Prismatic / Slider…</button>';
 if(j?.type==='P')h+=gTravelInspector(j)+(gActiveJoint(j)?'<button id="gRailEditCoordinates" class="g-action" type="button">Edit Prismatic / Slider…</button>':'');
 if(j){if(j.type!=='F'&&!gIsSuppressed(gm,gSelected))h+='<button id="gAssignDrive" class="g-action">'+gJointMotionLabel(j.id)+'</button><button id="gAssignServo" class="g-action">'+(gm.physics.efforts.find(e=>e.joint===j.id)?.controller?'Edit PD servo…':'Add PD servo…')+'</button>';h+=gJointReadoutMarkup(j);if(j.type==='R')h+=gJointBearingMarkup(j)}
 if(gCurrent()?.ok&&!gIsSuppressed(gm,gSelected))h+='<button id="gAdoptPose" class="g-action">Use displayed pose as initial</button>';
 if(gSuppressionObject(gSelected))h+='<button id="gInspectorSuppress" class="g-action">'+(o.suppressed?'Restore':'Suppress')+' '+(b?'body':'joint')+'</button>';
 if(b&&b.id!=='G'||j)h+='<button class="g-remove" id="gRemove">Delete '+(b?'body':'joint')+'</button>';
 if(!b&&!j)h+='<ol class="g-workflow"><li>Place links and ground markers on the drawing.</li><li>Create R, P or F connections between bodies.</li><li>Select a joint and assign a motion driver.</li><li>Assemble, then run motion and inspect results.</li></ol>';
 ge('gInspector').innerHTML=h;ge('gSelectionType').textContent=b?'Body':j?'Joint':'Assembly';
 const action=(id,fn)=>{const el=ge(id);if(el)el.onclick=fn};
 action('gPropertyRailMate',()=>gOpenRailMate({sliderId:b.id}));action('gPropertyForce',()=>gTargetBodyTool('force','body:'+b.id));action('gPropertyTorque',()=>typeof gBeginBodyLoad==='function'?gBeginBodyLoad(b.id,[0,0],'torque'):gCreateBodyLoad(b.id,[0,0],'torque'));action('gPropertyProbe',()=>gEditorMode('probe',false));action('gPropertyJointLoad',()=>typeof gBeginJointLoad==='function'?gBeginJointLoad(j.id,'effort'):gCreateJointLoad(j.id));action('gPropertyResistance',()=>typeof gBeginJointLoad==='function'?gBeginJointLoad(j.id,'resistance'):gCreateResistance(j.id));action('gPropertyMeasure',e=>typeof gOpenDirectMeasure==='function'&&gOpenDirectMeasure(gSelected,e?.currentTarget||null));
 if(b){const labelField=ge('gBodyShowLabel');if(labelField)labelField.onchange=()=>gSetBodyLabelVisibility('body:'+b.id,labelField.checked);gBindMarkerInspector(b);if(typeof gBindBodyAssetInspector==='function')gBindBodyAssetInspector(b)}const sup=ge('gInspectorSuppress');if(sup)sup.onclick=()=>gToggleSuppression(gSelected);const assign=ge('gAssignDrive');if(assign)assign.onclick=()=>gOpenJointMotion(j.id);const adopt=ge('gAdoptPose');if(adopt)adopt.onclick=gAdoptFrame;
 const remove=ge('gRemove');if(remove)remove.onclick=()=>gDeleteObject(gSelected);
 if(j){
  if(j.type==='P'){gBindTravelInspector(j);action('gRailEditCoordinates',()=>gOpenRailMate({jointId:j.id}));}
  action('gJointWrench',e=>gOpenJointWrench(j.id,e?.currentTarget||null));action('gAssignServo',()=>gEngOpen('servo',j.id));
  action('gBearingSave',()=>gSetJointBearing(j.id,{diameter:Number(ge('gBearingDiameter').value),length:Number(ge('gBearingLength').value),shearPlanes:Number(ge('gBearingPlanes').value)}));
  action('gBearingRemove',()=>gSetJointBearing(j.id,null));
  action('gBearingPlot',e=>typeof gOpenDirectMeasure==='function'&&gOpenDirectMeasure('joint:'+j.id,e?.currentTarget||null,'Nominal pin load / stress'));
 }

 ge('gInspector').querySelectorAll('[data-gfield]').forEach(el=>el.onchange=()=>{
  const key=el.dataset.gfield,old=o[key],v=el.type==='number'?Number(el.value):el.value;
  if(el.type==='number'&&(!el.value||!Number.isFinite(v)||Math.abs(v)>1e7||(['mass','inertia'].includes(key)&&v<0))||key==='name'&&!String(v).trim()||j&&key==='A'&&v===j.B||j&&key==='B'&&v===j.A){el.value=old;gTell('Failed','Invalid property. Values must be finite and joint bodies distinct.');return}
  if(key==='name'){gObjectRename(gSelected,v);return}
  if(j&&key==='type'&&v!==old){const conflict=gMotionReferenceError(gm,new Set([j.id]));if(conflict){el.value=old;gTell('Failed',conflict);return}const props=['efforts','resistances','springs','stops'].filter(k=>gm.physics[k]?.some(d=>d.joint===j.id)),gears=gm.physics.gears?.some(d=>d.jointA===j.id||d.jointB===j.id),program=gAllDrives(gm).find(d=>d.joint===j.id&&d.motion),bearing=j.bearing;if(props.length||gears||program||bearing){if(!confirm('Changing joint type also changes motion and load units. Remove incompatible motion program, pin geometry, attached effort, resistance, spring, travel stops and transmission couplings? Ctrl+Z restores them.')){el.value=old;return}for(const k of props)gm.physics[k]=gm.physics[k].filter(d=>d.joint!==j.id);if(gears)gm.physics.gears=gm.physics.gears.filter(d=>d.jointA!==j.id&&d.jointB!==j.id);if(program)delete program.motion;if(bearing)delete j.bearing}}
  o[key]=v;if(j&&key==='type'&&j.type!=='P'){delete j.travelLimit;delete j.visualGuide}if(j&&['A','ax','ay'].includes(key))delete j.am;if(j&&['B','bx','by'].includes(key))delete j.bm;if(j&&key==='type'){if(j.type==='P'&&!j.travelLimit){j.travelLimit=gDefaultTravelSpan(gTravelInitial(gm,j));j.visualGuide=j.travelLimit.slice()}if(j.type==='F'&&gm.drive.joint===j.id)gm.drive.joint='';if(gm.drive.joint===j.id){const l=gLayout(gm);gm.drive.start=gDriveAt(l.q0,l,j);gm.drive.end=gTravelSuggestedEnd(gm,j,gm.drive.start,j.type==='R'?90:100)}const extra=(gm.drives||[]).find(d=>d.joint===j.id);if(extra&&j.type!=='F'){const l=gLayout(gm);extra.start=gDriveAt(l.q0,l,j);extra.end=gTravelSuggestedEnd(gm,j,extra.start,j.type==='R'?90:100)}}
  if(b&&['mass','inertia','comX','comY'].includes(key))gPhysicsChanged('Updated mass properties.');else gInvalidate();
 });
}
function gDriverUI(){
 const d=gm.joints.find(j=>j.id===gm.drive.joint);ge('gDriveJoint').innerHTML='<option value="">None</option>'+gm.joints.filter(j=>j.type!=='F'&&(j.id===gm.drive.joint||!gIsSuppressed(gm,'joint:'+j.id))&&!(gm.drives||[]).some(d=>d.joint===j.id)).map(j=>'<option value="'+gEsc(j.id)+'">'+gEsc(j.name)+' ('+j.type+')</option>').join('');
 const program=gHasMotionProgram(gm.drive),ends=gMotionDisplayEndpoints(gm,gm.drive);ge('gDriveJoint').value=gm.drive.joint;ge('gStart').value=ends[0];ge('gEnd').value=ends[1];ge('gSteps').value=gm.drive.steps;
 ge('gDriveType').textContent=d?(d.type==='R'?'Rotation':'Translation')+(gIsSuppressed(gm,'drive:'+d.id)?' · inactive':''):'None';
 document.querySelectorAll('.g-unit').forEach(e=>e.textContent=d?(d.type==='R'?'(deg)':'(mm)'):'');
 ge('gDriveHint').textContent=d?(program?'Programmed motion · edit from the joint or motion tree. Endpoints are read-only.':d.type==='R'?'θB − θA, in degrees.':'Signed travel along A axis · limits '+gTravelSpan(gm,d).map(v=>gFmt(v,2)).join(' … ')+' mm.'):'Select a revolute or prismatic joint.';
 const suppress=ge('gPrimarySuppress');if(suppress){suppress.disabled=!d;suppress.textContent=gm.drive.suppressed?'Restore motion':'Suppress motion';suppress.title=d&&gIsSuppressed(gm,'joint:'+d.id)?'Joint or body is inactive; restore the dependency too.':'Temporarily exclude prescribed motion';suppress.onclick=()=>d&&gToggleSuppression('drive:'+d.id)}
 ge('gStart').disabled=!d||program;ge('gEnd').disabled=!d||program;ge('gUseCurrent').disabled=!d||program;ge('gRun').disabled=gResolvedPhysicsMode(gm)!=='forward'&&!gDriveList(gm).length;gExtraDriveUI();
 const list=gActiveBodies(gm); const qu=ge('gQuantity'); if(qu.options?.length){const unit=gResolvedPhysicsMode(gm)==='forward'||typeof gProgrammedMotion==='function'&&gProgrammedMotion(gm)?'s':gMulti()?'%':gDrive()?.type==='R'?'rad':'mm';for(const opt of qu.options){if(opt.value==='dx')opt.textContent='dX / dInput (mm/'+unit+')';if(opt.value==='dy')opt.textContent='dY / dInput (mm/'+unit+')';if(opt.value==='da')opt.textContent='dθ / dInput (rad/'+unit+')';}}if(!gm.bodies.some(b=>b.id===gm.probe)){gm.probe=(list.find(b=>b.id!=='G')||list[0])?.id||'';delete gm.probeLocal;gm.probeMarker=''}
 ge('gProbe').innerHTML=list.map(b=>'<option value="'+b.id+'">'+gEsc(b.name)+'</option>').join('');if(gIsSuppressed(gm,'body:'+gm.probe))ge('gProbe').innerHTML+='<option value="'+gEsc(gm.probe)+'">'+gEsc(gm.bodies.find(b=>b.id===gm.probe)?.name||gm.probe)+' (inactive)</option>';ge('gProbe').value=gm.probe;ge('gProbe').disabled=!list.length;gProbePointUI();gUpdateProbeReadout();
}
function gPoints(l,q){
 const pts=[];
 for(const b of gActiveBodies(gm)){const p=gPose(l,q,b.id);pts.push([p[0]*GL,p[1]*GL]);for(const m of gMarkers(b))pts.push(gWorld(p,m.x,m.y).map(v=>v*GL));if(b.kind==='profile')for(const v of b.outline||[])pts.push(gWorld(p,...v).map(x=>x*GL));for(const v of gAssetOutline(b)||[])pts.push(gWorld(p,...v).map(x=>x*GL));}
 for(const j of gActiveJoints(gm)){for(const [id,x,y] of [[j.A,j.ax,j.ay],[j.B,j.bx,j.by]]){const p=gWorld(gPose(l,q,id),x,y);pts.push(p.map(v=>v*GL))}}
 for(const j of gActiveJoints(gm).filter(j=>j.type==='P'&&Array.isArray(j.visualGuide))){
  const a=gPose(l,q,j.A),p=gWorld(a,j.ax,j.ay),t=a[2]+j.axis*GDEG;
  for(const v of j.visualGuide)pts.push([p[0]*GL+v*Math.cos(t),p[1]*GL+v*Math.sin(t)]);
 }
 if(typeof gContactBounds==='function')pts.push(...gContactBounds(gm,l,q));
 if(typeof gConnectorBounds==='function')pts.push(...gConnectorBounds(gm,l,q));
 if(typeof gTransmissionBounds==='function')pts.push(...gTransmissionBounds(gm,l,q));
 return pts;
}
function gViewCssScale(){
 const {width,height}=ge('gDrawing').getBoundingClientRect();return width>1&&height>1?Math.max(.1,Math.min(width/gCanvasW,height/gCanvasH)):1;
}
function gFitScale(xs,ys,span){const px=gViewCssScale();return Math.min((gCanvasW-110/px)/Math.max(xs+span*.18,40),(gCanvasH-115/px)/Math.max(ys+span*.18,40),3)}
function gFitBounds(){
 gViewportSize();const {l,q}=gContext(),pts=gPoints(l,q);
 if(gr?.frames.length){const step=Math.max(1,Math.floor(gr.frames.length/120));for(let k=0;k<gr.frames.length;k+=step)pts.push(...gPoints(l,gr.frames[k].q));pts.push(...gPoints(l,gr.frames.at(-1).q))}
 if(typeof gRailMateBounds==='function')pts.push(...gRailMateBounds());
 if(typeof gTraceBounds==='function')for(const p of gTraceBounds(gm,gr)||[])if(Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))pts.push(p);
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(const p of pts){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1])}let span=Math.max(100,x1-x0,y1-y0);
 gBounds={cx:(x0+x1)/2,cy:(y0+y1)/2,xs:x1-x0,ys:y1-y0,span,scale:Math.max(.001,gFitScale(x1-x0,y1-y0,span))};
}
function gDraw(){
 const {l,q}=gContext();gViewportSize();if(!gBounds)gFitBounds();
 const css=gViewCssScale();
 // Rescale the fitted reference when the view aspect changes while keeping
 // the user's centre (world units) and relative zoom target stable.
 if(!gDrag&&gBounds.span!==undefined){const s=Math.max(.001,gFitScale(gBounds.xs,gBounds.ys,gBounds.span));if(Math.abs(s-gBounds.scale)>1e-9){const ratio=s/gBounds.scale;gPan=gPan.map(v=>v*ratio);gBounds.scale=s;gLastPickClick=null}}
 const W=gCanvasW,H=gCanvasH,scale=gBounds.scale*gZoom,ox=W/2-gBounds.cx*scale+gPan[0],oy=H/2+gBounds.cy*scale+gPan[1];
 gViewTransform={scale,ox,oy};
 const svg=gDrawMarkup(l,q,{W,H,scale,ox,oy,css});
 ge('gDrawing').innerHTML=svg+'<g id="gPreviewLayer" pointer-events="none">'+gEditorOverlay('',scale,ox,oy)+gSelectionBoxMarkup()+'</g>';
 gRefreshViewSelection();ge('gViewScale').textContent=Math.round(gZoom*100)+'%';
}
// Shared viewport/vector renderer. Video excludes editing and selection UI.
function gDrawMarkup(l,q,{W,H,scale,ox,oy,css,exportScene=false}){
 const px=n=>n/css,p=v=>[ox+v[0]*GL*scale,oy-v[1]*GL*scale],line=gSvgLine,circle=gSvgCircle,label=gSvgText;
 const raw=px(65)/scale,pow=10**Math.floor(Math.log10(raw)),grid=[1,2,5,10].map(v=>v*pow).find(v=>v>=raw)||pow*10,gs=grid*scale;
 let svg='<defs><pattern id="gGridPattern" patternUnits="userSpaceOnUse" width="'+gs+'" height="'+gs+'" x="'+((ox%gs+gs)%gs)+'" y="'+((oy%gs+gs)%gs)+'"><path d="M'+gs+' 0H0V'+gs+'" fill="none" stroke="#E1E5E8" stroke-width="'+px(.8)+'"/></pattern></defs><rect width="'+W+'" height="'+H+'" fill="#ffffff"/>';
 if(gShowGrid)svg+='<rect width="'+W+'" height="'+H+'" fill="url(#gGridPattern)"/>';
 // The axes and their tick labels remain subtle and do not participate in selection.
 svg+='<g pointer-events="none">'+line([0,oy],[W,oy],'#A3AAB0',px(1))+line([ox,0],[ox,H],'#A3AAB0',px(1));
 if(gShowGrid){
  const y=Math.max(px(13),Math.min(H-px(9),oy+px(14))),x=Math.max(px(13),Math.min(W-px(30),ox+px(7)));
  for(let i=Math.ceil((0-ox)/gs);i<=Math.floor((W-ox)/gs);i++)if(i!==0)svg+=label([ox+i*gs,y],gFmt(i*grid,grid<1?1:0),'#626D76',px(11),'text-anchor="middle"');
  for(let i=Math.ceil((oy-H)/gs);i<=Math.floor(oy/gs);i++)if(i!==0)svg+=label([x,oy-i*gs+px(3)],gFmt(i*grid,grid<1?1:0),'#626D76',px(11));
 }
 svg+='</g>';
 const scene=gSceneGeometry(gm,l,q,p,{W,H,scale,labels:gShowLabels,jointLabels:gJointLabels,cssScale:exportScene?css:undefined});gHitIndex=scene.hit;svg+=scene.html;svg+=gPhysicsOverlay(l,q,p,css);
 // Coordinate triad and scale legend sit outside the main drawing.
 const y=H-px(28);svg+='<g pointer-events="none">'+line([px(28),y],[px(66),y],'#b35b55',px(1.5))+line([px(28),y],[px(28),y-px(37)],'#45856b',px(1.5))+label([px(70),y+px(4)],'X','#b35b55',px(11))+label([px(24),y-px(43)],'Y','#45856b',px(11))+circle([px(28),y],px(2.8),'#82909b','#fff',px(1));
 const bars=grid*scale,right=W-px(24);svg+=line([right-bars,y],[right,y],'#617583',px(1.5))+line([right-bars,y-px(5)],[right-bars,y+px(5)],'#617583',px(1))+line([right,y-px(5)],[right,y+px(5)],'#617583',px(1))+label([right-bars,y-px(10)],gFmt(grid,grid<1?2:0)+' mm','#5b7180',px(10))+'</g>';
 if(gm.probe&&!gIsSuppressed(gm,'body:'+gm.probe)&&(gm.probeLocal||gCurrent()?.ok&&gResultVisible)){const probe=p(gProbePose(l,q,gm.probe));svg+='<g pointer-events="none">'+circle(probe,px(5),'#fff','#247d79',px(1.6))+line([probe[0]-px(9),probe[1]],[probe[0]+px(9),probe[1]],'#247d79',px(1))+line([probe[0],probe[1]-px(9)],[probe[0],probe[1]+px(9)],'#247d79',px(1))+'</g>'}
 return svg;
}
function gRefreshPreview(){
 const t=gViewTransform,layer=ge('gPreviewLayer');
 if(t&&layer)layer.innerHTML=gEditorOverlay('',t.scale,t.ox,t.oy)+gSelectionBoxMarkup();else gDraw();
}
function gSeries(){
 const frames=gr?.frames||[],id=gm.probe,k=ge('gQuantity').value,d=gDrive(),l=gr?.l;if(!frames.length||!l)return [];
 const v=frames.map(s=>{let p=id?gProbePose(l,s.q,id):[0,0,0];return {u:s.drive,x:p[0]*GL,y:p[1]*GL,a:p[2]/GDEG,res:s.res,rank:s.rank,pivot:s.pivot}});
 return v.map((r,i)=>{let z;if(k[0]==='d'){let a=v[Math.max(0,i-1)],b=v[Math.min(v.length-1,i+1)],q=k.slice(1),du=(b.u-a.u)*(gInputUnit()==='deg'?GDEG:1);z=du?(b[q]-a[q])*(q==='a'?GDEG:1)/du:NaN}else z=r[k];return {u:r.u,z,x:r.x,y:r.y}});
}
function gChart(){
 if(typeof gAdvancedChart==='function'&&ge('gPlotX'))return gAdvancedChart();
 let sr=gSeries(),W=840,H=200,L=67,R=17,T=12,B=30,svg='<rect width="840" height="200" fill="white"/>';
 if(!sr.length){ge('gChart').innerHTML=svg+'<text x="420" y="97" text-anchor="middle" font-family="Segoe UI,Arial" font-size="12" fill="#697b8c">Run a motion sweep to plot results.</text>';ge('gResultMeta').textContent='No result';return}
 if(ge('gQuantity').value==='xy'){gTrajectoryChart(sr);return}
 const vs=sr.filter(x=>Number.isFinite(x.z));if(!vs.length){ge('gChart').innerHTML=svg+'<text x="420" y="97" text-anchor="middle" font-size="12" fill="#697b8c">Quantity undefined for a single or zero-span sample.</text>';return}
 let a=sr[0].u,b=sr.at(-1).u;if(a===b)b=a+1;
 let lo=Math.min(...vs.map(x=>x.z)),hi=Math.max(...vs.map(x=>x.z));if(hi===lo){const e=Math.max(1e-9,Math.abs(lo)*.1,1e-5);lo-=e;hi+=e}else{const pad=(hi-lo)*.08;lo-=pad;hi+=pad}
 const X=u=>L+(W-L-R)*(u-a)/(b-a),Y=z=>T+(H-T-B)*(hi-z)/(hi-lo),txt=(x,y,t,anchor='start')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-family="Consolas,monospace" font-size="10" fill="#617380">'+gEsc(t)+'</text>';
 for(let i=0;i<=4;i++){let z=lo+(hi-lo)*i/4,y=Y(z);svg+='<line x1="'+L+'" y1="'+y+'" x2="'+(W-R)+'" y2="'+y+'" stroke="#dce4eb"/>'+txt(L-6,y+3,Math.abs(z)<.001&&z!==0?z.toExponential(1):gFmt(z,2),'end')}
 for(let i=0;i<=6;i++){let u=a+(b-a)*i/6,x=X(u);svg+='<line x1="'+x+'" y1="'+T+'" x2="'+x+'" y2="'+(H-B)+'" stroke="#edf1f4"/>'+txt(x,H-B+13,gFmt(u,1),'middle')}
 svg+='<path d="M'+L+' '+T+'V'+(H-B)+'H'+(W-R)+'" fill="none" stroke="#8596a4"/>';
 let path='',pen=false;for(const s of sr){if(!Number.isFinite(s.z)){pen=false;continue}path+=(pen?'L':'M')+X(s.u)+' '+Y(s.z);pen=true}svg+='<path d="'+path+'" fill="none" stroke="#286b96" stroke-width="1.8"/>';
 let s=sr[gi];if(s){svg+='<line x1="'+X(s.u)+'" y1="'+T+'" x2="'+X(s.u)+'" y2="'+(H-B)+'" stroke="#a96b36" stroke-dasharray="4 3"/>';if(Number.isFinite(s.z))svg+='<circle cx="'+X(s.u)+'" cy="'+Y(s.z)+'" r="3.5" fill="#fff" stroke="#a96b36" stroke-width="1.5"/>'}
 svg+=txt((L+W-R)/2,H-3,(gInputUnit()==='s'?'Simulation time':'Input position')+' ('+gInputUnit()+')','middle');ge('gChart').innerHTML=svg;ge('gResultMeta').textContent=sr.length+' samples';ge('gChart').dataset.a=a;ge('gChart').dataset.b=b;
}
function gTable(){const l=gr?.l,frames=gr?.frames||[];if(!frames.length){ge('gTable').innerHTML='<tbody><tr><td>No sweep results.</td></tr></tbody>';return}
 const id=gm.probe;ge('gTable').innerHTML='<thead><tr><th>Frame</th><th>'+(gInputUnit()==='s'?'Time':'Input')+' ('+gInputUnit()+')</th><th>X (mm)</th><th>Y (mm)</th><th>θ (deg)</th><th title="Physical mobility before prescribed motion constraints">Assembly DOF</th><th>Rank</th><th>Residual</th></tr></thead><tbody>'+frames.map((s,k)=>{const p=id?gProbePose(l,s.q,id):[NaN,NaN,NaN];return '<tr data-frame="'+k+'" class="'+(gi===k?'current':'')+'"><td>'+(k+1)+'</td><td>'+gFmt(s.drive)+'</td><td>'+gFmt(p[0]*GL)+'</td><td>'+gFmt(p[1]*GL)+'</td><td>'+gFmt(p[2]/GDEG)+'</td><td>'+s.dof+'</td><td>'+s.rank+'</td><td>'+s.res.toExponential(2)+'</td></tr>'}).join('')+'</tbody>';
}
function gFrameUI(){
 const s=gCurrent(),frames=gr?.frames||[],n=frames.length,{l,q}=gContext(),c=gConstraints(gm,l,q),rank=gRank(c.J,q.length);const timeAxis=gInputUnit()==='s',timeLabel=ge('gInputLabel');if(timeLabel)timeLabel.textContent=timeAxis?'Time':'Input position';const axis=ge('gPlotX');if(axis?.options?.length)axis.options[0].textContent=timeAxis?'Simulation time (s)':'Input position';ge('gInput').textContent=s&&s.drive!==null?gFmt(s.drive,2)+(timeAxis?' s':gMulti()?'%':gDrive()?.type==='R'?'°':' mm'):'—';ge('gDOF').textContent=s?s.dof:q.length-rank;ge('gRank').textContent=(s?s.rank:rank)+' / '+q.length;ge('gResidual').textContent=s?s.res.toExponential(2):gMax(c.r).toExponential(2);ge('gIterations').textContent=s?s.iterations:'—';ge('gPivot').textContent=s&&s.drive!==null?s.pivot.toExponential(2):'—';
 ge('gTimeline').max=Math.max(0,n-1);ge('gTimeline').value=gi;ge('gTimeline').disabled=n<2;
 ge('gTimebar').classList.toggle('g-inactive',n<1);ge('gSpeed').disabled=n<2;gPlaybackModeUI();ge('gFrame').textContent=n?(gi+1)+' / '+n+' · '+gFmt(gPlaybackTimeAt(gi),2)+' s':'No sweep';for(const id of ['gPlay','gFirst','gLast'])ge(id).disabled=n<2;ge('gExport').disabled=!n;if(typeof gVideoEnableUI==='function')gVideoEnableUI();ge('gModelState').textContent=s&&s.ok?(s.positionOnly?'Position only · singularity vicinity':'Solved configuration'):s?'Unclosed configuration':'Initial configuration';ge('gViewportMode').textContent=(s&&s.ok?'Solution':'Model geometry')+' · XY';
 gDraw();if((typeof gResultIsOpen==='function'?gResultIsOpen('plot'):gPlot==='plot'))gChart();if((typeof gResultIsOpen==='function'?gResultIsOpen('diagnostics'):gPlot==='diagnostics'))gDiagnosticsUI();if((typeof gResultIsOpen==='function'?gResultIsOpen('table'):gPlot==='table')){ge('gTable').querySelectorAll('tr.current').forEach(t=>t.classList.remove('current'));ge('gTable').querySelector('[data-frame="'+gi+'"]')?.classList.add('current')}
 if(typeof gRefreshCanvasPlots==='function')gRefreshCanvasPlots();if(typeof gMeasureReadout==='function')gMeasureReadout();gJointReadout();
}
function gRender(){gTree();gEditInspector();gDriverUI();gTaskUI();gPhysicsUI();gFrameUI();gSelectionInfo();if(typeof gPlotSourceSync==='function')gPlotSourceSync();if(typeof gTraceRefreshUI==='function')gTraceRefreshUI();if((typeof gResultIsOpen==='function'?gResultIsOpen('table'):gPlot==='table'))gTable()}
function gRevealSelected(){
 const tree=ge('gTree'),row=gTreeControl('gsel',gSelected)||tree.querySelector('.g-node.active');
 if(!row||!tree.clientHeight)return;
 // Only the scrollable object list moves; scrollIntoView can move the viewport.
 const tr=tree.getBoundingClientRect(),rr=row.getBoundingClientRect();
 if(rr.top<tr.top)tree.scrollTop+=rr.top-tr.top;
 else if(rr.bottom>tr.top+tree.clientHeight)tree.scrollTop+=rr.bottom-tr.top-tree.clientHeight;
}
function gOpenSettings(which,legacy=false){
 if(!['select','move','pose'].includes(gTool))gEditorMode('select',false);
 gSelect(which);if(!legacy&&gIsMotionRef(which)&&typeof gOpenMotionWorkspace==='function'){gOpenMotionWorkspace(which);return}if(!legacy&&typeof gOpenLoadWorkspace==='function'&&/^(load|effort|resistance):/.test(which)&&gOpenLoadWorkspace(which))return;if(which.startsWith('effort:')&&gm.physics.efforts.find(e=>e.joint===which.slice(7))?.controller&&typeof gEngOpen==='function'){gEngOpen('servo',which.slice(7));return}if(which.startsWith('contact:')&&typeof gContactOpen==='function'){gContactOpen(which.slice(8));return}if(which.startsWith('drive:')&&typeof gEngOpen==='function'&&gOpenJointMotion(which.slice(6)))return;if(which.startsWith('connector:')&&gSuppressionObject(which)?.type==='cable'&&typeof gSpecialOpen==='function'){gSpecialOpen('cable',which);return}if(which.startsWith('gear:')&&typeof gSpecialOpen==='function'){const item=gSuppressionObject(which);gSpecialOpen(item?.kind||'gear',which);return}if(/^(spring|connector|stop|gear):/.test(which)&&typeof gEngOpen==='function'){const [type,id]=which.split(':');gEngOpen(type,id);return}gSetSidebar('properties');
 const physics=which==='physics'||gIsLoadRef(which);
 ge('gPhysicsPanel').open=physics;ge('gDrivePanel').open=!physics;
 const scroll=ge('gPropertiesDock').querySelector('.g-scroll');if(scroll)scroll.scrollTop=0;
 if(which.startsWith('drive:')&&which.slice(6)!==gm.drive.joint){
  ge('gDriveAdvanced').open=true;
  const i=(gm.drives||[]).findIndex(d=>d.joint===which.slice(6));
  if(i>=0){const field=ge('gExtraDrives').querySelector('[data-drive="'+i+'"][data-param="start"]');field?.focus({preventScroll:true});field?.scrollIntoView?.({block:'nearest'});}
 }
}
function gSelect(k){
 const before=gSelected;if(k.startsWith('drive:')&&!gSuppressionObject(k))k='drive';
 if(gIsLoadRef(k)&&!gSuppressionObject(k))k='physics';
 if(k.startsWith('trace:')&&!gTraceByRef(gm,k)||k.startsWith('measure:')&&!gMeasureByRef(gm,k))k='model';gSelected=k;gClearSelectionGroup();gRefreshObjectActions();gRefreshTreeSelection();gRevealSelected();gEditInspector();gRefreshViewSelection();if(gDimensionsShown||gDimensionRef)gRefreshPreview();gSelectionInfo();if(typeof gTraceRefreshUI==='function'&&(k.startsWith('trace:')||before.startsWith('trace:')))gTraceRefreshUI();
 if(gIsLoadRef(k)||gIsLoadRef(before)||k==='physics')gPhysicsUI();if(typeof gMotionAcceptSelection==='function')gMotionAcceptSelection(k);if(typeof gLoadAcceptSelection==='function')gLoadAcceptSelection(k);if(typeof gForceAcceptSelection==='function')gForceAcceptSelection(k);if(typeof gPlotAcceptSelection==='function')gPlotAcceptSelection(k);
}
function gSeek(n){gLastPickClick=null;gi=Math.max(0,Math.min((gr?.frames.length||1)-1,Math.round(n)));if(!gPlaying){gPlaybackDirection=1;gPlaybackResume=false}gFrameUI();if(typeof gSmartRefresh==='function')gSmartRefresh()}
function gAcceptRun({mode,result,physics}){
 // Camera and reserved timeline geometry remain stable. Fit is explicit.
 gr=result;gp=physics;ga=null;gi=0;gPlaybackDirection=1;gPlaybackResume=false;
 if(gr.l)gr.l=gLayout(gm);
 gTell(gr.branchRequest?'Warning':gr.complete&&gp?.complete!==false?(gr.singularEvents?.length?'Warning':'Complete'):gr.frames.length?'Stopped':'Failed',gr.message+(gr.frames.length?' Max scaled residual '+Math.max(...gr.frames.map(f=>f.res)).toExponential(2)+'.':'')+(gp?.message&&mode!=='forward'?' '+gp.message:mode==='forward'?(gp?.initialVelocity==='projected'?' Requested body rates projected to consistent constraints.':gp?.initialVelocity==='prescribed-compatible'?' Prescribed-compatible initial rates; integrated passive coordinates.':' Initial rest; regularized kinetic resistance.'):''),'solver');gRender();
}
// Synchronous entry point for reference/regression callers; the actual Run
// button is bound to the asynchronous workspace lifecycle in main.js.
function gRunSweep(){
 gEditorMode('select',false);gStop();try{gAcceptRun(gConsumeSteps(gRunCalculation(gm)))}catch(e){gTell('Failed',e.message,'solver')}
}
function gAssemble(){
 gEditorMode('select',false);gStop();try{gCheck(gm);const l=gLayout(gm);ga=gSolve(gm,l,l.q0,null);gr=null;gp=null;gi=0;gBounds=null;gTell(ga.ok?'Complete':'Failed',ga.ok?'Assembled. '+ga.dof+' free DOF; scaled residual '+ga.res.toExponential(2)+'.':(ga.travelViolation?.message||'Unclosed constraints. Scaled residual '+ga.res.toExponential(2)+'. Check anchors and initial poses.'),'assembly');gRender()}catch(e){gTell('Failed',e.message,'assembly')}
}
function gDownload(name,content,mime){const u=URL.createObjectURL(new Blob([content],{type:mime})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function gVerify(){
 let lines=[],worst=0,ok=true;
 for(const preset of ['slider','fourbar','yoke','toggle']){
  const m=gPreset(preset),r=gSweep(m),l=r.l;let err=0,ref=0;
  for(const frame of r.frames.filter((_,k)=>k%25===0)){const c=gConstraints(m,l,frame.q,frame.drive),h=1e-6;for(let k=0;k<frame.q.length;k++){let p=frame.q.slice(),n=frame.q.slice();p[k]+=h;n[k]-=h;
   const rp=gConstraints(m,l,p,frame.drive,false).r,rn=gConstraints(m,l,n,frame.drive,false).r;for(let i=0;i<rp.length;i++)err=Math.max(err,Math.abs((rp[i]-rn[i])/(2*h)-c.J[i][k]))}
   if(preset==='slider'){const a=frame.drive*GDEG,x=100*Math.cos(a)+Math.sqrt(260**2-(35+100*Math.sin(a))**2);ref=Math.max(ref,Math.abs(gPose(l,frame.q,'B3')[0]*GL-x))}
   if(preset==='yoke')ref=Math.max(ref,Math.abs(gPose(l,frame.q,'B3')[0]*GL-75*Math.cos(frame.drive*GDEG)));
  }
  const pass=err<1e-6&&ref<1e-5&&(preset==='toggle'?!r.complete&&r.frames.length>0:r.complete);ok=ok&&pass;worst=Math.max(worst,err);lines.push((pass?'PASS':'FAIL')+' '+m.name+': '+r.frames.length+'/'+m.drive.steps+'; Jacobian error '+err.toExponential(2)+(preset==='slider'||preset==='yoke'?'; analytical x error '+ref.toExponential(2)+' mm':'')+(preset==='toggle'?'; expected infeasible travel detected':''));
 }
 const am=gPreset('arm'),ar=gSweep(am),af=ar.frames.at(-1),ap=af?gPose(ar.l,af.q,'B2'):[],ae=af?Math.max(Math.abs(ap[0]*GL-100*Math.cos(110*GDEG)),Math.abs(ap[1]*GL-100*Math.sin(110*GDEG)),Math.abs(ap[2]-150*GDEG)):Infinity,passArm=ar.complete&&af.dof===2&&ae<1e-6;ok=ok&&passArm;lines.push((passArm?'PASS':'FAIL')+' RR arm: '+ar.frames.length+'/241; two independent drivers; reference pose error '+ae.toExponential(2));
 const dm=gPreset('slider'),dl=gLayout(dm),dr=gDragPosition(dm,dl,dl.q0,'B3',[0,0],[250,-35],30),pd=dr.ok&&dr.moved&&dr.distance<1e-4&&dr.res<1e-8;ok=ok&&pd;lines.push((pd?'PASS':'FAIL')+' Constrained mouse drag: closure '+(dr.res??Infinity).toExponential(2)+'; target error '+(dr.distance??Infinity).toExponential(2)+' mm');
 const tm=gPreset('toggle');tm.drive.end=200;const tr=gSweep(tm),tp=!tr.complete&&tr.message.includes('Near-singular');ok=ok&&tp;lines.push((tp?'PASS':'FAIL')+' Toggle at exact end position: '+tr.message);
 // Equal links, signed P input, no sample at zero. The two regular
 // endpoint frames straddle a rank-loss configuration. Do not emit the
 // frame after it, independently of the requested output resolution.
 for(const count of [31,1000]){
  const crossing=gPreset('toggle');crossing.joints.find(j=>j.id==='J4').travelLimit=[-400,400];crossing.drive.end=-199;crossing.drive.steps=count;
  const r=gSweep(crossing),last=r.frames.at(-1),pass=!r.complete&&!!last&&last.drive>0&&r.frames.every(f=>f.drive>0)&&/singular|not uniquely constrained/i.test(r.message);
  ok=ok&&pass;lines.push((pass?'PASS':'FAIL')+' Hidden center rank loss, '+count+' requested samples: '+r.message);
 }
 // Independent geometric reference for the formerly skipped dead center
 // of the common-ram press: cos(alpha*)=100/(100+L_toggle).
 if(typeof gMachinePreset==='function'){
  const safe=gPreset('machine-mech-double-toggle'),sr=gSweep(safe),unsafe=gPreset('machine-mech-double-toggle');unsafe.drive.end=-61;
  const ur=gSweep(unsafe),aStar=-Math.acos(100/(100+Math.hypot(-100+100*Math.cos(-45*GDEG),140+100*Math.sin(-45*GDEG))))/GDEG;
  const last=ur.frames.at(-1)?.inputs?.[unsafe.drive.joint],pass=sr.complete&&!ur.complete&&Number.isFinite(last)&&last>aStar&&/singular|not uniquely constrained/i.test(ur.message);
  ok=ok&&pass;lines.push((pass?'PASS':'FAIL')+' Double-toggle press: regular default and stopped original path near '+aStar.toFixed(5)+' deg.');
 }
 const pm={name:'Reference P slider',bodies:[gb('G','Ground'),{...gb('B1','Block'),mass:2,inertia:.01,comX:0,comY:0}],joints:[gj('J1','Slide','P','G','B1',0,0,0,0)],drive:{joint:'J1',start:0,end:100,steps:21},probe:'B1',physics:{mode:'quasistatic',duration:2,law:'linear',gravity:[0,-9.80665],loads:[{id:'L1',body:'B1',x:0,y:0,fx:-30,fy:0,torque:0,frame:'global'}],efforts:[]}};
 const pr=gPhysicsSweep(pm,gSweep(pm)),pe=Math.max(...pr.frames.map(f=>Math.max(Math.abs(f.driver.J1.effort-30),Math.abs(f.joint.J1.fy-19.6133))));const pp=pr.complete&&pr.frames.length===21&&pe<1e-8;ok=ok&&pp;lines.push((pp?'PASS':'FAIL')+' Static P slider: analytic driver and vertical reaction error '+pe.toExponential(2)+' N');
 for(const preset of ['pendulum','double-pendulum','crank-rocker','parallelogram','trammel','quick-return']){
  const m=gPreset(preset),r=gSweep(m),err=Math.max(0,...r.frames.map(f=>f.res)),pass=r.complete&&err<1e-8&&r.frames.every(f=>f.free===0);
  ok=ok&&pass;lines.push((pass?'PASS':'FAIL')+' '+m.name+': '+r.frames.length+'/'+m.drive.steps+'; closure '+err.toExponential(2));
 }
 for(const preset of ['free-pendulum','damped-slider']){
  const m=gPreset(preset),r=gForwardSweep(m),err=Math.max(0,...r.frames.map(f=>f.res)),power=Math.max(0,...r.physics.frames.map(f=>f.powerResistance||0)),pass=r.complete&&err<1e-8&&power<1e-10;
  ok=ok&&pass;lines.push((pass?'PASS':'FAIL')+' '+m.name+': '+r.frames.length+'/'+m.drive.steps+'; closure '+err.toExponential(2)+'; non-positive resistance power');
 }
 const hybrid=gNormalize(gPreset('driven-pendulum')),hr=gForwardSweep(hybrid),hc=Math.max(0,...hr.frames.map(f=>f.res)),hp=Math.max(0,...hr.physics.frames.map(f=>Math.abs(f.powerBalance))),hm=hr.complete&&hr.frames.length===hybrid.drive.steps&&hr.frames.every(f=>f.free===1)&&hr.physics.frames.every(f=>Number.isFinite(f.driver?.J1?.effort))&&hc<1e-8&&hp<1e-8;
 ok=ok&&hm;lines.push((hm?'PASS':'FAIL')+' Moving-support pendulum: '+hr.frames.length+'/'+hybrid.drive.steps+'; mixed motion closure '+hc.toExponential(2)+'; power balance '+hp.toExponential(2)+' W');
 const spectrum=gJacobianSpectrum([[3,0,0],[0,1,0]],3),sv= spectrum.rank===2&&spectrum.nullity===1&&Math.abs(spectrum.ratio-1/3)<1e-12&&Math.abs(spectrum.condition-3)<1e-12;
 ok=ok&&sv;lines.push((sv?'PASS':'FAIL')+' Rectangular Jacobian SVD: rank 2, one free coordinate, condition 3.');
 const study=gStudyCase(gPreset('damped-slider'),'resistance:J1:viscous',12,{samples:61,diagnostics:false}),exact=.3*(1.2-(1-Math.exp(-6*1.2))/6)*1000,st=study.complete&&Math.abs(study.probeStrokeX-exact)<1e-4;
 ok=ok&&st;lines.push((st?'PASS':'FAIL')+' Design study damped slider: independent scalar stroke reference; error '+Math.abs((study.probeStrokeX??Infinity)-exact).toExponential(2)+' mm.');
 // Independent two-circle closure: a slider drives the crank through a
 // simple branch intersection. A longer rod makes a real forbidden interval.
 for(const [L,count,expect] of [[700,521,true],[700,520,true],[701,521,false]]){
  const x0=-260,e=200,r0=500;
  function reference(x,alternate=false){const d=Math.hypot(x,e),a=(d*d+r0*r0-L*L)/(2*d),h=Math.sqrt(Math.max(0,r0*r0-a*a)),u=x/d,v=-e/d;return [[a*u-h*v,a*v+h*u],[a*u+h*v,a*v-h*u]].sort((a,b)=>b[1]-a[1])[alternate&&x>0?1:0]}
  const [x,y]=reference(x0),m=gNormalize({name:'Branch intersection reference',bodies:[gb('G','Ground'),{...gb('B1','Slider'),x:x0,y:-e},{...gb('B2','Rod'),x:x0,y:-e,a:Math.atan2(y+e,x-x0)/GDEG},{...gb('B3','Crank'),a:Math.atan2(y,x)/GDEG}],joints:[gj('J1','Slide','P','G','B1',0,-e,0,0),gj('J2','Slider-rod','R','B1','B2',0,0,0,0),gj('J3','Ground-crank','R','G','B3',0,0,0,0),gj('J4','Crank-rod','R','B3','B2',r0,0,L,0)],drive:{joint:'J1',start:x0,end:260,steps:count,motion:{type:'range',law:'smooth'}},physics:{mode:'kinematics',duration:3,law:'smooth',singularityPolicy:'branch'}});
  const pending=gSweep(m),request=pending.branchRequest,wait=!pending.complete&&!!request&&request.options.length===2&&request.selected===null&&pending.frames.every(f=>f.inputs.J1<=1e-8);
  if(!expect){const pass=!pending.complete&&pending.frames.length>0&&!request&&!pending.singularEvents?.length;ok=ok&&pass;lines.push((pass?'PASS':'FAIL')+' Offset slider L='+L+' mm: infeasible interval rejected');continue}
  ok=ok&&wait;lines.push((wait?'PASS':'FAIL')+' Offset slider '+count+' samples: requires explicit branch decision.');
  for(const choice of ['smooth','switch']){
   const res=request?gSweep(m,[{eventId:request.id,choice}]):pending,phys=gPhysicsSweep(m,res),
    err=Math.max(...res.frames.map(f=>{const [u,v]=reference(f.inputs.J1,choice==='switch'),d=gPose(res.l,f.q,'B3')[2]-Math.atan2(v,u);return Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))}));
   const marked=phys.frames.filter(f=>f.positionOnly),pass=res.complete&&phys.complete&&res.frames.length===count&&res.singularEvents?.length===1&&res.singularEvents[0].selected===choice&&err<1e-7&&marked.length>0&&marked.every(f=>f.body.B3.omega===null&&f.body.B3.alpha===null);
   ok=ok&&pass;lines.push((pass?'PASS':'FAIL')+' Offset slider '+choice+' L='+L+' mm: '+res.frames.length+'/'+count+'; analytical angle error '+err.toExponential(2)+' rad; withheld rates');
  }
 }
 const sup=gPreset('slider');sup.bodies[1].suppressed=true;const sp=gActiveBodies(sup).length===3&&gActiveJoints(sup).length===2&&gDriveList(sup).length===0;ok=ok&&sp;lines.push((sp?'PASS':'FAIL')+' Suppression dependency cascade (body → joints → motion).');
 gTell(ok?'Complete':'Failed','Built-in regression '+(ok?'passed.':'failed.')+' Max scaled Jacobian error '+worst.toExponential(2)+'.');gLogLines.push(...lines);ge('gLog').textContent=gLogLines.join('\n');gResult('log');
}
/* Large spectrum audits run cooperatively between event-loop turns, so a
   lengthy result cannot lock the editor. The cached frame analysis is shared
   by the assessment, plot and full CSV export. A model change cancels it. */
let gDiagnosticTask=null;
function gRequestDiagnostics(){
 if(!gr)return null;
 const result=gr,model=gm,entry=gDiagnosticCacheEntry(model,result),n=result.frames.length;
 if(entry.run)return entry.run;
 const cols=result.l?.q0.length||0,rows=gActiveJoints(model).length*2+gDriveList(model).length;
 if(n*Math.max(1,cols)*Math.max(1,rows)<=120000)return gRunDiagnostics(model,result);
 if(gDiagnosticTask?.result===result&&gDiagnosticTask?.model===model)return null;
 const task={result,model,index:0,total:n,exportRequested:false};
 gDiagnosticTask=task;
 const tick=()=>{
  if(gr!==result||gm!==model||gDiagnosticTask!==task){if(gDiagnosticTask===task)gDiagnosticTask=null;return}
  const start=performance.now();
  do{gCachedFrameDiagnostics(model,result,task.index++);}while(task.index<n&&performance.now()-start<12);
  if(task.index<n){
   const label='Assessing Jacobians · '+task.index+' / '+n;
   if(((typeof gResultIsOpen==='function'?gResultIsOpen('diagnostics'):gPlot==='diagnostics'))&&ge('gDiagProgress'))ge('gDiagProgress').textContent=label;
   if(((typeof gResultIsOpen==='function'?gResultIsOpen('plot'):gPlot==='plot'))&&ge('gResultMeta'))ge('gResultMeta').textContent=label;
   setTimeout(tick,0);return;
  }
  gRunDiagnostics(model,result);gDiagnosticTask=null;
  if((typeof gResultIsOpen==='function'?gResultIsOpen('diagnostics'):gPlot==='diagnostics'))gDiagnosticsUI();
  if((typeof gResultIsOpen==='function'?gResultIsOpen('plot'):gPlot==='plot')){gAdvCache=null;gChart()}
  if(typeof gRefreshCanvasPlots==='function')gRefreshCanvasPlots();
  if(task.exportRequested)ge('gExport').click();
 };
 setTimeout(tick,0);return null;
}
/* Constraint assessment for its non-modal result window. */
function gDiagnosticsUI(){
 const el=ge('gDiagnosticsPanel');if(!el)return;
 const {l,q}=gContext(),d=gr?.frames?.length?gCachedFrameDiagnostics(gm,gr,gi):gFrameDiagnostics(gm,l,{q,ok:true});
 const run=gr?gRequestDiagnostics():null,s=run?.summary;
 const fmt=v=>Number.isFinite(v)?gAdvFormat(v):'—';
 const rows=[['Equations × coordinates',j=>j.rows+' × '+j.cols],['Numerical rank',j=>j.rank],['Remaining coordinate DOF',j=>j.nullity],['Dependent constraint rows',j=>j.redundantRows],['σmin / σmax',j=>fmt(j.ratio)],['Condition number κ₂',j=>fmt(j.condition)]];
 let html='<div class="g-diagnostics-title"><div><b>Constraint assessment</b><span>'+ (gr?.frames?.length?'Frame '+(gi+1)+' / '+gr.frames.length:'Initial layout · no completed sweep')+'</span></div><small>Physical joints / joints + motion constraints</small></div>';
 if(s){
  const complete=s.complete&&gp?.complete!==false;
  const worst=run.frames.reduce((a,v,i)=>v.valid&&v.closureOK&&Number.isFinite(v.driven.ratio)&&(a===-1||v.driven.ratio<run.frames[a].driven.ratio)?i:a,-1);
  html+='<div class="g-diagnostics-summary"><div><label>Run coverage</label><strong class="'+(complete?'g-diag-ok':'g-diag-warn')+'">'+s.validFrames+' / '+s.requestedFrames+'</strong></div><div><label>Min. augmented σ ratio</label><strong>'+fmt(s.minDrivenRatio)+'</strong></div><div><label>Observed rank drops</label><strong>'+s.drivenRankLossFrames+'</strong></div><button type="button" id="gWorstFrame" '+(worst<0?'disabled':'')+'>Inspect weakest frame</button></div>';
  if(!complete||s.firstRankLoss||s.drivenDeficientFrames)html+='<p class="g-diag-note g-diag-warning">'+gEsc(s.firstFailure?.reason||(s.firstRankLoss?'Rank loss detected in the emitted samples.':s.drivenDeficientFrames?'Numerically deficient augmented Jacobian detected.':gp?.message||'Incomplete solution.'))+'</p>';
  if(gr.singularEvents?.length)html+='<p class="g-diag-note g-diag-warning">'+gEsc(gr.singularEvents.length+' verified branch event(s) (including between samples). '+(gp?.positionOnlyFrames||0)+' position-only samples. Locations: '+gr.singularEvents.map(e=>gFmt(e.input,5)+' at '+gFmt(e.time,5)+' s · '+(e.selected||'choice pending')).join('; ')+'. Velocity, acceleration and reaction forces are not certified at these samples.')+'</p>';
  if(worst>=0)el.dataset.worst=String(worst);else delete el.dataset.worst;
 }else{delete el.dataset.worst;if(gr?.frames?.length)html+='<p class="g-diag-note" id="gDiagProgress">Assessing Jacobians · '+(gDiagnosticTask?.index||0)+' / '+gr.frames.length+'</p>';}
 if(d.valid)html+='<table class="g-diag-table"><thead><tr><th>Scaled Jacobian</th><th>Physical</th><th>Augmented</th></tr></thead><tbody>'+rows.map(([label,fn])=>'<tr><th scope="row">'+label+'</th><td>'+fn(d.physical)+'</td><td>'+fn(d.driven)+'</td></tr>').join('')+'</tbody></table>';
 else html+='<p class="g-diag-note g-diag-warning">'+gEsc(d.reason||'No valid diagnostic sample.')+'</p>';
 html+='<p class="g-diag-note">Position coordinates scaled by 100 mm; angles in radians. The singular-value ratio uses min(rows, columns) singular values, so expected free DOF alone does not imply rank loss. A blank condition value indicates no equations or a numerically rank-deficient matrix. Sampled diagnostics are not a continuous-travel certification.</p>';
 el.innerHTML=html;
 const button=ge('gWorstFrame');if(button)button.onclick=()=>{gStop();gSeek(Number(el.dataset.worst))};
 if(ge('gDiagMeta'))ge('gDiagMeta').textContent=s?s.validFrames+' assessed samples':gr?'Assessing samples…':'Initial configuration';
}
function gResult(p){if(typeof gOpenResult==='function'&&gOpenResult(p))return;gPlot=p;for(const [key,id] of [['plot','gPlotPanel'],['table','gTablePanel'],['diagnostics','gDiagnosticsPanel'],['log','gLogPanel'],['help','gHelpPanel']])ge(id).classList.toggle('hidden',key!==p);if(p==='plot')gChart();if(p==='table')gTable();if(p==='diagnostics')gDiagnosticsUI()}
let gPresetChoice='slider';function gChangeModel(p){if(gDirty&&!confirm('Replace the current assembly? Save the model first if you need these edits.')){ge('gPreset').value=gPresetChoice;return}gPresetChoice=p;ge('gPreset').value=p;gLoad(gPreset(p),false);if(typeof gMachineDemoLoaded==='function')gMachineDemoLoaded(p);if(gDrive())gTell('Ready','Example loaded. Run motion to solve the mechanism.');}
ge('gPreset').onchange=e=>gChangeModel(e.target.value);ge('gNew').onclick=()=>gChangeModel('blank');
ge('gSolve').onclick=gAssemble;ge('gVerify').onclick=gVerify;const modeBadge=ge('gAnalysisModeBadge');if(modeBadge)modeBadge.onclick=()=>gOpenSettings('physics');
ge('gDriveJoint').onchange=e=>{if(gm.drive.joint===e.target.value)return;const conflict=gMotionReferenceError(gm,new Set([gm.drive.joint]));if(conflict){e.target.value=gm.drive.joint;gTell('Failed',conflict);return}if(gm.drive.motion&&!confirm('Replace this prescribed motion and its program? Ctrl+Z restores it.')){e.target.value=gm.drive.joint;return}delete gm.drive.name;delete gm.drive.motion;gm.drive.joint=e.target.value;const l=gLayout(gm);gm.drive.start=gDriveAt(l.q0,l,gm.joints.find(j=>j.id===gm.drive.joint));gm.drive.suppressed=false;gm.drive.end=gTravelSuggestedEnd(gm,gm.joints.find(j=>j.id===gm.drive.joint),gm.drive.start,gm.joints.find(j=>j.id===gm.drive.joint)?.type==='R'?90:100);gInvalidate()};
for(const [id,key] of [['gStart','start'],['gEnd','end'],['gSteps','steps']])ge(id).onchange=e=>{let v=Number(e.target.value);if(key!=='steps'&&gHasMotionProgram(gm.drive)||!e.target.value||!Number.isFinite(v)||Math.abs(v)>1e7||key==='steps'&&(!Number.isInteger(v)||v<2||v>2001)){e.target.value=gm.drive[key];gTell('Failed','Invalid sweep setting. Samples must be 2–2001.');return}const next={...gm.drive,[key]:v},warn=key==='steps'?'':gTravelDriverError(gm,next);if(warn){e.target.value=gm.drive[key];gTell('Failed',warn);return}gm.drive[key]=v;gInvalidate()};
ge('gUseCurrent').onclick=()=>{if(gHasMotionProgram(gm.drive))return;const l=gLayout(gm);gm.drive.start=gDriveAt(l.q0,l,gm.joints.find(j=>j.id===gm.drive.joint));gInvalidate()};
ge('gProbe').onchange=e=>{gm.probe=e.target.value;gm.probeMarker='';delete gm.probeLocal;gDirty=true;gRecord();gProbePointUI();gUpdateProbeReadout();gChart();gDraw();if((typeof gResultIsOpen==='function'?gResultIsOpen('table'):gPlot==='table'))gTable()};ge('gProbePoint').onchange=e=>{gm.probeMarker=e.target.value==='__virtual'?'':e.target.value;if(e.target.value!=='__virtual')delete gm.probeLocal;gDirty=true;gRecord();gUpdateProbeReadout();gChart();gDraw();if((typeof gResultIsOpen==='function'?gResultIsOpen('table'):gPlot==='table'))gTable()};ge('gQuantity').onchange=gChart;
ge('gSave').onclick=()=>{gDownload((gm.name.replace(/[^a-z0-9_-]+/gi,'_')||'Assembly')+'.json',JSON.stringify(gm,null,2),'application/json');gDirty=false;gResetSnapshot=gModelSnapshot();gTell('Ready','Model JSON download requested.')};
ge('gOpen').onclick=()=>ge('gFile').click();ge('gFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const m=typeof gParseAssemblyJSON==='function'?gParseAssemblyJSON(await f.text()):gCheck(JSON.parse(await f.text()));if(gDirty&&!confirm('Replace current model with imported assembly?'))return;gLoad(m,false);ge('gPreset').value='';gPresetChoice='';}catch(err){gTell('Failed',err.message,'json')}finally{e.target.value=''}};
ge('gExport').onclick=()=>{if(!gr?.frames.length)return;
 const assessment=gRequestDiagnostics();if(!assessment){if(gDiagnosticTask)gDiagnosticTask.exportRequested=true;gTell('Working','Assessing Jacobians for the solution CSV; export follows automatically.');return;}
 const diagnostics=assessment.frames.map(d=>d.valid&&d.closureOK?d:null),js=gActiveJoints(gm),ds=gDriveList(gm),bodies=gr.l.moving,header=['frame','time_s','input_'+gInputUnit(),'free_dof','remaining_dof','base_rank','augmented_rank','scaled_residual','pivot_ratio','physical_singular_ratio','augmented_singular_ratio','physical_condition','augmented_condition','iterations',...ds.map(d=>d.joint+'_input_'+(js.find(j=>j.id===d.joint)?.type==='R'?'deg':'mm')),...bodies.flatMap(b=>[b.id+'_x_mm',b.id+'_y_mm',b.id+'_theta_deg',b.id+'_vx_m_s',b.id+'_vy_m_s',b.id+'_omega_rad_s',b.id+'_ax_m_s2',b.id+'_ay_m_s2',b.id+'_alpha_rad_s2']),...js.flatMap(j=>[j.id+'_reaction_fx_N',j.id+'_reaction_fy_N',j.id+'_reaction_torque_Nm',j.id+'_resistance_effort_'+(j.type==='R'?'Nm':'N'),j.id+'_resistance_power_W']),...ds.map(d=>d.joint+'_required_effort_'+(js.find(j=>j.id===d.joint)?.type==='R'?'Nm':'N')), 'kinetic_J','potential_J','resistance_power_W','power_balance_W','solution_status','position_only'];
 const rows=gr.frames.map((s,i)=>{const f=gp?.frames[i];return [i+1,f?.time,s.drive,s.dof,s.free,s.rank,s.aug,s.res,s.pivot,diagnostics[i]?.physical?.ratio,diagnostics[i]?.driven?.ratio,diagnostics[i]?.physical?.condition,diagnostics[i]?.driven?.condition,s.iterations,...ds.map(d=>s.inputs?.[d.joint]??(gInputUnit()==='s'||ds.length!==1?null:s.drive)),...bodies.flatMap(b=>{const p=gPose(gr.l,s.q,b.id),z=f?.body?.[b.id];return [p[0]*GL,p[1]*GL,p[2]/GDEG,z?.vx,z?.vy,z?.omega,z?.ax,z?.ay,z?.alpha]}),...js.flatMap(j=>{const z=f?.joint?.[j.id];return [z?.fx,z?.fy,z?.torque,z?.resistanceEffort,z?.resistancePower]}),...ds.map(d=>f?.driver?.[d.joint]?.effort),f?.kinetic,f?.potential,f?.powerResistance,f?.powerBalance,s.status??(s.ok?'regular':'invalid'),Boolean(s.positionOnly)]});
 const esc=v=>typeof v==='number'?(Number.isFinite(v)?String(v):''):v==null?'':'"'+String(v).replace(/"/g,'""')+'"';gDownload('Assembly_sweep.csv',[header,...rows].map(v=>v.map(esc).join(',')).join('\r\n'),'text/csv');gTell('Ready','Full assembly CSV download requested. Undefined values are blank.')
};

ge('gTimeline').oninput=e=>{gStop();gSeek(Number(e.target.value))};ge('gFirst').onclick=()=>{gStop();gSeek(0)};ge('gLast').onclick=()=>{gStop();gSeek(gr.frames.length-1)};
function gPlaybackScheduleTick(){
 const epoch=gPlaybackEpoch;
 gRAF=requestAnimationFrame(t=>{if(gPlaying&&epoch===gPlaybackEpoch)gTick(t)});
}
function gTick(t){
 if(!gPlaying)return;
 if(!gr||gr.frames.length<2){gStop();gPlaybackResume=false;return}
 const start=gPlaybackTimeAt(0),end=gPlaybackTimeAt(gr.frames.length-1),span=end-start;
 if(!Number.isFinite(span)||span<=0){gStop();gPlaybackResume=false;return}
 const elapsed=gTime===null?0:Math.max(0,(t-gTime)/1000),speed=Number(ge('gSpeed').value);
 gTime=t;const advance=elapsed*(speed>0&&Number.isFinite(speed)?speed:1),mode=gEffectivePlaybackMode();
 if(mode==='pingpong'){
  // Reflect time on [start,end], preserving the full overshoot at both ends.
  const offset=Math.max(0,Math.min(span,gPlayElapsed-start));
  const phase=((gPlaybackDirection>0?offset:2*span-offset)+advance)%(2*span);
  gPlaybackDirection=phase<span?1:-1;gPlayElapsed=start+(phase<=span?phase:2*span-phase);
 }else{
  gPlaybackDirection=1;gPlayElapsed+=advance;
  if(mode==='loop'){
   // A repeat is a discontinuous replay of recorded samples, not a new cycle
   // of physical integration. Keep the endpoint on an exactly aligned tick.
   if(gPlayElapsed>end)gPlayElapsed=start+(gPlayElapsed-start)%span;
  }else if(gPlayElapsed>=end){
   gPlayElapsed=end;gSeek(gr.frames.length-1);gStop();gPlaybackResume=false;return;
  }
 }
 const k=gTimeFrame(gPlayElapsed);if(k!==gi)gSeek(k);gPlaybackScheduleTick();
}
function gStartPlayback(){
 if(gPlaying){gStop();return}
 if(!gr||gr.frames.length<2)return;
 const last=gr.frames.length-1,mode=gEffectivePlaybackMode(),start=gPlaybackTimeAt(0),end=gPlaybackTimeAt(last);
 if(!Number.isFinite(end-start)||end<=start)return;
 if(!gPlaybackResume||!Number.isFinite(gPlayElapsed)){
  if(gi===last&&mode!=='pingpong')gSeek(0);
  gPlaybackDirection=mode==='pingpong'&&gi===last?-1:1;
  gPlayElapsed=gPlaybackTimeAt(gi);
 }
 // A naturally completed run starts fresh when Play is clicked again.
 // A user pause, including a pause during the reverse leg, resumes in place.
 gPlaybackEpoch++;gPlaybackResume=true;gPlaying=true;gTime=null;gPlaybackIcon(true);gPlaybackScheduleTick();
}
ge('gPlay').onclick=gStartPlayback;
if(ge('gPlaybackMode'))ge('gPlaybackMode').onchange=e=>{
 const requested=e.target.value;if(!['once','loop','pingpong'].includes(requested)||gr&&!gPlaybackCanRepeat()){gPlaybackModeUI();return}
 gPlaybackMode=requested;if(gPlaybackMode!=='pingpong')gPlaybackDirection=1;
 gPlaybackModeUI();
};
ge('gTable').onclick=e=>{const r=e.target.closest('[data-frame]');if(r){gStop();gSeek(Number(r.dataset.frame))}};
ge('gChart').onclick=e=>{if(!gr?.frames.length)return;let pt=ge('gChart').createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;pt=pt.matrixTransform(ge('gChart').getScreenCTM().inverse());gStop();if(ge('gQuantity').value==='xy'&&gTrajectoryScreen.length){let best=Infinity,k=0;gTrajectoryScreen.forEach((p,i)=>{const d=Math.hypot(p[0]-pt.x,p[1]-pt.y);if(d<best){best=d;k=i}});gSeek(k)}else gSeek((pt.x-67)/(840-67-17)*(gr.frames.length-1))};
function gFit(){gLastPickClick=null;gZoom=1;gPan=[0,0];gBounds=null;gDraw();if(typeof gSmartRefresh==='function')gSmartRefresh()}function gSetZoom(v){gLastPickClick=null;gZoom=Math.max(.2,Math.min(12,v));gDraw();if(typeof gSmartRefresh==='function')gSmartRefresh()}
ge('gFit').onclick=gFit;ge('gZoomIn').onclick=()=>gSetZoom(gZoom*1.2);ge('gZoomOut').onclick=()=>gSetZoom(gZoom/1.2);ge('gGrid').onclick=()=>{gShowGrid=!gShowGrid;ge('gGrid').setAttribute('aria-pressed',gShowGrid);gDraw()};ge('gLabels').onclick=()=>{gShowLabels=!gShowLabels;ge('gLabels').setAttribute('aria-pressed',gShowLabels);gDraw()};ge('gJointLabels').onclick=()=>{gJointLabels=!gJointLabels;ge('gJointLabels').setAttribute('aria-pressed',gJointLabels);gDraw()};
const gSvg=ge('gDrawing');let gDrag=null;
document.body?.classList.add('general-active');
document.addEventListener('keydown',e=>{
 let nativeMenu=false;try{nativeMenu=!!document.querySelector?.('dialog[open]:not([data-mw-dock-dialog]), [popover]:popover-open')}catch{}if(nativeMenu)return;
 if(ge('generalWorkspace').classList.contains('hidden')||!ge('gGallery').classList.contains('hidden')||e.target?.closest?.('input,select,textarea,[contenteditable], [role=textbox]')||e.altKey||e.isComposing)return;
 const key=e.key.toLowerCase();if(e.ctrlKey||e.metaKey){if(key==='z'||key==='y'){e.preventDefault();gUndoRedo(key==='y'||e.shiftKey)}else if(gTool==='select'&&['a','c','v','d'].includes(key)&&!gDrag){e.preventDefault();({a:gSelectAll,c:gCopySelection,v:gPasteClipboard,d:gDuplicateSelection}[key])()}return}
 const shortcuts={v:'select',l:'link',k:'profile',u:'rect',o:'circle',r:'R',p:'P',w:'F',g:'ground',t:'marker',m:'move',d:'pose',b:'probe'};
 if(key in shortcuts){e.preventDefault();gEditorMode(shortcuts[key]);return}if(key==='tab'&&gTool==='select'&&gLastPickClick?.keys.length>1&&(e.target===gSvg||gSvg.contains?.(e.target))&&!e.shiftKey){e.preventDefault();gCycleSelected();return}if(key==='escape'){e.preventDefault();if(typeof gLoadCancelPick==='function')gLoadCancelPick();gCancelPointer();gEditorMode('select',false);if(gSelectionRefs().length>1)gSelect('model');return}if(key==='backspace'&&gTool==='profile'){e.preventDefault();gRemoveProfilePoint();return}if(key==='enter'){if(e.target?.closest?.('button,a,[role=button]'))return;if(gTool==='profile'){e.preventDefault();gFinishProfile();return}e.preventDefault();gEditorMode(gLastCommand);return}if(key==='f2'&&gTool==='select'){e.preventDefault();gRenameSelected();return}if(key==='delete'&&gTool==='select'){e.preventDefault();gDeleteSelected();return}if(key==='f'){e.preventDefault();gFit()}if(e.code==='Space'){if(e.target?.closest?.('button,a,[role=button]'))return;e.preventDefault();if(!e.repeat){gSpaceHeld=true;gSpaceUsed=false}}
});

document.addEventListener('keyup',e=>{if(e.code==='Space'&&gSpaceHeld){const used=gSpaceUsed;gSpaceHeld=false;gSpaceUsed=false;if(!used&&!ge('generalWorkspace').classList.contains('hidden'))ge('gPlay').click()}});
globalThis.addEventListener?.('blur',()=>{gSpaceHeld=false;gSpaceUsed=false;if(gDrag)gCancelPointer()});
