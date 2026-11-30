"use strict";
/* A coordinate-first authoring task. The guide is only a preview until mate
 * commits one existing-model P joint; it is never a hidden extra constraint. */
let gRailMateDraft=null,gRailMateEntry=null;
function gRailMateLeave(){gRailMateDraft=null}
const gRailMateField=(id,value)=>{const e=ge(id);if(e)e.value=value};
const gRailMateReadNumber=id=>{const e=ge(id);return e&&String(e.value).trim()!==''?Number(e.value):NaN};
const gRailMateHidden=(id,hidden)=>ge(id)?.classList.toggle('hidden',hidden);
function gRailMateOptions(id,options,value){
 const el=ge(id);if(!el)return;
 el.innerHTML=options.map(([key,label])=>'<option value="'+gEsc(key)+'">'+gEsc(label)+'</option>').join('');
 el.value=options.some(o=>o[0]===value)?value:options[0]?.[0]||'';
}
const gRailMateBodyLabel=b=>b.name+' · '+b.id;
function gOpenRailMate(options={}){
 gRailMateEntry=options;gEditorMode('rail',true);
}
function gRailMateEnter(){
 const opts=gRailMateEntry||{};gRailMateEntry=null;
 const j=opts.jointId?gm.joints.find(v=>v.id===opts.jointId&&v.type==='P'&&gActiveJoint(v)):null;
 const selected=opts.sliderId||(!opts.jointId&&gSelected.startsWith('body:')?gSelected.slice(5):'');
 let a=gm.bodies.find(b=>b.id===(j?.A||opts.guideId||'G')&&gActiveBody(b))||gm.bodies.find(b=>b.id==='G'),
  b=gm.bodies.find(b=>b.id===(j?.B||selected)&&b.id!==a.id&&gActiveBody(b)&&(j||b.id!=='G'));
 let start=opts.start||[a.x,a.y-50],end=opts.end||[start[0]+200,start[1]],min=opts.min??0,local=opts.local?.slice()||[0,0],marker=opts.marker||'',position=100;
 if(j){
  const p=gRailMateWorld(a,[j.ax,j.ay]),t=(a.a+j.axis)*GDEG,u=[Math.cos(t),Math.sin(t)],span=gTravelSpan(gm,j);
  start=p.map((v,i)=>v+span[0]*u[i]);end=p.map((v,i)=>v+span[1]*u[i]);
  min=span[0];local=[j.bx,j.by];marker=j.bm||'';position=gTravelInitial(gm,j)-min;
 }else if(b&&!opts.start){
  const p=gRailMateWorld(b,local);start=[p[0]-100,p[1]];end=[p[0]+100,p[1]];
 }else if(opts.start&&opts.end)position=Math.hypot(end[0]-start[0],end[1]-start[1])/2;
 gRailMateDraft={jointId:j?.id||null,picking:false,drawStage:j||opts.start?null:'start',drawStart:null,positionTouched:!!j,geometry:null,projection:null,plan:null};
 gRailMateOptions('gRailGuide',gm.bodies.filter(gActiveBody).map(v=>[v.id,gRailMateBodyLabel(v)]),a.id);
 for(const [id,v] of Object.entries({gRailX1:start[0],gRailY1:start[1],gRailX2:end[0],gRailY2:end[1],gRailMin:min,gRailPosition:position,gRailMode:j?'keep':'align'}))gRailMateField(id,v);
 gRailMateSliderOptions(b?.id||'__new');gRailMateMarkerOptions(marker||((local[0]||local[1])?'__custom':'__origin'),local);
 for(const id of ['gRailGuide','gRailSlider','gRailMarker','gRailMin','gRailLocalX','gRailLocalY','gRailPick'])if(ge(id))ge(id).disabled=!!j;
 if(ge('gRailAdvanced'))ge('gRailAdvanced').open=false;
 if(ge('gRailApply'))ge('gRailApply').textContent=j?'Apply Prismatic':'Create Prismatic';
 if(ge('gRailPositionRow'))ge('gRailPositionRow').classList.remove('hidden');
 gRailMateUpdate(false);
}
function gRailMateSliderOptions(value){
 const a=ge('gRailGuide')?.value,j=gRailMateDraft?.jointId;
 const eligible=gm.bodies.filter(b=>gActiveBody(b)&&b.id!==a&&(b.id!=='G'||j));
 gRailMateOptions('gRailSlider',j?eligible.map(b=>[b.id,gRailMateBodyLabel(b)]):[['__new','Create new carriage'],...eligible.map(b=>[b.id,gRailMateBodyLabel(b)])],value);
}
function gRailMateMarkerOptions(value='__origin',local=[0,0]){
 const b=gm.bodies.find(b=>b.id===ge('gRailSlider')?.value);
 const opts=[['__origin','Body origin (0, 0)'],...(b?.markers||[]).map(p=>[p.id,p.id+' · '+gFmt(p.x,3)+', '+gFmt(p.y,3)+' mm']),['__custom','Exact body-local point']];
 gRailMateOptions('gRailMarker',opts,value);
 gRailMateField('gRailLocalX',local[0]);gRailMateField('gRailLocalY',local[1]);
}
function gRailMateRead(){
 const b=gm.bodies.find(b=>b.id===ge('gRailSlider').value),v=ge('gRailMarker').value,p=b?.markers?.find(p=>p.id===v),
  local=p?[p.x,p.y]:v==='__custom'?[gRailMateReadNumber('gRailLocalX'),gRailMateReadNumber('gRailLocalY')]:[0,0];
 return {guide:ge('gRailGuide').value,slider:ge('gRailSlider').value,start:[gRailMateReadNumber('gRailX1'),gRailMateReadNumber('gRailY1')],end:[gRailMateReadNumber('gRailX2'),gRailMateReadNumber('gRailY2')],min:gRailMateReadNumber('gRailMin'),local,marker:p?.id||null,mode:ge('gRailMode').value,position:gRailMateReadNumber('gRailPosition'),jointId:gRailMateDraft.jointId};
}
function gRailMateUpdate(redraw=true){
 const d=gRailMateDraft;if(!d||gTool!=='rail')return;
 const c=gRailMateRead(),b=gm.bodies.find(v=>v.id===c.slider),isNew=c.slider==='__new',
  j=gm.joints.find(v=>v.id===d.jointId), a=gm.bodies.find(v=>v.id===c.guide),keep=!isNew&&c.mode==='keep',pos=!keep;
 d.geometry=null;d.projection=null;d.plan=null;d.target=null;d.anchor=null;
 gRailMateHidden('gRailAttachment',isNew);gRailMateHidden('gRailCustom',c.marker!==null||ge('gRailMarker').value!=='__custom');
 gRailMateHidden('gRailPlacement',isNew);gRailMateHidden('gRailPositionRow',!pos);
 ge('gRailMode').disabled=c.slider==='G';
 ge('gRailPick').disabled=!!j;ge('gRailPick').setAttribute('aria-pressed',String(d.picking));
 ge('gRailPick').textContent=d.picking?'Click link / point…':'Pick existing link / point';
 ge('gRailDraw').setAttribute('aria-pressed',String(!!d.drawStage));
 ge('gRailDraw').textContent=d.drawStage==='end'?'Cancel drawing':'Draw rail on canvas';
 ge('gRailDrawHint').textContent=d.drawStage==='start'?'Click rail start, then end — or enter XY below.':d.drawStage==='end'?'Click the second endpoint to finish the rail.':'Enter exact XY or draw two endpoints.';
 const geometry=ge('gRailGeometry'),projection=ge('gRailProjection'),status=ge('gRailStatus'),apply=ge('gRailApply');
 geometry.textContent='';projection.textContent='';status.textContent='';status.classList.remove('g-travel-warning','g-rail-warn');apply.disabled=true;
 try{
  d.geometry=gRailMateGeometry(c.start,c.end,c.min);const g=d.geometry;
  if(isNew&&!d.positionTouched){c.position=g.length/2;gRailMateField('gRailPosition',c.position)}
  geometry.textContent='Length '+gFmt(g.length,4)+' mm · angle '+gFmt(g.angle,3)+'° · s ∈ ['+gFmt(g.min,4)+', '+gFmt(g.max,4)+'] mm';
  ge('gRailFit').disabled=false;
  const actualLocal=j?[j.bx,j.by]:c.local;
  if(b&&gRailMatePoint(actualLocal)){
   const anchor=gRailMateWorld(b,actualLocal),dx=anchor[0]-g.start[0],dy=anchor[1]-g.start[1],s=dx*g.unit[0]+dy*g.unit[1],gap=-dx*g.unit[1]+dy*g.unit[0];
   d.anchor=anchor;d.projection={s,gap};projection.textContent='Current projection '+gFmt(s,4)+' mm from start · off-axis '+gFmt(Math.abs(gap),4)+' mm.';
  }
  if(!isNew&&pos&&!d.positionTouched&&d.projection){c.position=Math.max(0,Math.min(g.length,d.projection.s));gRailMateField('gRailPosition',c.position)}
  ge('gRailPosition').min='0';ge('gRailPosition').max=String(g.length);ge('gRailProject').disabled=!isNew&&!d.projection;
  if(pos&&Number.isFinite(c.position)&&c.position>=0&&c.position<=g.length)d.target=g.start.map((v,i)=>v+c.position*g.unit[i]);
  if(keep&&d.projection)d.target=g.start.map((v,i)=>v+d.projection.s*g.unit[i]);
  d.plan=gRailMatePlan(gm,c);
  status.textContent='Ready · s = '+gFmt(d.plan.coordinate,4)+' mm.'+
   (pos&&!isNew?' Translation ΔX '+gFmt(d.plan.translation[0],4)+' · ΔY '+gFmt(d.plan.translation[1],4)+' mm.':'')+
   (d.plan.warning?' '+d.plan.warning:'');
  status.classList.toggle('g-rail-warn',!!d.plan.warning);apply.disabled=d.drawStage==='end';
  if(d.drawStage==='end')status.textContent='Click the rail end to finish drawing.';
 }catch(e){
  status.textContent=(e?.message||String(e))+(keep&&d.geometry&&d.projection?' See Advanced → Placement.':'');status.classList.add('g-travel-warning');
  if(!d.geometry){geometry.textContent='Enter two distinct finite endpoints and a valid datum.';ge('gRailFit').disabled=true;ge('gRailProject').disabled=true}
 }
 if(redraw)gRefreshPreview();
}
function gRailMateSyncTool(){
 if(!ge('gRailMatePanel'))return;
 gRailMateHidden('gRailMatePanel',gTool!=='rail'||!gRailMateDraft);
 if(gTool==='rail'&&gRailMateDraft)gRailMateUpdate(false);
}
function gRailMateBounds(){
 if(gTool!=='rail'||!gRailMateDraft)return [];
 const d=gRailMateDraft;if(d.drawStage==='end')return [d.drawStart,gHover].filter(gRailMatePoint);
 return [d.geometry?.start,d.geometry?.end,d.target,d.anchor].filter(gRailMatePoint);
}
function gRailMateOverlay(project){
 const d=gRailMateDraft,g=d?.geometry;
 if(d?.drawStage==='end'&&d.drawStart){
  const a=project(d.drawStart),b=project(gHover||d.drawStart),k=typeof gViewCssScale==='function'?1/Math.max(.1,gViewCssScale()):1,ink='#176f73';
  return '<g data-rail-draw-preview="true" pointer-events="none">'+gSvgLine(a,b,ink,2*k,'stroke-dasharray="6 4"')+gSvgCircle(a,4*k,'#fff',ink,1.4*k)+gSvgCircle(b,4*k,'#fff',ink,1.4*k)+gSvgText([a[0]+8*k,a[1]-12*k],gFmt(gDistance(d.drawStart,gHover||d.drawStart),3)+' mm',ink,12*k)+'</g>';
 }
 if(!g)return '';
 const a=project(g.start),b=project(g.end),k=typeof gViewCssScale==='function'?1/Math.max(.1,gViewCssScale()):1,
  dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
 if(!(len>0))return '';const u=[dx/len,dy/len],n=[-u[1],u[0]],at=(s,y)=>[a[0]+u[0]*s+n[0]*y,a[1]+u[1]*s+n[1]*y],ink='#176f73',dashed='stroke-dasharray="'+5*k+' '+3*k+'"';
 const line=(p,q,c=ink,width=1.3*k,extra='')=>gSvgLine(p,q,c,width,extra);
 let out='<g data-rail-mate-preview="true" pointer-events="none">'+line(at(0,-8*k),at(len,-8*k),ink,2*k,dashed)+line(at(0,8*k),at(len,8*k),ink,2*k,dashed)+line(a,b,ink,.8*k,'stroke-dasharray="2 4"')+line(at(0,-10*k),at(0,10*k))+line(at(len,-10*k),at(len,10*k));
 const tip=len*.67,base=tip-Math.min(len*.2,14*k);out+=line(at(base,4*k),at(tip,0))+line(at(base,-4*k),at(tip,0));
 out+=gDimensionLine(a,b,'L = '+gFmt(g.length,3)+' mm',k,26)+gSvgText(at(0,-15*k),'Start · '+gFmt(g.min,3),ink,10*k)+gSvgText(at(len,-15*k),'End · '+gFmt(g.max,3),ink,10*k,'text-anchor="end"');
 if(d.target&&gRailMatePoint(d.target)){
  const t=project(d.target),p=(x,y)=>[t[0]+u[0]*x+n[0]*y,t[1]+u[1]*x+n[1]*y],
   col=d.plan?ink:'#a66b31',width=Math.min(11*k,len/3);
  out+=gPolygon([p(-width,-7*k),p(width,-7*k),p(width,7*k),p(-width,7*k)],'#d8efed',col,1.4*k,'fill-opacity=".75" stroke-dasharray="4 2"');
  out+=gSvgCircle(t,3*k,'#fff',col,1.3*k);
  if(d.anchor&&gDistance(d.anchor,d.target)>.000001)out+=line(project(d.anchor),t,'#a66b31',1.4*k,'stroke-dasharray="4 3"');
 }
 if(d.picking&&gHover&&gRailMatePoint(gHover)){const p=project(gHover);out+=gSvgCircle(p,5*k,'#fff','#2b73a7',1.6*k)}
 return out+'</g>';
}
function gRailMateClearChoices(){gPending=[];gPopupCallback=null;gClosePopup();if(ge('gChoices'))ge('gChoices').innerHTML=''}
function gRailMateAcceptAttachment(anchor){
 if(!gRailMateDraft||gRailMateDraft.jointId||gTool!=='rail'||!anchor)return;
 const b=gm.bodies.find(v=>v.id===anchor.id);if(!b||!gActiveBody(b)||b.id==='G'||b.id===ge('gRailGuide').value)return;
 gRailMateField('gRailMode','align');gRailMateDraft.positionTouched=false;
 gRailMateField('gRailSlider',anchor.id);gRailMateMarkerOptions(anchor.marker||(anchor.local.every(v=>v===0)?'__origin':'__custom'),anchor.local);
 gRailMateDraft.picking=false;gRailMateDraft.drawStage=null;gRailMateDraft.drawStart=null;gHover=null;gSnapHint=null;gRailMateClearChoices();gRailMateUpdate();
}
function gRailMatePickPoint(w,pick,exact=false){
 const d=gRailMateDraft;if(!d)return;
 if(d.drawStage){
  const p=gSnapWorld(w,exact).slice();
  if(d.drawStage==='start'){d.drawStart=p;d.drawStage='end';gHover=p;gRailMateUpdate();return}
  if(gDistance(d.drawStart,p)<.001){gTell('Ready','Choose a distinct end point (minimum length 0.001 mm).');return}
  const [x1,y1]=d.drawStart,[x2,y2]=p;
  for(const [id,v] of Object.entries({gRailX1:x1,gRailY1:y1,gRailX2:x2,gRailY2:y2}))gRailMateField(id,v);
  d.drawStage=null;d.drawStart=null;d.positionTouched=false;gHover=null;gSnapHint=null;gRailMateUpdate();return;
 }
 if(!d.picking){gTell('Ready','Draw a rail or choose Pick existing link / point.');return}
 const a=ge('gRailGuide').value,allowed=b=>b&&b.id!=='G'&&b.id!==a&&gActiveBody(b);
 const hits=gSnapCandidates(w,'auto').filter(h=>allowed(h.b)&&(!exact&&gSnap&&!gPointerModifiers.ctrl||gDistance(w,h.world)<1e-6));
 let choices=hits.length?hits.filter(h=>h.d<=hits[0].d+3).map(h=>gAnchor(h.b,h.world,h.m)):[];
 if(!choices.length){
  const ref=pick||gPickAt(w);if(ref?.startsWith('body:')){const b=gm.bodies.find(v=>v.id===ref.slice(5));if(allowed(b))choices=[gAnchor(b,w)]}
  if(ref?.startsWith('joint:')){const j=gm.joints.find(v=>v.id===ref.slice(6));choices=[j?.A,j?.B].map(id=>gm.bodies.find(v=>v.id===id)).filter(allowed).map(b=>gAnchor(b,w))}
 }
 if(!choices.length){gTell('Ready','Pick an active moving body, other than the guide.');return}
 if(choices.length===1)gRailMateAcceptAttachment(choices[0]);else gChooseAnchors(choices,gRailMateAcceptAttachment,'Mate which body / marker?');
}
function gRailMatePointerMove(w,e){
 const d=gRailMateDraft;if(d?.drawStage){const snap=gSnapDetails(w);gHover=snap.world;gSnapHint=snap;gHoveredPick=null;gHUD(e,d.drawStage==='start'?'Rail start':'Rail end',snap.kind);gRefreshPreview();return}
 if(!d?.picking){gHoveredPick=null;gHover=null;gSnapHint=null;gHUD(e,null);return}
 const a=ge('gRailGuide').value,hits=gSnapCandidates(w,'auto').filter(h=>h.b.id!=='G'&&h.b.id!==a&&gActiveBody(h.b)&&(!gPointerModifiers.ctrl&&gSnap||gDistance(w,h.world)<1e-6)),h=hits[0];
 gHover=h?h.world.slice():w.slice();gSnapHint=h?{world:gHover,kind:h.kind,hits,body:h.b.name}:null;gHoveredPick=h?'body:'+h.b.id:null;
 gHUD(e,'Pick link / point',h?.b.name||'Select a body or marker');gRefreshPreview();
}
function gRailMateCommit(){
 if(gTool!=='rail'||!gRailMateDraft||gRailMateDraft.drawStage==='end')return false;
 let plan;try{plan=gRailMatePlan(gm,gRailMateRead())}catch(e){gRailMateUpdate();gTell('Failed',e.message);return false}
 const edit=!!gRailMateDraft.jointId;
 gm=plan.candidate;gSelected='joint:'+plan.joint.id;gClearSelectionGroup();gEditorMode('select',false,true);
 gInvalidate((edit?'Updated ':'Created ')+plan.joint.name+' · rail '+gFmt(plan.length,4)+' mm · s = '+gFmt(plan.coordinate,4)+' mm.'+(plan.warning?' '+plan.warning:''));
 gSetSidebar('properties');return true;
}
function gBindRailMate(){
 if(!ge('gRailMatePanel'))return;
 const on=(id,type,fn)=>{const el=ge(id);if(el)el.addEventListener(type,fn)};
 const clearDraw=()=>{const d=gRailMateDraft;if(!d)return;gRailMateClearChoices();d.drawStage=null;d.drawStart=null;gHover=null;gSnapHint=null};
 on('gRailDraw','click',()=>{const d=gRailMateDraft;if(!d)return;const completing=d.drawStage==='end';clearDraw();d.picking=false;if(!completing)d.drawStage='start';gRailMateUpdate()});
 on('gRailBack','click',()=>gEditorMode('select',false));
 on('gRailGuide','change',()=>{gRailMateClearChoices();const prev=ge('gRailSlider').value;gRailMateSliderOptions(prev);if(ge('gRailSlider').value!==prev){gRailMateMarkerOptions();gRailMateField('gRailMode','align');gRailMateDraft.positionTouched=false}gRailMateUpdate()});
 on('gRailSlider','change',()=>{gRailMateMarkerOptions();clearDraw();gRailMateDraft.picking=false;gRailMateDraft.positionTouched=false;gRailMateField('gRailMode','align');gRailMateUpdate()});
 for(const id of ['gRailX1','gRailY1','gRailX2','gRailY2','gRailMin','gRailLocalX','gRailLocalY'])on(id,'input',()=>{clearDraw();gRailMateUpdate()});
 on('gRailPosition','input',()=>{clearDraw();if(gRailMateDraft)gRailMateDraft.positionTouched=true;gRailMateUpdate()});
 on('gRailMarker','change',()=>{gRailMateClearChoices();gRailMateUpdate()});
 on('gRailMode','change',()=>{if(gRailMateDraft)gRailMateDraft.positionTouched=false;gRailMateUpdate()});
 on('gRailProject','click',()=>{if(!gRailMateDraft)return;gRailMateDraft.positionTouched=false;gRailMateUpdate()});
 on('gRailPick','click',()=>{if(!gRailMateDraft||gRailMateDraft.jointId)return;clearDraw();gRailMateDraft.picking=!gRailMateDraft.picking;gRailMateUpdate()});
 on('gRailFit','click',()=>gFit());on('gRailApply','click',gRailMateCommit);
}
