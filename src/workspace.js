"use strict";
/* Single-sidebar workspace and example gallery. The geometry canvas never
   changes width when the properties of a selected object are opened. */
let gSideMode='objects',gSideHidden=false,gPickFilter='all';
function gSetSidebar(mode='objects',hidden=false){
 gSideMode=mode;gSideHidden=hidden;
 ge('gObjectsDock').classList.toggle('hidden',hidden||mode!=='objects');
 ge('gPropertiesDock').classList.toggle('hidden',hidden||mode!=='properties');
 ge('gShowSidebar').classList.toggle('hidden',!hidden);
 ge('gObjectsDock').parentElement.classList?.toggle('g-canvas-only',hidden);
 if(!hidden&&mode==='objects'&&typeof gRevealSelected==='function')gRevealSelected();
}
function gSelectionInfo(){
 const el=ge('gSelectionInfo'),[kind,id]=gSelected.split(':');
 const b=kind==='body'?gm.bodies.find(b=>b.id===id):null,j=kind==='joint'?gm.joints.find(j=>j.id===id):null,load=gIsLoadRef(gSelected)?gSuppressionObject(gSelected):null;
 if(load){
  const ref=gSelected,off=gIsSuppressed(gm,ref);
  el.innerHTML='<strong>'+gEsc(gPickObjectName(ref))+'</strong><p>'+ (off?'Inactive':'Attached load')+'</p><div class="g-quick-actions"><button id="gQuickProp">Edit load</button><button id="gQuickSuppress">'+(load.suppressed?'Restore':'Suppress')+'</button></div>';
  const pr=ge('gQuickProp'),su=ge('gQuickSuppress');if(pr)pr.onclick=()=>gOpenSettings(ref);if(su)su.onclick=()=>gToggleSuppression(ref);return;
 }
 if(!b&&!j){el.innerHTML='<strong>'+gEsc(gm.name)+'</strong><p>Click a body or joint to select it, then choose an action.</p><button id="gQuickProp">Model properties</button>';const q=ge('gQuickProp');if(q)q.onclick=()=>gSetSidebar('properties');return}
 const {l,q}=gContext(),pose=b?gPose(l,q,b.id):null,active=!gIsSuppressed(gm,gSelected);
 let details=!active?'Inactive · excluded from solver':b?(b.id==='G'?'Ground body · fixed':gFmt(pose[0]*GL,1)+', '+gFmt(pose[1]*GL,1)+' mm · '+gFmt(pose[2]/GDEG,1)+'°'):(j.type==='R'?'Revolute':j.type==='P'?'Prismatic':'Fixed')+' · '+j.A+' ↔ '+j.B;
 const o=gSuppressionObject(gSelected);
 el.innerHTML='<strong>'+gEsc((b||j).name)+'</strong><p>'+gEsc(details)+'</p><div class="g-quick-actions"><button id="gQuickProp">Properties</button>'+
 (b&&b.id!=='G'&&active?'<button id="gQuickForce" class="g-quick-primary" title="Click a point on a link to attach a force">+ Force</button><button id="gQuickTorque">+ Torque</button><button id="gQuickProbe">Probe</button>':'')+
 (j&&j.type!=='F'&&active?'<button id="gQuickLoad" class="g-quick-primary">+ Joint load</button><button id="gQuickResistance">+ Resistance</button><button id="gQuickDrive">Set driver</button>':'')+
 (o?'<button id="gQuickSuppress">'+(o.suppressed?'Restore':'Suppress')+'</button>':'')+'</div>';
 const bind=(id,fn)=>{const e=ge(id);if(e)e.onclick=fn};
 bind('gQuickProp',()=>gSetSidebar('properties'));
 bind('gQuickSuppress',()=>gToggleSuppression(gSelected));
 bind('gQuickForce',()=>gEditorMode('force',false));
 bind('gQuickTorque',()=>gCreateBodyLoad(b.id,[0,0],'torque'));
 bind('gQuickProbe',()=>gEditorMode('probe',false));
 bind('gQuickLoad',()=>gCreateJointLoad(j.id));
 bind('gQuickResistance',()=>gCreateResistance(j.id));
 bind('gQuickDrive',()=>gSetDriver(j));
}
function gTemplatePreview(name){
 const m=gNormalize(gPreset(name)),l=gLayout(m),q=l.q0,W=310,H=168,pts=[];
 for(const b of m.bodies){const a=gPose(l,q,b.id);pts.push([a[0]*GL,a[1]*GL]);for(const p of b.markers)pts.push(gWorld(a,p.x,p.y).map(x=>x*GL))}
 // Include every modeled joint anchor even when its body provides no marker
 // record, so the preview fits the identical geometry used in the workspace.
 for(const j of m.joints)for(const [id,x,y] of [[j.A,j.ax,j.ay],[j.B,j.bx,j.by]])pts.push(gWorld(gPose(l,q,id),x,y).map(v=>v*GL));
 for(const j of m.joints.filter(j=>j.type==='P'&&Array.isArray(j.visualGuide))){const a=gPose(l,q,j.A),p=gWorld(a,j.ax,j.ay),t=a[2]+j.axis*GDEG;for(const d of j.visualGuide)pts.push([p[0]*GL+d*Math.cos(t),p[1]*GL+d*Math.sin(t)])}
 if(name==='blank')return '<svg viewBox="0 0 310 168" aria-hidden="true"><rect width="310" height="168" fill="#fafbfc"/>'+gSvgLine([20,84],[290,84],'#c6cdd3',1)+gSvgLine([155,15],[155,153],'#c6cdd3',1)+gSvgCircle([155,84],3,'white','#64727d',1.3)+gSvgText([295,81],'X','#64727d',9,'text-anchor="end"')+gSvgText([160,20],'Y','#64727d',9)+'</svg>';
 const minX=Math.min(...pts.map(p=>p[0])),maxX=Math.max(...pts.map(p=>p[0])),minY=Math.min(...pts.map(p=>p[1])),maxY=Math.max(...pts.map(p=>p[1]));
 const scale=Math.min((W-60)/Math.max(35,maxX-minX),(H-58)/Math.max(35,maxY-minY)),ox=W/2-(minX+maxX)/2*scale,oy=H/2+(minY+maxY)/2*scale,project=a=>[ox+a[0]*GL*scale,oy-a[1]*GL*scale];
 const svg=gSceneGeometry(m,l,q,project,{preview:true,labels:false,W,H,scale}).html;
 // Sparse, neutral drafting grid; no unrelated colors or decorative geometry.
 let grid='';for(let x=11;x<W;x+=32)grid+=gSvgLine([x,0],[x,H],'#eceff1',.65);for(let y=4;y<H;y+=32)grid+=gSvgLine([0,y],[W,y],'#eceff1',.65);
 return '<svg viewBox="0 0 '+W+' '+H+'" aria-hidden="true"><rect width="'+W+'" height="'+H+'" fill="#fafbfc"/>'+grid+svg+'</svg>';
}
const gExampleCatalog=[
 ['Closed-loop linkages','Pin-connected rigid bodies and platform motion',[
  ['fourbar','Four-bar rocker','1 DOF · non-Grashof, limited-angle motion'],
  ['crank-rocker','Grashof crank-rocker','1 DOF · full crank revolution'],
  ['parallelogram','Parallelogram linkage','1 DOF · constant platform orientation'],
  ['toggle','Toggle mechanism','1 DOF · singularity and travel limit']
 ]],
 ['Motion conversion','Rotary input, linear guides and tracing points',[
  ['slider','Offset slider-crank','1 DOF · rotary to linear motion'],
  ['yoke','Scotch yoke','1 DOF · sinusoidal displacement'],
  ['quick-return','Crank and slotted lever','1 DOF · quick-return ram'],
  ['trammel','Elliptic trammel','1 DOF · elliptical point trajectory']
 ]],
 ['Open-chain systems','Prescribed joint motion; ready for load analysis',[
  ['pendulum','Simple pendulum','1 DOF · single revolute joint'],
  ['double-pendulum','Double pendulum','2 DOF · two driven revolute joints'],
  ['arm','RR robot arm','2 DOF · serial manipulator'],
  ['blank','Blank assembly','Create your own mechanism']
 ]],
 ['Force-driven dynamics','No prescribed motion · integrate from rest',[
  ['free-pendulum','Gravity-driven pendulum','1 DOF · gravity and viscous hinge damping'],
  ['damped-slider','Force-driven slider','1 DOF · constant force and viscous resistance']
 ]]
];
function gOpenGallery(){
 const grid=ge('gTemplateGrid');
 grid.innerHTML='<div class="g-template-search"><label for="gTemplateQuery">Find a mechanism</label><input id="gTemplateQuery" type="search" autocomplete="off" placeholder="Search examples…"><span id="gTemplateCount" aria-live="polite"></span></div>'+
 gExampleCatalog.map(([group,desc,examples],i)=>'<div class="g-template-group" data-example-heading="'+i+'"><strong>'+gEsc(group)+'</strong><span>'+gEsc(desc)+'</span></div>'+
  examples.map(([id,name,sub])=>'<button type="button" class="g-template" data-template="'+id+'" data-example-group="'+i+'" data-example-search="'+gEsc([id,name,sub,group,desc].join(' ').toLowerCase())+'">'+gTemplatePreview(id)+'<div class="g-tpl-text"><strong>'+gEsc(name)+'</strong><span>'+gEsc(sub)+'</span></div></button>').join('')
 ).join('')+'<p class="g-template-empty hidden" id="gTemplateEmpty">No matching mechanism. Try a different name, joint type or motion.</p>';
 const query=ge('gTemplateQuery'),cards=[...grid.querySelectorAll('[data-template]')],headings=[...grid.querySelectorAll('[data-example-heading]')];
 const filter=()=>{
  const terms=query.value.toLowerCase().trim().split(/\s+/).filter(Boolean),groups=new Set();let n=0;
  for(const card of cards){
   const show=terms.every(term=>card.dataset.exampleSearch.includes(term));card.classList.toggle('hidden',!show);
   if(show){n++;groups.add(card.dataset.exampleGroup)}
  }
  headings.forEach(h=>h.classList.toggle('hidden',!groups.has(h.dataset.exampleHeading)));
  ge('gTemplateCount').textContent=n+' of '+cards.length+' templates';ge('gTemplateEmpty').classList.toggle('hidden',n>0);
 };
 query.oninput=filter;filter();ge('gGallery').classList.remove('hidden');query.focus?.();
}
function gCloseGallery(){ge('gGallery').classList.add('hidden');ge('gExamples').focus?.()}
function gBindWorkspace(){
 const filter=ge('gPickFilter');
 if(filter){filter.value=gPickFilter;filter.onchange=()=>{gPickFilter=['all','body','joint'].includes(filter.value)?filter.value:'all';gLastPickClick=null;gHoveredPick=null;gRefreshViewSelection();gTell('Ready','Selection filter: '+(gPickFilter==='all'?'All objects':gPickFilter==='body'?'Bodies only':'Joints only')+'.');};}

 for(const id of ['gObjectsTab','gObjectsTab2'])ge(id).onclick=()=>gSetSidebar('objects');
 for(const id of ['gPropertiesTab','gPropertiesTab2'])ge(id).onclick=()=>gSetSidebar('properties');
 for(const id of ['gCollapseSide','gCollapseSide2'])ge(id).onclick=()=>{gSetSidebar(gSideMode,true);gDraw()};
 ge('gShowSidebar').onclick=()=>{gSetSidebar(gSideMode,false);gDraw()};
 ge('gExamples').onclick=gOpenGallery;ge('gGalleryClose').onclick=gCloseGallery;ge('gGalleryCancel').onclick=gCloseGallery;
 ge('gGallery').onclick=e=>{if(e.target===ge('gGallery'))gCloseGallery()};
 ge('gTemplateGrid').onclick=e=>{const b=e.target.closest('[data-template]');if(b){gCloseGallery();gChangeModel(b.dataset.template)}};
 ge('gTree').addEventListener('dblclick',e=>{const row=e.target.closest('[data-gsel]');if(row){gSelect(row.dataset.gsel);gSetSidebar('properties')}});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!ge('gGallery').classList.contains('hidden')){e.stopImmediatePropagation?.();gCloseGallery()}},true);
 // Resize only the projection; changes in properties never replace the pick target.
 if(typeof ResizeObserver!=='undefined'){let last='',raf=0;const ro=new ResizeObserver(entries=>{const r=entries[0].contentRect,key=Math.round(r.width)+':'+Math.round(r.height);if(key===last)return;last=key;if(raf)cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{raf=0;if(!ge('generalWorkspace').classList.contains('hidden')&&gBounds)gDraw()})});ro.observe(ge('gDrawing'))}
}
