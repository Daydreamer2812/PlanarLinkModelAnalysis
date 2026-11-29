"use strict";
/* V13 orthographic mechanism schematic. Linework and hit geometry share a single
   projected boundary; symbol size is fixed in CSS pixels rather than viewBox units.
   All geometry is visual only. Constraints, topology and model dimensions are unchanged. */
// Neutral component-role palette. The darker carriage and plate are distinguishable
// from straight link webs without assigning arbitrary rainbow colours to body IDs.
const gLinkFill='#CBD8D8',gPlateFill='#B2C6C5',gCarriageFill='#93AEAF',gProfileFill='#C6D4D1';
const gPartInk='#34474B',gGuideInk='#718285',gDriverInk='#295B8B';
const gSvgLine=(a,b,col='#7891a3',sw=1,more='')=>'<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+col+'" stroke-width="'+sw+'" '+more+'/>';
const gSvgCircle=(a,r,fill,stroke,sw=1,more='')=>'<circle cx="'+a[0]+'" cy="'+a[1]+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'" '+more+'/>';
const gSvgText=(a,t,c='#405568',size=12,more='')=>'<text x="'+a[0]+'" y="'+a[1]+'" fill="'+c+'" font-size="'+size+'" font-family="Segoe UI,Arial,sans-serif" pointer-events="none" '+more+'>'+gEsc(t)+'</text>';
function gHull(points){
 const p=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]),cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
 if(p.length<3)return p;let lo=[],hi=[];
 for(const a of p){while(lo.length>=2&&cross(lo.at(-2),lo.at(-1),a)<=1e-6)lo.pop();lo.push(a)}
 for(const a of p.slice().reverse()){while(hi.length>=2&&cross(hi.at(-2),hi.at(-1),a)<=1e-6)hi.pop();hi.push(a)}
 return lo.slice(0,-1).concat(hi.slice(0,-1));
}
function gScreenDistance(p,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den)):0;
 return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);
}
function gInsidePolygon(p,poly){
 let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[i],b=poly[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside
 }return inside;
}
function gLineRectHit(a,b,x,y,w,h){
 // Liang–Barsky segment/AABB clipping, used only for annotation avoidance.
 const dx=b[0]-a[0],dy=b[1]-a[1],ps=[-dx,dx,-dy,dy],qs=[a[0]-x,x+w-a[0],a[1]-y,y+h-a[1]];
 let lo=0,hi=1;
 for(let i=0;i<4;i++){if(Math.abs(ps[i])<1e-12){if(qs[i]<0)return false;continue}
 const t=qs[i]/ps[i];if(ps[i]<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);if(lo>hi)return false}
 return true;
}
function gFeatureRectHit(o,x,y,w,h,pad=0){
 const inside=p=>p[0]>=x-pad&&p[0]<=x+w+pad&&p[1]>=y-pad&&p[1]<=y+h+pad;
 if(o.kind==='polygon'){
  if(o.poly.some(inside))return true;
  if([[x-pad,y-pad],[x+w+pad,y-pad],[x+w+pad,y+h+pad],[x-pad,y+h+pad]].some(p=>gInsidePolygon(p,o.poly)))return true;
  return o.poly.some((v,i)=>gLineRectHit(v,o.poly[(i+1)%o.poly.length],x-pad,y-pad,w+pad*2,h+pad*2));
 }
 if(o.kind==='segment'){const p=o.r+pad;return gLineRectHit(o.a,o.b,x-p,y-p,w+p*2,h+p*2)}
 return false;
}
function gPolygon(poly,fill,stroke,sw,more=''){
 return '<polygon points="'+poly.map(v=>v.join(',')).join(' ')+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'" stroke-linejoin="miter" '+more+'/>';
}
function gOrientedFrame(origin,u,n){
 return (x,y)=>[origin[0]+u[0]*x+n[0]*y,origin[1]+u[1]*x+n[1]*y];
}
// Flat machined web with circular pin lugs. Sampled arcs form the exact same
// polygon used for hit testing; there is no independent decorative outline.
function gBarPlate(a,b,k){
 const len=gDistance(a,b),u=len>1e-10?[(b[0]-a[0])/len,(b[1]-a[1])/len]:[1,0],n=[-u[1],u[0]],at=gOrientedFrame(a,u,n);
 const r=8.1*k,w=4.25*k,alpha=.72;
 if(len<4*r)return gHull([a,b].flatMap(p=>Array.from({length:20},(_,i)=>[p[0]+r*Math.cos(i*Math.PI/10),p[1]+r*Math.sin(i*Math.PI/10)])));
 const arc=(cx,t0,t1)=>Array.from({length:19},(_,i)=>{const t=t0+(t1-t0)*i/18;return [cx+r*Math.cos(t),r*Math.sin(t)]});
 const jog=Math.min(r*1.65,len*.27);
 return [...arc(0,-alpha,-2*Math.PI+alpha),[jog,w],[len-jog,w],...arc(len,Math.PI-alpha,-Math.PI+alpha),[len-jog,-w],[jog,-w]].map(v=>at(...v));
}
// V21 analysis symbols use CSS-pixel geometry and the same hit primitives as
// drawing. A motion arrow denotes the POSITIVE coordinate of a prescribed
// driver, not the instantaneous sign of velocity (which may reverse).
const gMotionInk='#295B8B',gAppliedInk='#A23E35',gPassiveInk='#695A77',gResultInk='#236F5F';
function gGlyphGroup(key,kind,content){
 return '<g class="g-object g-load-object g-analysis-glyph g-glyph-'+kind+'" data-glyph-kind="'+kind+'" data-gpick="'+gEsc(key)+'" pointer-events="none">'+content+'</g>';
}
function gGlyphHit(hit,key,a,b,k,priority=1){
 if(hit)hit.push({key,kind:'segment',a,b,r:2.3*k,priority,overlayOnly:true});
}
function gGlyphPolyline(key,pts,k,ink,hit,{dash='',width=1.7,priority=1}={}){
 for(let i=1;i<pts.length;i++)gGlyphHit(hit,key,pts[i-1],pts[i],k,priority);
 return '<polyline class="g-load-stroke" points="'+pts.map(x=>x.join(',')).join(' ')+'" fill="none" stroke="'+ink+'" stroke-width="'+width*k+'" stroke-linecap="round" stroke-linejoin="round"'+(dash?' stroke-dasharray="'+dash+'"':'')+'/>';
}
function gGlyphHead(key,tip,u,k,ink,hit,{open=false,size=7,priority=1}={}){
 const h=size*k,w=h*.53,n=[-u[1],u[0]],base=[tip[0]-h*u[0],tip[1]-h*u[1]],a=[base[0]+w*n[0],base[1]+w*n[1]],b=[base[0]-w*n[0],base[1]-w*n[1]];
 if(open)return gGlyphPolyline(key,[a,tip,b],k,ink,hit,{width:1.7,priority});
 if(hit)hit.push({key,kind:'polygon',poly:[tip,a,b],priority,overlayOnly:true});
 return '<polygon class="g-load-fill" points="'+[tip,a,b].map(p=>p.join(',')).join(' ')+'" fill="'+ink+'"/>';
}
function gGlyphArrow(key,a,u,len,k,ink,hit,{open=false,dash='',width=1.7,priority=1}={}){
 const n=Math.hypot(...u);if(!(n>0)||!Number.isFinite(n)||!(len>0))return {html:'',tip:a};
 u=u.map(v=>v/n);const tip=[a[0]+u[0]*len*k,a[1]+u[1]*len*k],size=Math.min(8,len*.4),end=open?tip:[tip[0]-u[0]*size*k,tip[1]-u[1]*size*k];
 return {html:gGlyphPolyline(key,[a,end],k,ink,hit,{dash,width,priority})+gGlyphHead(key,tip,u,k,ink,hit,{open,size,priority}),tip};
}
function gGlyphArc(key,a,r,start,end,k,ink,hit,{open=false,dash='',width=1.7,priority=1}={}){
 // A sampled centerline is exactly the polyline that is drawn and tested.
 const rr=r*k,pts=Array.from({length:25},(_,i)=>{
  const t=start+(end-start)*i/24;return [a[0]+rr*Math.cos(t),a[1]+rr*Math.sin(t)];
 }),s=Math.sign(end-start),u=[-s*Math.sin(end),s*Math.cos(end)],tip=pts.at(-1);
 return gGlyphPolyline(key,pts,k,ink,hit,{dash,width,priority})+gGlyphHead(key,tip,u,k,ink,hit,{open,size:7,priority});
}
function gGlyphLabelWidth(s,k){return (Array.from(String(s)).reduce((w,c)=>w+(/[WM]/.test(c)?10:/[ijlI1.,:;' ]/.test(c)?3.5:/[A-Z]/.test(c)?7:c.codePointAt(0)>255?9:6),3))*k}
function gGlyphCaption(key,base,s,k,ink,hit,{W=typeof gCanvasW==='number'?gCanvasW:900,H=typeof gCanvasH==='number'?gCanvasH:480,priority=10,offsets=null}={}){
 const label=String(s),w=gGlyphLabelWidth(label,k),h=12*k,candidates=offsets||[[6,-8],[-6-w/k,-8],[6,16],[-6-w/k,16],[6,-23],[-6-w/k,-23]];
 let chosen=null,score=Infinity;
 for(const [dx,dy] of candidates){
  const x=base[0]+dx*k,y=base[1]+dy*k-h,b={x,y,w,h};let a=0;
  if(x<3*k||y<2*k||x+w>W-3*k||y+h>H-2*k)a+=1e4;
  if(hit)for(const o of hit){
   if(o.labelOnly){if(x<o.x+o.w+2*k&&x+w+2*k>o.x&&y<o.y+o.h+2*k&&y+h+2*k>o.y)a+=120}
   else if(o.key!==key&&gFeatureRectHit(o,x,y,w,h,k))a+=12;
  }
  if(a<score){score=a;chosen=b}if(!a)break;
 }
 if(!chosen)return '';
 const {x,y}=chosen;
 // Label-only hits are not geometric construction/snap targets.
 if(hit)hit.push({key,kind:'rect',x,y,w,h,priority,labelOnly:true,overlayOnly:true});
 return gSvgText([x,y+h*.83],label,ink,10.5*k,'class="g-load-label" font-weight="600" paint-order="stroke fill" stroke="#fff" stroke-width="'+3*k+'" stroke-linejoin="round"');
}
function gMotionGlyph(m,l,q,j,project,k,hit,preview,labels,W,H){
 const key='drive:'+j.id,a=project(gWorld(gPose(l,q,j.B),j.bx,j.by)),dash=5*k+' '+2.5*k;let shape='',center;
 if(j.type==='R'){
  shape=gGlyphArc(key,a,19,-.13*Math.PI,-.87*Math.PI,k,gMotionInk,hit,{open:true,dash});
  center=[a[0],a[1]-19*k];
 }else{
  const t=gPose(l,q,j.A)[2]+j.axis*GDEG,u=[Math.cos(t),-Math.sin(t)],n=[-u[1],u[0]],at=gOrientedFrame(a,u,n);
  shape=gGlyphArrow(key,at(-18*k,-20*k),u,36,k,gMotionInk,hit,{open:true,dash}).html;
  center=at(0,-20*k);
 }
 if(!preview&&labels)shape+=gGlyphCaption(key,center,(j.type==='R'?'θ(t)':'s(t)')+' '+j.id,k,gMotionInk,hit,{W,H});
 return gGlyphGroup(key,j.type==='R'?'motion-r':'motion-p',shape);
}
function gPassiveJointGlyph(kind,j,l,q,project,k,hit,labels=true){
 const ref=kind+':'+j.id,a=project(gWorld(gPose(l,q,j.B),j.bx,j.by)),t=j.type==='P'?gPose(l,q,j.A)[2]+j.axis*GDEG:0,u=[Math.cos(t),-Math.sin(t)],n=[-u[1],u[0]],at=gOrientedFrame(a,u,n);
 const offset=kind==='spring'?[-37,25]:kind==='resistance'?[37,25]:[37,-25],p=at(offset[0]*k,offset[1]*k),v=gOrientedFrame(p,u,n),ink=gPassiveInk;
 // Drafting leader: denotes attached joint, not a second force or connector.
 let shape=gSvgLine(a,p,ink,.8*k,'stroke-dasharray="'+2*k+' '+4*k+'" opacity=".6"');
 const path=(xy,width=1.6)=>gGlyphPolyline(ref,xy.map(vv=>v(vv[0]*k,vv[1]*k)),k,ink,hit,{width});
 if(kind==='spring'){
  shape+=path([[-14,0],[-10,0],[-8,-5],[-4,5],[0,-5],[4,5],[8,-5],[10,0],[14,0]]);
 }else if(kind==='resistance'){
  // Dashpot symbol; represents combined generalized friction/viscous resistance.
  shape+=path([[-14,0],[-7,0],[-7,-5],[7,-5],[7,5],[-7,5],[-7,0]])+path([[14,0],[2,0],[2,-4]])+path([[2,0],[2,4]]);
 }else{
  shape+=path([[-8,-6],[-8,6]])+path([[8,-6],[8,6]])+path([[-4,0],[4,0]])+path([[-4,-3],[-8,0],[-4,3]])+path([[4,-3],[8,0],[4,3]]);
 }
 if(labels)shape+=gGlyphCaption(ref,p,(kind==='spring'?'Spring':kind==='resistance'?'Resistance':'Limit')+' '+j.id,k,ink,hit,{});
 return gGlyphGroup(ref,kind,shape);
}
function gGlyphLegend(m,W,H,k){
 // A small viewport key; no hit regions, no preference or model mutation.
 // Actual arrow lengths are screen-space, never a physical scale.
 if(W/k<570||H/k<210)return '';
 const p=m.physics||{},entries=[];
 if(gDriveList(m).length)entries.push({label:'Motion (+ axis)',kind:'motion',w:118,ink:gMotionInk});
 const visible=typeof gShowLoads==='undefined'||gShowLoads;
 if(visible&&(p.loads?.some(d=>!gIsSuppressed(m,'load:'+d.id))||p.efforts?.some(d=>!gIsSuppressed(m,'effort:'+d.joint))))entries.push({label:'Applied load',kind:'force',w:106,ink:gAppliedInk});
 if(visible&&[['spring','springs','joint'],['resistance','resistances','joint'],['stop','stops','joint'],['connector','connectors','id'],['contact','contacts','id']].some(([kind,attr,id])=>p[attr]?.some(d=>!gIsSuppressed(m,kind+':'+d[id]))))entries.push({label:'Passive element',kind:'passive',w:123,ink:gPassiveInk});
 if(visible&&typeof gEngineeringVectors==='string'&&gEngineeringVectors!=='none')entries.push({label:'Result vector',kind:'result',w:105,ink:gResultInk});
 if(!entries.length)return '';
 const total=entries.reduce((s,e)=>s+e.w,0)*k,y=19*k;let x=W-total-14*k;
 if(x<152*k)return '';
 let html='<rect x="'+(x-5*k)+'" y="'+(y-11*k)+'" width="'+(total+8*k)+'" height="'+(20*k)+'" fill="#fff" fill-opacity=".92" stroke="#dce2e4" stroke-width="'+.7*k+'"/>';
 for(const e of entries){
  const a=[x+3*k,y],ink=e.ink;
  if(e.kind==='passive')html+=gGlyphPolyline('',[[a[0],y],[a[0]+4*k,y-3*k],[a[0]+8*k,y+3*k],[a[0]+12*k,y-3*k],[a[0]+16*k,y]],k,ink,null);
  else html+=gGlyphArrow('',a,[1,0],18,k,ink,null,{open:e.kind==='motion',dash:e.kind==='motion'?4*k+' '+2*k:e.kind==='result'?2*k+' '+2*k:''}).html;
  html+=gSvgText([x+26*k,y+3.4*k],e.label,'#52616A',10*k);x+=e.w*k;
 }
 return '<g class="g-glyph-legend" pointer-events="none">'+html+'</g>';
}

function gSceneGeometry(m,l,q,project,options={}){
 const {preview=false,labels=true,W=900,H=480}=options;
 const bodies=gActiveBodies(m),activeJoints=gActiveJoints(m);
 // A 13px lug remains 13px whether the SVG is rendered at 900px or 4K.
 const r=!preview&&typeof ge==='function'?ge('gDrawing')?.getBoundingClientRect?.():null;
 const k=preview?.76:r&&r.width>10&&r.height>10?1/Math.max(.125,Math.min(r.width/W,r.height/H)):1;
 const hit=[],pins=[],boxes=[],labelsPending=[],guides=[],movingGuides=[],links=[],joints=[],motions=[],text=[];
 const sw=1.38*k,line=gSvgLine,circle=gSvgCircle,label=gSvgText,world=(id,x,y)=>project(gWorld(gPose(l,q,id),x,y));
 const group=(key,body,cls='')=>'<g class="g-object '+(key.startsWith('body:')?'g-body-object':'g-joint-object')+(cls?' '+cls:'')+'" data-gpick="'+gEsc(key)+'" pointer-events="none"><g class="g-shape">'+body+'</g></g>';
 const unique=arr=>arr.filter((p,i)=>!arr.slice(0,i).some(v=>gDistance(p,v)<.1*k));
 const addPoint=(key,p,r,priority)=>{hit.push({key,kind:'point',p,r,priority});pins.push(p)};
 const addSegment=(key,a,b,r,priority)=>hit.push({key,kind:'segment',a,b,r,priority});
 const addPoly=(key,poly,priority)=>hit.push({key,kind:'polygon',poly,priority});
 const paint=(b,fallback)=>gAssetColor(b)||fallback;
 const customPaint=b=>gAssetColor(b)?'data-custom-color="true" style="--g-body-fill:'+gAssetColor(b)+'"':'';
 const surface=(poly,fill,more='')=>gPolygon(poly,fill,gPartInk,sw,'class="g-part-surface" '+more);
 const edge=(a,b,col=gPartInk,w=sw,more='')=>line(a,b,col,w,'class="g-part-edge" '+more);
 const bore=(p,size=3.5*k)=>circle(p,size+1.7*k,'#DFE6EA',gGuideInk,.78*k,'class="g-part-hole"')+circle(p,size,'#fff',gPartInk,.95*k,'class="g-part-hole"');
 const datum=p=>circle(p,2.7*k,'#fff',gGuideInk,.9*k,'class="g-part-hole"')+line([p[0]-4.8*k,p[1]],[p[0]+4.8*k,p[1]],gGuideInk,.65*k)+line([p[0],p[1]-4.8*k],[p[0],p[1]+4.8*k],gGuideInk,.65*k);
 const anchorMap=new Map(bodies.map(b=>[b.id,gMarkers(b).map(p=>[p.x,p.y])]));
 for(const j of activeJoints){
  if(j.type!=='P'||j.A!=='G')anchorMap.get(j.A)?.push([j.ax,j.ay]);
  anchorMap.get(j.B)?.push([j.bx,j.by]);
  pins.push(world(j.A,j.ax,j.ay),world(j.B,j.bx,j.by));
 }
 // Ground symbols: a stationary bracket and machined/datum face, not another moving link.
 const groundLoc=unique((anchorMap.get('G')||[]).map(p=>world('G',...p)));
 for(const p of groundLoc){
  const isPivot=activeJoints.some(j=>j.type!=='P'&&(j.A==='G'&&gDistance(p,world('G',j.ax,j.ay))<k||j.B==='G'&&gDistance(p,world('G',j.bx,j.by))<k));
  const isGuide=activeJoints.some(j=>j.type==='P'&&j.A==='G'&&gDistance(p,world('G',j.ax,j.ay))<k);
  const at=(x,y)=>[p[0]+x*k,p[1]+y*k];let part='';
  if(isPivot){
   const poly=[at(-4,3),at(-15,17),at(15,17),at(4,3)];
   part=surface(poly,'#DBE2E6')+edge(at(-19,18),at(19,18),gGuideInk,1.2*k);
   for(let u=-17;u<=17;u+=6)part+=edge(at(u,19),at(u-4,24),'#8E9AA2',.85*k);
   addPoly('body:G',poly,3);addSegment('body:G',at(-17,18),at(17,18),.7*k,3);
  }else if(!isGuide)part=bore(p,3.4*k)+edge(at(-7,0),at(7,0),gGuideInk,.75*k)+edge(at(0,-7),at(0,7),gGuideInk,.75*k);
  if(part)guides.push(group('body:G',part,'g-ground-object'));
  if(!isGuide||isPivot)addPoint('body:G',p,5*k,3);
 }
 // Prismatic guides. Fixed rails are represented by twin rail strips; an attached
 // guide is represented by a rigid slotted plate. Their ends are schematic, not travel limits.
 for(const j of activeJoints.filter(j=>j.type==='P')){
  const a=gPose(l,q,j.A),pa=world(j.A,j.ax,j.ay),pb=world(j.B,j.bx,j.by),t=a[2]+j.axis*GDEG,u=[Math.cos(t),-Math.sin(t)],n=[-u[1],u[0]],at=gOrientedFrame(pa,u,n);
  const s=options.scale||1,localInitial=gWorld(gPose(l,l.q0,j.B),j.bx,j.by),baseInitial=gWorld(gPose(l,l.q0,j.A),j.ax,j.ay),ta=gPose(l,l.q0,j.A)[2]+j.axis*GDEG,d0=GL*((localInitial[0]-baseInitial[0])*Math.cos(ta)+(localInitial[1]-baseInitial[1])*Math.sin(ta));
  const d=((pb[0]-pa[0])*u[0]+(pb[1]-pa[1])*u[1])/Math.max(1e-12,s);
  const span=Array.isArray(j.visualGuide)?j.visualGuide:[Math.min(-35,d0-45,d-25),Math.max(35,d0+45,d+25)],start=span[0]*s,end=span[1]*s;
  const fixed=j.A==='G',outer=(fixed?10:12)*k,inner=(fixed?6.7:7.2)*k,key=fixed||bodies.some(b=>b.id===j.A&&b.kind==='profile')?'joint:'+j.id:'body:'+j.A;
  const rect=(x1,x2,y1,y2)=>[at(x1,y1),at(x2,y1),at(x2,y2),at(x1,y2)];
  let rail='',railBody=fixed?null:bodies.find(b=>b.id===j.A);
  if(!fixed&&activeJoints.some(p=>p.type==='P'&&p.B===j.A)){
   // A slotted member that rides another rail has a crosshead housing. The
   // opened central slot remains visible and the actual P/R joint centers are untouched.
   for(const sign of [-1,1]){
    const ymin=Math.min(sign*inner,sign*(outer+4*k)),ymax=Math.max(sign*inner,sign*(outer+4*k)),poly=rect(-9*k,9*k,ymin,ymax);
    rail+=gPolygon(poly,paint(railBody,gCarriageFill),gGuideInk,sw,'class="g-part-surface" '+customPaint(railBody));addPoly(key,poly,2);
   }
  }
  for(const sign of [-1,1]){
   const poly=rect(start,end,Math.min(sign*inner,sign*outer),Math.max(sign*inner,sign*outer));
   rail+=gPolygon(poly,paint(railBody,fixed?'#BAC8D1':gPlateFill),gGuideInk,sw,'class="g-part-surface" '+customPaint(railBody));addPoly(key,poly,fixed?4:2);
  }
  // End caps make the finite guide visible without hiding its axis or slider carriage.
  for(const e of [start,end]){
   const w=1.8*k,poly=rect(e-w,e+w,-outer,outer);
   rail+=gPolygon(poly,paint(railBody,fixed?'#A9B7C1':gCarriageFill),gGuideInk,.95*k,'class="g-part-surface" '+customPaint(railBody));addPoly(key,poly,fixed?4:2);
  }
  rail+=line(at(start,0),at(end,0),'#9BA8B0',.75*k,'stroke-dasharray="'+(10*k)+' '+(4*k)+' '+(2*k)+' '+(4*k)+'" class="g-centerline"');
  if(fixed){
   // Two hatched mounting faces identify which guide is attached to ground.
   for(const f of [.15,.85]){const x=start+(end-start)*f;
    rail+=edge(at(x-8*k,outer+3*k),at(x+8*k,outer+3*k),gGuideInk,.9*k);
    for(let i=-6;i<=6;i+=6)rail+=edge(at(x+i*k,outer+3*k),at(x+(i-3)*k,outer+7*k),'#8E9AA2',.75*k);
   }
  }
  // The visible rail area and its center axis identify the same joint for selection.
  addSegment(key,at(start,0),at(end,0),outer,4);
  (fixed?guides:movingGuides).push(group(key,rail,'g-guide-object'));
 }
 // Moving solids are flat, chamfered CAD profiles. Their envelope is schematic;
 // all bores and center marks are positioned exactly on the model's anchors.
 for(const b of bodies){
  if(b.id==='G')continue;
  const key='body:'+b.id,a=gPose(l,q,b.id),o=project(a),p=unique([o,...(anchorMap.get(b.id)||[]).map(v=>world(b.id,...v))]),slot=activeJoints.some(j=>j.type==='P'&&j.A===b.id);
  const carriage=activeJoints.some(j=>j.type==='P'&&j.B===b.id);
  const rCenters=activeJoints.filter(j=>j.type==='R').flatMap(j=>j.A===b.id?[world(b.id,j.ax,j.ay)]:j.B===b.id?[world(b.id,j.bx,j.by)]:[]),isPin=v=>rCenters.some(c=>gDistance(c,v)<.2*k);
  // A profile is actual user-specified outline geometry, unlike the schematic
  // thickness of the pre-defined bars. Render its simple polygon verbatim,
  // including re-entrant corners; neither marker locations nor prismatic guides
  // can inflate its boundary or create a fictitious solid in a concavity.
  const profile=b.kind==='profile'&&Array.isArray(b.outline)&&b.outline.length>=3,asset=gAssetOutline(b),outline=asset||(profile?b.outline:null);
  let shape='';
  if(outline){
   const poly=outline.map(v=>world(b.id,...v));
   shape+=surface(poly,paint(b,gProfileFill),[asset?'data-visual-asset="true"':'data-profile="true"',customPaint(b)].join(' '));addPoly(key,poly,2);
   // Keep the actual physical boundary visible if a separate graphic overlays it.
   if(asset&&profile)shape+=gPolygon(b.outline.map(v=>world(b.id,...v)),'none',gGuideInk,.9*k,'data-physical-outline="true" stroke-dasharray="'+(4*k)+' '+(3*k)+'"');
   for(const v of p){shape+=isPin(v)?bore(v):datum(v);addPoint(key,v,4.8*k,2)}
  }else if(p.length===1){
   if(!slot){
    const u=[Math.cos(a[2]),-Math.sin(a[2])],n=[-u[1],u[0]],at=gOrientedFrame(o,u,n),cx=15*k,cy=11*k,c=2.5*k,poly=[[-cx+c,-cy],[cx-c,-cy],[cx,-cy+c],[cx,cy-c],[cx-c,cy],[-cx+c,cy],[-cx,cy-c],[-cx,-cy+c]].map(v=>at(...v));
    shape+=surface(poly,paint(b,carriage?gCarriageFill:gPlateFill),customPaint(b));
    // Carriage lips distinguish a slide block from a free-standing pivot/point.
    if(carriage){
     shape+=edge(at(-10*k,-7.5*k),at(10*k,-7.5*k),gGuideInk,.8*k)+edge(at(-10*k,7.5*k),at(10*k,7.5*k),gGuideInk,.8*k);
    }
    shape+=isPin(o)?bore(o):datum(o);addPoly(key,poly,2);addPoint(key,o,5*k,2);
   }
  }else{
   const hull=gHull(p),area=hull.length>=3?Math.abs(hull.reduce((s,a,i)=>{const b=hull[(i+1)%hull.length];return s+a[0]*b[1]-a[1]*b[0]},0))/2:0;
   let poly;
   if(area>25*k*k){
    // Offset the anchor hull to form a coherent gusseted plate rather than a thick outline.
    poly=gHull(p.flatMap(v=>Array.from({length:16},(_,i)=>[v[0]+7.8*k*Math.cos(i*Math.PI/8),v[1]+7.8*k*Math.sin(i*Math.PI/8)])));
   }else{
    let a=p[0],z=p[1],dist=0;for(const x of p)for(const y of p){const d=gDistance(x,y);if(d>dist){a=x;z=y;dist=d}}
    poly=gBarPlate(a,z,k);
   }
   shape+=surface(poly,paint(b,area>25*k*k?gPlateFill:gLinkFill),customPaint(b));addPoly(key,poly,2);
   for(const v of p){shape+=bore(v);addPoint(key,v,5*k,2)}
  }
  if(shape)links.push(group(key,shape));
  const center=outline?o:p.reduce((z,v)=>[z[0]+v[0]/p.length,z[1]+v[1]/p.length],[0,0]);
  if(labels&&!preview)labelsPending.push({key,t:b.name,base:center,priority:2});
 }
 for(const j of activeJoints){
  const key='joint:'+j.id,pa=world(j.A,j.ax,j.ay),pb=world(j.B,j.bx,j.by),driver=gDriveList(m).some(d=>d.joint===j.id),ink=driver?gDriverInk:gPartInk;
  let h='';
  if((j.type==='R'||j.type==='F')&&gDistance(pa,pb)>1.1*k)h+=line(pa,pb,'#b54c48',1.1*k,'stroke-dasharray="'+(4*k)+' '+(3*k)+'"');
  if(j.type==='R'){
   h+=circle(pb,4.5*k,'#fff',ink,1.4*k,'class="g-joint-symbol"')+circle(pb,1.45*k,ink,'none',0,'class="g-joint-center"');
   if(driver)h+=circle(pb,7.4*k,'none',ink,.95*k,'class="g-joint-driver"');
   addPoint(key,pb,5.5*k,0);if(gDistance(pa,pb)>1.1*k)addPoint(key,pa,5.5*k,0);
  }else if(j.type==='F'){
   const v=(x,y)=>[pb[0]+x*k,pb[1]+y*k],poly=[v(-5,-5),v(5,-5),v(5,5),v(-5,5)];
   h+=gPolygon(poly,'#fff',ink,1.3*k,'class="g-joint-symbol"')+line(v(-3,-3),v(3,3),ink,k,'class="g-joint-symbol"')+line(v(-3,3),v(3,-3),ink,k,'class="g-joint-symbol"');
   addPoint(key,pb,6*k,0);addPoint(key,pa,6*k,0);
  }else{
   // A pair of open brackets denotes a linear constraint. It deliberately leaves
   // the center visible when a revolute pin shares the very same carriage.
   const t=gPose(l,q,j.A)[2]+j.axis*GDEG,u=[Math.cos(t),-Math.sin(t)],n=[-u[1],u[0]],at=gOrientedFrame(pb,u,n);
   for(const sign of [-1,1]){
    const pts=[at(-5.8*k,sign*4*k),at(-5.8*k,sign*6.2*k),at(5.8*k,sign*6.2*k),at(5.8*k,sign*4*k)];
    h+='<polyline points="'+pts.map(v=>v.join(',')).join(' ')+'" fill="none" stroke="'+ink+'" stroke-width="'+1.25*k+'" class="g-joint-symbol"/>';
   }
   if(driver){
    h+=line(at(-10*k,0),at(-7*k,0),ink,1.25*k,'class="g-joint-driver"')+line(at(7*k,0),at(10*k,0),ink,1.25*k,'class="g-joint-driver"');
   }
   addPoint(key,pb,7*k,0);
  }
  // A selection ring marks the actual joint center; it never moves or participates in picking.
  h+=circle(pb,10.8*k,'none','#0068AD',1.8*k,'class="g-selection-ring"');
  joints.push(group(key,h,driver?'g-driven-joint':''));
  if(driver)motions.push(gMotionGlyph(m,l,q,j,project,k,hit,preview,labels,W,H));
  if(labels&&!preview&&options.jointLabels)labelsPending.push({key,t:j.id,base:pb,priority:1});
 }
 // Labels are ordinary drafting annotations, never DOM-selectable text or pill
 // badges. Keep their anchor and labels away from pin centers and filled shapes.
 const placeLabel=({key,t,base,priority})=>{
  if(base[0]<0||base[0]>W||base[1]<0||base[1]>H)return;
  const short=t.length>30?t.slice(0,29)+'…':t,size=11.5*k,w=Math.max(20*k,Array.from(short).reduce((s,c)=>s+(/[WM]/.test(c)?10:/[ijlI1.,:;' ]/.test(c)?3.8:/[A-Z]/.test(c)?7.7:c.codePointAt(0)>255?12:6.6),4)*k),h=15*k;
  const spots=[[0,-18],[0,18],[24,-12],[-24,-12],[24,12],[-24,12],[0,-31],[0,31],[40,-20],[-40,-20],[40,20],[-40,20]];
  let chosen=null,score=Infinity;
  for(const [dx,dy] of spots){
   const x=base[0]+dx*k-w/2,y=base[1]+dy*k-h/2,b={x,y,w,h};
   if(x<4*k||y<3*k||x+w>W-4*k||y+h>H-3*k)continue;
   let s=Math.hypot(dx,dy)*.02;
   for(const p of pins)if(p[0]>x-5*k&&p[0]<x+w+5*k&&p[1]>y-4*k&&p[1]<y+h+4*k)s+=80;
   for(const p of [...boxes,...hit.filter(o=>o.labelOnly&&o.overlayOnly)])if(x<p.x+p.w+3*k&&x+w+3*k>p.x&&y<p.y+p.h+3*k&&y+h+3*k>p.y)s+=180;
   // Test label corners and midpoints against actual part polygons.
   for(const o of hit)if(gFeatureRectHit(o,x,y,w,h,k))s+=35;
   if(s<score){score=s;chosen=b}if(s<1)break;
  }
  if(!chosen)return;
  const {x,y}=chosen;boxes.push(chosen);hit.push({key,kind:'rect',x,y,w,h,priority:priority+12,labelOnly:true});
  text.push('<g class="g-label-object" data-gpick="'+gEsc(key)+'" pointer-events="none" style="user-select:none;-webkit-user-select:none">'+label([x+w/2,y+h*.74],short,'#394650',size,'text-anchor="middle" font-weight="500" stroke="#fff" stroke-width="'+(2.8*k)+'" stroke-linejoin="round" paint-order="stroke fill"')+'</g>');
 };
 for(const info of labelsPending)placeLabel(info);
 const trace=preview||typeof gTraceSceneOverlay!=='function'?'':gTraceSceneOverlay(m,l,q,project,options,hit);
 return {html:(trace?'<g class="g-trace-overlay" pointer-events="none">'+trace+'</g>':'')+guides.join('')+links.join('')+movingGuides.join('')+joints.join('')+motions.join('')+(preview||typeof gTraceCurrentOverlay!=='function'?'':gTraceCurrentOverlay(m,l,q,project,hit))+text.join('')+(preview||typeof gMeasureOverlay!=='function'?'':gMeasureOverlay(m,l,q,project,hit))+(preview?'':gGlyphLegend(m,W,H,k)),hit};
}
let gCanvasW=900,gCanvasH=480,gJointLabels=false,gHitIndex=[],gLastPickClick=null;
function gScenePick(screen,tolerance=8,options={}){
 const byKey=new Map();
 for(const o of gHitIndex){
  if(options.geometryOnly&&(o.labelOnly||o.overlayOnly||! /^(body|joint):/.test(o.key)))continue;
  let d=Infinity;
  if(o.kind==='point')d=Math.max(0,gDistance(screen,o.p)-o.r);
  if(o.kind==='ring')d=Math.max(0,Math.abs(gDistance(screen,o.p)-o.radius)-o.r);
  if(o.kind==='segment')d=Math.max(0,gScreenDistance(screen,o.a,o.b)-o.r);
  if(o.kind==='polygon'){if(gInsidePolygon(screen,o.poly))d=0;else for(let i=0;i<o.poly.length;i++)d=Math.min(d,gScreenDistance(screen,o.poly[i],o.poly[(i+1)%o.poly.length]))}
  if(o.kind==='rect'){d=Math.hypot(Math.max(o.x-screen[0],0,screen[0]-o.x-o.w),Math.max(o.y-screen[1],0,screen[1]-o.y-o.h))}
  if(d<=tolerance&&(!o.labelOnly||d===0)){const score=d*2+o.priority*2+(d>0?4:0),old=byKey.get(o.key);if(!old||score<old.score)byKey.set(o.key,{key:o.key,score,d,priority:o.priority})}
 }
 return [...byKey.values()].sort((a,b)=>a.score-b.score||a.key.localeCompare(b.key)).map(o=>o.key);
}
function gPickCandidates(w){return gScenePick(gWorldScreen(w),gHitRadius()*.84)}
function gPickObjectName(key){
 const [type,id]=key.split(':');
 if(type==='measure'&&typeof gMeasureByRef==='function'){const t=gMeasureByRef(gm,key);return t?gMeasureName(t):key}
 if(type==='trace'&&typeof gTraceByRef==='function'){const t=gTraceByRef(gm,key);return t?gTraceName(t):key}
 if(type==='drive'){const d=gAllDrives(gm).find(d=>d.joint===id);return d?.name||(gm.joints.find(j=>j.id===id)?.name||id)+' · prescribed motion'}
 if(type==='load'){const l=gm.physics.loads.find(x=>x.id===id);return l?(l.name||(gLoadType(l)==='torque'?'Torque':'Force')+' · '+(gm.bodies.find(b=>b.id===l.body)?.name||l.body)+' ('+l.id+')'):key}
 if(type==='contact'){const z=gm.physics.contacts?.find(x=>x.id===id);return z?.name||(z?'Contact · '+(gm.bodies.find(b=>b.id===z.body)?.name||z.body)+' ('+id+')':key)}
 if(type==='gear'){const z=gm.physics.gears?.find(x=>x.id===id);return z?.name||(z?(gm.joints.find(j=>j.id===z.jointA)?.name||z.jointA)+' → '+(gm.joints.find(j=>j.id===z.jointB)?.name||z.jointB)+' · '+(z.kind==='cam'?'cam follower':z.kind==='belt'?'belt drive':'gear coupling'):key)}
 if(type==='stop'){const z=gm.physics.stops?.find(x=>x.joint===id);return z?.name||(gm.joints.find(j=>j.id===id)?.name||id)+' · travel stop'}
 if(type==='spring'){const z=gm.physics.springs?.find(x=>x.joint===id);return z?.name||(gm.joints.find(j=>j.id===id)?.name||id)+' · spring'}
 if(type==='connector'){const z=gm.physics.connectors?.find(x=>x.id===id);return z?.name||id+' · '+(z?.type==='cable'?'elastic cable':'spring-damper')}
 if(type==='effort'||type==='resistance'){const e=gm.physics[type==='effort'?'efforts':'resistances'].find(x=>x.joint===id);return e?.name||(gm.joints.find(j=>j.id===id)?.name||id)+' · '+(type==='effort'?(e?.controller?'PD servo':'joint load'):'resistance')}
 return (type==='body'?gm.bodies.find(b=>b.id===id):gm.joints.find(j=>j.id===id))?.name||key;
}
function gCycleClick(keys,screen,now=Date.now()){
 if(!keys.length){gLastPickClick=null;return 'model'}
 const prev=gLastPickClick,signature=keys.join('|'),same=prev&&prev.signature===signature&&now-prev.time<1500&&gDistance(screen,prev.screen)<gHitRadius()*1.3;
 const i=same?(prev.i+1)%keys.length:0;gLastPickClick={signature,i,time:now,screen:screen.slice(),keys:keys.slice()};return keys[i];
}
function gRefreshViewSelection(){
 // CSS-only highlight changes leave the SVG and geometric hit-index stable.
 const refs=[gSelected,...(typeof gSelectionRefs==='function'?gSelectionRefs():[])],selection=new Set(refs.flatMap(k=>k.startsWith('drive:')?[k,'joint:'+k.slice(6)]:[k]));
 const hover=gTreeHovered||gHoveredPick,hoverJoint=hover?.startsWith('drive:')?'joint:'+hover.slice(6):null;
 for(const el of ge('gDrawing').querySelectorAll('[data-gpick]')){
  const key=el.dataset.gpick,selected=selection.has(key);
  el.classList.toggle('selected',selected);el.classList.toggle('hovered',(key===hover||key===hoverJoint)&&!selected)
 }
}
function gViewportSize(){
 const r=ge('gDrawing').getBoundingClientRect(),w=r.width,h=r.height;
 gCanvasW=900;gCanvasH=w>50&&h>50?Math.max(320,Math.min(1100,900*h/w)):480;
 ge('gDrawing').setAttribute('viewBox','0 0 '+gCanvasW+' '+gCanvasH);
}

// Ideal transmission annotation shares the solver pose and its hit segments.
// Pitch-circle tangents are schematic, not tooth contact or belt-length constraints.
function gTransmissionBounds(m,l,q){
 const pts=[];
 for(const c of gActiveGears(m)){
  if(c.kind!=='belt'||![c.radiusA,c.radiusB].every(v=>Number.isFinite(v)&&v>0))continue;
  for(const [id,r] of [[c.jointA,c.radiusA],[c.jointB,c.radiusB]]){
   const j=m.joints.find(j=>j.id===id);if(!j)continue;
   const a=gWorld(gPose(l,q,j.B),j.bx,j.by).map(v=>v*GL);
   pts.push([a[0]-r,a[1]-r],[a[0]+r,a[1]+r]);
  }
 }
 return pts;
}
function gBeltTangentSegments(a,b,ra,rb,crossed=false){
 const d=Math.hypot(b[0]-a[0],b[1]-a[1]),r=crossed?-rb:rb,v=(ra-r)/d;
 if(![d,ra,rb,v].every(Number.isFinite)||ra<=0||rb<=0||d<=0||Math.abs(v)>=1)return [];
 const u=[(b[0]-a[0])/d,(b[1]-a[1])/d],n=[-u[1],u[0]],w=Math.sqrt(1-v*v);
 return [-1,1].map(s=>{
  const p=[v*u[0]+s*w*n[0],v*u[1]+s*w*n[1]];
  return [[a[0]+ra*p[0],a[1]+ra*p[1]],[b[0]+r*p[0],b[1]+r*p[1]]];
 });
}
function gTransmissionOverlay(m,l,q,project,css=1,record=false,labels=true){
 const k=1/Math.max(.001,css),ink='#78674e',fmt=(v,d)=>Number.isFinite(v)?v.toFixed(d):'—';let svg='';
 const hit=record&&typeof gHitIndex!=='undefined'?gHitIndex:null;
 const addHit=(ref,a,b)=>{if(hit)gGlyphHit(hit,ref,a,b,k,1)};
 const line=(ref,a,b,dash='')=>{addHit(ref,a,b);return gSvgLine(a,b,ink,1.4*k,dash?'stroke-dasharray="'+dash+'"':'')};
 for(const c of gActiveGears(m)){
  const A=m.joints.find(j=>j.id===c.jointA),B=m.joints.find(j=>j.id===c.jointB);if(!A||!B)continue;
  const aw=gWorld(gPose(l,q,A.B),A.bx,A.by),bw=gWorld(gPose(l,q,B.B),B.bx,B.by),a=project(aw),b=project(bw),ref='gear:'+c.id;
  let body='',caption='',mid=[(a[0]+b[0])/2,(a[1]+b[1])/2-10*k];
  if(c.kind==='belt'){
   const ra=c.radiusA,rb=c.radiusB,pitch=Number.isFinite(ra)&&Number.isFinite(rb)&&ra>0&&rb>0,
    worldSegments=pitch?gBeltTangentSegments(aw,bw,ra/GL,rb/GL,c.ratio<0):[];
   if(worldSegments.length===2){
    for(const [w,radius] of [[aw,ra],[bw,rb]]){
     const center=project(w),rim=project([w[0]+radius/GL,w[1]]),rr=Math.hypot(rim[0]-center[0],rim[1]-center[1]);
     body+=gSvgCircle(center,rr,'none',ink,.9*k,'stroke-dasharray="'+3*k+' '+3*k+'"');
     if(hit)hit.push({key:ref,kind:'ring',p:center,radius:rr,r:2.3*k,priority:3,overlayOnly:true});
    }
    for(const [x,y] of worldSegments)body+=line(ref,project(x),project(y));
   }else body+=line(ref,a,b,5*k+' '+3*k);
   caption=(c.ratio<0?'Crossed belt':'Open belt')+' · '+fmt(c.ratio,3);
  }else if(c.kind==='cam'){
   body+=line(ref,a,b,3*k+' '+3*k);
   const theta=gPose(l,q,A.B)[2]-gPose(l,q,A.A)[2],profile=gCamProfile(c,theta);
   caption='Cam · lift '+fmt(profile.liftMm,1)+' mm';
  }else{
   body+=line(ref,a,b,5*k+' '+3*k);caption='Gear · '+fmt(c.ratio,3);
  }
  if(labels)body+=gGlyphCaption(ref,mid,caption,k,ink,hit);
  svg+=gGlyphGroup(ref,'transmission',body);
 }
 return svg;
}
