"use strict";
/* Non-constraining, body-local measuring instruments. All values are computed
   from the same emitted rigid-body poses as the canvas and scientific plots. */
const gMeasureDefs=m=>m.measurements||[];
const gMeasureRef=t=>'measure:'+t.id;
const gIsMeasureRef=k=>typeof k==='string'&&k.startsWith('measure:');
const gMeasureByRef=(m,k)=>gIsMeasureRef(k)?gMeasureDefs(m).find(t=>gMeasureRef(t)===k):null;
const gIsMeasureTool=tool=>tool==='distance'||tool==='angle';
const gMeasureUnit=t=>t.type==='distance'?'mm':'deg';
function gMeasureName(t,m=gm){return t.name||(t.type==='distance'?'Distance':'Angle')+' · '+t.points.map(p=>m.bodies.find(b=>b.id===p.body)?.name||p.body).join(' / ')}
function gMeasureValidateModel(m){
 if(m.measurements===undefined)return;
 if(!Array.isArray(m.measurements)||m.measurements.length>32)throw Error('Limit: 32 measurement definitions.');
 const ids=new Set();for(const t of m.measurements){
  if(!t||!/^MS[1-9]\d{0,8}$/.test(t.id)||ids.has(t.id)||!['distance','angle'].includes(t.type)||typeof t.visible!=='boolean'||t.name!==undefined&&(typeof t.name!=='string'||!t.name.trim()||t.name.length>100)||!Array.isArray(t.points)||t.points.length!==(t.type==='distance'?2:3)||!t.points.every(p=>p&&m.bodies.some(b=>b.id===p.body)&&Array.isArray(p.local)&&p.local.length===2&&p.local.every(v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e7)))throw Error('Invalid measurement definition.');
  ids.add(t.id);
 }
 if(m.measureSerial!==undefined&&(!Number.isInteger(m.measureSerial)||m.measureSerial<0||m.measureSerial>=1e9))throw Error('Invalid measurement serial.');
}
function gNormalizeMeasurements(m){if(!Array.isArray(m.measurements))return; m.measurements=m.measurements.filter(t=>t.points.every(p=>m.bodies.some(b=>b.id===p.body)));m.measureSerial=Math.max(m.measureSerial||0,...m.measurements.map(t=>Number(t.id.slice(2))),0)}
function gMeasureActive(m,t){return !!t&&t.points.every(p=>m.bodies.some(b=>b.id===p.body)&&!gIsSuppressed(m,'body:'+p.body))}
function gMeasurePoints(m,l,q,t){if(!l||!Array.isArray(q)||q.length!==l.q0.length||!q.every(Number.isFinite)||!gMeasureActive(m,t))return null;return t.points.map(p=>gWorld(gPose(l,q,p.body),...p.local).map(x=>x*GL))}
function gMeasureValue(t,points){
 if(!points||!points.every(p=>p.every(Number.isFinite)))return NaN;
 if(t.type==='distance')return Math.hypot(points[1][0]-points[0][0],points[1][1]-points[0][1]);
 const [a,v,b]=points,u=[a[0]-v[0],a[1]-v[1]],w=[b[0]-v[0],b[1]-v[1]];
 if(Math.hypot(...u)<1e-9||Math.hypot(...w)<1e-9)return NaN;
 // Included unsigned angle [0,180]; atan2 remains stable near collinearity.
 return Math.atan2(Math.abs(u[0]*w[1]-u[1]*w[0]),u[0]*w[0]+u[1]*w[1])/GDEG;
}
function gMeasureSample(m,r,t,f){return f?.ok!==false&&Number.isFinite(f?.res)&&f.res<=1e-8?gMeasureValue(t,gMeasurePoints(m,r.l,f.q,t)):NaN}
function gMeasureSpec(t){return {quantity:t.type,kind:'measurement',id:t.id,local:null,unit:gMeasureUnit(t),label:gMeasureName(t),key:JSON.stringify([t.type,t.id])}}
function gMeasureCurrent(t){const {l,q}=gContext();return gMeasureValue(t,gMeasurePoints(gm,l,q,t))}
function gMeasureLabel(t,val){return Number.isFinite(val)?gFmt(val,2)+(t.type==='distance'?' mm':'°'):'Undefined'}
let gMeasureDraft=[];
function gMeasureToolChanged(tool){gMeasureDraft=[];ge('gMeasureTool')?.setAttribute('aria-pressed',String(gIsMeasureTool(tool)))}
function gMeasurePrompt(){return gTool==='distance'?'Pick point '+(gMeasureDraft.length+1)+' of 2 · body or fixed ground.':['Pick first ray point (A).','Pick angle vertex (V).','Pick second ray point (B).'][gMeasureDraft.length]||'Pick angle point.'}
function gMeasureTargets(w,keys=null,exact=false){
 const ctx=gContext(),targets=gAnalysisTargets(w,keys,exact);
 if(targets.length)return targets.map(b=>gAnalysisAnchor(b,w,exact,ctx));
 // A blank canvas click is a fixed reference on Ground, not a new body.
 if(gFilter==='auto'||gFilter==='G'){const b=gm.bodies.find(b=>b.id==='G'),p=gSnapWorld(w,exact);return b?[{id:'G',local:gAnalysisLocal('G',p,ctx),world:p,kind:'Ground point'}]:[]}
 return [];
}
function gMeasurePick(w,exact=false,keys=null){
 const revision=++gToolRevision,mode=gTool,choices=gMeasureTargets(w,keys,exact);
 if(!choices.length){gTell('Ready','Pick a point on the selected target body.');return}
 const accept=a=>{if(gTool!==mode||gToolRevision!==revision)return;gPending=[];gMeasureDraft.push({body:a.id,local:a.local.slice()});
  if(gMeasureDraft.length<(mode==='distance'?2:3)){gFilter='auto';gTaskUI();gDraw();return}
  const points=gMeasureDraft.slice();gEditorMode('select',false);gMeasureAdd(mode,points);
 };
 if(choices.length===1)accept(choices[0]);else gChooseAnchors(choices,accept,'Choose measurement attachment');
}
function gMeasureAdd(type,points){
 gm.measurements??=[];gNormalizeMeasurements(gm);
 if(gm.measurements.length>=32){gTell('Ready','Measurement limit: 32. Delete an instrument first.');return null}
 const t={id:'MS'+(gm.measureSerial+1),type,points:points.map(p=>({body:p.body,local:p.local.slice()})),visible:true};
 try{gMeasureValidateModel({...gm,measurements:[...gm.measurements,t]})}catch(e){gTell('Failed',e.message);return null}
 gm.measureSerial++;gm.measurements.push(t);gDirty=true;gRecord();gMeasureRefresh();gSelect(gMeasureRef(t));gTell('Ready',gMeasureName(t)+' · '+gMeasureLabel(t,gMeasureCurrent(t))+'.');return t;
}
function gMeasureOverlay(m,l,q,project,hit,preview=false){
 let svg='';const css=typeof gViewCssScale==='function'?gViewCssScale():1,k=1/Math.max(.1,css);
 const line=(a,b,cl='g-measure-line')=>'<line class="'+cl+'" x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'"/>';
 const circle=(a,r=3)=>'<circle cx="'+a[0]+'" cy="'+a[1]+'" r="'+r*k+'" class="g-measure-point"/>';
 for(const t of gMeasureDefs(m)){
  if(!t.visible||!gMeasureActive(m,t))continue;const world=gMeasurePoints(m,l,q,t);if(!world)continue;
  const p=world.map(z=>project(z.map(v=>v/GL))),key=gMeasureRef(t),value=gMeasureValue(t,world),text=gMeasureLabel(t,value);
  let inner='',label,segments=[];
  const tick=(a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1,n=[-dy/len*5*k,dx/len*5*k];return line([a[0]-n[0],a[1]-n[1]],[a[0]+n[0],a[1]+n[1]],'g-measure-tick')};
  if(t.type==='distance'){
   const [a,b]=p,dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1,n=[-dy/len*13*k,dx/len*13*k],aa=[a[0]+n[0],a[1]+n[1]],bb=[b[0]+n[0],b[1]+n[1]];
   inner+=line(a,aa,'g-measure-extension')+line(b,bb,'g-measure-extension')+line(aa,bb)+tick(aa,bb)+tick(bb,aa);
   label=[(aa[0]+bb[0])/2+n[0]*.65,(aa[1]+bb[1])/2+n[1]*.65];segments.push([aa,bb]);
  }else{
   const [a,v,b]=p;inner+=line(a,v,'g-measure-extension')+line(v,b,'g-measure-extension');
   const a0=Math.atan2(a[1]-v[1],a[0]-v[0]),b0=Math.atan2(b[1]-v[1],b[0]-v[0]),d=Math.atan2(Math.sin(b0-a0),Math.cos(b0-a0)),r=Math.min(39*k,Math.hypot(a[0]-v[0],a[1]-v[1])*.8,Math.hypot(b[0]-v[0],b[1]-v[1])*.8),z=h=>[v[0]+r*Math.cos(h),v[1]+r*Math.sin(h)];
   const arc=Array.from({length:17},(_,i)=>z(a0+d*i/16));
   if(Number.isFinite(value)&&r>1){inner+='<polyline class="g-measure-line" points="'+arc.map(x=>x.join(',')).join(' ')+'"/>';for(let i=1;i<arc.length;i++)segments.push([arc[i-1],arc[i]])}
   label=[v[0]+(r+17*k)*Math.cos(a0+d/2),v[1]+(r+17*k)*Math.sin(a0+d/2)];
  }
  inner+=p.map(z=>circle(z)).join('');
  inner+='<text class="g-measure-text" x="'+label[0]+'" y="'+label[1]+'" text-anchor="middle" dominant-baseline="middle" font-size="'+11*k+'">'+gEsc(text)+'</text>';
  const width=Math.max(36,text.length*6.5)*k;hit.push({key,kind:'rect',x:label[0]-width/2,y:label[1]-8*k,w:width,h:16*k,priority:-6,labelOnly:true});
  for(const [a,b] of segments)hit.push({key,kind:'segment',a,b,r:3*k,priority:6});
  svg+='<g class="g-measure-object" data-gpick="'+key+'" aria-hidden="true">'+inner+'</g>';
 }
 return svg;
}
function gMeasureDraftOverlay(project){
 if(!gIsMeasureTool(gTool)||!gMeasureDraft.length)return '';
 const ctx=gContext(),p=gMeasureDraft.map(a=>project(gWorld(gPose(ctx.l,ctx.q,a.body),...a.local).map(v=>v*GL)));
 if(gHover)p.push(project(gHover));
 return '<g class="g-measure-draft"><polyline class="g-measure-line" points="'+p.map(a=>a.join(',')).join(' ')+'"/>'+p.map((a,i)=>'<circle class="g-measure-point" cx="'+a[0]+'" cy="'+a[1]+'" r="4"/><text class="g-measure-text" x="'+(a[0]+8)+'" y="'+(a[1]-8)+'" font-size="12">'+(gTool==='angle'?['A','V','B'][i]:['A','B'][i])+'</text>').join('')+'</g>';
}
function gMeasureRefresh(){
 gLastPickClick=null;gTree();gEditInspector();gSelectionInfo();gDraw();if(typeof gAdvCache!=='undefined')gAdvCache=null;
 if(typeof gCanvasPlotPins!=='undefined')for(const pin of gCanvasPlotPins.values())if(pin.specs.some(s=>s.kind==='measurement'))pin.cache=null;
 if(typeof gResultIsOpen==='function'&&gResultIsOpen('plot'))gPlotRefresh();gRefreshCanvasPlots();
}
function gMeasureEdit(ref,action,value){
 const t=gMeasureByRef(gm,ref);if(!t)return false;
 if(action==='plot'){if(gMeasureActive(gm,t))gPinCanvasPlot({specs:[gMeasureSpec(t)],xmode:'time',title:gMeasureName(t)});return true}
 if(action==='visible'){t.visible=!!value}
 else if(action==='name'){const n=String(value||'').trim();if(!n||n.length>100){gTell('Failed','Enter a name of 1–100 characters.');return false}t.name=n}
 else if(action==='remove'){gm.measurements=gm.measurements.filter(x=>x!==t);if(gSelected===ref)gSelected='model';if(gTreeHovered===ref)gTreeHovered=null;if(gHoveredPick===ref)gHoveredPick=null}
 else return false;
 gDirty=true;gRecord();gMeasureRefresh();return true;
}
function gMeasureReadout(){const t=gMeasureByRef(gm,gSelected);if(!t)return;const v=gMeasureLabel(t,gMeasureCurrent(t));for(const id of ['gMeasureLive','gMeasureQuickValue']){const e=ge(id);if(e)e.textContent=v}}
function gMeasureInspector(t){
 const ref=gMeasureRef(t),el=ge('gInspector');ge('gSelectionType').textContent=t.type==='distance'?'Distance':'Angle';
 el.innerHTML='<div class="g-section-title">'+(t.type==='distance'?'Distance ':'Included angle ')+gEsc(t.id)+'</div><div class="g-fields">'+gInputField('Name','name',gMeasureName(t),'text','class="g-fill"')+'</div><div class="g-measure-readout" id="gMeasureLive">'+gMeasureLabel(t,gMeasureCurrent(t))+'</div><div class="g-anchors">'+t.points.map((p,i)=>'<strong>'+((t.type==='distance'?['A','B']:['A','V','B'])[i])+'</strong><span>'+gEsc(gm.bodies.find(b=>b.id===p.body)?.name||p.body)+' · '+p.local.map(v=>gFmt(v,2)).join(', ')+' mm</span>').join('')+'</div><p>'+(t.type==='distance'?'Changing point-to-point distance; not a constraint.':'Unsigned included angle A–V–B, 0–180°; undefined for zero-length rays.')+'</p><div class="g-quick-actions"><button id="gMeasurePlot">New plot</button><button id="gMeasureHide">'+(t.visible?'Hide':'Show')+'</button></div><button class="g-remove" id="gRemove">Delete measurement</button>';
 const bind=(id,fn)=>{const e=ge(id);if(e)e.onclick=fn};const field=ge('gf_name');if(field)field.onchange=()=>gMeasureEdit(ref,'name',field.value);
 bind('gMeasurePlot',()=>gMeasureEdit(ref,'plot'));bind('gMeasureHide',()=>gMeasureEdit(ref,'visible',!t.visible));bind('gRemove',()=>gMeasureEdit(ref,'remove'));
}
function gBindMeasurements(){const b=ge('gMeasureTool');if(b)b.onclick=e=>{if(gIsMeasureTool(gTool)){gEditorMode('select',false);return}const r=b.getBoundingClientRect();gShowPopup('Measure',[{label:'Distance · 2 points',action:()=>gEditorMode('distance',false)},{label:'Angle · 3 points',action:()=>gEditorMode('angle',false)}],{clientX:r.left,clientY:r.bottom+6})}}
