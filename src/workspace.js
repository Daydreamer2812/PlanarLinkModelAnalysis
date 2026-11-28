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
 const b=kind==='body'?gm.bodies.find(b=>b.id===id):null,j=kind==='joint'?gm.joints.find(j=>j.id===id):null;
 if(!b&&!j){el.innerHTML='<strong>'+gEsc(gm.name)+'</strong><p>Select a link or joint in the drawing or object list.</p><button id="gQuickProp">Model properties</button>';const q=ge('gQuickProp');if(q)q.onclick=()=>gSetSidebar('properties');return}
 const {l,q}=gContext(),pose=b?gPose(l,q,b.id):null;
 let details=b?(b.id==='G'?'Ground body · fixed':gFmt(pose[0]*GL,1)+', '+gFmt(pose[1]*GL,1)+' mm · '+gFmt(pose[2]/GDEG,1)+'°'):(j.type==='R'?'Revolute':j.type==='P'?'Prismatic':'Fixed')+' · '+j.A+' ↔ '+j.B;
 el.innerHTML='<strong>'+gEsc((b||j).name)+'</strong><p>'+gEsc(details)+'</p><button id="gQuickProp">Properties</button>'+(j&&j.type!=='F'?'<button id="gQuickDrive">Set driver</button>':'');
 const pr=ge('gQuickProp');if(pr)pr.onclick=()=>gSetSidebar('properties');const dr=ge('gQuickDrive');if(dr)dr.onclick=()=>{gSetDriver(j);gSetSidebar('properties')};
}
function gTemplatePreview(name){
 const m=gNormalize(gPreset(name)),l=gLayout(m),q=l.q0,W=310,H=168,pts=[];
 for(const b of m.bodies){const a=gPose(l,q,b.id);pts.push([a[0]*GL,a[1]*GL]);for(const p of b.markers)pts.push(gWorld(a,p.x,p.y).map(x=>x*GL))}
 for(const j of m.joints.filter(j=>j.type==='P'&&Array.isArray(j.visualGuide))){const a=gPose(l,q,j.A),p=gWorld(a,j.ax,j.ay),t=a[2]+j.axis*GDEG;for(const d of j.visualGuide)pts.push([p[0]*GL+d*Math.cos(t),p[1]*GL+d*Math.sin(t)])}
 if(name==='blank')return '<svg viewBox="0 0 310 168" aria-hidden="true"><rect width="310" height="168" fill="#f7fafc"/>'+gSvgLine([20,84],[290,84],'#becdd8',1)+gSvgLine([155,15],[155,153],'#becdd8',1)+gSvgCircle([155,84],5,'white','#457ca4',1.3)+gSvgText([155,74],'Start drawing','#7090a7',10,'text-anchor="middle"')+'</svg>';
 const minX=Math.min(...pts.map(p=>p[0])),maxX=Math.max(...pts.map(p=>p[0])),minY=Math.min(...pts.map(p=>p[1])),maxY=Math.max(...pts.map(p=>p[1]));
 const scale=Math.min((W-60)/Math.max(35,maxX-minX),(H-58)/Math.max(35,maxY-minY)),ox=W/2-(minX+maxX)/2*scale,oy=H/2+(minY+maxY)/2*scale,project=a=>[ox+a[0]*GL*scale,oy-a[1]*GL*scale];
 const svg=gSceneGeometry(m,l,q,project,{preview:true,labels:false,W,H,scale}).html;
 let grid='';for(let x=10;x<W;x+=24)grid+=gSvgLine([x,0],[x,H],'#e9eff3',.7);for(let y=10;y<H;y+=24)grid+=gSvgLine([0,y],[W,y],'#e9eff3',.7);
 return '<svg viewBox="0 0 '+W+' '+H+'" aria-hidden="true"><rect width="'+W+'" height="'+H+'" fill="#f7fafc"/>'+grid+svg+'</svg>';
}
function gOpenGallery(){
 const examples=[['slider','Offset slider-crank','1 DOF · revolute and prismatic'],['fourbar','Crank-rocker','1 DOF · four-bar closed loop'],['yoke','Scotch yoke','1 DOF · cross-slot motion'],['toggle','Toggle mechanism','1 DOF · travel and singularities'],['arm','RR robot arm','2 DOF · serial manipulator'],['blank','Blank assembly','Build a mechanism from scratch']];
 ge('gTemplateGrid').innerHTML=examples.map(([id,name,sub])=>'<button class="g-template" data-template="'+id+'">'+gTemplatePreview(id)+'<div class="g-tpl-text"><strong>'+gEsc(name)+'</strong><span>'+gEsc(sub)+'</span></div></button>').join('');
 ge('gGallery').classList.remove('hidden');ge('gGalleryClose').focus?.();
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
