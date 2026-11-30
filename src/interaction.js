"use strict";
/* Pointer-first interactions. Mechanical geometry stays in the model; hover,
   candidates and temporary constrained poses are view state only. */
let gSnapStep=5,gAutoJoin=true,gChain=false,gLastCommand='link',gFirstAttachment=null,gSnapHint=null,gHoveredPick=null,gDraggingPose=null,gPopupActions=[],gPopupCallback=null,gPointerEvent=null,gPointerFrame=0,gPointerModifiers={ctrl:false,shift:false},gContextPoint=null,gSpaceHeld=false,gSpaceUsed=false;
const gIsJointTool=()=>['R','P','F'].includes(gTool);
function gLinkPoint(b,local){return gWorldAt(b,local)}
function gSnapCandidates(w,filter='auto'){
 const hits=gNearestMarkers(w,filter).map(h=>({b:h.b,m:h.m,world:h.world,d:h.d,kind:'Endpoint'})),p=gWorldScreen(w),r=gHitRadius();
 // Midpoints are calculated from explicitly defined body markers, not display strokes.
 for(const b of gm.bodies){if(!gActiveBody(b)||b.id==='G'||(filter!=='auto'&&filter!==b.id))continue;
  const asset=gAssetOutline(b),outline=asset||(b.kind==='profile'&&Array.isArray(b.outline)?b.outline:null);
  if(outline){
   for(let i=0;i<outline.length;i++){
    const a=outline[i],z=outline[(i+1)%outline.length];
    for(const [local,kind] of [[a,asset?'Asset vertex':'Profile vertex'],[a.map((v,k)=>(v+z[k])/2),asset?'Asset edge midpoint':'Edge midpoint']]){
     const world=gWorldAt(b,local),d=gDistance(p,gWorldScreen(world));if(d<=r&&!hits.some(h=>h.b.id===b.id&&gDistance(h.world,world)<1e-7))hits.push({b,m:null,world,d,kind});
    }
   }
   continue;
  }
  const a=b.markers[0];if(!a)continue;
  for(const z of b.markers.slice(1)){const v=[(a.x+z.x)/2,(a.y+z.y)/2],world=gLinkPoint(b,v),d=gDistance(p,gWorldScreen(world));
   if(d<=r&&!hits.some(h=>h.b.id===b.id&&gDistance(h.world,world)<1e-7))hits.push({b,m:null,world,d,kind:'Midpoint'});
  }
 }
 return hits.sort((a,b)=>a.d-b.d);
}
function gSketchLinkReference(){
 const d=gConstructionLinkData(gm,ge('gLinkReference')?.value);
 return d?{body:d.b,len:d.length,angle:d.angle}:null;
}
function gDraftLinkOptions(polar=false){
 const direction=ge('gLinkDirectionMode')?.value||'free',lengthMode=ge('gLinkLengthMode')?.value||'free',reference=gSketchLinkReference(),
  directed=['angle','reference-angle'].includes(direction),unoriented=['horizontal','vertical','parallel','perpendicular'].includes(direction);
 if((['parallel','perpendicular','reference-angle'].includes(direction)||['equal','ratio'].includes(lengthMode))&&!reference)throw Error('Select an existing nonzero reference link first.');
 const read=(id,name)=>{
  const raw=ge(id)?.value,v=Number(raw);
  if(raw===undefined||raw===''||!Number.isFinite(v)||Math.abs(v)>1e7)throw Error('Enter a finite '+name+'.');
  return v;
 };
 let angle=null,length=null;
 if(direction==='angle')angle=read('gLinkAngle','angle')*GDEG;
 if(direction==='reference-angle')angle=reference.angle+read('gLinkRelativeAngle','reference angle')*GDEG;
 if(direction==='horizontal')angle=0;
 if(direction==='vertical')angle=Math.PI/2;
 if(direction==='parallel')angle=reference.angle;
 if(direction==='perpendicular')angle=reference.angle+Math.PI/2;
 if(lengthMode==='fixed'||(polar&&lengthMode==='free'))length=read('gLength','length');
 if(lengthMode==='equal')length=reference.len;
 if(lengthMode==='ratio'){const r=read('gLinkRatio','length ratio');if(r<=0)throw Error('Enter a positive length ratio.');length=reference.len*r;}
 if(length!==null&&(length<.01||length>1e7||!Number.isFinite(length)))throw Error('Enter a positive target span (0.01 to 10000000 mm).');
 if(polar&&direction==='free')angle=read('gLinkAngle','angle')*GDEG;
 if(polar&&unoriented&&Math.cos(read('gLinkAngle','side angle hint')*GDEG-angle)<0)angle+=Math.PI;
 return {direction,lengthMode,angle,length,directed,unoriented};
}
function gLinkConstraintUI(){
 const dir=ge('gLinkDirectionMode')?.value||'free',len=ge('gLinkLengthMode')?.value||'free',row=ge('gLinkReferenceRow'),select=ge('gLinkReference');
 if(!row||!select)return;
 const need=['parallel','perpendicular','reference-angle'].includes(dir)||['equal','ratio'].includes(len),prior=select.value,opts=gm.bodies.filter(b=>gConstructionLinkData(gm,b.id));
 row.classList.toggle('hidden',!need);
 ge('gLinkRelativeAngleRow')?.classList.toggle('hidden',dir!=='reference-angle');
 ge('gLinkRatioRow')?.classList.toggle('hidden',len!=='ratio');
 ge('gLinkSpanDraftRow')?.classList.toggle('hidden',['equal','ratio'].includes(len));
 ge('gLinkAngleRow')?.classList.toggle('hidden',dir==='reference-angle');
 const label=ge('gLinkAngleLabel'),unoriented=['horizontal','vertical','parallel','perpendicular'].includes(dir);
 if(label)label.textContent=unoriented?'Side hint (deg)':dir==='angle'?'Absolute angle (deg)':'Direction (deg)';
 // Preserve the current reference when editing a length or direction value.
 const signature=opts.map(b=>b.id+':'+b.name).join('|');
 if(select.dataset.signature!==signature){select.innerHTML='<option value="">Select reference…</option>'+opts.map(b=>'<option value="'+gEsc(b.id)+'">'+gEsc(b.name)+' · '+gEsc(b.id)+'</option>').join('');select.dataset.signature=signature;select.value=prior&&opts.some(b=>b.id===prior)?prior:''}
 const h=ge('gLinkConstraintHint');
 if(h){try{const o=gDraftLinkOptions();h.textContent=(o.length!==null?'Target span '+gFmt(o.length,3)+' mm. ':'')+(unoriented?'Click to choose side; exact placement uses the side hint. ':'')+'Locks apply to draft geometry, not simulation DOF.';}catch(e){h.textContent=e.message;}}
}
function gConstrainDraftSnap(w,snap){
 if(gTool!=='link'||gStage!==1||!gFirstPoint)return snap;
 const dir=ge('gLinkDirectionMode')?.value||'free',lenMode=ge('gLinkLengthMode')?.value||'free';
 if(dir==='free'&&lenMode==='free')return snap;
 let o;try{o=gDraftLinkOptions()}catch(e){return {...snap,invalid:e.message,hits:[]}}
 const a=gFirstPoint,d=[snap.world[0]-a[0],snap.world[1]-a[1]];
 let th=o.angle??Math.atan2(d[1],d[0]),length=Math.hypot(...d);
 if(o.unoriented){const v=d[0]*Math.cos(th)+d[1]*Math.sin(th);if(v<0)th+=Math.PI;length=Math.abs(v)}
 if(o.directed&&lenMode==='free')length=Math.max(0,d[0]*Math.cos(th)+d[1]*Math.sin(th));
 if(o.length!==null)length=o.length;
 const p=[a[0]+length*Math.cos(th),a[1]+length*Math.sin(th)];
 if(!p.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e7))return {...snap,invalid:'Constrained endpoint is outside the model range.',hits:[]};
 // Auto-connect only when the constrained endpoint truly coincides.
 const hits=snap.noAttach?[]:gDistance(p,snap.world)<1e-6?snap.hits:gSnapCandidates(p).filter(h=>gDistance(h.world,p)<1e-6);
 return {world:p,kind:[dir==='free'?'':dir,lenMode==='free'?'':lenMode==='fixed'?'Specified span':lenMode==='equal'?'Equal length':'Length ratio'].filter(Boolean).join(' · '),hits};
}
function gPlaceDraftPolar(){
 if(!gFirstPoint)return;
 try{const o=gDraftLinkOptions(true),p=[gFirstPoint[0]+o.length*Math.cos(o.angle),gFirstPoint[1]+o.length*Math.sin(o.angle)];if(!p.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e7))throw Error('Constrained endpoint is outside the model range.');gPlaceLinkAt(p,true)}catch(e){gTell('Failed',e.message)}
}
function gSnapDetails(w,exact=false){
 const finish=s=>gConstrainDraftSnap(w,s);
 if(gProfileClosure(w,exact))return {world:gProfilePoints[0].slice(),kind:'Close profile',hits:[]};
 if(exact||!gSnap||gPointerModifiers.ctrl)return finish({world:w,kind:'Free',hits:[],noAttach:true});
 const hits=gSnapCandidates(w,gIsJointTool()&&gFilter!=='auto'?gFilter:'auto');
 // Do not snap a second joint anchor to the already selected body.
 const valid=hits.filter(h=>!(gIsJointTool()&&gStage===1&&gAnchorA?.id===h.b.id));
 if(valid.length&&!(gTool==='P'&&gStage===2)){
  const h=valid[0],same=valid.filter(x=>gDistance(x.world,h.world)<1e-6);
  return finish({world:h.world.slice(),kind:h.kind,hits:same,body:h.b.name});
 }
 let world=w.map(v=>Math.round(v/gSnapStep)*gSnapStep),kind='Grid '+gSnapStep+' mm';
 if(gTool==='link'&&gFirstPoint){
  const a=gFirstPoint,dx=w[0]-a[0],dy=w[1]-a[1],rad=gHitRadius()/gViewTransform.scale;
  if(gPointerModifiers.shift){const d=Math.hypot(dx,dy),angle=Math.round(Math.atan2(dy,dx)/(Math.PI/12))*Math.PI/12;world=[a[0]+d*Math.cos(angle),a[1]+d*Math.sin(angle)];kind='15° polar snap'}
  else if(Math.abs(dy)<rad){world[1]=a[1];kind='Horizontal'}
  else if(Math.abs(dx)<rad){world[0]=a[0];kind='Vertical'}
 }
 return finish({world,kind,hits:[]});
}
function gLinkAttachment(snap,callback){
 if(!gAutoJoin||!snap.hits?.length){callback(null);return}
 const unique=new Map();for(const h of snap.hits)if(!unique.has(h.b.id))unique.set(h.b.id,h);
 const hits=[...unique.values()];
 if(hits.length===1){const h=hits[0];callback(gAnchor(h.b,h.world,h.m));return}
 // Several bodies can share one pin. If their anchors already form one
 // coincident R/F-connected cluster, connecting to any member is equivalent.
 const ids=new Set([hits[0].b.id]);let changed=true;
 while(changed){changed=false;for(const j of gm.joints){if(!gActiveJoint(j)||!['R','F'].includes(j.type)||!unique.has(j.A)||!unique.has(j.B))continue;const a=gm.bodies.find(b=>b.id===j.A),b=gm.bodies.find(b=>b.id===j.B);
  if(gDistance(gWorldAt(a,[j.ax,j.ay]),snap.world)>1e-5||gDistance(gWorldAt(b,[j.bx,j.by]),snap.world)>1e-5)continue;
  if(ids.has(j.A)&&!ids.has(j.B)){ids.add(j.B);changed=true}if(ids.has(j.B)&&!ids.has(j.A)){ids.add(j.A);changed=true}
 }}
 if(ids.size===hits.length){const h=hits.find(h=>h.b.id==='G')||hits[0];callback(gAnchor(h.b,h.world,h.m));return}
 gChooseAnchors(hits.map(h=>gAnchor(h.b,h.world,h.m)),callback,'Attach to which body?',true);
}
function gPlaceLinkAt(w,exact=false){
 const snap=gSnapDetails(w,exact),p=snap.world;if(snap.invalid){gTell('Failed',snap.invalid);return}
 if(gStage===0){
  gLinkAttachment(snap,a=>{gFirstPoint=p;gFirstAttachment=a;gStage=1;gTaskUI();gDraw()});return;
 }
 if(gDistance(gFirstPoint,p)<.01){gTell('Ready','Pick a different endpoint.');return}
 gLinkAttachment(snap,a=>gCreateLinkWithConnections(gFirstPoint,p,gFirstAttachment,a));
}
function gCreateLinkWithConnections(a,b,atA,atB){
 const needed=Number(!!atA)+Number(!!atB);
 if(gm.bodies.length>=21||gm.joints.length+needed>50){gTell('Failed','Assembly body or joint limit reached.');return}
 const d=gDistance(a,b);if(d<.01){gTell('Failed','Link length is too small.');return}
 const id=gUniqueBody(),body=gb(id,'Link '+id.slice(1),a[0],a[1],Math.atan2(b[1]-a[1],b[0]-a[0])/GDEG);
 body.kind='link';body.markers=[{id:'M1',x:0,y:0},{id:'M2',x:d,y:0}];gm.bodies.push(body);
 for(const [old,point] of [[atA,body.markers[0]],[atB,body.markers[1]]]){
  if(!old)continue;const jid=gUniqueJoint(),j=gj(jid,gAutoJointName('R',old.id,id,jid),'R',old.id,id,...old.local,point.x,point.y,0,0);
  if(old.marker)j.am=old.marker;j.bm=point.id;gm.joints.push(j)
 }
 gSelected='body:'+id;gFirstPoint=null;gFirstAttachment=null;gStage=0;gInvalidate('Placed '+body.name+(needed?' with '+needed+' automatic revolute connection'+(needed===1?'':'s'):'')+'.');
 if(gChain){gTool='link';gFirstPoint=b.slice();gFirstAttachment=gAnchor(body,b,body.markers[1]);gStage=1;gTaskUI();gDraw()}else gEditorMode('select',false);
 return body;
}
// Selection filters affect only inspection, never geometric construction or snapping.
function gFilteredPickCandidates(w){
 const keys=gPickCandidates(w).filter(k=>typeof gIsSuppressed!=='function'||!gIsSuppressed(gm,k)),filter=typeof gPickFilter==='undefined'?'all':gPickFilter;
 const target=gTool==='select'&&typeof gSmartTargetCandidates==='function'?gSmartTargetCandidates(keys):null;
 if(target!==null)return target;
 return gTool==='select'?(typeof gPickFilterMatches==='function'?keys.filter(k=>gPickFilterMatches(k,filter)):['body','joint','trace','measure'].includes(filter)?keys.filter(k=>k.startsWith(filter+':')):keys):keys.filter(k=>/^(body|joint):/.test(k));
}
function gPickAt(w){return gFilteredPickCandidates(w)[0]||null}
function gCycleSelected(){
 const p=gLastPickClick;if(!p?.keys.length)return;
 // A filter change or geometry edit must not cycle to an object that no longer exists.
 const keys=gFilteredPickCandidates(gScreenWorld(...p.screen));if(!keys.length){gLastPickClick=null;return}
 const current=keys.indexOf(gSelected),i=(current+1)%keys.length;
 gLastPickClick={signature:keys.join('|'),keys,i,screen:p.screen,time:Date.now()};gSelect(keys[i]);gTell('Ready','Selected '+gPickObjectName(keys[i])+' ('+(i+1)+'/'+keys.length+').')
}
let gPopupTreeRef=null;
function gClosePopup(){
 const box=ge('gPopup'),hadFocus=box.contains?.(document.activeElement),treeRef=gPopupTreeRef;
 gPopupTreeRef=null;box.classList.add('hidden');box.innerHTML='';gPopupActions=[];
 const trigger=treeRef&&gTreeControl('tree-menu',treeRef);trigger?.setAttribute('aria-expanded','false');
 if(hadFocus){if(trigger&&!gSideHidden&&gSideMode==='objects')trigger.focus?.({preventScroll:true});else gSvg.focus?.({preventScroll:true})}
}
function gShowPopup(title,items,event=null,treeRef=null){
 const box=ge('gPopup'),view=ge('gDrawing').parentElement,r=view.getBoundingClientRect?.()||{left:0,top:0,width:900,height:480};
 const pt=event||gContextPoint||{clientX:r.left+r.width/2,clientY:r.top+r.height/2};gPopupActions=items.map(i=>i.action);
 if(gPopupTreeRef&&gPopupTreeRef!==treeRef)gTreeControl('tree-menu',gPopupTreeRef)?.setAttribute('aria-expanded','false');
 gPopupTreeRef=treeRef;if(treeRef)gTreeControl('tree-menu',treeRef)?.setAttribute('aria-expanded','true');
 box.innerHTML='<div class="g-popup-title">'+gEsc(title)+'</div>'+items.map((i,k)=>i.separator?'<hr>':!i.action?'<div class="g-popup-info">'+gEsc(i.label)+'</div>':'<button role="menuitem" data-menu-index="'+k+'" '+(i.disabled?'disabled':'')+'><span>'+gEsc(i.label)+'</span><small>'+gEsc(i.key||'')+'</small></button>').join('');
 box.classList.remove('hidden');const w=box.offsetWidth||210,h=box.offsetHeight||items.length*28+30;
 box.style.left=Math.max(4,Math.min(r.width-w-4,pt.clientX-r.left+5))+'px';box.style.top=Math.max(4,Math.min(r.height-h-4,pt.clientY-r.top+5))+'px';
 box.querySelector?.('button:not(:disabled)')?.focus({preventScroll:true});
}
function gChooseAnchors(choices,callback,title='Choose anchor',allowNone=false){
 gPending=choices;gPopupCallback=callback;gTaskUI();
 const items=choices.map(a=>({label:gm.bodies.find(b=>b.id===a.id)?.name||a.id,key:a.marker||'local point',action:()=>{gPending=[];gPopupCallback=null;callback(a)}}));
 // A common snap needs one explicit confirmation rather than selecting A and B
 // on the same symbol twice. Keep the normal anchor options for noncoincident joints.
 if(!allowNone&&gStage===0&&['R','F'].includes(gTool)&&!gPointerModifiers.ctrl){
  const same=[...new Map(choices.filter(a=>gDistance(a.world,choices[0].world)<1e-6).map(a=>[a.id,a])).values()];
  if(same.length===2&&choices.every(a=>gDistance(a.world,choices[0].world)<1e-6)&&!gm.joints.some(j=>gActiveJoint(j)&&['R','F'].includes(j.type)&&[j.A,j.B].every(id=>same.some(a=>a.id===id))&&gDistance(gWorldAt(gm.bodies.find(b=>b.id===j.A),[j.ax,j.ay]),same[0].world)<1e-6)){
   const type=gTool;items.unshift({label:'Connect both at this point',key:type==='R'?'Pin':'Fixed',action:()=>{gPending=[];gPopupCallback=null;try{gMakeJoint(type,same[0],same[1])}catch(e){gTell('Failed',e.message)}}})
  }
 }

 if(allowNone)items.push({label:'Do not connect',action:()=>{gPending=[];gPopupCallback=null;callback(null)}});
 gShowPopup(title,items,gContextPoint);
}
function gAdoptForPointerEdit(){const {l,q}=gContext();if(gCurrent()?.ok){for(const b of gm.bodies){if(b.id==='G')continue;if(!l.map.has(b.id))continue;const p=gPose(l,q,b.id);b.x=p[0]*GL;b.y=p[1]*GL;b.a=p[2]/GDEG}gInvalidate('Editing at displayed mechanism pose.')}else gDesignGeometry()}
function gQuickPin(pick,w,type='R'){
 const id=pick?.startsWith('body:')?pick.slice(5):null,b=gm.bodies.find(b=>b.id===id&&b.id!=='G');if(!gActiveBody(b))return;
 gAdoptForPointerEdit();const near=gSnapCandidates(w,b.id)[0],p=near?near.world:w,A=gAnchor(gm.bodies.find(b=>b.id==='G'),p),B=gAnchor(b,p,near?.m||null);
 try{gMakeJoint(type,A,B)}catch(e){gTell('Failed',e.message)}
}
function gQuickConnection(type,pick,w){
 const id=pick?.startsWith('body:')?pick.slice(5):null,b=gm.bodies.find(b=>b.id===id);if(!gActiveBody(b)){gEditorMode(type);return}
 if(type==='P'){
  // Do not adopt a displayed simulation pose just to open a cancellable draft.
  if(gCurrent()?.ok){gOpenRailMate(b.id==='G'?{guideId:b.id}:{sliderId:b.id});return}
  const near=gSnapCandidates(w,id)[0],p=near?near.world:w,anchor=gAnchor(b,p,near?.m||null);
  gOpenRailMate(b.id==='G'?{guideId:b.id,start:p,end:[p[0]+200,p[1]]}:{sliderId:b.id,marker:anchor.marker,local:anchor.local});return
 }
 gAdoptForPointerEdit();gEditorMode(type);const near=gSnapCandidates(w,id)[0],p=near?near.world:w;gAcceptAnchor(gAnchor(b,p,near?.m||null));
}
// Context actions share the same model identities whether invoked from the
// canvas or the model browser. Only a real viewport pick supplies a "here"
// coordinate. Tree actions start a targeted command and wait for a point.
function gTargetBodyTool(tool,pick){
 gSelect(pick);if(tool==='P'){const id=pick.slice(5);gOpenRailMate(id==='G'?{guideId:id}:{sliderId:id});return}gEditorMode(tool,!gAnalysisTools.includes(tool));
 gFilter=pick.slice(5);gToolRevision++;gTaskUI();gRefreshPreview();
}
function gObjectMenuItems(pick,w=null){
 const o=gSuppressionObject(pick),inactive=gIsSuppressed(gm,pick),suppress=(label)=>({label:(o?.suppressed?'Restore ':'Suppress ')+label,disabled:!o,action:()=>gToggleSuppression(pick)});
 const meter={label:'Measure',disabled:inactive||typeof gOpenDirectMeasure!=='function',action:()=>gOpenDirectMeasure(pick,null)};
 const plot={label:'Plot signals (X / Y)…',disabled:inactive||typeof gPlotOpenObject!=='function'||!gPlotSourceCatalog(gm).some(o=>o.ref===gPlotCanonicalSource(pick)),action:()=>gPlotOpenObject(pick)};
 const rename={label:'Rename',key:'F2',action:()=>gRenameSelected(pick)};const del={label:'Delete',key:'Del',action:()=>gDeleteObject(pick)};
 const inspect={label:'Properties',action:()=>{if(typeof gSmartConfigure==='function')gSmartConfigure(pick);else if(gIsLoadRef(pick)||gIsMotionRef(pick)||pick==='physics')gOpenSettings(pick);else{gSelect(pick);gSetSidebar('properties')}}};
 if(typeof gIsMeasureRef==='function'&&gIsMeasureRef(pick)){
  const t=gMeasureByRef(gm,pick);if(!t)return [];
  return [inspect,rename,meter,plot,{label:'New plot',disabled:!gMeasureActive(gm,t),action:()=>gMeasureEdit(pick,'plot')},{label:t.visible?'Hide measurement':'Show measurement',action:()=>gMeasureEdit(pick,'visible',!t.visible)},{separator:true},del];
 }
 if(typeof gIsTraceRef==='function'&&gIsTraceRef(pick)){
  const t=gTraceByRef(gm,pick);if(!t)return [];const active=gTraceBodyActive(gm,t),hasMap=gTraceMaps.has(gTraceKey(t));
  const command=(label,action,value,disabled=false)=>({label,disabled,action:()=>gTraceEdit(pick,action,value)});
  return [inspect,rename,meter,plot,command(t.visible?'Hide trace':'Show trace','visible',!t.visible),command(t.envelope?'Hide hull':'Show hull','envelope',!t.envelope),command('Plot trace point','plot',undefined,!active),command(hasMap?'Clear map':'Map range','map',undefined,!active),command('Export trace CSV','csv',undefined,!gTraceData(gm,gr,t).count&&!hasMap),{separator:true},command('Delete trace','remove')];
 }
 if(pick.startsWith('contact:'))return [{...inspect,label:'Edit contact'},rename,meter,plot,suppress('contact'),{...del,label:'Delete contact'}];
 if(pick.startsWith('gear:'))return [{...inspect,label:'Edit '+(gSuppressionObject(pick)?.kind==='cam'?'cam follower':gSuppressionObject(pick)?.kind==='belt'?'belt drive':'gear coupling')},rename,meter,plot,suppress('coupling'),{...del,label:'Delete coupling'}];
 if(gIsLoadRef(pick))return [{...inspect,label:pick.startsWith('effort:')&&o?.controller?'Edit PD servo':'Edit load'},rename,meter,plot,suppress('load'),{...del,label:'Delete load'}];
 if(gIsMotionRef(pick))return [{...inspect,label:'Edit motion settings'},plot,...(o?[rename,suppress('motion'),{...del,label:'Delete motion'}]:[])];
 if(pick==='model'||pick==='physics')return [inspect,...(pick==='model'?[rename]:[]),plot,{label:'Fit view',key:'F',action:gFit}];
 if(pick.startsWith('joint:')){
  const j=gm.joints.find(j=>j.id===pick.slice(6));if(!j)return [];
  const restricted=inactive||j.type==='F',id=j.B!=='G'?j.B:j.A;
  return [inspect,rename,meter,plot,...(j.type==='P'&&typeof gOpenRailMate==='function'?[{label:'Edit Prismatic / Slider…',disabled:inactive,action:()=>gOpenRailMate({jointId:j.id})}]:[]),{label:'Joint loads · plot or meter',disabled:inactive||typeof gOpenDirectMeasure!=='function',action:()=>gOpenJointWrench(j.id)},...(j.type==='R'?[{label:'Pin / bearing geometry',action:()=>{gSelect(pick);gSetSidebar('properties');const d=ge('gBearingDetails');if(d){d.open=true;d.scrollIntoView?.({block:'nearest'})}}}]:[]),{separator:true},{label:gJointMotionLabel(j.id),disabled:restricted,action:()=>gOpenJointMotion(j.id)},
   {label:'Apply joint effort',disabled:restricted,action:()=>typeof gBeginJointLoad==='function'?gBeginJointLoad(j.id,'effort'):gCreateJointLoad(j.id)},...(typeof gEngOpen==='function'?[{label:'PD joint servo…',disabled:restricted,action:()=>gEngOpen('servo',j.id)}]:[]),
   {label:'Add resistance',disabled:restricted,action:()=>typeof gBeginJointLoad==='function'?gBeginJointLoad(j.id,'resistance'):gCreateResistance(j.id)},...(typeof gEngOpen==='function'?[{label:'Add spring',disabled:restricted,action:()=>gEngOpen('spring',j.id)},{label:'Travel stops',disabled:restricted,action:()=>gEngOpen('stop',j.id)}]:[]),
   ...(w?[{label:'Connect new revolute joint here',disabled:inactive,action:()=>gQuickConnection('R','body:'+id,w)}]:[]),
   {separator:true},suppress('joint'),{label:'Delete joint',key:'Del',action:()=>{gSelect(pick);gDeleteSelected()}},{separator:true},{label:'Fit view',key:'F',action:gFit}];
 }
 if(pick.startsWith('body:')){
  const b=gm.bodies.find(b=>b.id===pick.slice(5));if(!b)return [];
  const fixed=b.id==='G',disabled=fixed||inactive,connection=(type,label)=>({label,key:type==='F'?'W':type,disabled:inactive,action:()=>w?gQuickConnection(type,pick,w):gTargetBodyTool(type,pick)});
  return [inspect,rename,meter,plot,...(typeof gOpenRailMate==='function'?[{label:fixed?'Create Prismatic / Slider…':'Mate Prismatic / Slider…',disabled:inactive,action:()=>{if(w&&!fixed)gQuickConnection('P',pick,w);else gOpenRailMate(fixed?{guideId:b.id}:{sliderId:b.id})}}]:[]),...(!fixed?[{label:b.showLabel===false?'Show name on canvas':'Hide name on canvas',action:()=>gSetBodyLabelVisibility(pick,b.showLabel===false)}]:[]),...(!fixed&&typeof gBodyAssetOpen==='function'?[{label:'Appearance & shape…',action:()=>gBodyAssetOpen(pick)}]:[]),{separator:true},
   {label:w?'Apply force here':'Apply force…',disabled:disabled||(w&&!gScenePick(gWorldScreen(w),gHitRadius()*.84,{geometryOnly:true}).includes(pick)),action:()=>{if(w){gEditorMode('force',false);gFilter=b.id;gPickAnalysisAt(w)}else gTargetBodyTool('force',pick)}},
   {label:'Apply torque',disabled,action:()=>typeof gBeginBodyLoad==='function'?gBeginBodyLoad(b.id,[0,0],'torque'):gCreateBodyLoad(b.id,[0,0],'torque')},
   ...(typeof gContactOpen==='function'?[{label:'Add compliant contact…',disabled,action:()=>{gSelect(pick);gContactOpen('')}}]:[]),
   {label:'Track point…',disabled:inactive,action:()=>gTargetBodyTool('probe',pick)},
   {separator:true},connection('R','Start revolute connection'),connection('F','Connect fixed joint'),
   ...(w?[{label:'Pin to ground here',disabled,action:()=>gQuickPin(pick,w,'R')},{label:'Fix to ground here',disabled,action:()=>gQuickPin(pick,w,'F')}]:[]),
   {label:w?'Place marker here':'Place marker…',disabled:inactive,action:()=>{if(w){gAdoptForPointerEdit();gEditorMode('marker');gFilter=b.id;gPlaceAt(w,pick)}else gTargetBodyTool('marker',pick)}},
   {label:'Duplicate body',key:'Ctrl+D',disabled,action:()=>{gSelect(pick);gDuplicateSelection()}},{label:'Mirror about global Y',disabled,action:()=>{gSelect(pick);gMirrorSelection()}},{label:'Drag mechanism',key:'D',disabled,action:()=>gEditorMode('pose')},{label:'Layout move',key:'M',disabled,action:()=>gEditorMode('move')},
   {separator:true},suppress('body'),{label:'Delete body',key:'Del',disabled:fixed,action:()=>{gSelect(pick);gDeleteSelected()}}];
 }
 return [];
}
function gContextActions(e){
 e.preventDefault();if(gDrag)return;const pt=gSvgPoint(e);if(!pt)return;const w=gScreenWorld(...pt),near=gFilteredPickCandidates(w),pick=near.includes(gSelected)?gSelected:near[0];gContextPoint={clientX:e.clientX,clientY:e.clientY};gClosePopup();
 if(!['select','move','pose'].includes(gTool)){
  const items=[{label:'Finish / Cancel command',key:'Esc',action:()=>gEditorMode('select',false)}];
  if(gTool==='profile')items.unshift({label:'Finish profile',key:'Enter',disabled:gProfilePoints.length<3,action:gFinishProfile},{label:'Undo last vertex',key:'Backspace',disabled:!gProfilePoints.length,action:gRemoveProfilePoint});
  if(gTool==='link'&&gStage===1)items.push({label:'Place endpoint here',action:()=>gPlaceLinkAt(w)});
  items.push({label:'Fit view',key:'F',action:gFit});gShowPopup(gToolInfo[gTool][0],items,e);return;
 }
 const chooseOther=()=>gShowPopup('Select nearby object',near.map(k=>({label:gPickObjectName(k),key:(k===gSelected?'Selected · ':'')+(typeof gSmartKind==='function'?gSmartKind(k):k.startsWith('joint:')?'Joint':gIsLoadRef(k)?'Load':k.startsWith('trace:')?'Trace':'Body'),action:()=>gSelect(k)})),e);
 if(near.length>1&&e.shiftKey){chooseOther();return}
 const alternate=near.length>1?[{label:'Select other object…',key:near.length+' nearby',action:chooseOther},{separator:true}]:[];
 if(pick&&gTool==='select'&&gSelectionRefs().length>1&&gSelectionContains(pick)){gShowPopup(gSelectionRefs().length+' objects selected',gGroupMenuItems(),e);return}
 if(pick){const items=gObjectMenuItems(pick,w);if(items.length){gSelect(pick);gShowPopup(gPickObjectName(pick),[...alternate,...items],e);return}}
 gShowPopup('Workspace',[{label:'Prismatic / Slider from here',key:'P',action:()=>{gOpenRailMate();gRailMatePickPoint(w,null,false)}},{label:'Draw link from here',key:'L',action:()=>{gEditorMode('link');gPlaceLinkAt(w)}},{label:'Draw rectangle from here',key:'U',action:()=>{gEditorMode('rect');gPlaceShapeAt(w)}},{label:'Draw circle from here',key:'O',action:()=>{gEditorMode('circle');gPlaceShapeAt(w)}},{label:'Draw profile from here',key:'K',action:()=>{gEditorMode('profile');gPlaceProfileAt(w)}},{label:'Place ground point',key:'G',action:()=>{gEditorMode('ground');gPlaceAt(w)}},{label:'Place block',action:()=>{gEditorMode('block');gPlaceAt(w)}},{separator:true},{label:'Paste copied bodies',key:'Ctrl V',disabled:!gClipboardAssembly,action:gPasteClipboard},{label:'Repeat last command',key:'Enter',action:()=>gEditorMode(gLastCommand)},{label:'Undo',key:'Ctrl Z',disabled:!gUndoStack.length,action:()=>gUndoRedo()},{label:'Fit view',key:'F',action:gFit}],e);
}
function gGroupMenuItems(){const body=gSelectionRefs().some(k=>k.startsWith('body:')&&k!=='body:G');return [{label:'Copy selected bodies',key:'Ctrl+C',disabled:!body,action:gCopySelection},{label:'Duplicate subassembly',key:'Ctrl+D',disabled:!body,action:gDuplicateSelection},{label:'Mirror about global Y',disabled:!body,action:gMirrorSelection},{label:'Paste',key:'Ctrl+V',disabled:!gClipboardAssembly,action:gPasteClipboard},{separator:true},{label:'Delete selected',key:'Del',action:gDeleteGroup},{label:'Clear selection',action:()=>gSelect('model')}]}
function gDeleteSelected(){gDeleteGroup()}
function gHUD(e,info,detail=''){
 const hud=ge('gMouseHUD'),r=ge('gDrawing').parentElement.getBoundingClientRect?.()||{left:0,top:0,width:900,height:480};
 if(!info){hud.classList.add('hidden');return}hud.innerHTML='<b>'+gEsc(info)+'</b>'+(detail?'<span>'+gEsc(detail)+'</span>':'');hud.classList.remove('hidden');
 hud.style.left=Math.max(4,Math.min(r.width-(hud.offsetWidth||170)-6,e.clientX-r.left+14))+'px';hud.style.top=Math.max(4,Math.min(r.height-(hud.offsetHeight||34)-6,e.clientY-r.top+16))+'px';
}
// Convert an exact global XY click to a point rigidly attached to the body
// at the displayed pose. This is not a geometry marker or a closure constraint.
function gAnalysisLocal(id,w,ctx=gContext()){
 const p=gPose(ctx.l,ctx.q,id),c=Math.cos(p[2]),sn=Math.sin(p[2]),dx=w[0]-p[0]*GL,dy=w[1]-p[1]*GL;
 return [c*dx+sn*dy,-sn*dx+c*dy];
}
function gAnalysisTargets(w,keys=null,exact=false){
 const mode=gTool,screen=gWorldScreen(w),geometry=gScenePick(screen,gHitRadius()*.84,{geometryOnly:true}),picks=geometry.filter(k=>(!keys||keys.includes(k))&&!gIsSuppressed(gm,k));
 if(mode==='jointload')return picks.filter(k=>k.startsWith('joint:')).map(k=>gm.joints.find(j=>j.id===k.slice(6))).filter(j=>gActiveJoint(j)&&['R','P'].includes(j.type));
 const ctx=gContext(),valid=b=>gAnalysisBodyAllowed(b,mode),explicit=gFilter!=='auto'?gm.bodies.find(b=>b.id===gFilter):null;
 if(exact&&valid(explicit)&&gIsBodyPointTool())return [explicit];
 const bodies=[];
 const add=b=>{if(valid(b)&&!bodies.some(x=>x.id===b.id))bodies.push(b)};
 for(const k of picks){
  if(k.startsWith('body:'))add(gm.bodies.find(b=>b.id===k.slice(5)));
  if(k.startsWith('joint:')){
   const j=gm.joints.find(j=>j.id===k.slice(6));if(!gActiveJoint(j))continue;
   for(const side of ['A','B']){
    const name=side.toLowerCase(),id=j[side],p=gWorld(gPose(ctx.l,ctx.q,id),j[name+'x'],j[name+'y']).map(x=>x*GL);
    if(gDistance(screen,gWorldScreen(p))<=gHitRadius())add(gm.bodies.find(b=>b.id===id));
   }
  }
 }
 if(valid(explicit))return bodies.filter(b=>b.id===explicit.id);
 // Prefer true silhouette hits over neighboring tolerance-only objects.
 const inside=new Set(gScenePick(screen,0,{geometryOnly:true}).filter(k=>k.startsWith('body:')).map(k=>k.slice(5)));
 const direct=bodies.filter(b=>inside.has(b.id));
 const pool=direct.length?direct:bodies;
 // Preselection resolves overlaps but never hijacks clicks on another body.
 const selected=pool.find(b=>'body:'+b.id===gSelected);
 return selected?[selected]:pool;
}
// Single source of truth for hover and committed force location, in the
// displayed pose. Only physical model anchors are used; never snap to labels/grid.
function gAnalysisAnchor(b,w,exact=false,ctx=gContext()){
 const pose=gPose(ctx.l,ctx.q,b.id),toWorld=local=>gWorld(pose,...local).map(v=>v*GL);
 const local=gAnalysisLocal(b.id,w,ctx),raw={id:b.id,world:w.slice(),local,marker:null,kind:'Point'};
 if(gTool==='torque')return {...raw,world:toWorld([0,0]),local:[0,0],kind:'Origin'};
 if(!['force','distance','angle'].includes(gTool)||exact||!gSnap||gPointerModifiers.ctrl)return raw;
 const points=[],add=(xy,marker=null)=>{if(xy.every(Number.isFinite)&&!points.some(p=>gDistance(p.local,xy)<1e-7))points.push({local:xy,marker})};
 for(const m of gMarkers(b))add([m.x,m.y],m.id);add([0,0]);
 for(const j of gActiveJoints(gm)){if(j.A===b.id)add([j.ax,j.ay],j.am||null);if(j.B===b.id)add([j.bx,j.by],j.bm||null)}
 let span=null,len=0;
 for(const p of points)for(const z of points){const d=gDistance(p.local,z.local);if(d>len){len=d;span=[p.local,z.local]}}
 const collinear=span&&len>1e-6&&points.every(p=>gScreenDistance(p.local,...span)<1e-5);
 const options=points.map(p=>({...p,kind:p.marker?'Endpoint':'Anchor'}));
 const asset=gAssetOutline(b),outline=asset||(b.kind==='profile'&&Array.isArray(b.outline)?b.outline:null);
 if(outline)for(let i=0;i<outline.length;i++){const a=outline[i],z=outline[(i+1)%outline.length];options.push({local:a.slice(),marker:null,kind:asset?'Asset vertex':'Profile vertex'},{local:a.map((v,k)=>(v+z[k])/2),marker:null,kind:asset?'Asset edge midpoint':'Edge midpoint'})}
 if(collinear&&b.kind==='link')options.push({local:span[0].map((v,i)=>(v+span[1][i])/2),marker:null,kind:'Midpoint'});
 const screen=gWorldScreen(w),radius=gHitRadius()*.86;
 const near=options.map(p=>({...p,world:toWorld(p.local),distance:gDistance(screen,gWorldScreen(toWorld(p.local)))})).filter(p=>p.distance<=radius).sort((a,z)=>a.distance-z.distance)[0];
 if(near)return {id:b.id,...near};
 if(collinear&&b.kind==='link'){
  const [a,z]=span,dx=z[0]-a[0],dy=z[1]-a[1],t=Math.max(0,Math.min(1,((local[0]-a[0])*dx+(local[1]-a[1])*dy)/(len*len))),xy=[a[0]+t*dx,a[1]+t*dy],world=toWorld(xy);
  if(gDistance(screen,gWorldScreen(world))<=radius)return {id:b.id,local:xy,world,marker:null,kind:'Centerline'};
 }
 return raw;
}
function gFinishAnalysis(mode,target,revision){
 // The chooser can be canceled/replaced; reject callbacks belonging to an old mode.
 if(gTool!==mode||gToolRevision!==revision)return;
 const id=target.id,filter=gFilter;
 gEditorMode('select',false,true);
 try{
  if(mode==='probe')gSetProbePoint(id,target.local);
  else if(mode==='force'||mode==='torque'){if(mode==='force'&&typeof gLoadAcceptPoint==='function'&&gLoadAcceptPoint(id,target.local))return;if(typeof gBeginBodyLoad==='function')gBeginBodyLoad(id,target.local,mode);else gCreateBodyLoad(id,target.local,mode)}
  else if(mode==='jointload'){if(typeof gBeginJointLoad==='function')gBeginJointLoad(id,'effort');else gCreateJointLoad(id)}
 }catch(err){
  gEditorMode(mode,false);gFilter=filter;gTaskUI();gTell('Failed',err.message||String(err));
 }
}
function gPickAnalysisAt(w,exact=false,keys=null){
 if(!Array.isArray(w)||w.length!==2||!w.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e7)){gTell('Failed','Invalid coordinates.');return}
 const mode=gTool;if(!gIsAnalysisTool())return;if(typeof gIsMeasureTool==='function'&&gIsMeasureTool(mode)){gMeasurePick(w,exact,keys);return}const revision=++gToolRevision;
 gStop();
 // Coordinates describe a point; selecting torque or joint load requires a
 // visible target rather than accidentally applying a load on blank canvas.
 if(exact&&['torque','jointload'].includes(mode)){gTell('Ready','Pick the target in the viewport.');return}
 if(exact&&gIsBodyPointTool()&&gFilter==='auto'){
  gTell('Ready','Choose a body before entering an exact world point.');return
 }
 const targets=gAnalysisTargets(w,keys,exact);
 if(!targets.length){gTell('Ready',mode==='jointload'?'Choose a revolute or prismatic joint.':mode==='probe'?'Choose a body to track its point.':'Choose a moving body.');return}
 if(mode==='jointload'){
  if(targets.length===1){gFinishAnalysis(mode,targets[0],revision);return}
  gShowPopup('Choose joint load target',targets.map(j=>({label:j.name,key:j.type==='R'?'Revolute':'Prismatic',action:()=>gFinishAnalysis(mode,j,revision)})),gContextPoint);return;
 }
 const ctx=gContext(),choices=targets.map(b=>gAnalysisAnchor(b,w,exact,ctx));
 if(choices.length===1){gFinishAnalysis(mode,choices[0],revision);return}
 gChooseAnchors(choices,x=>gFinishAnalysis(mode,x,revision),mode==='probe'?'Choose body to track':mode==='force'?'Choose body for force':'Choose body for torque');
}
function gPointerFeedback(e,w){
 if(typeof gIsMeasureTool==='function'&&gIsMeasureTool(gTool)){
  const choices=gMeasureTargets(w),a=choices[0];gHover=a?.world||null;gHoveredPick=a?'body:'+a.id:null;
  gHUD(e,a?(gm.bodies.find(b=>b.id===a.id)?.name||a.id)+' · '+a.kind:'Pick point',gMeasurePrompt());gRefreshViewSelection();gRefreshPreview();return;
 }
 if(gIsAnalysisTool()){
  const targets=gAnalysisTargets(w),target=targets[0],joint=gTool==='jointload',anchor=target&&!joint?gAnalysisAnchor(target,w):null;
  gHover=gIsBodyPointTool()&&anchor?anchor.world.slice():null;gSnapHint=anchor||null;
  gHoveredPick=target?(joint?'joint:':'body:')+target.id:null;
  if(target&&gIsBodyPointTool())gHUD(e,targets.length>1?'Choose from '+targets.length+' bodies':target.name,anchor.kind+' · '+gFmt(anchor.local[0],1)+', '+gFmt(anchor.local[1],1)+' mm');
  else if(target)gHUD(e,targets.length>1?'Choose from '+targets.length+' targets':target.name,joint?'Click to apply joint load':'Click to apply moment');
  else gHUD(e,joint?'Pick revolute/prismatic joint':'Pick a body');

  gRefreshViewSelection();gRefreshPreview();return
 }
 if(gTool==='dimension'){const old=gHoveredPick;gHoveredPick=gPickCandidates(w).find(gDimensionEligible)||null;gHover=null;gSnapHint=null;gHUD(e,gHoveredPick?gPickObjectName(gHoveredPick):'Smart dimension','Select a link span or finite rail');if(old!==gHoveredPick){gRefreshViewSelection();gRefreshPreview()}return}
 if(['select','move','pose'].includes(gTool)){
  const old=gHoveredPick;gHoveredPick=gPickAt(w);const [kind,id]=(gHoveredPick||'').split(':'),o=kind==='body'?gm.bodies.find(x=>x.id===id):kind==='joint'?gm.joints.find(x=>x.id===id):gHoveredPick?{name:gPickObjectName(gHoveredPick)}:null;
  gSvg.style.cursor=o?gToolCursor():'grab';gHover=null;gSnapHint=null;if(o)gHUD(e,o.name,gTool==='pose'?'Drag to reposition mechanism':gTool==='move'&&kind==='body'&&o.id!=='G'?'Drag body · Shift-drag marker to resize':kind==='trace'?'Click to select trace · double-click Properties':'Click to select · double-click to configure');else gHUD(e,null);if(old===gHoveredPick)return;gRefreshViewSelection();return;
 }else{
  if(gTool==='rail'&&typeof gRailMatePointerMove==='function'){gRailMatePointerMove(w,e);return}
  if(gTool==='P'&&gStage===2){gHover=gPrismaticPick?w.slice():null;gSnapHint=null;gHoveredPick=null;gHUD(e,gPrismaticPick?'Pick positive sliding direction':null,gPrismaticPick?'Click to set angle · confirm in Properties':'');gRefreshPreview();return}
  const snap=gSnapDetails(w);gHover=snap.world;gSnapHint=snap;gHoveredPick=snap.hits[0]?'body:'+snap.hits[0].b.id:null;
  const len=gTool==='link'&&gFirstPoint?gDistance(gFirstPoint,gHover):null,angle=len!==null?Math.atan2(gHover[1]-gFirstPoint[1],gHover[0]-gFirstPoint[0])/GDEG:null;
  gHUD(e,snap.invalid|| (len!==null?gFmt(len,2)+' mm  /  '+gFmt(angle,1)+'°':snap.kind),snap.invalid?'Check sketch constraints':snap.body?snap.kind+' · '+snap.body:snap.kind+' · '+gFmt(gHover[0],2)+', '+gFmt(gHover[1],2)+' mm');
 }
 gRefreshPreview();
}
function gZoomAt(e,factor){
 const pt=gSvgPoint(e);if(!pt||!gBounds){gSetZoom(gZoom*factor);return}
 const w=gScreenWorld(...pt),z=Math.max(.2,Math.min(12,gZoom*factor)),s=gBounds.scale*z;
 gZoom=z;gPan=[pt[0]-gCanvasW/2+gBounds.cx*s-w[0]*s,pt[1]-gCanvasH/2-gBounds.cy*s+w[1]*s];gDraw();
}
function gTargetForPick(pick,w,l,q){
 if(!pick)return null;
 if(pick.startsWith('joint:')){const j=gm.joints.find(j=>j.id===pick.slice(6));if(!gActiveJoint(j))return null;if(j.type==='P'&&j.B!=='G'){const p=gWorld(gPose(l,q,j.B),j.bx,j.by).map(x=>x*GL);if(gDistance(gWorldScreen(w),gWorldScreen(p))>gHitRadius()*2.2)return null;return {id:j.B,local:[j.bx,j.by]}};if(j.B!=='G')return {id:j.B,local:[j.bx,j.by]};if(j.A!=='G')return {id:j.A,local:[j.ax,j.ay]};return null}
 const id=pick.slice(5);if(id==='G'||!l.map.has(id))return null;const p=gPose(l,q,id),a=p[2],dx=w[0]-p[0]*GL,dy=w[1]-p[1]*GL;return {id,local:[Math.cos(a)*dx+Math.sin(a)*dy,-Math.sin(a)*dx+Math.cos(a)*dy]};
}
function gStartPoseDrag(drag){
 const {l,q}=gContext(),target=gTargetForPick(drag.pick,drag.world,l,q);if(!target)return false;
 const initial=gSolve(gm,l,q,null);if(!initial.ok){gTell('Failed','Cannot drag an unclosed assembly. Use Assemble or Layout to repair it.');return false}
 gStop();gDraggingPose={l,q:initial.q.slice(),initialQ:initial.q.slice(),target,changed:false,res:initial.res};return true;
}
function gPreviewPose(w,e){
 const d=gDraggingPose;if(!d)return;
 let r;if(!gm.joints.some(j=>gActiveJoint(j)&&(j.A===d.target.id||j.B===d.target.id))){const q=d.q.slice(),i=d.l.map.get(d.target.id),p=gWorld(gPose(d.l,q,d.target.id),...d.target.local);q[i]+=w[0]/GL-p[0];q[i+1]+=w[1]/GL-p[1];r={q,ok:true,moved:gMax(q.map((v,k)=>v-d.q[k]))>1e-10,res:gMax(gConstraints(gm,d.l,q).r),distance:0}}else r=gDragPosition(gm,d.l,d.q,d.target.id,d.target.local,w,8);
 if(r.ok){d.q=r.q;d.res=r.res;d.changed=d.changed||r.moved}
 gHUD(e,'Constrained drag',r.ok?'Closure '+(r.res||0).toExponential(1)+' · offset '+gFmt(r.distance||0,2)+' mm':r.reason);
 gDraw();
}
function gEndPose(commit=true){
 const d=gDraggingPose;gDraggingPose=null;if(!d)return;
 if(commit&&d.changed&&gMax(d.q.map((v,i)=>v-d.initialQ[i]))>1e-10){
  for(const b of gm.bodies){if(b.id==='G')continue;const p=gPose(d.l,d.q,b.id);b.x=p[0]*GL;b.y=p[1]*GL;b.a=p[2]/GDEG}
  gSelected='body:'+d.target.id;gInvalidate('Mechanism repositioned. Closure residual '+d.res.toExponential(2)+'.');
 }else gDraw();
}
// Suppress browser text selection/drag exclusively inside the drawing surface.
// Prevent pointerdown synchronously: selection can start before the next paint.
function gSuppressNative(e){if(e.cancelable!==false)e.preventDefault?.()}
function gClearDrawingSelection(){
 const selection=globalThis.getSelection?.();if(!selection||selection.isCollapsed||!selection.rangeCount)return;
 let endInside=gSvg.contains?.(selection.anchorNode)||gSvg.contains?.(selection.focusNode);
 for(let i=0;!endInside&&i<selection.rangeCount;i++){try{endInside=selection.getRangeAt(i).intersectsNode(gSvg)}catch{}}
 if(endInside)selection.removeAllRanges();
}
function gFlushPointer(){if(gPointerFrame)cancelAnimationFrame(gPointerFrame);gPointerFrame=0;const move=gPointerEvent;gPointerEvent=null;if(move)gPointerMove(move)}
function gCapturePointer(id){try{gSvg.setPointerCapture?.(id)}catch{}}
function gReleasePointer(id){try{if(gSvg.hasPointerCapture?.(id))gSvg.releasePointerCapture(id)}catch{}}
function gPointerDown(e){
 gSuppressNative(e);if(e.button!==0&&e.button!==1||e.isPrimary===false||gDrag)return;
 if(gPointerFrame)cancelAnimationFrame(gPointerFrame);gPointerFrame=0;gPointerEvent=null;gClosePopup();gPending=[];gPopupCallback=null;
 gClearDrawingSelection();gSvg.focus?.({preventScroll:true});if(gPlaying)gStop();
 const pt=gSvgPoint(e);if(!pt)return;
 const w=gScreenWorld(...pt),candidates=gFilteredPickCandidates(w),pick=(candidates.includes(gSelected)?gSelected:candidates[0])||null;gContextPoint={clientX:e.clientX,clientY:e.clientY};gPointerModifiers={ctrl:e.ctrlKey,shift:e.shiftKey};
 if(gSpaceHeld)gSpaceUsed=true;const explicitPan=e.button===1||e.altKey||gSpaceHeld,kind=explicitPan?'pan':gTool==='select'?(pick?'select':e.shiftKey?'box':'pan'):gTool==='pose'?(pick?'pose':'pan'):gTool==='move'?(pick?'layout':'pan'):'place';
 gDrag={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,pt,world:w,pan:gPan.slice(),selected:gSelected,pick,candidates,pointerId:e.pointerId,kind,explicitPan,multi:!!(e.shiftKey||e.ctrlKey||e.metaKey),selection:gSelectionRefs(),started:false,moved:false,stage:gStage};
 if(kind==='layout'&&pick){const id=(e.shiftKey?candidates.find(k=>k.startsWith('body:')&&k!=='body:G'):pick.startsWith('body:')?pick:candidates.find(k=>k.startsWith('body:')&&k!=='body:G'))?.slice(5)||null,b=gm.bodies.find(x=>x.id===id&&x.id!=='G');if(gActiveBody(b)){const marker=e.shiftKey?gNearestMarkers(w,b.id).find(h=>h.m)?.m:null;gMoveDrag={id:b.id,x:b.x,y:b.y,start:w,marker:marker?.id||null,markerStart:marker?{x:marker.x,y:marker.y}:null};gSelected='body:'+b.id}}
 gSvg.style.cursor=kind==='pan'?'grabbing':kind==='box'?'crosshair':gToolCursor();gCapturePointer(e.pointerId);
}
function gPointerMove(e){
 if(gDrag&&gDrag.pointerId!==undefined&&e.pointerId!==gDrag.pointerId)return;
 const pt=gSvgPoint(e);if(!pt||!gViewTransform)return;const w=gScreenWorld(...pt);gPointerModifiers={ctrl:e.ctrlKey,shift:e.shiftKey};gContextPoint={clientX:e.clientX,clientY:e.clientY};ge('gCursor').textContent='X '+gFmt(w[0],2)+' · Y '+gFmt(w[1],2)+' mm';
 if(!gDrag){if(!ge('gPopup').classList.contains('hidden'))return;gPointerFeedback(e,w);return}
 const d=gDrag;d.lastX=e.clientX;d.lastY=e.clientY;const dist=Math.hypot(e.clientX-d.x,e.clientY-d.y);if(dist>8)d.moved=true;
 if(d.kind==='select'){if(d.moved&&!d.started){d.started=true;gHUD(e,null);gHoveredPick=null;gRefreshViewSelection()}return}
 if(d.kind==='box'){if(d.moved){gSelectionBox=[d.pt,pt];gRefreshPreview()}return}
 if(d.kind==='pan'){if(d.moved){gPan=[d.pan[0]+pt[0]-d.pt[0],d.pan[1]+pt[1]-d.pt[1]];gHoveredPick=null;gHUD(e,null);gDraw()}return}
 if(d.kind==='layout'&&gMoveDrag&&d.moved){
  const b=gm.bodies.find(b=>b.id===gMoveDrag.id);
  if(gMoveDrag.marker){
   let p=gSnap&&!e.ctrlKey?w.map(v=>Math.round(v/gSnapStep)*gSnapStep):w,local=gLocalAt(b,p),marker=b.markers.find(m=>m.id===gMoveDrag.marker);
   marker.x=local[0];marker.y=local[1];gNormalize(gm);gHUD(e,'Marker position',gFmt(marker.x,2)+', '+gFmt(marker.y,2)+' local mm');
  }else{b.x=gMoveDrag.x+w[0]-gMoveDrag.start[0];b.y=gMoveDrag.y+w[1]-gMoveDrag.start[1];if(gSnap&&!e.ctrlKey){b.x=Math.round(b.x/gSnapStep)*gSnapStep;b.y=Math.round(b.y/gSnapStep)*gSnapStep}}
  gDraw();return
 }
 if(d.kind==='pose'&&d.moved){if(!d.started){d.started=true;gStartPoseDrag(d)}if(gDraggingPose)gPreviewPose(w,e);return}
 if(d.kind==='place'&&gIsTwoPointDraw()&&d.stage===0&&d.moved&&!d.started){d.started=true;gPlaceAt(d.world,d.pick,false);if(gStage!==1)d.blocked=true}
 if(d.kind==='place')gPointerFeedback(e,w);
}
function gPointerUp(e){
 let d=gDrag;if(!d||d.pointerId!==undefined&&e.pointerId!==d.pointerId)return;gSuppressNative(e);gClearDrawingSelection();
 // Pointerup can arrive before a coalesced pointermove (or without any move).
 // Process the final coordinates so fast gestures and released drags commit once at the correct point.
 if((e.clientX!==d.lastX||e.clientY!==d.lastY)&&(d.moved||Math.hypot(e.clientX-d.x,e.clientY-d.y)>8))gPointerMove(e);
 d=gDrag;if(!d)return;gDrag=null;gSvg.style.cursor=gToolCursor();gReleasePointer(d.pointerId);gPointerModifiers={ctrl:e.ctrlKey,shift:e.shiftKey};
 const pt=gSvgPoint(e),w=pt?gScreenWorld(...pt):d.world,click=!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<=8;
 if(!click&&!d.started&&d.kind==='place'&&gIsTwoPointDraw()&&d.stage===0){d.started=true;gPlaceAt(d.world,d.pick,false);if(gStage!==1)d.blocked=true}
 if(d.kind==='pose'&&d.started){if(gDraggingPose){gPreviewPose(w,e);gEndPose(true)}gHUD(e,null);return}
 if(d.kind==='layout'){const marker=gMoveDrag?.marker,wasMoving=!!gMoveDrag;gMoveDrag=null;if(d.moved&&wasMoving)gInvalidate(marker?'Marker geometry updated. Referenced joint anchors follow.':'Body layout updated.');else if(click)gSelect(d.pick||'model');return}
 if(d.kind==='box'){gSelectionBox=null;gRefreshPreview();if(d.moved&&pt)gSelectBox(d.pt,pt);return}
 if(d.kind==='pan'){gLastPickClick=null;if(typeof gSmartRefresh==='function')gSmartRefresh();if(click&&!d.explicitPan&&!d.multi&&e.button===0&&['select','pose','move'].includes(gTool))gSelect('model');return}
 if(d.kind==='select'&&click&&d.multi){gToggleSelected(d.pick||'model');return}
 if((d.kind==='select'||d.kind==='pose')&&click){const key=typeof gSmartClickPick==='function'?gSmartClickPick(d.candidates||[d.pick],d.pt,e.detail>=2||(e.isTrusted&&gLastPickClick&&Date.now()-gLastPickClick.time<250)?2:e.detail):gCycleClick(d.candidates||[d.pick],d.pt);gSelect(key);if(d.candidates?.length>1)gTell('Ready','Selected '+gPickObjectName(key)+'. Nearby menu or Tab to choose '+d.candidates.length+' nearby objects.');return}
 if(d.kind==='place'&&d.blocked)return;
 if(d.kind==='place'&&gIsAnalysisTool()){if(click)gPickAnalysisAt(d.world,false,d.candidates);gHUD(e,null);return}
 if(d.kind==='place'&&(click||gIsTwoPointDraw()&&d.started&&gStage===1)){gContextPoint={clientX:e.clientX,clientY:e.clientY};gPlaceAt(w,d.pick,false);gHUD(e,null)}
}
function gCancelPointer(e){
 const d=gDrag;if(e?.pointerId!==undefined&&(!d||d.pointerId!==e.pointerId))return;
 if(gPointerFrame)cancelAnimationFrame(gPointerFrame);gPointerFrame=0;gPointerEvent=null;gDrag=null;gSvg.style.cursor=gToolCursor();
 if(d){gLastPickClick=null;gReleasePointer(d.pointerId);if(d.kind==='pan')gPan=d.pan.slice();gSelected=d.selected;gSelectionBox=null;}
 if(gMoveDrag){const b=gm.bodies.find(b=>b.id===gMoveDrag.id);if(b){b.x=gMoveDrag.x;b.y=gMoveDrag.y;if(gMoveDrag.marker){const marker=b.markers.find(m=>m.id===gMoveDrag.marker);if(marker)Object.assign(marker,gMoveDrag.markerStart);gNormalize(gm)}}}gMoveDrag=null;
 if(d?.kind==='place'&&d.stage===0){gStage=0;gFirstPoint=null;gFirstAttachment=null;gPending=[];gPopupCallback=null;gClosePopup();gTaskUI()}
 gHoveredPick=null;gHover=null;gSnapHint=null;gHUD(null,null);gClearDrawingSelection();gEndPose(false);gDraw();
 if(d){gTree();gEditInspector();gSelectionInfo()}
}
function gBindPointer(){
 // A focusable drawing hosts keyboard shortcuts without stealing text input elsewhere.
 gSvg.setAttribute('tabindex','0');
 // Compatibility mouse actions are additionally caught, including double-click text selection.
 for(const name of ['mousedown','selectstart','dragstart','auxclick'])gSvg.addEventListener(name,gSuppressNative,{capture:true,passive:false});
 gSvg.addEventListener('wheel',e=>{e.preventDefault();if(gDrag)return;gLastPickClick=null;gClosePopup();gZoomAt(e,Math.exp(-e.deltaY*.0015));if(typeof gSmartRefresh==='function')gSmartRefresh()},{passive:false});
 gSvg.addEventListener('pointerdown',gPointerDown,{passive:false});
 // Cancel native action immediately (not after animation frame); coalesce only model rendering.
 gSvg.addEventListener('pointermove',e=>{if(gDrag){gSuppressNative(e);if(gDrag.pointerId!==e.pointerId)return}gPointerEvent=e;if(!gPointerFrame)gPointerFrame=requestAnimationFrame(()=>{gPointerFrame=0;const move=gPointerEvent;gPointerEvent=null;if(move)gPointerMove(move)})},{passive:false});
 gSvg.addEventListener('pointerup',e=>{if(!gDrag||gDrag.pointerId!==e.pointerId)return;gSuppressNative(e);gFlushPointer();gPointerUp(e)},{passive:false});
 gSvg.addEventListener('pointercancel',gCancelPointer);
 gSvg.addEventListener('lostpointercapture',e=>{if(gDrag?.pointerId===e.pointerId)gCancelPointer(e)});
 gSvg.addEventListener('pointerleave',()=>{if(!gDrag){if(gPointerFrame)cancelAnimationFrame(gPointerFrame);gPointerFrame=0;gPointerEvent=null;gHover=null;gHoveredPick=null;gSnapHint=null;ge('gMouseHUD').classList.add('hidden');gRefreshViewSelection();gRefreshPreview()}});
 gSvg.addEventListener('contextmenu',gContextActions);gSvg.addEventListener('dblclick',e=>{gSuppressNative(e);gClearDrawingSelection();if(!['select','pose','move'].includes(gTool))return;const pt=gSvgPoint(e);if(!pt)return;const candidates=gFilteredPickCandidates(gScreenWorld(...pt));if(candidates.length){const key=candidates.includes(gSelected)?gSelected:candidates[0];if(typeof gSmartConfigure==='function')gSmartConfigure(key);else if(gIsLoadRef(key)||gIsMotionRef(key))gOpenSettings(key);else{gSelect(key);gSetSidebar('properties')}}else gFit()});
 ge('gPopup').onclick=e=>{const b=e.target.closest('[data-menu-index]');if(!b)return;const action=gPopupActions[Number(b.dataset.menuIndex)];gClosePopup();if(action)action()};
 ge('gPopup').addEventListener('keydown',e=>{
  const keys=['Escape','ArrowDown','ArrowUp','Home','End','Tab'];
  if(!keys.includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  if(e.key==='Escape'){gPending=[];gPopupCallback=null;gClosePopup();gTaskUI();return}
  const items=[...ge('gPopup').querySelectorAll('button:not(:disabled)')];if(!items.length){gClosePopup();return}
  const i=items.indexOf(document.activeElement),next=e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowUp'||e.key==='Tab'&&e.shiftKey?-1:1)+items.length)%items.length;
  items[next].focus({preventScroll:true});
 });

 document.addEventListener('pointerdown',e=>{if(!ge('gPopup').classList.contains('hidden')&&!e.target.closest?.('#gPopup')&&(!gPopupTreeRef||e.target.closest?.('[data-tree-menu]')?.dataset.treeMenu!==gPopupTreeRef))gClosePopup()});
 ge('gQLink').onclick=()=>gEditorMode('link');ge('gQJoint').onclick=()=>gEditorMode('R');ge('gQFit').onclick=gFit;
 ge('gQHelp').onclick=()=>{gShowPopup('Mouse controls',[{label:'Select (V): click to inspect; drag blank area to pan'},{label:'Shift/Ctrl-click: add/remove objects; Shift-drag blank: box select'},{label:'Ctrl+A: select all · Ctrl+C/V: copy/paste bodies · Ctrl+D: duplicate'},{label:'Drag mechanism (D): constrained link/joint movement'},{label:'Layout (M): edit body pose; Shift-drag marker'},{label:'Middle mouse or Space+drag: pan'},{label:'Wheel: zoom around cursor'},{label:'Model browser: click row to select; click ⋯ for commands'},{label:'Right click: choose nearby object / commands'},{label:'Click again or Tab: cycle overlaps'},{label:'Double-click: open Properties'},{label:'Ctrl: temporarily disable snap'},{label:'Shift: 15° link direction'},{label:'Escape: cancel · Enter: repeat'}])};
 ge('gSnapStep').onchange=e=>{gSnapStep=Number(e.target.value)||5;gTell('Ready','Grid snap '+gSnapStep+' mm.')};
 ge('gSnap').oncontextmenu=e=>{e.preventDefault();gShowPopup('Grid snap increment',[1,5,10,25,50].map(v=>({label:v+' mm',key:v===gSnapStep?'Active':'',action:()=>{gSnapStep=v;ge('gSnapStep').value=v;gTell('Ready','Grid snap '+v+' mm.')}})),e)};
 ge('gAutoJoin').onchange=e=>gAutoJoin=e.target.checked;ge('gChainLink').onchange=e=>gChain=e.target.checked;
 ge('gPlacePolar').onclick=gPlaceDraftPolar;
}
