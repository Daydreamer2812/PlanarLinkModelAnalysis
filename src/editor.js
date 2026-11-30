"use strict";
/* Assembly editor: geometry, picking, command state, undo/redo. */
const gCopy=m=>JSON.parse(JSON.stringify(m));
const gMarkerID=(b)=>{let n=1;while(b.markers.some(p=>p.id==='M'+n))n++;return 'M'+n};
function gMarkers(b){return b.markers||[]}
function gNormalize(m){
 for(const b of m.bodies){
  if(!b.markers){
   b.markers=[];if(b.id!=='G')b.markers.push({id:'M1',x:0,y:0});
   for(const j of m.joints)for(const side of ['A','B'])if(j[side]===b.id){const k=side.toLowerCase(),x=j[k+'x'],y=j[k+'y'];if(!b.markers.some(p=>Math.hypot(p.x-x,p.y-y)<1e-7))b.markers.push({id:gMarkerID(b),x,y})}
  }
  if(!b.kind)b.kind=b.id==='G'?'ground':b.markers.length>1?'link':'block';
 }
 // Resolve marker references and keep numerical anchors authoritative to the referenced marker.
 for(const j of m.joints)for(const side of ['A','B']){const k=side.toLowerCase(),b=m.bodies.find(b=>b.id===j[side]),ref=j[k+'m'],p=b?.markers.find(p=>p.id===ref)||b?.markers.find(p=>Math.hypot(p.x-j[k+'x'],p.y-j[k+'y'])<1e-7);if(p){j[k+'m']=p.id;j[k+'x']=p.x;j[k+'y']=p.y}else delete j[k+'m']}
 m.drives=(m.drives||[]).filter(d=>d.joint!==m.drive.joint&&m.joints.some(j=>j.id===d.joint&&j.type!=='F'));if(m.drive.joint&&!m.joints.some(j=>j.id===m.drive.joint&&j.type!=='F'))m.drive.joint='';if(!m.drive.joint){delete m.drive.motion;delete m.drive.name;delete m.drive.suppressed;if(m.drives.length){const next=m.drives.shift();Object.assign(m.drive,next);m.drive.suppressed=!!next.suppressed}}
 // ProbeLocal is a virtual tracked point in body-local mm, not a marker.
 if(!m.bodies.some(b=>b.id===m.probe)||!Array.isArray(m.probeLocal)||m.probeLocal.length!==2||!m.probeLocal.every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e7))delete m.probeLocal;
 if(typeof gPhysicsNormalize==='function')gPhysicsNormalize(m);
 if(typeof gNormalizeTraces==='function')gNormalizeTraces(m);if(typeof gNormalizeMeasurements==='function')gNormalizeMeasurements(m);
 return m;
}
let gTool='select',gToolRevision=0,gStage=0,gFirstPoint=null,gAnchorA=null,gAnchorB=null,gHover=null,gFilter='auto',gPending=[],gSnap=true,gViewTransform=null,gRenderPick=[],gMoveDrag=null;
let gPrismaticPick=false,gPrismaticLimitTouched=false,gDimensionsShown=false,gDimensionRef=null;
let gProfilePoints=[]; // Draft coordinates are world mm and never enter model history until commit.
let gUndoStack=[],gRedoStack=[],gLastModel='',gEditorReady=false,gResultVisible=false;
function gModelSnapshot(){return JSON.stringify(gm)}
function gHistoryReset(){gUndoStack=[];gRedoStack=[];gLastModel=gModelSnapshot();gHistoryUI()}
function gHistoryUI(){ge('gUndo').disabled=!gUndoStack.length;ge('gRedo').disabled=!gRedoStack.length}
function gRecord(){if(!gEditorReady)return;const now=gModelSnapshot();if(now!==gLastModel){if(gLastModel)gUndoStack.push(gLastModel);if(gUndoStack.length>80)gUndoStack.shift();gRedoStack=[];gLastModel=now}gHistoryUI()}
// A label-only history change must not discard solved motion or cached physics.
function gLabelOnlyHistoryChange(before,after){
 const a=JSON.parse(before),b=JSON.parse(after);
 for(const m of [a,b])for(const body of m.bodies)delete body.showLabel;
 return JSON.stringify(a)===JSON.stringify(b);
}
function gUndoRedo(redo=false){
 // Undo should never commit or reverse an unrelated edit while a pointer is held.
 if(gDrag){gCancelPointer();gTell('Ready','Active gesture canceled.');return}
 if(!redo&&gTool==='profile'&&gProfilePoints.length){gRemoveProfilePoint();return}
 let source=redo?gRedoStack:gUndoStack,target=redo?gUndoStack:gRedoStack;if(!source.length)return;
 const before=gModelSnapshot(),next=source.at(-1);
 if(gLabelOnlyHistoryChange(before,next)){
  target.push(before);const data=JSON.parse(source.pop());
  for(const b of gm.bodies){const previous=data.bodies.find(v=>v.id===b.id);if(previous.showLabel===undefined)delete b.showLabel;else b.showLabel=previous.showLabel}
  gLastModel=gModelSnapshot();gDirty=true;gLastPickClick=null;
  const field=ge('gBodyShowLabel'),body=gm.bodies.find(b=>'body:'+b.id===gSelected);
  if(field&&body)field.checked=body.showLabel!==false;
  gDraw();gTell('Ready',redo?'Redid name visibility.':'Undid name visibility.');gHistoryUI();return;
 }
 gStop();target.push(before);gm=gNormalize(JSON.parse(source.pop()));gLastModel=gModelSnapshot();gr=null;ga=null;if(typeof gp!=='undefined')gp=null;gi=0;gDirty=true;gSelected='model';gClearSelectionGroup();gBounds=null;gLastPickClick=null;gEditorMode('select',false);gSetResults(false);gTell('Edited',redo?'Redid model edit.':'Undid model edit.');gRender();gHistoryUI();
}
function gSetResults(v){
 if(typeof gPopupRegistered==='function'&&gPopupRegistered('plot')){if(v)gOpenResult(gPlot);else gCloseResultWindows();return}
 // Reduced-DOM fixtures and callers that do not have the window workspace.
 gResultVisible=!!v;ge('gResultDock').hidden=!v;ge('gToggleResults').setAttribute('aria-pressed',String(v));
 if(v){if(gPlot==='plot')gChart();if(gPlot==='table')gTable();if(gPlot==='diagnostics')gDiagnosticsUI()}
 if(gBounds)gDraw()
}
function gDesignGeometry(){
 if(gr||ga){gStop();gr=null;ga=null;if(typeof gp!=='undefined')gp=null;gi=0;gBounds=null;gSetResults(false);gRender();gTell('Ready','Editing the initial configuration. Results cleared.')}
}
const gAnalysisTools=['probe','force','torque','jointload','distance','angle'];
const gIsAnalysisTool=()=>gAnalysisTools.includes(gTool);
const gIsBodyPointTool=()=>['probe','force','distance','angle'].includes(gTool);
const gIsBodyAnalysisTool=()=>['probe','force','torque','distance','angle'].includes(gTool);
const gActiveBody=b=>!!b&&(typeof gIsSuppressed!=='function'||!gIsSuppressed(gm,'body:'+b.id));
const gActiveJoint=j=>!!j&&(typeof gIsSuppressed!=='function'||!gIsSuppressed(gm,'joint:'+j.id));
const gAnalysisBodyAllowed=(b,tool=gTool)=>gActiveBody(b)&&(tool==='probe'||tool==='distance'||tool==='angle'||b.id!=='G');
const gIsShapeTool=()=>['rect','circle'].includes(gTool);
const gIsTwoPointDraw=()=>gTool==='link'||gIsShapeTool();
const gToolInfo={rail:['Prismatic / Slider','Click the two rail ends or type XY. Create a new carriage or mate an existing link.'],dimension:['Smart dimension','Select a straight link or prismatic rail. Apply exact dimensions and construction alignment in Properties.'],rect:['Rectangle','Drag opposite corners or click two corners. Hold Shift for a square.'],circle:['Circle','Drag from center to radius, or click center then rim. Stored as a 48-sided polygon.'],select:['Select','Click to inspect · Shift/Ctrl-click to add · Shift-drag blank for box · drag blank to pan.'],link:['Draw link','Click two endpoints or press and drag. Snap to connect.'],profile:['Draw profile','Click polygon vertices; close at the first point or press Enter. Backspace removes the last vertex.'],block:['Place block','Pick the body origin.'],ground:['Ground marker','Pick the fixed marker position.'],marker:['Body marker','Select a body, then pick a marker position.'],pose:['Drag mechanism','Drag an active link or joint to reposition the assembled mechanism. Geometry constraints remain closed.'],move:['Layout move','Drag a body to reposition it. Shift-drag a marker to change its local coordinates. Assemble after editing.'],R:['Revolute joint','Pick anchor A, then anchor B.'],P:['Prismatic joint','Pick the guide body A, then sliding body B, and set the sliding direction.'],F:['Fixed joint','Pick anchor A, then anchor B.'],probe:['Track point','Pick a point on a body to track its position and motion.'],force:['Apply force','Pick the body and its force application point.'],torque:['Apply torque','Pick a moving body.'],jointload:['Joint load','Pick a revolute or prismatic joint.'],distance:['Measure distance','Pick two points.'],angle:['Measure angle','Pick A, vertex V, then B.']};
function gEditorMode(tool,clearResults=true,committing=false){
 if(tool==='P')tool='rail'; // One public prismatic authoring command.
 if(!gToolInfo[tool])return;
 if(typeof gRailMateLeave==='function')gRailMateLeave();
 if(!committing){if(typeof gLoadCancelPick==='function')gLoadCancelPick();if(typeof gMotionCancelPicking==='function')gMotionCancelPicking(false)}
 if(gDrag)gCancelPointer();
 if(tool!=='select'&&gSelectionRefs().length>1){gClearSelectionGroup();gRefreshTreeSelection();gRefreshObjectActions();gEditInspector();gSelectionInfo();}
 const analysis=gAnalysisTools.includes(tool);
 if(analysis)gStop(); // Freeze the displayed solution but retain its frames.
 if((analysis||tool==='pose')&&gPlaying)gStop();
 if(clearResults&&!['select','pose'].includes(tool)&&!analysis)gDesignGeometry();
 gTool=tool;gSetTreeHover(null);gToolRevision++;if(tool!=='select')gLastCommand=tool;gSetSidebar(['select','move','pose'].includes(tool)?'objects':'properties');gClosePopup();gPopupCallback=null;gFirstAttachment=null;gHoveredPick=null;gSnapHint=null;gStage=0;gFirstPoint=null;gAnchorA=null;gAnchorB=null;gHover=null;gPending=[];gFilter='auto';gMoveDrag=null;gProfilePoints=[];gPrismaticPick=false;gPrismaticLimitTouched=false;
 if(tool==='rail'&&typeof gRailMateEnter==='function')gRailMateEnter();
 if(tool==='marker'&&gSelected.startsWith('body:'))gFilter=gSelected.slice(5);
 // Keep auto targeting enabled. Selected body is only an overlap preference.
 if(typeof gTraceToolChanged==='function')gTraceToolChanged(tool,committing);if(typeof gMeasureToolChanged==='function')gMeasureToolChanged(tool);gTaskUI();if(gBounds)gDraw();
}
function gToolText(){
 if(typeof gIsMeasureTool==='function'&&gIsMeasureTool(gTool))return gMeasurePrompt();
 if(gTool==='probe'&&typeof gTracePickPending!=='undefined'&&gTracePickPending)return 'Pick any point on a body. Trace appears after Run; use Exact coordinates for an off-body point.';
 if(gTool==='profile')return gProfilePoints.length>=3?'Close at the first vertex or press Enter. Backspace removes the last vertex.':gProfilePoints.length?'Add another vertex. A profile needs 3 or more non-collinear points.':'Click the first vertex or enter its coordinates.';
 if(gIsShapeTool()&&gStage===1)return gTool==='rect'?'Release or click the opposite corner. Hold Shift for a square.':'Release or click the rim to choose radius. Circle uses a 48-sided rigid polygon.';
 if(gTool==='link'&&gStage===1)return 'Choose sketch constraints or enter exact length / angle, then click the second endpoint. Shift snaps 15°; Ctrl disables automatic snap.';
 if(['R','P','F'].includes(gTool)){
  if(gTool==='P'){if(gStage===0)return 'Select a point on the guide body A. Click empty canvas for a fixed ground guide.';if(gStage===1)return 'Select a point on the sliding body B (a different body).';return gPrismaticPick?'Click a direction from guide point A; then confirm Create prismatic joint.':'Choose +X, +Y, −X, −Y or a custom angle. The arrow shows positive travel. Then create the joint.'}
  if(gStage===0)return 'Pick anchor A on a marker or ground. Coincident anchors can be joined directly.';
  if(gStage===1)return 'Pick anchor B on a different body.';
  return 'Pick the guide direction, or enter its global angle.';
 }
 if(gTool==='marker')return 'Choose the target body, then click a point or enter coordinates.';
 if(gIsBodyPointTool())return gTool==='force'?(gFilter==='auto'?'Click a moving body. Snap to anchors, profile corners, edge midpoints or link centerlines; Ctrl picks freely.':'Target: '+(gm.bodies.find(b=>b.id===gFilter)?.name||gFilter)+'. Click its geometry or enter exact coordinates.'): 'Click a point on a body to track it. Use Exact coordinates for an off-body point.';
 if(gTool==='torque')return 'Click a moving body to apply a moment about its out-of-plane axis.';
 if(gTool==='jointload')return 'Click a revolute or prismatic joint to apply a force or moment.';
 return gToolInfo[gTool][1];
}
function gToolCursor(){return gTool==='select'?'default':['move','pose'].includes(gTool)?'move':'crosshair'}
function gTaskUI(){
 if(typeof gSmartRefresh==='function')gSmartRefresh();
 const name=gTool==='probe'&&typeof gTracePickPending!=='undefined'&&gTracePickPending?'Trace point':gToolInfo[gTool][0],isJoint=['R','P','F'].includes(gTool),isPoint=!['select','move','pose'].includes(gTool),axis=gTool==='P'&&gStage===2,analysis=gIsAnalysisTool(),filter=(isJoint&&!axis)||gTool==='marker'||gIsBodyAnalysisTool();
 document.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===gTool&&!(gTool==='probe'&&typeof gTracePickPending!=='undefined'&&gTracePickPending))));
 ge('gTask').classList.toggle('hidden',!isPoint);ge('gInspector').classList.toggle('hidden',isPoint);ge('gToolTitle').textContent=name;
 ge('gToolStep').textContent=gTool==='rail'?'Rail → Sliding body':typeof gIsMeasureTool==='function'&&gIsMeasureTool(gTool)?'Point '+(gMeasureDraft.length+1)+' / '+(gTool==='distance'?2:3):gTool==='profile'?gProfilePoints.length+' / 60 vertices':gTool==='link'?'Endpoint '+(gStage+1)+' of 2':gIsShapeTool()?(gTool==='rect'?'Corner ':'Point ')+(gStage+1)+' of 2':isJoint?(gTool==='P'?['1 / 3 · Guide (A)','2 / 3 · Slider (B)','3 / 3 · Axis direction'][gStage]:'Step '+(gStage+1)+' of 2'):analysis?(gTool==='jointload'?'Target joint':gTool==='torque'?'Target body':'Target point'):'Placement';
 ge('gToolHelp').textContent=gToolText();if(gTool==='link'&&gStage===1)gLinkConstraintUI();ge('gLinkOptions').classList.toggle('hidden',gTool!=='link');ge('gPolar').classList.toggle('hidden',gTool!=='link'||gStage!==1);ge('gFilterRow').classList.toggle('hidden',!filter);ge('gPointRow').classList.toggle('hidden',!isPoint||axis||['torque','jointload','dimension','rail'].includes(gTool));ge('gAxisRow').classList.toggle('hidden',!axis);const options=ge('gPickOptions');if(options){options.classList.toggle('hidden',!(filter||isPoint&&!axis&&!['torque','jointload','dimension','rail'].includes(gTool)));if(options.dataset.tool!==gTool){options.dataset.tool=gTool;options.open=!analysis;}}
 ge('gPropertiesDock').classList.toggle('g-command-active',isPoint);
 const opts=gm.bodies.filter(b=>gActiveBody(b)&&!(isJoint&&gStage===1&&gAnchorA?.id===b.id)&&(!gIsBodyAnalysisTool()||gAnalysisBodyAllowed(b)));
 if(gFilter!=='auto'&&!opts.some(b=>b.id===gFilter))gFilter='auto';
 ge('gPickBody').innerHTML='<option value="auto">Auto (viewport)</option>'+opts.map(b=>'<option value="'+gEsc(b.id)+'">'+gEsc(b.name)+' · '+b.id+'</option>').join('');ge('gPickBody').value=gFilter;
 const desc=a=>gEsc(gm.bodies.find(b=>b.id===a.id)?.name||'')+' · '+gFmt(a.local[0],2)+', '+gFmt(a.local[1],2)+' mm';
 ge('gToolAnchors').innerHTML=(gAnchorA||gAnchorB)?'<div class="g-anchors">'+(gAnchorA?'<strong>A</strong><span>'+desc(gAnchorA)+'</span>':'')+(gAnchorB?'<strong>B</strong><span>'+desc(gAnchorB)+'</span>':'')+'</div>':gFirstPoint?'<div class="g-anchors"><strong>A</strong><span>'+gFmt(gFirstPoint[0],2)+', '+gFmt(gFirstPoint[1],2)+' mm</span></div>':'';
 if(gTool==='P'&&(gAnchorA||gAnchorB))ge('gToolAnchors').innerHTML='<div class="g-p-anchor-list">'+(gAnchorA?'<div><b>A · Guide</b><span>'+desc(gAnchorA)+'</span></div>':'')+(gAnchorB?'<div><b>B · Slider</b><span>'+desc(gAnchorB)+'</span></div>':'')+'</div>';
 if(axis)gPrismaticUI();
 if(typeof gIsMeasureTool==='function'&&gIsMeasureTool(gTool))ge('gToolAnchors').innerHTML='<div class="g-anchors">'+gMeasureDraft.map((a,i)=>'<strong>'+(['A',gTool==='angle'?'V':'B','B'][i])+'</strong><span>'+gEsc(gm.bodies.find(b=>b.id===a.body)?.name||a.body)+' · '+a.local.map(v=>gFmt(v,2)).join(', ')+' mm</span>').join('')+'</div>';
 if(gTool==='profile'){
  const n=gProfilePoints.length,last=gProfilePoints[n-1];
  ge('gToolAnchors').innerHTML=(last?'<div class="g-anchors"><strong>Last vertex</strong><span>'+last.map(v=>gFmt(v,2)).join(', ')+' mm</span></div>':'')+'<div class="g-profile-actions"><button class="g-action" data-profile-action="finish" '+(n<3?'disabled':'')+'>Finish profile · Enter</button><button class="g-action" data-profile-action="undo" '+(!n?'disabled':'')+'>Undo vertex · Backspace</button></div><p class="g-detail">Single rigid plate. Self-intersections and open profiles are not accepted. Joints are placed independently.</p>';
 }
 ge('gCommand').innerHTML='<b>'+name+'</b><span>'+gEsc(gToolText())+'</span>';
 ge('gDrawing').style.cursor=gToolCursor();ge('gSmartDimension')?.setAttribute('aria-pressed',String(gTool==='dimension'));
 ge('gChoices').innerHTML=gPending.length?'<span class="g-detail">Several anchors overlap. Choose one:</span>'+gPending.map((a,i)=>'<button data-pick-index="'+i+'">'+gEsc(gm.bodies.find(b=>b.id===a.id)?.name||a.id)+(a.marker?' / '+a.marker:'')+' ('+gFmt(a.local[0],1)+', '+gFmt(a.local[1],1)+')</button>').join(''):'';
 if(typeof gRailMateSyncTool==='function')gRailMateSyncTool();
}
function gLocalAt(b,w){const a=b.a*GDEG,dx=w[0]-b.x,dy=w[1]-b.y;return [Math.cos(a)*dx+Math.sin(a)*dy,-Math.sin(a)*dx+Math.cos(a)*dy]}
function gWorldAt(b,v){return [b.x+Math.cos(b.a*GDEG)*v[0]-Math.sin(b.a*GDEG)*v[1],b.y+Math.sin(b.a*GDEG)*v[0]+Math.cos(b.a*GDEG)*v[1]]}
function gAnchor(b,w,marker=null){const local=marker?[marker.x,marker.y]:gLocalAt(b,w);return {id:b.id,local,world:gWorldAt(b,local),marker:marker?.id||null}}
function gUniqueBody(){let n=1;while(gm.bodies.some(b=>b.id==='B'+n)||typeof gIdReserved==='function'&&gIdReserved(gm,'body','B'+n))n++;return 'B'+n}
function gAutoJointName(type,a,b,id){const body=k=>gm.bodies.find(x=>x.id===k)?.name||k;const name=({R:'Pin',P:'Slide',F:'Fixed'})[type]+' · '+body(a)+' / '+body(b);return name.length<=100?name:name.slice(0,91)+'… '+id}
function gUniqueJoint(){let n=1;while(gm.joints.some(j=>j.id==='J'+n)||typeof gIdReserved==='function'&&gIdReserved(gm,'joint','J'+n))n++;return 'J'+n}
function gInsertMarker(b,w){const local=gLocalAt(b,w);let same=b.markers.find(p=>Math.hypot(p.x-local[0],p.y-local[1])<1e-6);if(same)return same;if(b.markers.length>=60)throw Error('Maximum 60 markers per body.');const p={id:gMarkerID(b),x:local[0],y:local[1]};b.markers.push(p);return p}
function gAddVisualBody(a,b=null){
 if(gm.bodies.length>=21)throw Error('Maximum 20 moving bodies.');
 const isLink=!!b,d=b?Math.hypot(b[0]-a[0],b[1]-a[1]):0;
 if(isLink&&d<.01)throw Error('Link endpoints must be distinct (at least 0.01 mm).');
 const id=gUniqueBody(),body=gb(id,(isLink?'Link ':'Block ')+id.slice(1),a[0],a[1],b?Math.atan2(b[1]-a[1],b[0]-a[0])/GDEG:0);
 body.kind=isLink?'link':'block';body.markers=[{id:'M1',x:0,y:0}];if(isLink)body.markers.push({id:'M2',x:d,y:0});gm.bodies.push(body);gSelected='body:'+id;gInvalidate('Placed '+body.name+'.');gEditorMode('select',false);return body;
}
function gProfileClosure(w,exact=false){
 if(gTool!=='profile'||gProfilePoints.length<3)return false;
 const a=gProfilePoints[0];
 return gDistance(a,w)<.01||(!exact&&gViewTransform&&gDistance(gWorldScreen(a),gWorldScreen(w))<=gHitRadius()*.85);
}
function gPlaceProfileAt(w,exact=false){
 if(gProfileClosure(w,exact))return gFinishProfile();
 const p=gSnapWorld(w,exact);
 if(gDistance(p,gProfilePoints[0]||[Infinity,Infinity])<.01&&gProfilePoints.length>=3)return gFinishProfile();
 if(gProfilePoints.length>=60){gTell('Ready','Profile limit reached. Finish or undo a vertex.');return}
 if(gProfilePoints.some(v=>gDistance(v,p)<.01)){gTell('Ready','Choose a distinct vertex (at least 0.01 mm apart).');return}
 gProfilePoints.push(p.slice());gTaskUI();gTell('Ready',gProfilePoints.length+' profile vertices. '+(gProfilePoints.length>=3?'Enter to finish.':'Add another vertex.'));gDraw();
}
function gRemoveProfilePoint(){
 if(gTool!=='profile'||!gProfilePoints.length)return;
 gProfilePoints.pop();gTaskUI();gDraw();gTell('Ready','Last profile vertex removed.');
}
function gCreateProfileBody(points,label='Profile'){
 if(gm.bodies.length>=21)throw Error('Maximum 20 moving bodies.');
 const g=gProfileGeometry(points),outline=points.map(v=>[v[0]-g.centroid[0],v[1]-g.centroid[1]]);
 gProfileGeometry(outline);const id=gUniqueBody(),body=gb(id,label+' '+id.slice(1),...g.centroid,0);
 Object.assign(body,{kind:'profile',outline,markers:[{id:'M1',x:0,y:0}],mass:1,comX:0,comY:0,inertia:g.inertiaPerKg});
 gm.bodies.push(body);gProfilePoints=[];gSelected='body:'+id;gInvalidate('Created '+body.name+' ('+outline.length+' vertices). Mass 1 kg is illustrative; set physical properties.');gEditorMode('select',false);return body;
}
function gFinishProfile(){
 if(gTool!=='profile'||gDrag)return;
 try{return gCreateProfileBody(gProfilePoints)}catch(e){gTell('Failed',e.message);return null}
}
function gShapeOutline(tool,a,b,square=false){
 let dx=b[0]-a[0],dy=b[1]-a[1];if(tool==='rect'){
  if(square){const side=Math.max(Math.abs(dx),Math.abs(dy));dx=(dx<0?-1:1)*side;dy=(dy<0?-1:1)*side}
  return [a.slice(),[a[0]+dx,a[1]],[a[0]+dx,a[1]+dy],[a[0],a[1]+dy]];
 }
 const r=Math.hypot(dx,dy);return Array.from({length:48},(_,i)=>{const t=i*Math.PI/24;return [a[0]+r*Math.cos(t),a[1]+r*Math.sin(t)]});
}
function gPlaceShapeAt(w,exact=false){
 const p=gSnapWorld(w,exact);
 if(gStage===0){gFirstPoint=p.slice();gStage=1;gTaskUI();gDraw();return}
 try{return gCreateProfileBody(gShapeOutline(gTool,gFirstPoint,p,gPointerModifiers.shift),gTool==='rect'?'Rectangle':'Circle (polygon)')}
 catch(e){gTell('Failed',e.message);return null}
}
function gMakeJoint(type,A,B,axisWorld=0,span=null){
 if(A.id===B.id)throw Error('A joint must connect two different bodies.');
 if(gm.joints.length>=50)throw Error('Maximum 50 joints.');
 const a=gm.bodies.find(b=>b.id===A.id),b=gm.bodies.find(b=>b.id===B.id);if(!gActiveBody(a)||!gActiveBody(b))throw Error('Choose two active joint bodies.');
 const id=gUniqueJoint(),j=gj(id,gAutoJointName(type,A.id,B.id,id),type,A.id,B.id,...A.local,...B.local,axisWorld-a.a,b.a-a.a);
 if(A.marker)j.am=A.marker;if(B.marker)j.bm=B.marker;
 if(type==='P'){const t=axisWorld*GDEG,coord=(B.world[0]-A.world[0])*Math.cos(t)+(B.world[1]-A.world[1])*Math.sin(t);j.travelLimit=(span||gDefaultTravelSpan(coord)).slice();if(!gTravelValid(j.travelLimit)||coord<j.travelLimit[0]-gTravelTolerance||coord>j.travelLimit[1]+gTravelTolerance)throw Error('Travel limit must be finite, increasing, and contain the initial slider coordinate.');j.visualGuide=j.travelLimit.slice()}
 gm.joints.push(j);gSelected='joint:'+id;
 // Geometry and local anchors remain unchanged; assembly solver closes any mismatch.
 const gap=Math.hypot(A.world[0]-B.world[0],A.world[1]-B.world[1]);
 const normal=type==='P'?Math.abs(-(B.world[0]-A.world[0])*Math.sin(axisWorld*GDEG)+(B.world[1]-A.world[1])*Math.cos(axisWorld*GDEG)):0;
 gInvalidate('Created '+j.name+'.'+(normal>.01?' Off-axis gap '+gFmt(normal,2)+' mm; Assemble to align.':gap>.01&&type!=='P'?' Initial anchor gap '+gFmt(gap,2)+' mm; Assemble to close.':''));
 gEditorMode('select',false);return j;
}
function gScreenWorld(x,y){const t=gViewTransform;return [(x-t.ox)/t.scale,(t.oy-y)/t.scale]}
function gWorldScreen(w){const t=gViewTransform;return [t.ox+w[0]*t.scale,t.oy-w[1]*t.scale]}
function gSvgPoint(e){const pt=gSvg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;const m=gSvg.getScreenCTM();if(!m)return null;const p=pt.matrixTransform(m.inverse());return [p.x,p.y]}
function gHitRadius(){const r=gSvg.getBoundingClientRect();return 11/Math.max(.1,Math.min(r.width/gCanvasW,r.height/gCanvasH))}
function gDistance(a,b){return Math.hypot(a[0]-b[0],a[1]-b[1])}
function gNearestMarkers(w,filter='auto'){
 const p=gWorldScreen(w),r=gHitRadius(),found=[];
 for(const b of gm.bodies){if(!gActiveBody(b)||(filter!=='auto'&&b.id!==filter))continue;
  for(const m of b.markers){const world=gWorldAt(b,[m.x,m.y]),d=gDistance(p,gWorldScreen(world));if(d<=r)found.push({b,m,d,world})}
  // Joint anchors from old models are also snap targets.
  for(const j of gm.joints.filter(gActiveJoint))for(const side of ['A','B'])if(j[side]===b.id){const k=side.toLowerCase(),local=[j[k+'x'],j[k+'y']],world=gWorldAt(b,local),d=gDistance(p,gWorldScreen(world));if(d<=r&&!found.some(f=>f.b.id===b.id&&gDistance(f.world,world)<1e-6))found.push({b,m:null,d,world})}
 }
 return found.sort((a,b)=>a.d-b.d);
}
function gSnapWorld(w,exact=false){return gSnapDetails(w,exact).world}
function gPickAnchors(w,pick,exact=false){
 const excluded=gAnchorA?.id,filter=gFilter,valid=b=>gActiveBody(b)&&b.id!==excluded&&(filter==='auto'||b.id===filter);
 const hits=gSnapCandidates(w,filter).filter(h=>valid(h.b)&&(!exact&&gSnap&&!gPointerModifiers.ctrl||gDistance(w,h.world)<1e-6));
 if(hits.length){
  const best=hits[0].d;let choices=hits.filter(h=>h.d<=best+3).map(h=>gAnchor(h.b,h.world,h.m));
  return choices;
 }
 const selected=filter!=='auto'?gm.bodies.find(b=>b.id===filter):null;
 if(selected&&valid(selected))return [gAnchor(selected,exact?w:gSnapWorld(w))];
 if(pick?.startsWith('body:')){const b=gm.bodies.find(b=>b.id===pick.slice(5));if(valid(b))return [gAnchor(b,exact?w:gSnapWorld(w))]}
 if(pick?.startsWith('joint:')){const j=gm.joints.find(j=>j.id===pick.slice(6));return [j?.A,j?.B].map(id=>gm.bodies.find(b=>b.id===id)).filter(valid).map(b=>gAnchor(b,exact?w:gSnapWorld(w)))}
 const ground=gm.bodies.find(b=>b.id==='G');if(gTool==='P'&&gStage===1&&gFilter==='auto')return [];return valid(ground)?[gAnchor(ground,gSnapWorld(w,exact))]:[];
}
function gAcceptAnchor(a){
 gPending=[];if(gStage===0){gAnchorA=a;gStage=1;gFilter='auto';gTaskUI();gDraw();return}
 gAnchorB=a;
 if(gTool==='P'){gStage=2;gPrismaticPick=false;gPrismaticLimitTouched=false;const d=gPrismaticPointAngle();ge('gAxisAngle').value=d===null?0:Number(d.toFixed(8));gTaskUI();gDraw()}
 else gMakeJoint(gTool,gAnchorA,gAnchorB);
}
function gPrismaticPointAngle(){
 if(!gAnchorA||!gAnchorB)return null;const [dx,dy]=gAnchorB.world.map((v,i)=>v-gAnchorA.world[i]);return Math.hypot(dx,dy)<1e-8?null:Math.atan2(dy,dx)/GDEG;
}
function gPrismaticAngle(){const e=ge('gAxisAngle'),a=Number(e.value);return String(e.value).trim()&&Number.isFinite(a)&&Math.abs(a)<=1e7?a:null}
function gPrismaticCoordinates(a){const [dx,dy]=gAnchorB.world.map((v,i)=>v-gAnchorA.world[i]),t=a*GDEG,c=Math.cos(t),s=Math.sin(t);return {travel:c*dx+s*dy,gap:-s*dx+c*dy}}
function gPrismaticDraftSpan(){
 const a=ge('gTravelDraftMin'),b=ge('gTravelDraftMax');
 return a?.value!==''&&b?.value!==''?[Number(a.value),Number(b.value)]:null;
}
function gPrismaticUI(){
 if(gTool!=='P'||gStage!==2||!gAnchorA||!gAnchorB)return;
 const a=gPrismaticAngle(),r=ge('gAxisReadout');if(ge('gAxisFromPoints'))ge('gAxisFromPoints').disabled=gPrismaticPointAngle()===null;
 for(const [id,v] of [['gAxisX',0],['gAxisY',90],['gAxisNX',180],['gAxisNY',-90]])ge(id)?.setAttribute('aria-pressed',String(a!==null&&Math.abs(Math.sin((a-v)*GDEG/2))<1e-8));
 ge('gAxisPick')?.setAttribute('aria-pressed',String(gPrismaticPick));ge('gCreateJoint').disabled=a===null||gPrismaticPick;
 if(a!==null&&!gPrismaticLimitTouched){const span=gDefaultTravelSpan(gPrismaticCoordinates(a).travel);ge('gTravelDraftMin').value=Number(span[0].toFixed(8));ge('gTravelDraftMax').value=Number(span[1].toFixed(8))}
 const span=gPrismaticDraftSpan(),valid=gTravelValid(span),initial=a===null?NaN:gPrismaticCoordinates(a).travel,within=valid&&initial>=span[0]-gTravelTolerance&&initial<=span[1]+gTravelTolerance;
 ge('gCreateJoint').disabled=a===null||gPrismaticPick||!within;
 ge('gTravelDraftStroke').textContent=valid?'Rail length = max − min = '+gFmt(span[1]-span[0],3)+' mm'+(!within?' · Initial coordinate is outside limits.':''):'Enter increasing finite min / max.';
 ge('gTravelDraftStroke').classList.toggle('g-travel-warning',!within);
 if(!r)return;if(a===null){r.textContent='Enter a finite angle.';return}
 const v=gPrismaticCoordinates(a),b=gm.bodies.find(b=>b.id===gAnchorA.id);
 r.textContent='Initial coordinate: '+gFmt(v.travel,3)+' mm · Local A-axis: '+gFmt(a-b.a,2)+'°'+(Math.abs(v.gap)>.01?' · Off-axis by '+gFmt(Math.abs(v.gap),3)+' mm; Assemble will align the bodies.':' · Anchors aligned.');
}
function gSetPrismaticAngle(a){if(gTool!=='P'||gStage!==2||!Number.isFinite(a))return;ge('gAxisAngle').value=String(Number(a.toFixed(8)));gPrismaticPick=false;gHover=null;gTaskUI();gDraw()}
function gPrismaticOverlay(project,scale){
 const fixed=gPrismaticAngle(),p=gAnchorA.world,h=gHover&&gPrismaticPick&&gDistance(p,gHover)>.01?Math.atan2(gHover[1]-p[1],gHover[0]-p[0])/GDEG:fixed;if(h===null)return '';
 const a=project(p),b=project(gAnchorB.world),t=h*GDEG,u=[Math.cos(t),-Math.sin(t)],n=[-u[1],u[0]],k=typeof gViewCssScale==='function'?1/Math.max(.1,gViewCssScale()):1,travel=gPrismaticCoordinates(h).travel*scale,pt=(d,v=0)=>[a[0]+u[0]*d+n[0]*v,a[1]+u[1]*d+n[1]*v],span=gPrismaticDraftSpan(),range=gTravelValid(span)?span:gDefaultTravelSpan(travel/scale),lo=range[0]*scale,hi=range[1]*scale,start=pt(lo),end=pt(hi),foot=pt(travel),tip=pt(lo+(hi-lo)*.65),tail=lo+(hi-lo)*.65-Math.min((hi-lo)*.25,10*k),p1=pt(tail,4*k),p2=pt(tail,-4*k);
 return '<g stroke="#176f73" stroke-width="'+1.5*k+'" fill="none"><line x1="'+start[0]+'" y1="'+start[1]+'" x2="'+end[0]+'" y2="'+end[1]+'" stroke-dasharray="'+5*k+' '+3*k+'"/><path d="M'+pt(lo,-8*k).join(' ')+' L'+pt(lo,8*k).join(' ')+' M'+pt(hi,-8*k).join(' ')+' L'+pt(hi,8*k).join(' ')+'"/><path d="M'+p1.join(' ')+' L'+tip.join(' ')+' L'+p2.join(' ')+'"/><path d="M'+b.join(' ')+' L'+foot.join(' ')+'" stroke="#a66b31" stroke-dasharray="3 3"/></g>'+gDimensionLine(start,end,'L = '+gFmt(range[1]-range[0],2)+' mm',k,22)+'<text x="'+(tip[0]+5*k)+'" y="'+(tip[1]-7*k)+'" font-size="'+11*k+'" fill="#176f73">+s · '+gFmt(h,1)+'°</text>';
}
function gPlaceAt(w,pick=null,exact=false){
 if(!w.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e7)){gTell('Failed','Invalid coordinates.');return;}
 try{
  if(gTool==='rail'&&typeof gRailMatePickPoint==='function'){gRailMatePickPoint(w,pick,exact);return}
  if(gTool==='dimension'){gDimensionPick(w,pick);return}
  if(gIsAnalysisTool()){gPickAnalysisAt(w,exact);return}
  if(gTool==='link'){gPlaceLinkAt(w,exact);return}
  if(gTool==='profile'){gPlaceProfileAt(w,exact);return}
  if(gIsShapeTool()){gPlaceShapeAt(w,exact);return}
  if(gTool==='block'){gAddVisualBody(gSnapWorld(w,exact));return}
  if(gTool==='ground'||gTool==='marker'){
   let b=gTool==='ground'?gm.bodies.find(b=>b.id==='G'):gFilter!=='auto'?gm.bodies.find(b=>b.id===gFilter):pick?.startsWith('body:')?gm.bodies.find(b=>b.id===pick.slice(5)):null;
   if(!gActiveBody(b)){gTell('Ready','Choose an active target body in the task panel.');return}
   gInsertMarker(b,gSnapWorld(w,exact));gSelected='body:'+b.id;gInvalidate('Marker placed on '+b.name+'.');gEditorMode('select',false);return
  }
  if(['R','P','F'].includes(gTool)){
   if(gTool==='P'&&gStage===2){if(!gPrismaticPick){gTell('Ready','Choose a guide direction in Properties or enable Pick direction on canvas.');return}const base=gAnchorA.world,d=gDistance(base,w);if(d<.01)throw Error('Choose a distinct point to define the guide direction.');gSetPrismaticAngle(Math.atan2(w[1]-base[1],w[0]-base[0])/GDEG);return}
   const choices=gPickAnchors(w,pick,exact);if(!choices.length){gTell('Ready','Choose an anchor on a different body.');return}if(choices.length>1){gChooseAnchors(choices,gAcceptAnchor,'Select body at this anchor');return}gAcceptAnchor(choices[0]);return
  }
 }catch(e){gTell('Failed',e.message)}
}
// Construction geometry applies a one-time exact authoring edit to a rigid link.
// These are NOT solver constraints: no extra equations/DOF or hidden world locks.
function gConstructionLinkData(m,id){
 const b=m.bodies.find(b=>b.id===id);
 if(!b||id==='G'||b.kind!=='link'||!Array.isArray(b.markers)||b.markers.length<2||b.suppressed||typeof gIsSuppressed==='function'&&gIsSuppressed(m,'body:'+id))return null;
 const [a,z]=b.markers,dx=z.x-a.x,dy=z.y-a.y,length=Math.hypot(dx,dy);
 return length>=.01&&Number.isFinite(length)?{b,a,z,length,localAngle:Math.atan2(dy,dx),angle:b.a*GDEG+Math.atan2(dy,dx)}:null;
}
const gConstructionAngleDelta=a=>Math.atan2(Math.sin(a),Math.cos(a));
function gConstructionAttachmentCheck(m,id,pose,markerId,zNew){
 // Only report geometry of affected active joints; this is NOT an
 // Assemble result, Jacobian rank check, or prescribed-motion residual.
 const joints=m.joints.filter(j=>(j.A===id||j.B===id)&&(typeof gIsSuppressed!=='function'||!gIsSuppressed(m,'joint:'+j.id)));
 let gap=0,rotation=0,travel=0;
 for(const j of joints){
  const body=k=>{const b=m.bodies.find(x=>x.id===j[k]);return j[k]===id?{...b,...pose}:b};
  const [A,B]=['A','B'].map(body);
  const anchor=(b,k)=>b.id===id&&j[k+'m']===markerId?[zNew.x,zNew.y]:[j[k+'x'],j[k+'y']];
  const pa=gWorldAt(A,anchor(A,'a')),pb=gWorldAt(B,anchor(B,'b'));
  const dx=pb[0]-pa[0],dy=pb[1]-pa[1];
  if(j.type==='P'){
   const t=(A.a+j.axis)*GDEG,c=Math.cos(t),s=Math.sin(t),u=dx*c+dy*s;
   gap=Math.max(gap,Math.abs(-dx*s+dy*c));
   const [lo,hi]=gTravelSpan(m,j);travel=Math.max(travel,lo-u,u-hi);
  }else gap=Math.max(gap,Math.hypot(dx,dy));
  if(j.type!=='R')rotation=Math.max(rotation,Math.abs(B.a-A.a-j.rel));
 }
 return {count:joints.length,gap,rotation,travel,warning:gap>1e-5||rotation>1e-5||travel>1e-6};
}
function gConstructionAttachmentText(a){
 return a.count?' · '+a.count+' active attached joint'+(a.count===1?'':'s')+': max gap '+gFmt(a.gap,3)+' mm'+(a.rotation>1e-8?' / '+gFmt(a.rotation,3)+'° rotation':'')+(a.travel>1e-6?' / '+gFmt(a.travel,3)+' mm beyond P limits':''):'';
}
function gConstructionPlan(m,id,{direction='keep',lengthMode='specified',length,reference='',angle=0,ratio=1,pivot='A'}={}){
 const src=gConstructionLinkData(m,id);
 if(!src)throw Error('Select an active, nonzero straight link.');
 if(!['keep','horizontal','vertical','angle','parallel','perpendicular','reference-angle'].includes(direction)||!['specified','equal','ratio'].includes(lengthMode)||!['A','B'].includes(pivot))throw Error('Unknown geometry alignment option.');
 const needRef=['parallel','perpendicular','reference-angle'].includes(direction)||['equal','ratio'].includes(lengthMode);
 const ref=needRef&&reference!==id?gConstructionLinkData(m,reference):null;
 if(needRef&&!ref)throw Error('Select another active, nonzero straight link as reference.');
 if(lengthMode==='ratio'&&(!Number.isFinite(ratio)||ratio<=0||ratio>1e7))throw Error('Enter a positive, finite length ratio.');
 const targetLength=lengthMode==='equal'?ref.length:lengthMode==='ratio'?ref.length*ratio:length===undefined?src.length:length;
 const bounded=v=>Number.isFinite(v)&&Math.abs(v)<=1e7;
 if(!bounded(targetLength)||targetLength<.01)throw Error('Enter a positive link span (0.01 to 10000000 mm).');
 if(['angle','reference-angle'].includes(direction)&&!bounded(angle))throw Error('Enter a finite angle in degrees.');
 // Unoriented parallel/perpendicular/axis alignment chooses the nearest
 // equivalent direction. Explicit angles remain directed A → B.
 let targetAngle=src.angle;
 if(direction==='horizontal')targetAngle=0;
 if(direction==='vertical')targetAngle=Math.PI/2;
 if(direction==='parallel')targetAngle=ref.angle;
 if(direction==='perpendicular')targetAngle=ref.angle+Math.PI/2;
 if(direction==='angle')targetAngle=angle*GDEG;
 if(direction==='reference-angle')targetAngle=ref.angle+angle*GDEG;
 let delta=gConstructionAngleDelta(targetAngle-src.angle);
 if(['horizontal','vertical','parallel','perpendicular'].includes(direction)){
  const alt=gConstructionAngleDelta(delta+Math.PI);if(Math.abs(alt)<Math.abs(delta))delta=alt;
 }
 const {b,a,z,localAngle}=src;
 const zNew={x:a.x+targetLength*Math.cos(localAngle),y:a.y+targetLength*Math.sin(localAngle)};
 const datum=pivot==='A'?a:z,datumNew=pivot==='A'?a:zNew,world=gWorldAt(b,[datum.x,datum.y]),newAngle=b.a+delta/GDEG;
 const rotated=gWorldAt({x:0,y:0,a:newAngle},[datumNew.x,datumNew.y]);
 const pose={x:world[0]-rotated[0],y:world[1]-rotated[1],a:newAngle};
 if(![pose.x,pose.y,pose.a,zNew.x,zNew.y].every(bounded))throw Error('Resulting geometry lies outside the supported model range.');
 // Check world marker coordinates as well as model-local values.
 for(const marker of b.markers){const p=marker.id===z.id?zNew:marker;if(!gWorldAt(pose,[p.x,p.y]).every(bounded))throw Error('Resulting marker lies outside the supported model range.')}
 const connected=m.joints.filter(j=>j.A===id||j.B===id).length;
 const attachments=gConstructionAttachmentCheck(m,id,pose,z.id,zNew);
 return {id,marker:z.id,zNew,pose,length:targetLength,angle:gConstructionAngleDelta(src.angle+delta)/GDEG,pivot,connected,attachments,changed:Math.abs(delta)>1e-10||Math.abs(targetLength-src.length)>1e-8};
}
function gApplyConstructionGeometry(id,options){
 const p=gConstructionPlan(gm,id,options);
 if(!p.changed)return false; // No extra undo entry or result invalidation.
 const b=gm.bodies.find(b=>b.id===id),z=b.markers.find(m=>m.id===p.marker);
 // Model is normalized on load. Updating a marker updates only joint
 // anchors linked to that marker during gInvalidate; no other body moves.
 Object.assign(b,p.pose);Object.assign(z,p.zNew);
 gDimensionRef='body:'+id;
 gInvalidate('Construction geometry applied to '+b.name+'; endpoint '+p.pivot+' held. '+(p.connected?'Assemble to resolve and verify '+p.connected+' attached joint'+(p.connected===1?'':'s')+'.':'Other bodies unchanged.'));
 return true;
}
function gConstructionInspector(b){
 const d=gConstructionLinkData(gm,b.id);
 if(!d)return b.kind==='link'&&b.markers.length>=2?'<p class="g-detail">'+(b.suppressed?'Restore the link before applying construction geometry.':'Edit local markers to define a nonzero span, then use construction dimensions.')+'</p>':'';
 const refs=gm.bodies.filter(other=>other.id!==b.id&&gConstructionLinkData(gm,other.id));
 const opts=(xs)=>xs.map(([v,t])=>'<option value="'+gEsc(v)+'">'+gEsc(t)+'</option>').join('');
 const angle=gConstructionAngleDelta(d.angle)/GDEG;
 return '<div class="g-travel-editor g-link-constraint-editor" id="gLinkGeometry"><div class="g-sketch-heading">Smart dimension · Construction geometry</div><div class="g-travel-value">Current span '+gFmt(d.length,3)+' mm · '+gFmt(angle,2)+'°</div><div class="g-fields">'+
 '<div><label for="gConstraintDirection">Direction</label><select id="gConstraintDirection">'+opts([['keep','Keep direction'],['horizontal','Horizontal'],['vertical','Vertical'],['angle','Absolute angle'],['parallel','Parallel'],['perpendicular','Perpendicular'],['reference-angle','Angle to reference']])+'</select></div>'+
 '<div><label for="gConstraintLengthMode">Length</label><select id="gConstraintLengthMode">'+opts([['specified','Specified span'],['equal','Equal to link'],['ratio','Ratio to link']])+'</select></div>'+
 '<div id="gConstraintReferenceRow" class="g-fill" hidden><label for="gConstraintReference">Reference link</label><select id="gConstraintReference"><option value="">Select reference…</option>'+opts(refs.map(x=>[x.id,x.name+' · '+x.id]))+'</select></div>'+
 '<div id="gConstraintAngleRow" class="g-fill" hidden><label for="gConstraintAngle" id="gConstraintAngleLabel">Angle (deg)</label><input id="gConstraintAngle" type="number" step="any" value="'+angle+'"></div>'+
 '<div id="gConstraintRatioRow" class="g-fill" hidden><label for="gConstraintRatio">Length ratio (target / reference)</label><input id="gConstraintRatio" type="number" step="any" min="0" value="1"></div>'+
 '<div id="gConstraintSpanRow"><label for="gLinkSpan">Link span (mm)</label><input id="gLinkSpan" type="number" min="0.01" max="10000000" step="any" value="'+d.length+'"></div>'+
 '<div><label for="gConstraintPivot">Hold position</label><select id="gConstraintPivot">'+opts([['A','Endpoint A ('+d.a.id+')'],['B','Endpoint B ('+d.z.id+')']])+'</select></div></div>'+
 '<p class="g-detail" id="gConstraintPreview" aria-live="polite">Choose a direction or span.</p><button id="gConstraintApply" class="g-action" type="button" disabled>Apply geometry</button>'+
 '<p class="g-detail">Initial geometry only. Other links and the reference stay fixed. The selected endpoint holds position; the other endpoint and referenced anchors follow. This does not lock motion during simulation.'+(gm.joints.some(j=>j.A===b.id||j.B===b.id)?' Attached joints may no longer close: Assemble after editing.':'')+'</p></div>';
}
function gBindConstructionInspector(b){
 const direction=ge('gConstraintDirection'),lengthMode=ge('gConstraintLengthMode'),reference=ge('gConstraintReference'),angle=ge('gConstraintAngle'),ratio=ge('gConstraintRatio'),pivot=ge('gConstraintPivot'),span=ge('gLinkSpan'),apply=ge('gConstraintApply'),preview=ge('gConstraintPreview');
 if(!direction||!apply)return;
 const read=()=>({direction:direction.value||'keep',lengthMode:lengthMode.value||'specified',reference:reference.value,angle:angle.value===''?NaN:Number(angle.value),ratio:ratio.value===''?NaN:Number(ratio.value),length:span.value===''?NaN:Number(span.value),pivot:pivot.value||'A'});
 const show=()=>{
  const spec=read(),refNeeded=['parallel','perpendicular','reference-angle'].includes(spec.direction)||['equal','ratio'].includes(spec.lengthMode),angleNeeded=['angle','reference-angle'].includes(spec.direction);
  ge('gConstraintReferenceRow').hidden=!refNeeded;
  ge('gConstraintAngleRow').hidden=!angleNeeded;
  ge('gConstraintAngleLabel').textContent=spec.direction==='reference-angle'?'Angle from reference (deg)':'Absolute angle (deg)';
  ge('gConstraintRatioRow').hidden=spec.lengthMode!=='ratio';
  ge('gConstraintSpanRow').hidden=spec.lengthMode!=='specified';
  span.disabled=spec.lengthMode!=='specified';
  try{
   const p=gConstructionPlan(gm,b.id,spec);
   preview.textContent='Target '+gFmt(p.length,3)+' mm · '+gFmt(p.angle,2)+'° · Hold endpoint '+p.pivot+(p.changed?'':' · Already matches')+gConstructionAttachmentText(p.attachments)+(p.attachments.warning?' · Before Assemble':'');
   if(p.attachments.warning)preview.classList.add('g-travel-warning');else preview.classList.remove('g-travel-warning');apply.disabled=!p.changed;
  }catch(e){preview.textContent=e.message;preview.classList.add('g-travel-warning');apply.disabled=true;}
 };
 const commit=()=>{try{if(gApplyConstructionGeometry(b.id,read())===false)show()}catch(e){gTell('Failed',e.message);show()}};
 // Keep directed global / reference angles separate rather than silently reusing a different datum.
 let lastDirection=direction.value,absoluteAngle=angle.value,referenceAngle='0';
 const directionChanged=()=>{const next=direction.value;if(next!==lastDirection){if(lastDirection==='angle')absoluteAngle=angle.value;if(lastDirection==='reference-angle')referenceAngle=angle.value;if(next==='angle')angle.value=absoluteAngle;if(next==='reference-angle')angle.value=referenceAngle;lastDirection=next;}show()};
 direction.oninput=direction.onchange=directionChanged;
 for(const input of [lengthMode,reference,angle,ratio,span,pivot]){input.oninput=show;input.onchange=show;}
 // Inputs preserve native Tab/copy/paste behavior; Enter commits the same
 // validated transaction as the Apply button.
 for(const input of [angle,ratio,span])input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();if(!apply.disabled)commit()}};
 apply.onclick=commit;show();
}
function gMarkerInspector(b){
 const referenced=id=>gm.joints.some(j=>j.A===b.id&&j.am===id||j.B===b.id&&j.bm===id);
 let h='<details><summary class="g-section-title">Local markers ('+b.markers.length+')</summary><table class="g-marker-table"><thead><tr><th>Point</th><th>X (mm)</th><th>Y (mm)</th><th></th></tr></thead><tbody>';
 for(const p of b.markers)h+='<tr><td>'+gEsc(p.id)+'</td><td><input aria-label="'+p.id+' X" type="number" step="any" data-marker="'+p.id+'" data-coord="x" value="'+p.x+'"></td><td><input aria-label="'+p.id+' Y" type="number" step="any" data-marker="'+p.id+'" data-coord="y" value="'+p.y+'"></td><td><button data-marker-delete="'+p.id+'" '+(referenced(p.id)||b.id!=='G'&&b.markers.length<=1?'disabled':'')+' title="'+(referenced(p.id)?'Marker is referenced by a joint':'Remove marker')+'">×</button></td></tr>';
 h+='</tbody></table><button id="gAddSelectedMarker" class="g-action">Place marker on '+gEsc(b.name)+'</button></details>';
 h+=gConstructionInspector(b);
 if(b.kind==='profile'&&Array.isArray(b.outline)){const profile=gProfileGeometry(b.outline);h+='<div class="g-conn">Profile · '+b.outline.length+' vertices · '+gFmt(profile.area,2)+' mm²</div><p class="g-detail">Rigid planar outline. Default mass 1 kg and uniform thin-plate inertia are illustrative; edit mass properties for dynamics.</p>'}
 return h;
}
function gBindMarkerInspector(b){
 const box=ge('gInspector');
 box.querySelectorAll('[data-marker]').forEach(e=>e.onchange=()=>{const p=b.markers.find(p=>p.id===e.dataset.marker),key=e.dataset.coord,v=Number(e.value);if(!e.value||!Number.isFinite(v)||Math.abs(v)>1e7){e.value=p[key];return}p[key]=v;gNormalize(gm);gInvalidate('Marker coordinates updated. Referenced joint anchors updated.')});
 box.querySelectorAll('[data-marker-delete]').forEach(e=>e.onclick=()=>{const id=e.dataset.markerDelete;if(gm.joints.some(j=>j.A===b.id&&j.am===id||j.B===b.id&&j.bm===id))return;b.markers=b.markers.filter(p=>p.id!==id);gInvalidate('Marker removed.')});
 const m=ge('gAddSelectedMarker');if(m)m.onclick=()=>{gSelect('body:'+b.id);gEditorMode('marker')};
 gBindConstructionInspector(b);

}
const gHasMotionProgram=d=>!!d?.motion&&d.motion.type!=='range';
// A wait refers to another driver's stable joint ID. Do not silently bind
// a dangling reference to a future reused ID or convert an R target to mm.
function gMotionDependentWaitRefs(m,ids,exclude=ids){
 return gAllDrives(m).flatMap(d=>exclude.has(d.joint)?[]:(d.motion?.stages||[]).flatMap((s,i)=>
  s.mode==='wait'&&s.condition!=='time'&&ids.has(s.joint)?[{owner:d.joint,stage:i+1,target:s.joint}]:[]));
}
function gMotionReferenceError(m,ids,exclude=ids){
 const ref=gMotionDependentWaitRefs(m,ids,exclude)[0];
 return ref?'Motion '+ref.owner+' stage '+ref.stage+' waits for '+ref.target+'. Edit or remove that wait first.':'';
}
function gMotionDisplayEndpoints(m,d){
 // Display-only fallback for dormant schedules whose source is suppressed.
 // Actual solvers always use checked program evaluation.
 try{return gDriveEndpoints(m,d)}catch(_){return [d.start,d.end]}
}
function gTransformWaitReferences(d,transform){
 for(const s of d.motion?.stages||[])if(s.mode==='wait'&&s.condition!=='time'){
  const t=transform(s.joint);if(!t)throw Error('Motion '+d.joint+' waits for '+s.joint+' outside the copied subassembly. Select both drivers.');
  s.joint=t.joint;
  if(s.condition==='coordinate'){
   s.coordinate=t.sign*s.coordinate+t.shift;
   if(t.sign<0&&s.direction!=='either')s.direction=s.direction==='increasing'?'decreasing':'increasing';
  }
 }
 return d;
}
function gTransformMotionProfile(d,sign,shift){
 // q_new = sign*q_old + shift. Only coordinates are reflected or shifted;
 // normalized time, number of cycles and phase are unchanged.
 const p=d?.motion;if(!p)return d;
 if(p.type==='sinusoidal'){p.offset=sign*p.offset+shift;p.amplitude*=sign}
 if(p.type==='keyframes')for(const k of p.points||[])k.value=sign*k.value+shift;
 if(p.type==='sequence'){
  p.start=sign*p.start+shift;
  for(const stage of p.stages||[]){
   if(stage.mode==='move'||stage.mode==='rate')stage.target=sign*stage.target+(stage.basis==='absolute'?shift:0);
   if(stage.mode==='timedRate')stage.speed*=sign;
  }
 }
 return d
}
function gSetDriver(j){
 if(!gActiveJoint(j)||j.type==='F'){gTell('Ready','Choose an active revolute or prismatic joint.');return}
 const previous=gAllDrives(gm).find(d=>d.joint===j.id),l=gLayout(gm),start=gDriveAt(l.q0,l,j);
 const conflict=gm.drive.joint&&gm.drive.joint!==j.id?gMotionReferenceError(gm,new Set([gm.drive.joint])):'';if(conflict){gTell('Failed',conflict);return}
 // Preserve existing settings if the user promotes a secondary driver. A new
 // assignment never inherits the suppression state of the previous primary driver.
 gm.drives=(gm.drives||[]).filter(d=>d.joint!==j.id);
 const name=previous?.name,motion=previous?.motion?gCopy(previous.motion):null;delete gm.drive.name;delete gm.drive.motion;if(name)gm.drive.name=name;if(motion)gm.drive.motion=motion;Object.assign(gm.drive,{joint:j.id,start:previous?.start??start,end:previous?.end??gTravelSuggestedEnd(gm,j,start,j.type==='R'?90:100),suppressed:!!previous?.suppressed});
 gInvalidate('Assigned '+j.name+' as primary motion driver.');gOpenSettings('drive')
}
function gAdoptFrame(){const {l,q}=gContext();if(!gCurrent()?.ok)return;for(const b of gm.bodies){if(b.id==='G'||!l.map.has(b.id))continue;const p=gPose(l,q,b.id);b.x=p[0]*GL;b.y=p[1]*GL;b.a=p[2]/GDEG}gInvalidate('Current solution adopted as initial configuration.')}
// Smart Dimension uses authoritative model geometry, not the screen distance.
// Construction direction/equality edits apply to authoring geometry, never solver DOF.
function gDimensionEligible(ref){
 const [kind,id]=(ref||'').split(':');
 if(kind==='body')return !!gConstructionLinkData(gm,id);
 if(kind==='joint'){const j=gm.joints.find(j=>j.id===id);return !!(j?.type==='P'&&gActiveJoint(j))}
 return false;
}
function gDimensionOpen(ref){
 if(!gDimensionEligible(ref))return;
 gEditorMode('select',false);gSelect(ref);gDimensionRef=ref;gSetSidebar('properties');
 const field=ge(ref.startsWith('joint:')?'gTravelMin':'gLinkSpan');field?.focus?.();field?.select?.();gRefreshPreview();
}
function gDimensionPick(w,pick){
 const refs=[...new Set([pick,...gPickCandidates(w)])].filter(gDimensionEligible);
 if(!refs.length){gTell('Ready','Select a straight link or prismatic guide.');return}
 if(refs.length===1){gDimensionOpen(refs[0]);return}
 gShowPopup('Dimension which object?',refs.map(ref=>({label:gPickObjectName(ref),key:ref.startsWith('joint:')?'Travel':'Link span',action:()=>gDimensionOpen(ref)})),gContextPoint);
}
function gDimensionLine(a,b,label,k=1,offset=25){
 const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);if(d<1e-7)return '';
 const u=[dx/d,dy/d],n=[-u[1],u[0]],pt=(p,x,y)=>[p[0]+u[0]*x+n[0]*y,p[1]+u[1]*x+n[1]*y],h=offset*k,A=pt(a,0,h),B=pt(b,0,h),mid=pt(A,d/2,-5*k),w=Math.min(5*k,d/3);
 const edge=(x,y)=>'<path d="M'+x.join(' ')+' L'+y.join(' ')+'" />';
 const tip=(p,s)=>'<path d="M'+pt(p,s*w,2.5*k).join(' ')+' L'+p.join(' ')+' L'+pt(p,s*w,-2.5*k).join(' ')+'" />';
 return '<g class="g-smart-dimension" stroke="#28718e" stroke-width="'+1.15*k+'" fill="none">'+edge(a,pt(a,0,h+Math.sign(h)*5*k))+edge(b,pt(b,0,h+Math.sign(h)*5*k))+edge(A,B)+tip(A,1)+tip(B,-1)+'<text x="'+mid[0]+'" y="'+mid[1]+'" text-anchor="middle" font-size="'+11*k+'" fill="#175b74" stroke="#fff" stroke-width="'+3*k+'" paint-order="stroke" font-weight="600">'+gEsc(label)+'</text></g>';
}
function gDimensionOverlay(project){
 if(!gDimensionsShown&&gTool!=='dimension'&&gDimensionRef!==gSelected)return '';
 const {l,q}=gContext(),k=typeof gViewCssScale==='function'?1/Math.max(.1,gViewCssScale()):1;
 const refs=gDimensionsShown?[...gActiveBodies(gm).map(b=>'body:'+b.id),...gActiveJoints(gm).map(j=>'joint:'+j.id)]:[gTool==='dimension'?gHoveredPick:gSelected];
 let o='';
 for(const ref of refs.filter(gDimensionEligible)){
  const [kind,id]=ref.split(':');
  if(kind==='body'){const b=gm.bodies.find(b=>b.id===id),[a,z]=b.markers,p=gPose(l,q,b.id),w=x=>project(gWorld(p,x.x,x.y).map(v=>v*GL));o+=gDimensionLine(w(a),w(z),gFmt(Math.hypot(z.x-a.x,z.y-a.y),2)+' mm',k,-42)}
  else{const j=gm.joints.find(j=>j.id===id),a=gPose(l,q,j.A),p=gWorld(a,j.ax,j.ay),t=a[2]+j.axis*GDEG,[lo,hi]=gTravelSpan(gm,j),w=v=>project([p[0]*GL+v*Math.cos(t),p[1]*GL+v*Math.sin(t)]);o+=gDimensionLine(w(lo),w(hi),'L = '+gFmt(hi-lo,2)+' mm',k,30)}
 }
 return o;
}
function gTravelInspector(j){
 const [lo,hi]=gTravelSpan(gm,j),coord=gTravelInitial(gm,j),outside=coord<lo-gTravelTolerance||coord>hi+gTravelTolerance;
 return '<div class="g-travel-editor"><div class="g-sketch-heading">Smart dimension · Prismatic travel</div><div class="g-fields"><div><label for="gTravelMin">Minimum (mm)</label><input id="gTravelMin" type="number" step="any" value="'+lo+'"></div><div><label for="gTravelMax">Maximum (mm)</label><input id="gTravelMax" type="number" step="any" value="'+hi+'"></div></div><div id="gTravelStroke" class="g-travel-value">Rail length = '+gFmt(hi-lo,3)+' mm</div><p class="g-detail'+(outside?' g-travel-warning':'')+'">Initial coordinate: '+gFmt(coord,3)+' mm'+(outside?' · Outside limits.':'')+'. Range applies to carriage datum; rail does not grow with motion.</p><button id="gTravelApply" class="g-action" type="button">Apply travel limits</button></div>';
}
function gBindTravelInspector(j){
 const a=ge('gTravelMin'),b=ge('gTravelMax'),r=ge('gTravelStroke');
 if(!a||!b||!r)return;
 const read=()=>a.value!==''&&b.value!==''?[Number(a.value),Number(b.value)]:null;
 const show=()=>{const v=read(),ok=gTravelValid(v);r.textContent=ok?'Rail length = '+gFmt(v[1]-v[0],3)+' mm':'Enter finite minimum < maximum.';r.classList.toggle('g-travel-warning',!ok);ge('gTravelApply').disabled=!ok};
 a.oninput=b.oninput=show;
 ge('gTravelApply').onclick=()=>{
  const v=read();if(!gTravelValid(v)){show();return}
  j.travelLimit=v.slice();j.visualGuide=v.slice();
  const motion=gAllDrives(gm).find(d=>d.joint===j.id&&!d.suppressed),warning=motion?(()=>{try{return gTravelDriverError(gm,motion)}catch(e){return e.message}})():'',coord=gTravelInitial(gm,j);
  gDimensionRef='joint:'+j.id;gInvalidate('Prismatic rail updated to '+gFmt(v[1]-v[0],3)+' mm.'+(coord<v[0]-gTravelTolerance||coord>v[1]+gTravelTolerance?' Initial slider lies outside limit. Use Layout to reposition.':'')+(warning?' '+warning:''));
 };
}
function gEditorOverlay(svg,scale,ox,oy){
 const project=w=>[ox+w[0]*scale,oy-w[1]*scale],dot=(w,color='#2b73a7',r=4)=>{const p=project(w);return '<circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+r+'" fill="#fff" stroke="'+color+'" stroke-width="1.5" pointer-events="none"/>'};
 let o='';
 if(typeof gMeasureDraftOverlay==='function')o+=gMeasureDraftOverlay(project);
 o+=gDimensionOverlay(project);
 if(gTool==='rail'&&typeof gRailMateOverlay==='function')o+=gRailMateOverlay(project);
 else if(gIsAnalysisTool()){
  // Analysis points are on the displayed solution, never stale initial markers.
  if(gHover&&gIsBodyPointTool()&&gHoveredPick){
   const p=project(gHover),k=typeof gViewCssScale==='function'?1/gViewCssScale():1,r=5*k,ink='#196da7';
   o+='<circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+r+'" fill="#fff" stroke="'+ink+'" stroke-width="'+(1.6*k)+'"/><path d="M'+(p[0]-r-3*k)+' '+p[1]+'H'+(p[0]+r+3*k)+'M'+p[0]+' '+(p[1]-r-3*k)+'V'+(p[1]+r+3*k)+'" stroke="'+ink+'" stroke-width="'+k+'" fill="none"/>';
   if(gTool==='force'){const y=p[1]+35*k;o+='<path d="M'+p[0]+' '+(p[1]+r)+'V'+y+' M'+(p[0]-4*k)+' '+(y-7*k)+'L'+p[0]+' '+y+'L'+(p[0]+4*k)+' '+(y-7*k)+'" fill="none" stroke="'+ink+'" stroke-width="'+(1.7*k)+'" stroke-linejoin="round"/>';}
  }
 }else if(gIsShapeTool()){
  const ink='#1b6897',k=typeof gViewCssScale==='function'?1/gViewCssScale():1;
  if(gFirstPoint){o+=dot(gFirstPoint,ink,5*k);if(gHover){
   const points=gShapeOutline(gTool,gFirstPoint,gHover,gPointerModifiers.shift),vertices=points.map(project),a=project(gFirstPoint),b=project(gHover),label=gTool==='rect'?gFmt(Math.abs(points[1][0]-points[0][0]),2)+' × '+gFmt(Math.abs(points[2][1]-points[1][1]),2)+' mm':'R '+gFmt(gDistance(gFirstPoint,gHover),2)+' mm';
   o+='<polygon points="'+vertices.map(v=>v.join(',')).join(' ')+'" fill="#277a73" fill-opacity=".1" stroke="'+ink+'" stroke-width="'+1.2*k+'" stroke-dasharray="'+4*k+' '+3*k+'"/>'+gSvgText([b[0]+7*k,b[1]-9*k],label,ink,11*k);
   if(gTool==='circle')o+=gSvgLine(a,b,ink,k,'stroke-dasharray="4 3"');
  }}
  if(gHover)o+=dot(gHover,ink,4*k);
 }else if(gTool==='profile'){
  const pts=gProfilePoints.map(project),hover=gHover&&project(gHover),k=typeof gViewCssScale==='function'?1/gViewCssScale():1,ink='#1b6897',closing=gSnapHint?.kind==='Close profile';
  const path=a=>a.map(v=>v.join(',')).join(' ');
  if(pts.length>=3)o+='<polygon points="'+path(pts)+'" fill="#286b95" fill-opacity=".07" stroke="none"/>';
  if(pts.length>=2)o+='<polyline points="'+path(pts)+'" fill="none" stroke="'+ink+'" stroke-width="'+(1.65*k)+'" stroke-linejoin="round"/>';
  if(pts.length>=3)o+='<polyline points="'+path([pts.at(-1),pts[0]])+'" fill="none" stroke="'+ink+'" stroke-opacity=".6" stroke-width="'+k+'" stroke-dasharray="'+(4*k)+' '+(4*k)+'"/>';
  if(hover&&pts.length)o+='<polyline points="'+path([pts.at(-1),hover])+'" fill="none" stroke="'+ink+'" stroke-width="'+(1.4*k)+'" stroke-dasharray="'+(5*k)+' '+(3*k)+'"/>';
  for(let i=0;i<pts.length;i++){const p=pts[i],r=(i===0&&closing?7:i===0?5:3)*k;o+='<rect x="'+(p[0]-r)+'" y="'+(p[1]-r)+'" width="'+(2*r)+'" height="'+(2*r)+'" fill="'+(closing&&i===0?ink:'#fff')+'" stroke="'+ink+'" stroke-width="'+(1.4*k)+'"/>'}
  if(hover&&!closing)o+=dot(gHover,ink,4*k);
 }else if(!['select','move','pose'].includes(gTool)){
  for(const b of gm.bodies){if(!gActiveBody(b)||(gFilter!=='auto'&&b.id!==gFilter))continue;if(gAnchorA&&gStage===1&&b.id===gAnchorA.id)continue;for(const p of b.markers)o+=dot(gWorldAt(b,[p.x,p.y]),'#2f75a5',4)}
  if(gFirstPoint){o+=dot(gFirstPoint,'#1d659e',6);if(gHover){const a=project(gFirstPoint),b=project(gHover);o+='<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="#326c9c" stroke-width="2" stroke-dasharray="7 4"/>';o+='<text x="'+((a[0]+b[0])/2+7)+'" y="'+((a[1]+b[1])/2-9)+'" font-size="11" fill="#245f8c">'+gFmt(gDistance(gFirstPoint,gHover),2)+' mm</text>'}}
  if(gAnchorA){o+=dot(gAnchorA.world,'#b36a2b',7);const a=project(gAnchorA.world);o+='<text x="'+(a[0]+9)+'" y="'+(a[1]-9)+'" fill="#a26127" font-size="12">A</text>'}
  if(gAnchorB){o+=dot(gAnchorB.world,'#b36a2b',7);const b=project(gAnchorB.world);o+='<text x="'+(b[0]+9)+'" y="'+(b[1]+16)+'" fill="#a26127" font-size="12">B</text>';}
  if(gTool==='P'&&gStage===2&&gAnchorA&&gAnchorB)o+=gPrismaticOverlay(project,scale);
  if(gHover){if(gSnapHint?.kind==='Horizontal'||gSnapHint?.kind==='Vertical'){const b=project(gHover),a=gFirstPoint?project(gFirstPoint):b;o+='<line x1="'+(gSnapHint.kind==='Horizontal'?0:b[0])+'" y1="'+(gSnapHint.kind==='Vertical'?0:b[1])+'" x2="'+(gSnapHint.kind==='Horizontal'?gCanvasW:b[0])+'" y2="'+(gSnapHint.kind==='Vertical'?gCanvasH:b[1])+'" stroke="#7ca5b6" stroke-dasharray="4 4" pointer-events="none"/>'}o+=dot(gHover,'#226aa0',5)}
 }
 return svg+'<g pointer-events="none">'+o+'</g>';
}
function gBindEditor(){
 if(typeof gBindRailMate==='function')gBindRailMate();
 for(const b of document.querySelectorAll('[data-tool]'))b.onclick=()=>gEditorMode(b.dataset.tool);
 // Explicit bindings also make controls independent of dynamic querying.
 for(const [id,tool] of [['gSelectTool','select'],['gBody','link'],['gProfile','profile'],['gBlock','block'],['gRectBody','rect'],['gCircleBody','circle'],['gGround','ground'],['gMarker','marker'],['gMoveTool','move'],['gDragTool','pose'],['gRev','R'],['gPris','rail'],['gFixed','F'],['gPickProbe','probe'],['gAddForce','force'],['gAddTorque','torque'],['gAddJointLoad','jointload']]){const btn=ge(id);if(btn)btn.onclick=()=>gEditorMode(tool)};
 ge('gUndo').onclick=()=>gUndoRedo();ge('gRedo').onclick=()=>gUndoRedo(true);ge('gCancelTool').onclick=()=>gEditorMode('select',false);
 ge('gSmartDimension').onclick=()=>{if(gDimensionEligible(gSelected)){gDimensionOpen(gSelected);return}gEditorMode('dimension',false)};
 ge('gDimsToggle').onclick=()=>{gDimensionsShown=!gDimensionsShown;ge('gDimsToggle').setAttribute('aria-pressed',String(gDimensionsShown));gRefreshPreview()};
 for(const id of ['gLinkDirectionMode','gLinkLengthMode','gLinkReference','gLength','gLinkAngle','gLinkRelativeAngle','gLinkRatio'])ge(id)?.addEventListener('input',()=>{if(gTool==='link'&&gStage===1){gLinkConstraintUI();gHover=null;gSnapHint=null;gRefreshPreview()}});
 for(const id of ['gTravelDraftMin','gTravelDraftMax'])ge(id)?.addEventListener('input',()=>{gPrismaticLimitTouched=true;gPrismaticUI();gRefreshPreview()});
 ge('gSnap').onclick=()=>{gSnap=!gSnap;ge('gSnap').setAttribute('aria-pressed',String(gSnap));gTell('Ready',gSnap?'Snap enabled: endpoints, midpoints and '+gSnapStep+' mm grid.':'Snapping disabled.')};
 ge('gToolAnchors').onclick=e=>{const action=e.target.closest?.('[data-profile-action]')?.dataset.profileAction;if(action==='finish')gFinishProfile();if(action==='undo')gRemoveProfilePoint()};
 ge('gPickBody').onchange=e=>{gFilter=e.target.value;gToolRevision++;gPending=[];gPopupCallback=null;gClosePopup();gTaskUI();gDraw()};
 ge('gApplyPoint').onclick=()=>{const x=ge('gExactX'),y=ge('gExactY');if(!x.value||!y.value){gTell('Failed','Enter both coordinates.');return}gPlaceAt([Number(x.value),Number(y.value)],null,true)};
 ge('gCreateJoint').onclick=()=>{if(gTool!=='P'||gStage!==2||!gAnchorA||!gAnchorB)return;const a=gPrismaticAngle();if(a===null){gTell('Failed','Enter a finite guide angle.');return}try{gMakeJoint('P',gAnchorA,gAnchorB,a,gPrismaticDraftSpan())}catch(e){gTell('Failed',e.message)}};
 for(const [id,a] of [['gAxisX',0],['gAxisY',90],['gAxisNX',180],['gAxisNY',-90]])if(ge(id))ge(id).onclick=()=>gSetPrismaticAngle(a);
 if(ge('gAxisFromPoints'))ge('gAxisFromPoints').onclick=()=>{const a=gPrismaticPointAngle();if(a!==null)gSetPrismaticAngle(a)};
 if(ge('gAxisAngle'))ge('gAxisAngle').oninput=()=>{gPrismaticPick=false;gPrismaticUI();gRefreshPreview()};
 if(ge('gAxisPick'))ge('gAxisPick').onclick=()=>{if(gTool!=='P'||gStage!==2)return;gPrismaticPick=!gPrismaticPick;gHover=null;gTaskUI();gRefreshPreview()};
 if(ge('gAxisBack'))ge('gAxisBack').onclick=()=>{if(gTool!=='P'||gStage!==2)return;gStage=1;gAnchorB=null;gPrismaticPick=false;gFilter='auto';gHover=null;gToolRevision++;gTaskUI();gDraw()};
 ge('gChoices').onclick=e=>{const b=e.target.closest('[data-pick-index]');if(b&&gPending[Number(b.dataset.pickIndex)]){const a=gPending[Number(b.dataset.pickIndex)],cb=gPopupCallback||gAcceptAnchor;gPending=[];gClosePopup();cb(a)}};
 ge('gAddDrive').onclick=()=>{const id=ge('gExtraJoint').value;if(typeof gEngOpen==='function'&&id)gOpenJointMotion(id);else gAddAdditionalDrive()};ge('gToggleResults').onclick=()=>gSetResults(!gResultVisible);ge('gCloseResults').onclick=()=>gSetResults(false);
 gEditorReady=true;
}

function gMulti(){return gDriveList(gm).length>1}
function gInputUnit(){return (gr?.kind==='forward'||gr?.kind==='programmed')||typeof gProgrammedMotion==='function'&&gProgrammedMotion(gm)?'s':gMulti()?'%':gDrive()?.type==='R'?'deg':'mm'}
function gAddAdditionalDrive(){
 const id=ge('gExtraJoint').value,j=gm.joints.find(j=>j.id===id);if(!gActiveJoint(j)||gAllDrives(gm).some(d=>d.joint===id))return;
 if(!gm.drive.joint){gSetDriver(j);return}
 const l=gLayout(gm),start=gDriveAt(l.q0,l,j);gm.drives.push({joint:j.id,start,end:gTravelSuggestedEnd(gm,j,start,j.type==='R'?90:100)});gInvalidate('Added independent prescribed driver.');
}
function gExtraDriveUI(){
 const box=ge('gExtraDrives'),used=gDriveList(gm).map(d=>d.joint),configured=gAllDrives(gm).map(d=>d.joint),available=gm.joints.filter(j=>gActiveJoint(j)&&j.type!=='F'&&!configured.includes(j.id));
 ge('gExtraJoint').innerHTML='<option value="">Additional driver…</option>'+available.map(j=>'<option value="'+j.id+'">'+gEsc(j.name)+' ('+j.type+')</option>').join('');ge('gExtraJoint').disabled=!available.length;ge('gAddDrive').disabled=!available.length;
 box.innerHTML=(gm.drives||[]).map((d,i)=>{const j=gm.joints.find(j=>j.id===d.joint),unit=j?.type==='R'?'deg':'mm',program=gHasMotionProgram(d),ends=gMotionDisplayEndpoints(gm,d);return '<div class="g-secondary-drive"><div><b>'+gEsc(j?.name||d.joint)+(d.suppressed?' · Suppressed':gIsSuppressed(gm,'drive:'+d.joint)?' · Inactive (dependency)':'')+'</b><button data-suppress-drive="'+gEsc(d.joint)+'" title="'+(d.suppressed?'Restore driver':'Suppress driver')+'" aria-label="'+(d.suppressed?'Restore driver':'Suppress driver')+'">'+(d.suppressed?'Restore':'Suppress')+'</button><button data-remove-drive="'+i+'" aria-label="Remove driver">×</button></div><div class="g-fields"><div><label>Start ('+unit+')</label><input type="number" step="any" data-drive="'+i+'" data-param="start" value="'+ends[0]+'" '+(program?'disabled':'')+'></div><div><label>End ('+unit+')</label><input type="number" step="any" data-drive="'+i+'" data-param="end" value="'+ends[1]+'" '+(program?'disabled':'')+'></div></div><button type="button" class="g-action" data-edit-motion="'+gEsc(d.joint)+'">'+(program?'Edit '+gEsc(d.motion.type)+' program':'Edit motion settings')+'</button></div>'}).join('');
 box.querySelectorAll('[data-edit-motion]').forEach(e=>e.onclick=()=>gOpenJointMotion(e.dataset.editMotion));
 box.querySelectorAll('[data-suppress-drive]').forEach(e=>e.onclick=()=>gToggleSuppression('drive:'+e.dataset.suppressDrive));
 box.querySelectorAll('[data-remove-drive]').forEach(e=>e.onclick=()=>{const i=Number(e.dataset.removeDrive),d=gm.drives[i];if(!d)return;const conflict=gMotionReferenceError(gm,new Set([d.joint]));if(conflict){gTell('Failed',conflict);return}gm.drives.splice(i,1);gInvalidate('Removed motion driver.')});
 box.querySelectorAll('[data-drive]').forEach(e=>e.onchange=()=>{const d=gm.drives[Number(e.dataset.drive)],k=e.dataset.param,v=Number(e.value);if(gHasMotionProgram(d)||!e.value||!Number.isFinite(v)||Math.abs(v)>1e7){e.value=d[k];return}d[k]=v;gInvalidate('Updated driver range.')});
 const {l,q}=gContext(),dof=q.length-gRank(gConstraints(gm,l,q).J,q.length);ge('gDriverCount').textContent=used.length+' prescribed / '+dof+' free DOF'+(gMulti()?' · synchronized path':'')+'.';
}
/* Result probes use the original rigid-body transformation, including local markers. */
let gTrajectoryScreen=[];
function gProbePointUI(){
 const b=gm.bodies.find(b=>b.id===gm.probe),markers=b?.markers||[];
 const virtual=b&&Array.isArray(gm.probeLocal)&&gm.probeLocal.length===2&&gm.probeLocal.every(Number.isFinite);
 if(!markers.some(p=>p.id===gm.probeMarker)&&!(virtual&&gm.probeMarker==='__virtual'))gm.probeMarker='';
 ge('gProbePoint').innerHTML='<option value="">Body origin</option>'+markers.map(p=>'<option value="'+p.id+'">'+p.id+' ('+gFmt(p.x,1)+', '+gFmt(p.y,1)+')</option>').join('')+(virtual?'<option value="__virtual">Tracked point ('+gFmt(gm.probeLocal[0],2)+', '+gFmt(gm.probeLocal[1],2)+')</option>':'');
 ge('gProbePoint').value=virtual?'__virtual':markers.some(p=>p.id===gm.probeMarker)?gm.probeMarker:'';ge('gProbePoint').disabled=!gActiveBody(b);
}
function gProbePose(l,q,id){
 const b=gm.bodies.find(b=>b.id===id);if(!gActiveBody(b))return [NaN,NaN,NaN];const p=gPose(l,q,id),m=b.markers.find(m=>m.id===gm.probeMarker);
 const local=id===gm.probe&&Array.isArray(gm.probeLocal)&&gm.probeLocal.length===2&&gm.probeLocal.every(Number.isFinite)?gm.probeLocal:m?[m.x,m.y]:null;
 if(!local)return p;const xy=gWorld(p,...local);return [xy[0],xy[1],p[2]];
}
function gTrajectoryChart(sr){
 let x0=Math.min(...sr.map(s=>s.x)),x1=Math.max(...sr.map(s=>s.x)),y0=Math.min(...sr.map(s=>s.y)),y1=Math.max(...sr.map(s=>s.y));
 const L=67,R=17,T=12,B=30,W=840,H=200,scale=Math.min((W-L-R)/Math.max(x1-x0,1),(H-T-B)/Math.max(y1-y0,1))*.87,ox=(L+W-R)/2-(x0+x1)/2*scale,oy=(T+H-B)/2+(y0+y1)/2*scale;
 const P=s=>[ox+s.x*scale,oy-s.y*scale],txt=(x,y,t,anchor='start')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-family="Consolas,monospace" font-size="10" fill="#617380">'+gEsc(t)+'</text>';
 let svg='<rect width="840" height="200" fill="white"/>';
 for(let i=0;i<=4;i++){const y=T+(H-T-B)*i/4;svg+='<line x1="'+L+'" y1="'+y+'" x2="'+(W-R)+'" y2="'+y+'" stroke="#dce4eb"/>'+txt(L-5,y+3,gFmt((oy-y)/scale,1),'end')}
 for(let i=0;i<=6;i++){const x=L+(W-L-R)*i/6;svg+='<line x1="'+x+'" y1="'+T+'" x2="'+x+'" y2="'+(H-B)+'" stroke="#edf1f4"/>'+txt(x,H-B+13,gFmt((x-ox)/scale,1),'middle')}
 gTrajectoryScreen=sr.map(P);svg+='<path d="'+gTrajectoryScreen.map((p,i)=>(i?'L':'M')+p.join(' ')).join('')+'" fill="none" stroke="#286b96" stroke-width="1.8"/>';
 const a=gTrajectoryScreen[gi];if(a)svg+='<circle cx="'+a[0]+'" cy="'+a[1]+'" r="4" fill="#fff" stroke="#b27737" stroke-width="1.8"/>';
 svg+=txt((L+W-R)/2,H-3,'X (mm) · Y axis in mm · equal scale','middle');ge('gChart').innerHTML=svg;ge('gResultMeta').textContent=sr.length+' samples';
}
