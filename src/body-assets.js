"use strict";
/* Appearance-only assets. A draft is body-local and transactional; neither the
   sketch nor its color changes a mass, attachment, constraint or solution. */
const gAssetPalette=[['Steel','#9FACB4'],['Slate','#647986'],['Teal','#7EA7A1'],['Blue','#7795BD'],['Bronze','#BD9870'],['Clay','#C38F84'],['Olive','#9FA785'],['Graphite','#515E63']];
const gAssetSketchSize=[620,420];
let gAssetDialog=null,gAssetDraft=null,gAssetPress=null;

function gAssetAnchors(m,b){
 const result=[];
 const add=(x,y,label)=>{const old=result.find(p=>Math.hypot(x-p.x,y-p.y)<1e-7);if(old){if(!old.label.includes(label))old.label+=' / '+label}else result.push({x,y,label})};
 add(0,0,'O');
 for(const p of b.markers||[])add(p.x,p.y,p.id);
 for(const j of m.joints||[]){if(j.A===b.id)add(j.ax,j.ay,j.id+' A');if(j.B===b.id)add(j.bx,j.by,j.id+' B')}
 return result;
}
function gAssetDefaultColor(m,b){
 if(b.kind==='profile')return gProfileFill;
 if(m.joints.some(j=>j.type==='P'&&j.B===b.id))return gCarriageFill;
 return b.kind==='block'||gAssetAnchors(m,b).length===1?gPlateFill:gLinkFill;
}
function gAssetAutoMargin(m,b){
 const pts=gAssetAnchors(m,b).map(p=>[p.x,p.y]),span=Math.max(Math.max(...pts.map(p=>p[0]))-Math.min(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))-Math.min(...pts.map(p=>p[1])));
 return Math.round(Math.max(8,Math.min(35,span*.08)));
}
function gAssetPreset(m,b,type,margin){
 if(!Number.isFinite(margin)||margin<.1||margin>1e6)throw Error('Use a positive edge margin from 0.1 to 1,000,000 mm.');
 const pts=gAssetAnchors(m,b).map(p=>[p.x,p.y]),minX=Math.min(...pts.map(p=>p[0])),maxX=Math.max(...pts.map(p=>p[0])),minY=Math.min(...pts.map(p=>p[1])),maxY=Math.max(...pts.map(p=>p[1]));let outline;
 if(type==='rounded'){
  // Convex hull of a disk offset at every anchor, a robust pin plate for one,
  // two or many pin centres. Decimate a large hull while preserving >3 points.
  const hull=gHull(pts.flatMap(p=>Array.from({length:16},(_,i)=>[p[0]+margin*Math.cos(i*Math.PI/8),p[1]+margin*Math.sin(i*Math.PI/8)])));
  outline=hull.length<=60?hull:Array.from({length:60},(_,i)=>hull[Math.floor(i*hull.length/60)]);
 }else if(type==='plate'){
  const x0=minX-margin,x1=maxX+margin,y0=minY-margin,y1=maxY+margin,c=margin*.65;
  outline=[[x0+c,y0],[x1-c,y0],[x1,y0+c],[x1,y1-c],[x1-c,y1],[x0+c,y1],[x0,y1-c],[x0,y0+c]];
 }else if(type==='disk'){
  const cx=(minX+maxX)/2,cy=(minY+maxY)/2,r=Math.max(...pts.map(p=>Math.hypot(p[0]-cx,p[1]-cy)))+margin;
  outline=Array.from({length:48},(_,i)=>[cx+r*Math.cos(i*Math.PI/24),cy+r*Math.sin(i*Math.PI/24)]);
 }else throw Error('Choose an outline template.');
 // Match imported profile limits and store a clean simple polygon; small
 // numeric round-off is kept away from duplicate vertices at extreme scales.
 gProfileGeometry(outline);return outline;
}
function gAssetFit(points){
 const [W,H]=gAssetSketchSize,x0=Math.min(0,...points.map(p=>p[0])),x1=Math.max(0,...points.map(p=>p[0])),y0=Math.min(0,...points.map(p=>p[1])),y1=Math.max(0,...points.map(p=>p[1]));
 const span=Math.max(x1-x0,y1-y0,20),pad=span*.25+10;
 return {cx:(x0+x1)/2,cy:(y0+y1)/2,scale:Math.min((W-40)/(x1-x0+2*pad),(H-40)/(y1-y0+2*pad))};
}
function gAssetProject(view,p){return [gAssetSketchSize[0]/2+(p[0]-view.cx)*view.scale,gAssetSketchSize[1]/2-(p[1]-view.cy)*view.scale]}
function gAssetUnproject(view,p){return [view.cx+(p[0]-gAssetSketchSize[0]/2)/view.scale,view.cy-(p[1]-gAssetSketchSize[1]/2)/view.scale]}
function gAssetDraftView(){
 const d=gAssetDraft;return gAssetFit([...d.anchors.map(p=>[p.x,p.y]),...(d.physical||[]),...(d.shape.outline||[])]);
}
function gAssetCandidate(color,outline){
 const a={};if(color!==null&&color!==undefined)a.color=color;if(outline!==null&&outline!==undefined)a.outline=gCopy(outline);
 return Object.keys(a).length?a:undefined;
}
function gBodyAssetApply(id,color,outline){
 const b=gm.bodies.find(b=>b.id===id);
 if(!b||id==='G')throw Error('Select a moving body to edit its appearance.');
 const candidate=gAssetCandidate(color,outline);
 gAssetCheck({id,appearance:candidate});
 if(JSON.stringify(b.appearance)===JSON.stringify(candidate))return false;
 const replay=typeof gEngineeringRunSnapshot!=='undefined'&&!!gr?.frames.length&&gEngineeringRunSnapshot===gModelSnapshot();
 if(candidate)b.appearance=candidate;else delete b.appearance;
 if(replay)gEngineeringRunSnapshot=gModelSnapshot();
 // Do not call gInvalidate: solution data remain valid for a visual-only edit.
 gDirty=true;gLastPickClick=null;gRecord();gTree();gEditInspector();gSelectionInfo();gDraw();
 gTell('Edited','Updated '+b.name+' appearance. Existing simulation and attachments unchanged.','asset');
 return true;
}
function gBodyAssetMarkup(b){
 const outline=gAssetOutline(b),color=gAssetColor(b)||gAssetDefaultColor(gm,b);
 return '<div class="g-appearance-row"><span class="g-appearance-swatch" style="background:'+color+'" aria-hidden="true"></span><div><strong>Appearance</strong><small>'+ (outline?'Custom asset · '+outline.length+' vertices':b.kind==='profile'?'Physical profile':'Automatic schematic')+'</small></div><button id="gEditBodyAsset" type="button" title="Change color or draw a visual outline">Edit…</button></div>';
}
function gBindBodyAssetInspector(b){const edit=ge('gEditBodyAsset');if(edit)edit.onclick=()=>gBodyAssetOpen('body:'+b.id)}
function gAssetStatus(msg,error=false){
 const el=ge('mwAssetStatus');if(!el)return;
 if(typeof gNoticeInline==='function')gNoticeInline(el,msg,error?'error':'','asset');
 else{el.textContent=msg||'';el.classList.toggle('mw-eng-error',error)}
}
function gAssetCreateDialog(){
 if(gAssetDialog)return gAssetDialog;
 const dialog=document.createElement('dialog');dialog.id='mwBodyAsset';dialog.className='mw-eng-dialog mw-asset-dialog';dialog.setAttribute('aria-labelledby','mwAssetTitle');
 dialog.innerHTML='<header><div><h2 id="mwAssetTitle">Body appearance</h2><p id="mwAssetBodyName"></p></div><button id="mwAssetClose" type="button" aria-label="Close appearance editor">×</button></header>'+
 '<div class="mw-asset-layout"><aside class="mw-asset-properties"><section><h3>Color</h3><div class="mw-asset-palette">'+gAssetPalette.map(([name,c])=>'<button type="button" data-asset-color="'+c+'" aria-label="'+name+' color" title="'+name+'" style="--swatch:'+c+'"></button>').join('')+'</div><div class="mw-asset-color-row"><label for="mwAssetColor">Custom color</label><input id="mwAssetColor" type="color" value="#CBD8D8"><button id="mwAssetColorReset" type="button" title="Restore automatic body color">Default</button></div><small id="mwAssetColorValue"></small></section>'+
 '<section><h3>Visual outline</h3><label class="mw-asset-label" for="mwAssetPreset">Template</label><select id="mwAssetPreset"><option value="rounded">Rounded pin plate</option><option value="plate">Chamfered plate</option><option value="disk">Round disk (48 sides)</option></select><div class="mw-asset-apply-row"><label for="mwAssetMargin">Margin (mm)</label><input id="mwAssetMargin" type="number" min="0.1" max="1000000" step="any" value="10"><button type="button" id="mwAssetPresetApply">Use</button></div>'+
 '<div class="mw-asset-actions"><button id="mwAssetDraw" type="button">Draw polygon</button><button id="mwAssetFinish" type="button">Finish</button><button id="mwAssetDefault" type="button">Use default shape</button></div></section>'+
 '<section><h3>Vertex coordinates <small>mm</small></h3><label for="mwAssetVertex" class="mw-asset-label">Selected vertex</label><select id="mwAssetVertex"></select><div class="mw-asset-xy"><label>X <input id="mwAssetX" aria-label="Vertex X (mm)" type="number" step="any" value="0"></label><label>Y <input id="mwAssetY" aria-label="Vertex Y (mm)" type="number" step="any" value="0"></label></div>'+
 '<div class="mw-asset-actions"><button id="mwAssetVertexCommit" type="button">Add vertex</button><button id="mwAssetVertexDelete" type="button">Remove</button></div><p class="mw-asset-help">Click the sketch to place vertices; click the first point or Finish to close. Click a vertex to edit its exact coordinates.</p></section>'+
 '</aside><section class="mw-asset-viewport" aria-label="Local outline sketch"><div class="mw-asset-toolbar"><div><button id="mwAssetUndo" type="button" title="Undo draft edit (Ctrl+Z)">Undo</button><button id="mwAssetRedo" type="button" title="Redo draft edit (Ctrl+Y)">Redo</button></div><div><label for="mwAssetSnap">Snap</label><select id="mwAssetSnap"><option value="0">Off</option><option value="0.1">0.1 mm</option><option value="1" selected>1 mm</option><option value="5">5 mm</option><option value="10">10 mm</option></select><button id="mwAssetZoomOut" type="button" aria-label="Zoom sketch out">−</button><button id="mwAssetZoomIn" type="button" aria-label="Zoom sketch in">+</button><button id="mwAssetFit" type="button">Fit</button></div></div>'+
 '<svg id="mwAssetSketch" viewBox="0 0 620 420" role="application" tabindex="0" aria-label="Body local XY outline sketch, millimeters"></svg><div class="mw-asset-sketch-footer"><span id="mwAssetSketchHint">Local XY · mm</span><span id="mwAssetCoord"></span></div><p class="mw-asset-legend"><span class="mw-asset-marker"></span> Marker / joint anchor <span class="mw-asset-dash"></span> Physical outline (if present)</p></section></div>'+
 '<footer><div><span id="mwAssetStatus" role="status" aria-live="polite"></span><small>This asset changes drawing and selection only, not clearance, contact, DXF, mass or joints.</small></div><button id="mwAssetCancel" type="button">Cancel</button><button id="mwAssetApply" type="button" class="primary">Apply</button></footer>';
 document.body.appendChild(dialog);gAssetDialog=dialog;
 const bind=(id,fn)=>ge(id).onclick=fn;
 bind('mwAssetClose',()=>dialog.close());bind('mwAssetCancel',()=>dialog.close());
 dialog.addEventListener('close',()=>{if(!dialog.open){gAssetDraft=null;gAssetPress=null}});
 dialog.addEventListener('keydown',e=>{
  e.stopPropagation();if(e.target?.closest?.('input,textarea,select'))return;
  if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();gAssetUndo(e.key.toLowerCase()==='y'||e.shiftKey);return}
  if(e.target===ge('mwAssetSketch')){if(e.key==='Enter'&&gAssetDraft.shape.draw){e.preventDefault();gAssetFinish()}else if(e.key==='Backspace'){e.preventDefault();gAssetUndo(false)}}
 });dialog.addEventListener('keyup',e=>e.stopPropagation());
 dialog.querySelectorAll('[data-asset-color]').forEach(el=>el.onclick=()=>gAssetChange(s=>{s.color=el.dataset.assetColor}));
 ge('mwAssetColor').onchange=e=>gAssetChange(s=>{s.color=e.target.value});bind('mwAssetColorReset',()=>gAssetChange(s=>{s.color=null}));
 bind('mwAssetPresetApply',()=>{try{const b=gm.bodies.find(b=>b.id===gAssetDraft.id),outline=gAssetPreset(gm,b,ge('mwAssetPreset').value,ge('mwAssetMargin').valueAsNumber);gAssetChange(s=>{s.outline=outline;s.draw=false;s.selected=-1});gAssetDraft.view=gAssetDraftView();gAssetRender()}catch(e){gAssetStatus(e.message,true)}});
 bind('mwAssetDraw',()=>gAssetChange(s=>{s.outline=[];s.draw=true;s.selected=-1}));
 bind('mwAssetFinish',gAssetFinish);
 bind('mwAssetDefault',()=>gAssetChange(s=>{s.outline=null;s.draw=false;s.selected=-1}));
 bind('mwAssetVertexCommit',()=>{try{const p=[ge('mwAssetX').valueAsNumber,ge('mwAssetY').valueAsNumber];gAssetSetVertex(p)}catch(e){gAssetStatus(e.message,true)}});
 bind('mwAssetVertexDelete',()=>{const i=gAssetDraft.shape.selected;if(i<0)return;gAssetChange(s=>{s.outline.splice(i,1);s.selected=-1;if(s.outline.length<3)s.draw=true})});
 ge('mwAssetVertex').onchange=e=>{gAssetDraft.shape.selected=Number(e.target.value);gAssetRender()};
 bind('mwAssetUndo',()=>gAssetUndo(false));bind('mwAssetRedo',()=>gAssetUndo(true));
 bind('mwAssetFit',()=>{gAssetDraft.view=gAssetDraftView();gAssetRender()});bind('mwAssetZoomIn',()=>gAssetZoom(1.3));bind('mwAssetZoomOut',()=>gAssetZoom(1/1.3));
 bind('mwAssetApply',()=>{try{const d=gAssetDraft,s=d.shape;if(s.draw)gProfileGeometry(s.outline);if(gm!==d.model)throw Error('Assembly changed. Close the editor and reopen the selected body.');gBodyAssetApply(d.id,s.color,s.outline);dialog.close()}catch(e){gAssetStatus(e.message,true)}});
 const svg=ge('mwAssetSketch');
 const active=e=>e.button===0&&e.isPrimary!==false;
 svg.addEventListener('pointerdown',e=>{if(!active(e))return;e.preventDefault();svg.focus();gAssetPress={id:e.pointerId,x:e.clientX,y:e.clientY};try{svg.setPointerCapture(e.pointerId)}catch{}});
 svg.addEventListener('pointerup',e=>{const p=gAssetPress;if(!p||p.id!==e.pointerId)return;gAssetPress=null;try{svg.releasePointerCapture(e.pointerId)}catch{};if(Math.hypot(e.clientX-p.x,e.clientY-p.y)<=5){e.preventDefault();gAssetSketchClick(e)}});
 const cancel=e=>{if(gAssetPress?.id===e.pointerId)gAssetPress=null};svg.addEventListener('pointercancel',cancel);svg.addEventListener('lostpointercapture',cancel);
 svg.addEventListener('pointermove',e=>{if(!gAssetDraft)return;const p=gAssetUnproject(gAssetDraft.view,gAssetEventPoint(e));ge('mwAssetCoord').textContent='X '+gFmt(p[0],2)+' · Y '+gFmt(p[1],2)});
 svg.addEventListener('pointerleave',()=>{ge('mwAssetCoord').textContent=''});
 svg.addEventListener('selectstart',e=>e.preventDefault());svg.addEventListener('dragstart',e=>e.preventDefault());
 return dialog;
}
function gBodyAssetOpen(ref=gSelected){
 const id=String(ref).replace(/^body:/,''),b=gm.bodies.find(b=>b.id===id);
 if(!b||id==='G'||gSelectionRefs().length>1){gTell('Ready','Select one moving body, then open Appearance & shape.','asset');return false}
 if(typeof gRunJob!=='undefined'&&gRunJob)return false;
 const dialog=gAssetCreateDialog();if(dialog.open)return false;
 gClosePopup();gStop();gAssetPress=null;
 gAssetDraft={id,model:gm,anchors:gAssetAnchors(gm,b),physical:b.kind==='profile'?gCopy(b.outline):null,defaultColor:gAssetDefaultColor(gm,b),shape:{color:gAssetColor(b)||null,outline:gAssetOutline(b)?gCopy(gAssetOutline(b)):null,draw:false,selected:-1},undo:[],redo:[]};
 gAssetDraft.view=gAssetDraftView();ge('mwAssetBodyName').textContent=b.name+' · '+id+' · body-local XY (mm)';ge('mwAssetMargin').value=gAssetAutoMargin(gm,b);ge('mwAssetSnap').value='1';gAssetStatus('');gAssetRender();dialog.showModal();return true;
}
function gAssetChange(fn){
 const d=gAssetDraft;if(!d)return;
 const before=JSON.stringify(d.shape);fn(d.shape);
 if(JSON.stringify(d.shape)!==before){d.undo.push(before);if(d.undo.length>80)d.undo.shift();d.redo=[]}
 gAssetStatus('');gAssetRender();
}
function gAssetUndo(redo){
 const d=gAssetDraft;if(!d)return;const src=redo?d.redo:d.undo,dst=redo?d.undo:d.redo;if(!src.length)return;
 dst.push(JSON.stringify(d.shape));d.shape=JSON.parse(src.pop());gAssetStatus('');gAssetRender();
}
function gAssetZoom(f){const view=gAssetDraft.view;view.scale=Math.max(.000001,Math.min(100,view.scale*f));gAssetRender()}
function gAssetFinish(){
 try{gProfileGeometry(gAssetDraft.shape.outline);gAssetChange(s=>{s.draw=false;s.selected=-1});return true}catch(e){gAssetStatus(e.message,true);return false}
}
function gAssetSetVertex(p,index=gAssetDraft.shape.selected){
 if(!p.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e7))throw Error('Enter finite vertex coordinates within ±10,000,000 mm.');
 const outline=gAssetDraft.shape.outline;if(index<0&&outline?.length>=60)throw Error('An outline may contain at most 60 vertices.');
 if(index>=0&&index>=outline?.length)throw Error('Select an existing vertex.');
 gAssetChange(s=>{if(!s.outline)s.outline=[];if(index<0){s.outline.push(p);s.selected=-1;s.draw=true}else s.outline[index]=p});
}
function gAssetEventPoint(e){
 const svg=ge('mwAssetSketch'),pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;const p=pt.matrixTransform(svg.getScreenCTM().inverse());return [p.x,p.y];
}
function gAssetSketchClick(e){
 const d=gAssetDraft;if(!d)return;
 const point=gAssetEventPoint(e),s=d.shape,vertices=s.outline||[],near=vertices.map((p,i)=>({i,dist:gDistance(gAssetProject(d.view,p),point)})).sort((a,b)=>a.dist-b.dist)[0];
 if(s.draw){
  if(vertices.length>=3&&gDistance(gAssetProject(d.view,vertices[0]),point)<=8){gAssetFinish();return}
  const v=gAssetUnproject(d.view,point),snap=Number(ge('mwAssetSnap').value),p=v.map(x=>Number((snap?Math.round(x/snap)*snap:x).toFixed(4)));
  try{gAssetSetVertex(p,-1)}catch(err){gAssetStatus(err.message,true)}
 }else{s.selected=near&&near.dist<=10?near.i:-1;gAssetRender()}
}
function gAssetRender(){
 const d=gAssetDraft;if(!d)return;
 const s=d.shape,outline=s.outline,color=s.color||d.defaultColor,svg=ge('mwAssetSketch'),[W,H]=gAssetSketchSize,project=p=>gAssetProject(d.view,p),unproject=p=>gAssetUnproject(d.view,p),origin=project([0,0]);
 const min=unproject([0,H]),max=unproject([W,0]),raw=50/d.view.scale,power=10**Math.floor(Math.log10(raw)),step=[1,2,5,10].map(x=>x*power).find(v=>v>=raw)||power*10;
 let markup='<rect width="'+W+'" height="'+H+'" fill="#fff"/>';
 const line=(a,b,c,w=1)=>gSvgLine(a,b,c,w);
 for(let i=Math.ceil(min[0]/step);i<=Math.floor(max[0]/step);i++){const x=project([i*step,0])[0];markup+=line([x,0],[x,H],'#e6ebec',.8);if(i!==0)markup+=gSvgText([x+3,H-8],gFmt(i*step,3),'#65757b',10)}
 for(let i=Math.ceil(min[1]/step);i<=Math.floor(max[1]/step);i++){const y=project([0,i*step])[1];markup+=line([0,y],[W,y],'#e6ebec',.8);if(i!==0)markup+=gSvgText([7,y-3],gFmt(i*step,3),'#65757b',10)}
 markup+=line([0,origin[1]],[W,origin[1]],'#9ba9ad')+line([origin[0],0],[origin[0],H],'#9ba9ad')+gSvgText([W-13,Math.max(12,Math.min(H-12,origin[1]-7))],'X','#5c7577',11)+gSvgText([Math.max(6,Math.min(W-12,origin[0]+7)),13],'Y','#5c7577',11);
 if(outline?.length>=3&&!s.draw)markup+=gPolygon(outline.map(project),color,gPartInk,1.5);
 else if(outline?.length)markup+='<polyline points="'+ outline.map(p=>project(p).join(',')).join(' ')+'" stroke="#176F73" stroke-width="1.5" fill="none"/>';
 if(d.physical){if(outline)markup+=gPolygon(d.physical.map(project),'none',gGuideInk,1.2,'stroke-dasharray="4 3"');else markup+=gPolygon(d.physical.map(project),color,gPartInk,1.5)}
 if(!outline&&!d.physical)for(const p of d.anchors.slice(1))markup+=gSvgLine(origin,project([p.x,p.y]),'#96a9ab',1.1,'stroke-dasharray="4 3"');
 for(const p of d.anchors){const a=project([p.x,p.y]);markup+=gSvgCircle(a,5.5,'#fff','#637D7F',1.2)+line([a[0]-3,a[1]],[a[0]+3,a[1]],'#637D7F')+line([a[0],a[1]-3],[a[0],a[1]+3],'#637D7F')+gSvgText([a[0]+8,a[1]-9],p.label.slice(0,45),'#41575c',11)}
 for(let i=0;i<(outline||[]).length;i++){const a=project(outline[i]),active=s.selected===i;markup+=gSvgCircle(a,active?5:i===0&&s.draw?4.8:3,active?'#176F73':'#fff','#176F73',1.4)}
 svg.innerHTML=markup;svg.classList.toggle('is-drawing',s.draw);
 ge('mwAssetColor').value=color;ge('mwAssetColorValue').textContent=s.color?s.color.toUpperCase():'Automatic component color';gAssetDialog.querySelectorAll('[data-asset-color]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.assetColor.toUpperCase()===s.color?.toUpperCase())));
 ge('mwAssetDraw').textContent=outline?'Redraw polygon':'Draw polygon';ge('mwAssetFinish').disabled=!s.draw||(outline?.length||0)<3;ge('mwAssetDefault').disabled=outline===null;ge('mwAssetUndo').disabled=!d.undo.length;ge('mwAssetRedo').disabled=!d.redo.length;
 const sel=ge('mwAssetVertex');sel.innerHTML='<option value="-1">New vertex</option>'+(outline||[]).map((_,i)=>'<option value="'+i+'">Vertex '+(i+1)+'</option>').join('');sel.value=String(s.selected);
 if(s.selected>=0&&outline?.[s.selected]){ge('mwAssetX').value=gFmt(outline[s.selected][0],6);ge('mwAssetY').value=gFmt(outline[s.selected][1],6)}
 ge('mwAssetVertexCommit').textContent=s.selected>=0?'Update':'Add vertex';ge('mwAssetVertexDelete').disabled=s.selected<0;
 ge('mwAssetSketchHint').textContent=s.draw?'Drawing · '+(outline?.length||0)+' vertices · click to place':outline?outline.length+' vertices · local XY (mm)':'Default shape · local XY (mm)';
}
