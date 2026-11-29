"use strict";
/* Single-sidebar workspace and example gallery. The geometry canvas never
   changes width when the properties of a selected object are opened. */
let gSideMode='objects',gSideHidden=false,gPickFilter='all';
function gSetSidebar(mode='objects',hidden=false){
 gSideMode=mode;gSideHidden=hidden;
 if(hidden||mode!=='objects'){gSetTreeHover(null);if(gPopupTreeRef)gClosePopup()}
 ge('gObjectsDock').classList.toggle('hidden',hidden||mode!=='objects');
 ge('gPropertiesDock').classList.toggle('hidden',hidden||mode!=='properties');
 ge('gTasksDock')?.classList.toggle('hidden',hidden||mode!=='tasks');
 if(typeof gManagerSync==='function')gManagerSync();
 for(const [name,ids] of [['objects',['gObjectsTab','gObjectsTab2','gObjectsTab3']],['properties',['gPropertiesTab','gPropertiesTab2','gPropertiesTab3']],['tasks',['gTasksTab','gTasksTab2','gTasksTab3']]])for(const id of ids){const b=ge(id);if(b){b.classList.toggle('active',mode===name);b.setAttribute('aria-pressed',String(mode===name))}}
 ge('gShowSidebar').classList.toggle('hidden',!hidden);
 ge('gObjectsDock').parentElement.classList?.toggle('g-canvas-only',hidden);
 if(!hidden&&mode==='objects'&&typeof gRevealSelected==='function')gRevealSelected();
}
function gSelectionInfo(){
 if(typeof gSmartRefresh==='function')gSmartRefresh();
 if(gMultiSelectionInfo())return;
 const el=ge('gSelectionInfo'),[kind,id]=gSelected.split(':');
 if(kind==='measure'){const t=gMeasureByRef(gm,gSelected);if(t){const ref=gSelected;el.innerHTML='<strong>'+gEsc(gMeasureName(t))+' <small>'+t.id+'</small></strong><p id="gMeasureQuickValue">'+gMeasureLabel(t,gMeasureCurrent(t))+'</p><div class="g-quick-actions"><button id="gQuickProp">Properties</button><button id="gMeasureQuickPlot">New plot</button><button id="gMeasureQuickHide">'+(t.visible?'Hide':'Show')+'</button><button id="gQuickDelete" class="g-delete-action">Delete</button></div>';const bind=(id,fn)=>{const e=ge(id);if(e)e.onclick=fn};bind('gQuickProp',()=>gSetSidebar('properties'));bind('gMeasureQuickPlot',()=>gMeasureEdit(ref,'plot'));bind('gMeasureQuickHide',()=>gMeasureEdit(ref,'visible',!t.visible));bind('gQuickDelete',()=>gDeleteObject(ref));return}}
 if(kind==='trace'){const t=gTraceByRef(gm,gSelected);if(t){
  const ref=gSelected,body=gm.bodies.find(b=>b.id===t.body);
  el.innerHTML='<strong>'+gEsc(gTraceName(t))+' <small class="g-id-label">'+gEsc(t.id)+'</small></strong><p>'+gEsc(body?.name||t.body)+' · local '+gFmt(t.local[0],2)+', '+gFmt(t.local[1],2)+' mm</p><div class="g-quick-actions"><button id="gQuickProp">Properties</button><button id="gTraceQuickPlot" '+(!gTraceBodyActive(gm,t)?'disabled':'')+'>Plot</button><button id="gTraceQuickHide">'+(t.visible?'Hide':'Show')+'</button><button id="gQuickDelete" class="g-delete-action">Delete</button></div>';
  const bind=(id,fn)=>{const e=ge(id);if(e)e.onclick=fn};bind('gQuickProp',()=>gSetSidebar('properties'));bind('gTraceQuickPlot',()=>gTraceEdit(ref,'plot'));bind('gTraceQuickHide',()=>gTraceEdit(ref,'visible',!t.visible));bind('gQuickDelete',()=>gDeleteObject(ref));return;
 }}
 const b=kind==='body'?gm.bodies.find(b=>b.id===id):null,j=kind==='joint'?gm.joints.find(j=>j.id===id):null,load=gIsLoadRef(gSelected)?gSuppressionObject(gSelected):null;
 if(load){
  const ref=gSelected,off=gIsSuppressed(gm,ref),contact=ref.startsWith('contact:'),transmission=ref.startsWith('gear:'),connector=ref.startsWith('connector:'),servo=ref.startsWith('effort:')&&!!load.controller;
  el.innerHTML='<strong>'+gEsc(gPickObjectName(ref))+'</strong><p>'+ (off?'Inactive':contact?(load.type==='circle-circle'?'Circle-circle compliant contact':'Circle-plane compliant contact'):connector?(load.type==='cable'?'Elastic cable · tension only':'Axial spring-damper'):servo?'Closed-loop PD actuator':transmission?(load.kind==='cam'?'Ideal cam follower':load.kind==='belt'?'Ideal belt drive':'Ideal gear pair'):'Attached load')+'</p><div class="g-quick-actions"><button id="gQuickProp">'+(contact?'Edit contact':connector?'Edit connector':servo?'Edit servo':transmission?'Edit '+(load.kind==='cam'?'cam':load.kind==='belt'?'belt':'gear'):'Edit load')+'</button>'+((contact||connector||servo||transmission)?'<button id="gQuickContactMeasure" '+(off?'disabled':'')+'>Measure</button>':'')+'<button id="gQuickSuppress">'+(load.suppressed?'Restore':'Suppress')+'</button><button id="gQuickDelete" class="g-delete-action">Delete</button></div>';
  const pr=ge('gQuickProp'),su=ge('gQuickSuppress');if(pr)pr.onclick=()=>gOpenSettings(ref);const cm=ge('gQuickContactMeasure');if(cm)cm.onclick=e=>typeof gOpenDirectMeasure==='function'&&gOpenDirectMeasure(ref,e?.currentTarget||null);if(su)su.onclick=()=>gToggleSuppression(ref);const de=ge('gQuickDelete');if(de)de.onclick=()=>gDeleteObject(ref);return;
 }
 if(gIsMotionRef(gSelected)||gSelected==='physics'){
  const ref=gSelected,o=gSuppressionObject(ref);
  el.innerHTML='<strong>'+gEsc(gTreeName(ref))+'</strong><p>'+gEsc(gIsMotionRef(ref)?(o?(gIsSuppressed(gm,ref)?'Inactive prescribed motion':'Prescribed joint motion'):'Configure drivers and sample range'):'Analysis mode, gravity and external loads')+'</p><div class="g-quick-actions"><button id="gQuickProp">'+(gIsMotionRef(ref)?'Edit motion':'Edit analysis')+'</button>'+(o?'<button id="gQuickSuppress">'+(o.suppressed?'Restore':'Suppress')+'</button><button id="gQuickDelete" class="g-delete-action">Delete</button>':'')+'</div>';
  const q=ge('gQuickProp'),su=ge('gQuickSuppress');if(q)q.onclick=()=>gOpenSettings(ref);if(su)su.onclick=()=>gToggleSuppression(ref);const de=ge('gQuickDelete');if(de)de.onclick=()=>gDeleteObject(ref);return;
 }
 if(!b&&!j){el.innerHTML='<strong>'+gEsc(gm.name)+'</strong><p>Select an object · click its actions button for commands.</p><button id="gQuickProp">Model properties</button>';const q=ge('gQuickProp');if(q)q.onclick=()=>gSetSidebar('properties');return}
 const {l,q}=gContext(),pose=b?gPose(l,q,b.id):null,active=!gIsSuppressed(gm,gSelected);
 let details=!active?'Inactive · excluded from solver':b?(b.id==='G'?'Ground body · fixed':gFmt(pose[0]*GL,1)+', '+gFmt(pose[1]*GL,1)+' mm · '+gFmt(pose[2]/GDEG,1)+'°'):(j.type==='R'?'Revolute':j.type==='P'?'Prismatic':'Fixed')+' · '+j.A+' ↔ '+j.B;
 const o=gSuppressionObject(gSelected);
 el.innerHTML='<strong>'+gEsc((b||j).name)+'</strong><p>'+gEsc(details)+'</p>'+(j?'<p id="gJointQuickValue">'+gEsc(gJointLoadLine(j))+'</p>':'')+'<div class="g-quick-actions"><button id="gQuickProp">Properties</button>'+
 (b&&b.id!=='G'&&typeof gBodyAssetOpen==='function'?'<button id="gQuickAsset" title="Change body color or draw a visual outline">Appearance</button>':'')+
 (b&&b.id!=='G'&&active?'<button id="gQuickForce" class="g-quick-primary" title="Click a point on a link to attach a force">+ Force</button><button id="gQuickTorque">+ Torque</button><button id="gQuickProbe">Probe</button><button id="gQuickMeasure">Measure</button>':'')+
 (j&&j.type!=='F'&&active?'<button id="gQuickDrive" class="g-quick-primary">'+gJointMotionLabel(j.id)+'</button><button id="gQuickLoad">+ Joint effort</button><button id="gQuickResistance">+ Resistance</button><button id="gQuickServo">PD servo</button>':'')+
 (j&&active?'<button id="gQuickJointWrench">Joint loads</button><button id="gQuickMeasure">Measure</button>':'')+
 (o?'<button id="gQuickSuppress">'+(o.suppressed?'Restore':'Suppress')+'</button>':'')+(gCanDelete(gSelected)?'<button id="gQuickDelete" class="g-delete-action">Delete</button>':'')+'</div>';
 const bind=(id,fn)=>{const e=ge(id);if(e)e.onclick=fn};
 bind('gQuickProp',()=>gSetSidebar('properties'));bind('gQuickAsset',()=>gBodyAssetOpen('body:'+b.id));
 bind('gQuickSuppress',()=>gToggleSuppression(gSelected));bind('gQuickDelete',()=>gDeleteObject(gSelected));
 bind('gQuickForce',()=>gTargetBodyTool('force','body:'+b.id));
 bind('gQuickTorque',()=>typeof gBeginBodyLoad==='function'?gBeginBodyLoad(b.id,[0,0],'torque'):gCreateBodyLoad(b.id,[0,0],'torque'));
 bind('gQuickProbe',()=>gTargetBodyTool('probe','body:'+b.id));bind('gQuickMeasure',e=>typeof gOpenDirectMeasure==='function'&&gOpenDirectMeasure(gSelected,e?.currentTarget||null));
 bind('gQuickLoad',()=>typeof gBeginJointLoad==='function'?gBeginJointLoad(j.id,'effort'):gCreateJointLoad(j.id));bind('gQuickServo',()=>gEngOpen('servo',j.id));
 bind('gQuickResistance',()=>typeof gBeginJointLoad==='function'?gBeginJointLoad(j.id,'resistance'):gCreateResistance(j.id));
 bind('gQuickDrive',()=>gOpenJointMotion(j.id));bind('gQuickJointWrench',e=>gOpenJointWrench(j.id,e?.currentTarget||null));
}
function gTemplatePreview(name){
 const m=gNormalize(gPreset(name)),l=gLayout(m),q=l.q0,W=310,H=168,pts=[];
 for(const b of m.bodies){const a=gPose(l,q,b.id);pts.push([a[0]*GL,a[1]*GL]);for(const p of b.markers)pts.push(gWorld(a,p.x,p.y).map(x=>x*GL));if(b.kind==='profile')for(const v of b.outline||[])pts.push(gWorld(a,...v).map(x=>x*GL));for(const v of gAssetOutline(b)||[])pts.push(gWorld(a,...v).map(x=>x*GL))}
 // Include every modeled joint anchor even when its body provides no marker
 // record, so the preview fits the identical geometry used in the workspace.
 for(const j of m.joints)for(const [id,x,y] of [[j.A,j.ax,j.ay],[j.B,j.bx,j.by]])pts.push(gWorld(gPose(l,q,id),x,y).map(v=>v*GL));
 for(const j of m.joints.filter(j=>j.type==='P'&&Array.isArray(j.visualGuide))){const a=gPose(l,q,j.A),p=gWorld(a,j.ax,j.ay),t=a[2]+j.axis*GDEG;for(const d of j.visualGuide)pts.push([p[0]*GL+d*Math.cos(t),p[1]*GL+d*Math.sin(t)])}
 if(typeof gContactBounds==='function')pts.push(...gContactBounds(m,l,q));
 if(typeof gConnectorBounds==='function')pts.push(...gConnectorBounds(m,l,q));
 if(typeof gTransmissionBounds==='function')pts.push(...gTransmissionBounds(m,l,q));
 if(name==='blank')return '<svg viewBox="0 0 310 168" aria-hidden="true"><rect width="310" height="168" fill="#fafbfc"/>'+gSvgLine([20,84],[290,84],'#c6cdd3',1)+gSvgLine([155,15],[155,153],'#c6cdd3',1)+gSvgCircle([155,84],3,'white','#64727d',1.3)+gSvgText([295,81],'X','#64727d',9,'text-anchor="end"')+gSvgText([160,20],'Y','#64727d',9)+'</svg>';
 const minX=Math.min(...pts.map(p=>p[0])),maxX=Math.max(...pts.map(p=>p[0])),minY=Math.min(...pts.map(p=>p[1])),maxY=Math.max(...pts.map(p=>p[1]));
 const scale=Math.min((W-60)/Math.max(35,maxX-minX),(H-58)/Math.max(35,maxY-minY)),ox=W/2-(minX+maxX)/2*scale,oy=H/2+(minY+maxY)/2*scale,project=a=>[ox+a[0]*GL*scale,oy-a[1]*GL*scale];
 const svg=gSceneGeometry(m,l,q,project,{preview:true,labels:false,W,H,scale}).html+(typeof gContactOverlay==='function'?gContactOverlay(l,q,project,1,m):'')+(typeof gConnectorOverlay==='function'?gConnectorOverlay(m,l,q,project,1,false,null,true):'')+(typeof gTransmissionOverlay==='function'?gTransmissionOverlay(m,l,q,project,1,false,false):'');
 // Sparse, neutral drafting grid; no unrelated colors or decorative geometry.
 let grid='';for(let x=11;x<W;x+=32)grid+=gSvgLine([x,0],[x,H],'#eceff1',.65);for(let y=4;y<H;y+=32)grid+=gSvgLine([0,y],[W,y],'#eceff1',.65);
 return '<svg viewBox="0 0 '+W+' '+H+'" aria-hidden="true"><rect width="'+W+'" height="'+H+'" fill="#fafbfc"/>'+grid+svg+'</svg>';
}
const gArchivedClassicIds=['asset-demo','double-pendulum'];
const gExampleCatalog=[
 ...(typeof gMachineCatalog==='undefined'?[]:gMachineCatalog),
 ...(typeof gDynamicsCatalog==='undefined'?[]:gDynamicsCatalog),
 ['Closed-loop linkages','Pin-connected rigid bodies and platform motion',[
  ['fourbar','Four-bar rocker','1 DOF · non-Grashof, limited-angle motion'],
  ['crank-rocker','Grashof crank-rocker','1 DOF · full crank revolution'],
  ['parallelogram','Parallelogram linkage','1 DOF · constant platform orientation'],
  ['toggle','Toggle mechanism','1 DOF · singularity and travel limit']
 ]],
 ['Motion conversion','Rotary input, linear guides and tracing points',[
  ['slider','Offset slider-crank','1 DOF · rotary to linear motion'],
  ['bearing-reciprocating','Reciprocating linkage · pin loads','1 DOF · periodic motion and nominal pin load pressure'],
  ['yoke','Scotch yoke','1 DOF · sinusoidal displacement'],
  ['quick-return','Crank and slotted lever','1 DOF · quick-return ram'],
  ['trammel','Elliptic trammel','1 DOF · elliptical point trajectory'],
  ['gear-pair','Ideal rotary gear pair','1 DOF · signed gear ratio, no tooth contact']
 ]],
 ['Open-chain systems','Prescribed joint motion; ready for load analysis',[
  ['pendulum','Simple pendulum','1 DOF · single revolute joint'],
  ['arm','RR robot arm','2 DOF · serial manipulator'],
  ['blank','Blank assembly','Create your own mechanism']
 ]],
 ['Force-driven dynamics','Free and partially prescribed time integration',[
  ['free-pendulum','Gravity-driven pendulum','1 DOF · gravity and viscous hinge damping'],
  ['damped-slider','Force-driven slider','1 DOF · constant force and viscous resistance'],
  ['circle-plane','Compliant disk-plane rebound','3 DOF · gravity, normal contact and sliding friction'],
  ['disk-pair','Disk pair · compliant collision','6 DOF · two-body action and reaction'],
  ['servo-slider','Position servo · limited actuator','1 DOF · closed-loop PD position tracking'],
  ['cable-slider','Cable-limited slider','1 DOF · slack and tension-only restraint'],
  ['spring-slider','Spring-damper oscillator','1 DOF · spring stiffness and viscous damping'],
  ['compliant-stop','Compliant travel stops','1 DOF · free slider with compliant end stops'],
  ['driven-pendulum','Moving-support pendulum','2 DOF · prescribed cart and passive hinge']
 ]]
];
function gOpenGallery(){
 const grid=ge('gTemplateGrid');
 grid.innerHTML='<div class="g-template-search"><label for="gTemplateQuery">Find a mechanism</label><input id="gTemplateQuery" type="search" autocomplete="off" placeholder="Search examples…"><select id="gTemplateCategory" aria-label="Example category"><option value="all">All categories</option><option value="dynamics">Dynamics &amp; control</option><option value="advanced">New mechanisms</option><option value="machine">Machine demos</option><option value="brown">507 Movements</option><option value="classic">Fundamentals</option></select><span id="gTemplateCount" aria-live="polite"></span></div>'+
 gExampleCatalog.map(([group,desc,examples],i)=>'<div class="g-template-group" data-example-heading="'+i+'"><strong>'+gEsc(group)+'</strong><span>'+gEsc(desc)+'</span></div>'+
  examples.map(([id,name,sub])=>'<button type="button" class="g-template" data-template="'+id+'" data-example-category="'+((id.startsWith('machine-507-')||['machine-bell-crank','machine-offset-coupling','machine-parallel-motion','machine-elbow-slot','machine-mech-slotted-bar','machine-mech-compound-crank'].includes(id))?'brown':id.startsWith('machine-')?'machine':id.startsWith('dyn-')?'dynamics':'classic')+(id.startsWith('machine-mech-')?' advanced':'')+'" data-example-group="'+i+'" data-example-search="'+gEsc([id,name,sub,group,desc,...(typeof gMachineDemoInfo==='undefined'?[]:gMachineDemoInfo[id]?.features||[]),...(typeof gDynamicsDemoInfo==='undefined'?[]:gDynamicsDemoInfo[id]?.features||[])].join(' ').toLowerCase())+'">'+gTemplatePreview(id)+'<div class="g-tpl-text"><strong>'+gEsc(name)+'</strong><span>'+gEsc(sub)+'</span></div></button>').join('')
 ).join('')+'<p class="g-template-empty hidden" id="gTemplateEmpty">No matching mechanism. Try a different name, joint type or motion.</p>';
 const query=ge('gTemplateQuery'),category=ge('gTemplateCategory'),cards=[...grid.querySelectorAll('[data-template]')],headings=[...grid.querySelectorAll('[data-example-heading]')];
 const filter=()=>{
  const terms=query.value.toLowerCase().trim().split(/\s+/).filter(Boolean),groups=new Set();let n=0;
  for(const card of cards){
   const show=terms.every(term=>card.dataset.exampleSearch.includes(term))&&(!category||category.value==='all'||card.dataset.exampleCategory.split(' ').includes(category.value));card.classList.toggle('hidden',!show);
   if(show){n++;groups.add(card.dataset.exampleGroup)}
  }
  headings.forEach(h=>h.classList.toggle('hidden',!groups.has(h.dataset.exampleHeading)));
  ge('gTemplateCount').textContent=n+' of '+cards.length+' templates';ge('gTemplateEmpty').classList.toggle('hidden',n>0);
 };
 query.oninput=filter;if(category)category.onchange=filter;filter();ge('gGallery').classList.remove('hidden');query.focus?.();
}
function gCloseGallery(){ge('gGallery').classList.add('hidden');ge('gExamples').focus?.()}
// Model browser interaction: row selection is independent of editing; only
// explicit commands or suppression buttons change the assembly.
function gSetTreeHover(key){
 if(gTreeHovered===key)return;
 gTreeHovered=key;gRefreshViewSelection();
}
function gTreeChoose(k,add=false){
 const normal=['select','move','pose'].includes(gTool);
 if(normal){gLastPickClick=null;if(add&&gTool==='select')gToggleSelected(k);else gSelect(k);return}
 if(gIsSuppressed(gm,k)){gTell('Ready','This item is inactive. Restore it before using it in a command.');return}
 if(k.startsWith('body:')&&['R','P','F','marker','probe','force','torque','distance','angle'].includes(gTool)&&gStage<2){
  const id=k.slice(5);
  if(['force','torque'].includes(gTool)&&id==='G'){gTell('Ready','Choose a moving body.');return}
  if(['R','P','F'].includes(gTool)&&gStage===1&&gAnchorA?.id===id){gTell('Ready','Choose a different body for anchor B.');return}
  gSelect(k);gFilter=id;gToolRevision++;gPending=[];gPopupCallback=null;gClosePopup();gSetSidebar('properties');gTaskUI();gRefreshPreview();return;
 }
 if(k.startsWith('joint:')&&gTool==='jointload'){
  if(gm.joints.find(j=>j.id===k.slice(6))?.type==='F'){gTell('Ready','Choose a revolute or prismatic joint.');return}
  gEditorMode('select',false);if(typeof gBeginJointLoad==='function')gBeginJointLoad(k.slice(6),'effort');else gCreateJointLoad(k.slice(6));return;
 }
 gTell('Ready','Complete or cancel the current command before inspecting this item.');
}
function gTreeMenu(k,e,toggle=false){
 if(gDrag)return;
 if(toggle&&gPopupTreeRef===k){gClosePopup();return}
 gClosePopup();gSetTreeHover(null);
 let items;
 if(['select','move','pose'].includes(gTool)){
  gLastPickClick=null;if(gTool==='select'&&gSelectionRefs().length>1&&gSelectionContains(k)){items=gGroupMenuItems()}else{gSelect(k);items=gObjectMenuItems(k);}
 }else{
  items=[{label:'Use as command target',disabled:gIsSuppressed(gm,k)||!(k.startsWith('body:')&&['R','P','F','marker','probe','force','torque','distance','angle'].includes(gTool)&&gStage<2||k.startsWith('joint:')&&gTool==='jointload'),action:()=>gTreeChoose(k)},{label:'Cancel current command',key:'Esc',action:()=>gEditorMode('select',false)}];
 }
 const trigger=gTreeControl('tree-menu',k),r=trigger?.getBoundingClientRect?.();
 // Anchor to the browser row, not an arbitrary world coordinate. Shared
 // viewport popup bounds guarantee that it stays visible when the row is low.
 gShowPopup(gTreeName(k),items,r?{clientX:r.right,clientY:r.top}:e,k);
}
function gBindTree(){
 const tree=ge('gTree'),rowOf=target=>target?.closest?.('[data-gsel]'),menuOf=target=>target?.closest?.('[data-tree-menu]'),keyOf=target=>rowOf(target)?.dataset.gsel||menuOf(target)?.dataset.treeMenu||target?.closest?.('[data-suppress]')?.dataset.suppress||null;
 ge('gTreeSearch')?.addEventListener('input',()=>{gClosePopup();gSetTreeHover(null);gTree()});
 tree.addEventListener('click',e=>{
  const group=e.target.closest('[data-tree-group]');if(group){const key=group.dataset.treeGroup;if(gTreeCollapsed.has(key))gTreeCollapsed.delete(key);else gTreeCollapsed.add(key);gSetTreeHover(null);gTree();return}
  const vis=e.target.closest('[data-trace-visible]');if(vis){const ref=vis.dataset.traceVisible,t=gIsMeasureRef(ref)?gMeasureByRef(gm,ref):gTraceByRef(gm,ref);if(t)(gIsMeasureRef(ref)?gMeasureEdit:gTraceEdit)(ref,'visible',!t.visible);return}
  const del=e.target.closest('[data-delete-object]');if(del){gDeleteObject(del.dataset.deleteObject);return}
  const sup=e.target.closest('[data-suppress]');if(sup){gToggleSuppression(sup.dataset.suppress);return}
  const menu=menuOf(e.target);if(menu){gTreeMenu(menu.dataset.treeMenu,e,true);return}
  const row=rowOf(e.target);if(row)gTreeChoose(row.dataset.gsel,e.shiftKey||e.ctrlKey||e.metaKey);
 });
 tree.addEventListener('contextmenu',e=>{const k=keyOf(e.target);if(k){e.preventDefault();gTreeMenu(k,e)}});
 tree.addEventListener('dblclick',e=>{
  const row=rowOf(e.target);if(!row||!['select','move','pose'].includes(gTool))return;
  e.preventDefault();const k=row.dataset.gsel;gSelect(k);
  if(typeof gSmartConfigure==='function')gSmartConfigure(k);else if(gIsLoadRef(k)||gIsMotionRef(k)||k==='physics')gOpenSettings(k);else gSetSidebar('properties')
 });
 // Tree rows are commands, never document text. The search and property
 // fields retain native selection because they are outside this surface.
 for(const name of ['selectstart','dragstart'])tree.addEventListener(name,gSuppressNative,{capture:true,passive:false});
 tree.addEventListener('pointerover',e=>{if(['select','move','pose'].includes(gTool)&&!gPopupTreeRef)gSetTreeHover(keyOf(e.target))});
 tree.addEventListener('pointerout',e=>{if(!tree.contains(e.relatedTarget))gSetTreeHover(null);else if(['select','move','pose'].includes(gTool)&&!gPopupTreeRef)gSetTreeHover(keyOf(e.relatedTarget))});
 tree.addEventListener('pointerleave',()=>gSetTreeHover(null));
 tree.addEventListener('keydown',e=>{
  const row=rowOf(e.target),k=keyOf(e.target);
  if(k&&(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10'||row&&e.key==='ArrowRight')){e.preventDefault();e.stopPropagation();gTreeMenu(k,e);return}
  if(!row||!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  const rows=[...tree.querySelectorAll('[data-gsel]')],i=rows.indexOf(row),next=e.key==='Home'?0:e.key==='End'?rows.length-1:Math.max(0,Math.min(rows.length-1,i+(e.key==='ArrowUp'?-1:1)));
  rows[next]?.focus?.();if(['select','move','pose'].includes(gTool)&&rows[next])gTreeChoose(rows[next].dataset.gsel,e.shiftKey);
 });
}
function gBindWorkspace(){
 const preset=ge('gPreset');if(preset){preset.innerHTML=gExampleCatalog.map(([group,,rows])=>'<optgroup label="'+gEsc(group)+'">'+rows.map(([id,name])=>'<option value="'+id+'">'+gEsc(name)+'</option>').join('')+'</optgroup>').join('');preset.value='slider'}
 const rename=ge('gRenameObject'),del=ge('gDeleteObject');if(rename)rename.onclick=()=>gRenameSelected();if(del)del.onclick=()=>gDeleteGroup();
 const palette=ge('gPalette');if(palette){let saved='mineral';try{saved=localStorage.getItem('mw-palette')||saved}catch{};const apply=v=>{v=['mineral','blueprint','graphite'].includes(v)?v:'mineral';palette.value=v;document.body?.setAttribute('data-palette',v);try{localStorage.setItem('mw-palette',v)}catch{}};apply(saved);palette.onchange=()=>apply(palette.value)}

 const filter=ge('gPickFilter');
 if(filter){filter.value=gPickFilter;filter.onchange=()=>{gPickFilter=['all','body','joint','motion','load','transmission','trace','measure'].includes(filter.value)?filter.value:'all';gLastPickClick=null;gHoveredPick=null;gRefreshViewSelection();if(typeof gSmartRefresh==='function')gSmartRefresh();gTell('Ready','Selection filter: '+({all:'All objects',body:'Bodies',joint:'Joints',motion:'Motion inputs',load:'Loads',transmission:'Transmissions',trace:'Traces',measure:'Measurements'}[gPickFilter])+'.');};}

 for(const id of ['gObjectsTab','gObjectsTab2'])ge(id).onclick=()=>gSetSidebar('objects');
 for(const id of ['gPropertiesTab','gPropertiesTab2'])ge(id).onclick=()=>gSetSidebar('properties');
 for(const id of ['gCollapseSide','gCollapseSide2'])ge(id).onclick=()=>{gSetSidebar(gSideMode,true);gDraw()};
 ge('gShowSidebar').onclick=()=>{gSetSidebar(gSideMode,false);gDraw()};
 ge('gExamples').onclick=gOpenGallery;ge('gGalleryClose').onclick=gCloseGallery;ge('gGalleryCancel').onclick=gCloseGallery;
 ge('gGallery').onclick=e=>{if(e.target===ge('gGallery'))gCloseGallery()};
 ge('gTemplateGrid').onclick=e=>{const b=e.target.closest('[data-template]');if(b){gCloseGallery();gChangeModel(b.dataset.template)}};
 gBindTree();
 const treeType=ge('gTreeTypeFilter');if(treeType)treeType.onchange=()=>{gClosePopup();gSetTreeHover(null);gTree()};
 for(const [id,expand] of [['gTreeExpandAll',true],['gTreeCollapseAll',false]]){const b=ge(id);if(b)b.onclick=()=>typeof gTreeExpandGroups==='function'&&gTreeExpandGroups(expand)}
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!ge('gGallery').classList.contains('hidden')){e.stopImmediatePropagation?.();gCloseGallery()}},true);
 // Resize only the projection; changes in properties never replace the pick target.
 if(typeof ResizeObserver!=='undefined'){let last='',raf=0;const ro=new ResizeObserver(entries=>{const r=entries[0].contentRect,key=Math.round(r.width)+':'+Math.round(r.height);if(key===last)return;last=key;if(raf)cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{raf=0;if(!ge('generalWorkspace').classList.contains('hidden')&&gBounds)gDraw()})});ro.observe(ge('gDrawing'))}
}
