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
function gGlyphCaption(key,base,s,k,ink,hit,{W=typeof gCanvasW==='number'?gCanvasW:900,H=typeof gCanvasH==='number'?gCanvasH:480,priority=10,offsets=null,avoidSelf=false}={}){
 const label=String(s),w=gGlyphLabelWidth(label,k),h=12*k,candidates=offsets||[[6,-8],[-6-w/k,-8],[6,16],[-6-w/k,16],[6,-23],[-6-w/k,-23]];
 let chosen=null,score=Infinity;
 for(const [dx,dy] of candidates){
  const x=base[0]+dx*k,y=base[1]+dy*k-h,b={x,y,w,h};let a=0;
  if(x<3*k||y<2*k||x+w>W-3*k||y+h>H-2*k)a+=1e4;
  if(hit)for(const o of hit){
   if(o.labelOnly){if(x<o.x+o.w+2*k&&x+w+2*k>o.x&&y<o.y+o.h+2*k&&y+h+2*k>o.y)a+=120}
   else if((avoidSelf||o.key!==key)&&gFeatureRectHit(o,x,y,w,h,k))a+=12;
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
// Reusable engineering symbols. Leads terminate at the actual projected
// anchors; all decorative sizes use CSS pixels, never model dimensions.
const gBeltInk='#176975',gGearInk='#855524',gCamInk='#365E94',gDamperInk='#4B667E',gCableInk='#596B50';
function gMechanicalLine(key,pts,k,ink,hit,width=1.8,dash=''){
 return gGlyphPolyline(key,pts,k,ink,hit,{width,dash});
}
function gMechanicalCircle(key,p,r,k,ink,hit,fill='none',width=1.5){
 if(hit)hit.push({key,kind:'ring',p,radius:r,r:2.3*k,priority:1,overlayOnly:true});
 return gSvgCircle(p,r,fill,ink,width*k,'class="g-load-stroke"');
}
// A fixed winding count is essential: changing length changes pitch, not
// the number of windings. Body/rod lengths are schematic (no hardware CAD).
// Put the readout outside the element rather than across its coil or rod.
function gMechanicalCaption(key,a,b,title,k,ink,hit,padding=18,outward=null){
 const len=gDistance(a,b),u=len>1e-7?[(b[0]-a[0])/len,(b[1]-a[1])/len]:[1,0],n=[-u[1],u[0]];
 if(!outward){const sign=Math.abs(n[1])>.35?-Math.sign(n[1]):Math.sign(n[0])||1;outward=n.map(x=>x*sign)}
 const p=[(a[0]+b[0])/2+outward[0]*padding*k,(a[1]+b[1])/2+outward[1]*padding*k],w=gGlyphLabelWidth(title,k)/k;
 const right=[[6,-5],[6,12],[6,-20]],left=[[-6-w,-5],[-6-w,12],[-6-w,-20]],
  top=[[6,-8],[-6-w,-8],[6,-22],[-6-w,-22]],bottom=[[6,14],[-6-w,14],[6,28],[-6-w,28]];
 const offsets=Math.abs(outward[1])>.5?(outward[1]<0?top:bottom):(outward[0]>0?right:left);
 // Choose the corner of the text box that faces the glyph. The entire
 // label lies outward of the anchor along the normal, even on a diagonal.
 const preferred=[outward[0]<0?-w-6:6,outward[1]<0?-8:20];
 return gGlyphCaption(key,p,title,k,ink,hit,{avoidSelf:true,offsets:[preferred,...offsets,...top,...bottom,...right,...left]});
}
function gSpringSymbol(key,a,b,k,hit,ink=gPassiveInk,reference=null){
 const len=gDistance(a,b);if(len<1e-7)return '';
 const u=[(b[0]-a[0])/len,(b[1]-a[1])/len],at=gOrientedFrame(a,u,[-u[1],u[0]]),base=reference>0?reference:len,amp=Math.min(8*k,base*.14),lead=Math.min(base*.15,len*.2);
 const count=12,xy=[[0,0],[lead,0]];
 for(let i=0;i<count;i++)xy.push([lead+(len-2*lead)*(i+.5)/count,i%2?amp:-amp]);
 xy.push([len-lead,0],[len,0]);
 return '<g data-spring-turns="6" data-spring-span="'+len+'">'+gMechanicalLine(key,xy.map(p=>at(...p)),k,ink,hit,2.3)+'</g>';
}
function gDamperDimensions(len,reference,k){
 // A cylinder fixed at A and a moving piston linked to B by nominally
 // constant rod length. Extreme poses outside this illustrative hardware
 // envelope adapt the housing rather than imply an unmodeled stroke stop.
 const ref=reference>0?reference:len,back=Math.min(.13*ref,.22*len),head=Math.max(back+Math.min(3*k,.08*len),Math.min(len*.9,len-.48*ref)),
  mouth=Math.min(len*.96,Math.max(.72*ref,head+Math.min(4*k,.07*len)));
 return {back,head,mouth,rod:len-head};
}
function gDamperSymbol(key,a,b,k,hit,ink=gDamperInk,reference=null){
 const len=gDistance(a,b);if(len<1e-7)return '';
 const u=[(b[0]-a[0])/len,(b[1]-a[1])/len],at=gOrientedFrame(a,u,[-u[1],u[0]]),w=Math.min(8*k,(reference>0?reference:len)*.15),d=gDamperDimensions(len,reference,k);
 const path=(xy,width=2)=>gMechanicalLine(key,xy.map(([x,y])=>at(x,y*w)),k,ink,hit,width);
 // Cylinder fill provides contrast against guides; piston remains visible.
 const box=[at(d.back,-w),at(d.mouth,-w),at(d.mouth,w),at(d.back,w)];
 return '<g data-damper-head="'+d.head+'" data-damper-mouth="'+d.mouth+'" data-damper-rod="'+d.rod+'">'+
  gPolygon(box,'#edf3f5','none',0,'class="g-damper-housing" opacity=".9"')+path([[0,0],[d.back,0]])+
  path([[d.mouth,-1],[d.back,-1],[d.back,1],[d.mouth,1]],2.2)+
  path([[d.head,-.78],[d.head,.78]],3.3)+path([[d.head,0],[len,0]],2.4)+'</g>';
}
function gAxialSymbol(key,kind,a,b,k,hit,reference=null){
 const len=gDistance(a,b),u=len>1e-7?[(b[0]-a[0])/len,(b[1]-a[1])/len]:[1,0],at=gOrientedFrame(a,u,[-u[1],u[0]]);
 if(len<5*k){
  const p=at(-19*k,22*k),q=at(19*k,22*k);
  return gMechanicalLine(key,[a,at(0,22*k)],k,gPassiveInk,hit,.9,2*k+' '+3*k)+gAxialSymbol(key,kind,p,q,k,hit,38*k);
 }
 const ref=reference>0?reference:len;
 if(kind==='spring')return gSpringSymbol(key,a,b,k,hit,gPassiveInk,ref);
 if(kind==='damper')return gDamperSymbol(key,a,b,k,hit,gDamperInk,ref);
 if(kind==='inactive')return gMechanicalLine(key,[a,b],k,'#68717a',hit,1.3,3*k+' '+3*k);
 const lead=Math.min(13*k,ref*.16,len*.18),h=Math.min(19*k,ref*.30),aa=at(lead,0),bb=at(len-lead,0),branch=Math.max(5*k,ref-2*lead);
 // Both branches deform with the actual attachment span.
 return gMechanicalLine(key,[a,aa,at(lead,-h)],k,gPassiveInk,hit,2)+
  gMechanicalLine(key,[aa,at(lead,h)],k,gPassiveInk,hit,2)+
  gSpringSymbol(key,at(lead,-h),at(len-lead,-h),k,hit,gPassiveInk,branch)+
  gDamperSymbol(key,at(lead,h),at(len-lead,h),k,hit,gDamperInk,branch)+
  gMechanicalLine(key,[at(len-lead,-h),bb,at(len-lead,h)],k,gPassiveInk,hit,2)+
  gMechanicalLine(key,[bb,b],k,gPassiveInk,hit,2);
}
function gTorsionSpringSymbol(key,p,u,k,hit){
 const v=gOrientedFrame(p,u,[-u[1],u[0]]),pts=Array.from({length:65},(_,i)=>{const f=i/64,t=-Math.PI/2+f*4*Math.PI,r=2+8*f;return [r*Math.cos(t),r*Math.sin(t)]});
 return gMechanicalLine(key,[[-14,-2],...pts,[14,-10],[14,-4]].map(([x,y])=>v(x*k,y*k)),k,gPassiveInk,hit);
}
function gPassiveJointGlyph(kind,j,l,q,project,k,hit,labels=true,element={}){
 const ref=kind+':'+j.id,aw=gWorld(gPose(l,q,j.A),j.ax,j.ay),bw=gWorld(gPose(l,q,j.B),j.bx,j.by),a=project(bw),t=j.type==='P'?gPose(l,q,j.A)[2]+j.axis*GDEG:0,u=[Math.cos(t),-Math.sin(t)],n=[-u[1],u[0]],at=gOrientedFrame(a,u,n);
 const offset=kind==='spring'?[-37,25]:kind==='resistance'?[37,25]:[37,-25],p=at(offset[0]*k,offset[1]*k),v=gOrientedFrame(p,u,n),ink=kind==='resistance'?gDamperInk:gPassiveInk;
 let shape=gSvgLine(a,p,ink,.9*k,'stroke-dasharray="'+2*k+' '+3*k+'" opacity=".7"'),label=kind==='spring'?'Spring':kind==='resistance'?'Resistance':'Travel limit',glyph=kind,captionAt=p,captionBranch=null;
 const path=(xy,width=1.8)=>gMechanicalLine(ref,xy.map(vv=>v(vv[0]*k,vv[1]*k)),k,ink,hit,width);
 const isDamper=kind==='resistance'&&(element.viscous>0||!(element.coulomb>0));
 if(j.type==='P'&&(kind==='spring'||isDamper)){
  // Mark the actual guide datum and carriage on an offset schematic
  // branch. They are generalized elements: the line is not physical CAD.
  const ground=project(aw),off=(kind==='spring'?24:-24)*k,shift=z=>[z[0]+n[0]*off,z[1]+n[1]*off],x=shift(ground),y=shift(a),
   aw0=gWorld(gPose(l,l.q0,j.A),j.ax,j.ay),bw0=gWorld(gPose(l,l.q0,j.B),j.bx,j.by),refSpan=Math.max(42*k,gDistance(project(aw0),project(bw0))),
   coord=((bw[0]-aw[0])*Math.cos(t)+(bw[1]-aw[1])*Math.sin(t))*GL;
  shape=gMechanicalLine(ref,[ground,x],k,ink,hit,1.1,3*k+' '+3*k)+gMechanicalLine(ref,[a,y],k,ink,hit,1.1,3*k+' '+3*k)+
   gAxialSymbol(ref,kind==='spring'?'spring':'damper',x,y,k,hit,refSpan)+gMechanicalCircle(ref,x,2.5*k,k,ink,hit,'#fff')+gMechanicalCircle(ref,y,2.5*k,k,ink,hit,'#fff');
  captionAt=[(x[0]+y[0])/2,(x[1]+y[1])/2];captionBranch={a:x,b:y,outward:n.map(v=>v*Math.sign(off))};
  label=kind==='spring'?'Spring · Δs='+gMechanicalFormat(coord-element.rest,1)+' mm':(element.coulomb>0?'Damper + friction':'Damper')+' · s='+gMechanicalFormat(coord,1)+' mm';
  glyph=kind==='spring'?'spring':'damper';
 }else if(kind==='spring'&&j.type==='R'){
  const angle=gPose(l,q,j.B)[2]-gPose(l,q,j.A)[2],delta=angle-element.rest*GDEG;
  shape+=gTorsionSpringSymbol(ref,p,u,k,hit);
  // Actual relative rotation shown by a single indexed hand.
  if(Number.isFinite(delta))shape+=gRotationIndex(ref,p,12*k,-delta,k,ink,hit,false);
  label='Torsion spring · Δθ='+gMechanicalFormat(delta/GDEG,1)+'°';glyph='torsion-spring';
 }else if(isDamper){
  shape+=gDamperSymbol(ref,v(-20*k,0),v(20*k,0),k,hit);label=element.coulomb>0?'Damper + friction':'Damper';glyph='damper';
  if(element.coulomb>0)shape+=path([[-6,10],[6,10]])+path([[-4,10],[-7,13]])+path([[1,10],[-2,13]])+path([[6,10],[3,13]]);
 }else if(kind==='resistance'){
  shape+=path([[-16,0],[-6,0],[-6,-5],[6,-5],[6,0],[16,0]])+path([[-12,2],[12,2]])+path([[-8,2],[-12,7]])+path([[0,2],[-4,7]])+path([[8,2],[4,7]]);label='Friction';glyph='friction';
 }else{
  shape+=path([[-10,-8],[-10,8]])+path([[10,-8],[10,8]])+path([[-5,0],[5,0]])+path([[-5,-4],[-10,0],[-5,4]])+path([[5,-4],[10,0],[5,4]]);
 }
 if(labels){const title=label+' · '+j.id;shape+=captionBranch?gMechanicalCaption(ref,captionBranch.a,captionBranch.b,title,k,ink,hit,19,captionBranch.outward):gGlyphCaption(ref,captionAt,title,k,ink,hit,{})}
 return gGlyphGroup(ref,glyph,shape);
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
// Select the wrap arc passing away from the opposite pulley. The resulting
// sampled polygonal path is also the hit path. Crossed belts wrap >180°.
function gBeltWrap(center,other,start,end){
 const angle=p=>Math.atan2(p[1]-center[1],p[0]-center[0]),tau=2*Math.PI,mod=x=>((x%tau)+tau)%tau;
 const a=angle(start),b=angle(end),away=Math.atan2(center[1]-other[1],center[0]-other[0]),ccw=mod(b-a),span=mod(away-a)<=ccw+1e-9?ccw:ccw-tau,r=gDistance(center,start);
 const n=Math.max(4,Math.ceil(Math.abs(span)*r/2),Math.ceil(Math.abs(span)*12)),count=Math.min(240,n);
 return [start,...Array.from({length:count-1},(_,i)=>{const t=a+span*(i+1)/count;return [center[0]+r*Math.cos(t),center[1]+r*Math.sin(t)]}),end];
}
const gMechanicalFormat=(v,n=1)=>Number.isFinite(v)?v.toFixed(n):'—';
function gRotationIndex(key,p,r,angle,k,ink,hit,spokes=true){
 if(![...p,r,angle].every(Number.isFinite)||r<4*k)return '';
 const at=(theta,rr)=>[p[0]+rr*Math.cos(theta),p[1]+rr*Math.sin(theta)];
 let svg='';
 // A long primary radial mark plus two shorter spokes reveal material
 // rotation even for circular silhouettes. Backing makes it readable on fill.
 const parts=spokes?[[0,.84],[2*Math.PI/3,.62],[4*Math.PI/3,.62]]:[[0,.88]];
 for(const [d,length] of parts){
  const a=at(angle+d,r*.29),b=at(angle+d,r*length);
  svg+=gSvgLine(a,b,'#fff',4.1*k,'stroke-linecap="round" opacity=".87"')+gMechanicalLine(key,[a,b],k,ink,hit,d===0?2.5:1.5);
 }
 const tip=at(angle,r*.84);svg+=gMechanicalCircle(key,tip,Math.min(3.6*k,r*.1),k,ink,hit,'#fff',1.5);
 return '<g data-rotation-index="'+angle+'">'+svg+'</g>';
}
function gBeltLoop(a,b,segments){
 const [[a0,b0],[a1,b1]]=segments;
 return [a0,b0,...gBeltWrap(b,a,b0,b1).slice(1),a1,...gBeltWrap(a,b,a1,a0).slice(1)];
}
function gBeltPathMetric(loop){
 const lengths=[0];for(let i=1;i<loop.length;i++)lengths.push(lengths.at(-1)+gDistance(loop[i-1],loop[i]));
 const length=lengths.at(-1);
 const point=s=>{
  s=((s%length)+length)%length;let i=1;while(i<lengths.length-1&&lengths[i]<s)i++;
  const a=loop[i-1],b=loop[i],d=lengths[i]-lengths[i-1],f=d?(s-lengths[i-1])/d:0;
  return [a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
 };
 return {length,point};
}
function gBeltPhase(a,ra,segments,theta){
 // Loop direction is determined by the tangent at pulley A. World theta
 // has the opposite sign to screen angles (screen Y points downward).
 const [p,q]=segments[0],r=[p[0]-a[0],p[1]-a[1]],v=[q[0]-p[0],q[1]-p[1]],sign=Math.sign(-r[1]*v[0]+r[0]*v[1]);
 return -sign*ra*theta;
}
function gBeltSymbol(key,a,b,ra,rb,segments,k,hit,motion=null){
 const ink=gBeltInk;let shape='';
 for(const [p,r,angle] of [[a,ra,motion?.angleA],[b,rb,motion?.angleB]]){
  shape+=gMechanicalCircle(key,p,r,k,ink,hit,'none',1.3)+gMechanicalCircle(key,p,Math.min(4*k,r*.38),k,ink,hit,'#fff',1.5);
  if(Number.isFinite(angle))shape+=gRotationIndex(key,p,r,angle,k,ink,hit);
 }
 const loop=gBeltLoop(a,b,segments),metric=gBeltPathMetric(loop),travel=motion?gBeltPhase(a,ra,segments,motion.shaftDelta):0;
 // Belt centerline uses true tangents and wraps. A thick band with
 // physical-phase-aligned index dots reveals actual motion and reversal.
 shape+='<g class="g-belt-band">'+gMechanicalLine(key,loop,k,ink,hit,5.5)+'</g>';
 if(motion&&metric.length>30*k&&Number.isFinite(travel)){
  const count=motion.compact?8:18,spacing=metric.length/count;
  for(let i=0;i<count;i++){
   const s=travel+i*spacing,p=metric.point(s);
   if(i!==0){const a=metric.point(s-2.6*k),b=metric.point(s+2.6*k);shape+=gSvgLine(a,b,'#fff',2.3*k,'class="g-belt-motion-tread" stroke-linecap="round"')}
   shape+=gSvgCircle(p,(i===0?3.6:1.1)*k,i===0?'#ffdb83':'#fff',i===0?ink:'none',i===0?.75*k:0,'class="g-belt-motion-marker" data-belt-marker="'+i+'"');
  }
 }
 return '<g data-belt-travel="'+travel+'">'+shape+'</g>';
}
function gGearWheel(key,p,r,teeth,rotation,k,hit){
 const pts=[],step=2*Math.PI/teeth;
 for(let i=0;i<teeth;i++)for(const [f,rr] of [[-.5,.83],[-.32,.83],[-.24,1],[.24,1],[.32,.83],[.5,.83]]){
  const t=rotation+(i+f)*step;pts.push([p[0]+r*rr*Math.cos(t),p[1]+r*rr*Math.sin(t)]);
 }
 pts.push(pts[0]);return gMechanicalLine(key,pts,k,gGearInk,hit,1.55)+gMechanicalCircle(key,p,r*.27,k,gGearInk,hit,'#fff',1.25);
}
function gGearPairSymbol(key,p,u,k,hit,angles=[0,0]){
 const v=gOrientedFrame(p,u,[-u[1],u[0]]),t=Math.atan2(u[1],u[0]),a=v(-10.75*k,0),b=v(10.75*k,0);
 // Fixed-size tooth silhouettes are an ideal-coupling symbol, not gear radii.
 return gGearWheel(key,a,13*k,10,t+angles[0],k,hit)+gGearWheel(key,b,10*k,8,t+Math.PI+Math.PI/8+angles[1],k,hit);
}
function gCamSymbol(key,p,u,k,hit){
 const v=gOrientedFrame(p,u,[-u[1],u[0]]),at=(x,y)=>v(x*k,y*k),pts=[];
 // Offset polar lobe + roller follower/guide. Deliberately a generic icon;
 // solved lift is independent of this illustrative, non-contact outline.
 for(let i=0;i<=72;i++){const t=i*2*Math.PI/72,r=10+3.5*Math.cos(t);pts.push(at(-10+r*Math.cos(t),r*Math.sin(t)))}
 const path=(xy,w=1.65)=>gMechanicalLine(key,xy.map(p=>at(...p)),k,gCamInk,hit,w);
 return gMechanicalLine(key,pts,k,gCamInk,hit,1.8)+gMechanicalCircle(key,at(-10,0),2.5*k,k,gCamInk,hit,'#fff')+
  gMechanicalCircle(key,at(8,0),4.5*k,k,gCamInk,hit,'#fff')+path([[12.5,0],[26,0]])+path([[17,-7],[17,-3],[23,-3],[23,-7]])+path([[17,7],[17,3],[23,3],[23,7]]);
}
// Radius of the actual visual body outline about its model joint anchor;
// no assumed pitch radius for ideal gear/cam couplings.
function gShaftIndexRadius(m,l,q,j,project,k){
 const b=m.bodies.find(b=>b.id===j.B),outline=b?(typeof gAssetOutline==='function'?gAssetOutline(b)||b.outline:b.outline):null;
 const a=project(gWorld(gPose(l,q,j.B),j.bx,j.by));
 if(Array.isArray(outline)&&outline.length>=3){
  const r=Math.min(...outline.map(v=>gDistance(a,project(gWorld(gPose(l,q,j.B),...v)))));
  if(Number.isFinite(r)&&r>7*k)return r;
 }
 return 18*k;
}
function gCamLiftGauge(key,c,j,l,q,project,k,hit){
 const pose=gPose(l,q,j.A),a=gWorld(pose,j.ax,j.ay),t=pose[2]+j.axis*GDEG,u=[Math.cos(t),Math.sin(t)],n=[Math.sin(t),Math.cos(t)],screen=mm=>project([a[0]+u[0]*mm/GL,a[1]+u[1]*mm/GL]),shift=p=>[p[0]+n[0]*25*k,p[1]+n[1]*25*k];
 const low=shift(screen(c.base)),high=shift(screen(c.base+c.lift)),anchor=project(gWorld(gPose(l,q,j.B),j.bx,j.by)),now=shift(anchor);
 const tick=p=>gMechanicalLine(key,[[p[0]-n[0]*4*k,p[1]-n[1]*4*k],[p[0]+n[0]*4*k,p[1]+n[1]*4*k]],k,gCamInk,hit,1.5);
 return '<g data-cam-output="'+((now[0]-low[0])*u[0]-(now[1]-low[1])*u[1])+'">'+gMechanicalLine(key,[low,high],k,gCamInk,hit,1.5,3*k+' '+2*k)+tick(low)+tick(high)+
  gMechanicalLine(key,[low,now],k,gCamInk,hit,3)+gMechanicalLine(key,[anchor,now],k,gCamInk,hit,1,2*k+' '+3*k)+
  gMechanicalCircle(key,now,3.5*k,k,gCamInk,hit,'#fff',2)+'</g>';
}
function gTransmissionOverlay(m,l,q,project,css=1,record=false,labels=true){
 const k=1/Math.max(.001,css),fmt=(v,d)=>Number.isFinite(v)?v.toFixed(d):'—';let svg='';
 const hit=record&&typeof gHitIndex!=='undefined'?gHitIndex:null;
 for(const c of gActiveGears(m)){
  const A=m.joints.find(j=>j.id===c.jointA),B=m.joints.find(j=>j.id===c.jointB);if(!A||!B)continue;
  const aw=gWorld(gPose(l,q,A.B),A.bx,A.by),bw=gWorld(gPose(l,q,B.B),B.bx,B.by),a=project(aw),b=project(bw),ref='gear:'+c.id,dist=gDistance(a,b);
  if(!Number.isFinite(dist))continue;
  const u=dist>1e-7?[(b[0]-a[0])/dist,(b[1]-a[1])/dist]:[1,0],n=[-u[1],u[0]],center=[(a[0]+b[0])/2,(a[1]+b[1])/2],at=gOrientedFrame(center,u,n),p=at(0,-23*k);
  let body='',caption='',mid=p,ink,kind;
  const angleA=-gPose(l,q,A.B)[2],angleB=-gPose(l,q,B.B)[2],thetaA=gPose(l,q,A.B)[2]-gPose(l,q,A.A)[2],thetaA0=gPose(l,l.q0,A.B)[2]-gPose(l,l.q0,A.A)[2],shaftDelta=thetaA-thetaA0,deltaB=angleB+gPose(l,l.q0,B.B)[2];
  const moving={angleA,angleB,shaftDelta,compact:!record};
  const association=col=>gMechanicalLine(ref,[a,b],k,col,hit,.95,6*k+' '+3*k+' '+1*k+' '+3*k)+gMechanicalLine(ref,[center,p],k,col,hit,.8,2*k+' '+3*k);
  if(c.kind==='belt'){
   ink=gBeltInk;kind=c.ratio<0?'belt-crossed':'belt-open';
   const ra=c.radiusA,rb=c.radiusB,pitch=[ra,rb].every(r=>Number.isFinite(r)&&r>0),worldSegments=pitch&&gDistance(aw,bw)*GL>ra+rb?gBeltTangentSegments(aw,bw,ra/GL,rb/GL,c.ratio<0):[];
   if(worldSegments.length===2){
    const radius=(w,r)=>gDistance(project(w),project([w[0]+r/GL,w[1]]));
    body=gBeltSymbol(ref,a,b,radius(aw,ra),radius(bw,rb),worldSegments.map(seg=>seg.map(project)),k,hit,moving);mid=center;
   }else{
    // Unspecified/invalid pitch geometry: show an ideal relation icon,
    // not dimensioned pulleys or a fictitious physical belt path.
    const pa=at(-18*k,-23*k),pb=at(18*k,-23*k),r1=8*k,r2=6*k;
    body=association(ink)+gBeltSymbol(ref,pa,pb,r1,r2,gBeltTangentSegments(pa,pb,r1,r2,c.ratio<0),k,hit,{...moving,angleA:-shaftDelta,angleB:deltaB})+gRotationIndex(ref,a,gShaftIndexRadius(m,l,q,A,project,k),angleA,k,ink,hit)+gRotationIndex(ref,b,gShaftIndexRadius(m,l,q,B,project,k),angleB,k,ink,hit);
   }
   caption=(c.ratio<0?'Crossed belt':'Open belt')+(worldSegments.length===2?'':' (ideal)')+' · i='+fmt(c.ratio,3);
  }else if(c.kind==='cam'){
   kind='cam';ink=gCamInk;body=association(ink)+gCamSymbol(ref,p,u,k,hit)+gRotationIndex(ref,a,gShaftIndexRadius(m,l,q,A,project,k),angleA,k,ink,hit,false)+gCamLiftGauge(ref,c,B,l,q,project,k,hit);
   const theta=gPose(l,q,A.B)[2]-gPose(l,q,A.A)[2],profile=gCamProfile(c,theta);
   caption='Cam law · lift '+fmt(profile.liftMm,1)+' mm';
  }else{
   kind='gear';ink=gGearInk;body=association(ink)+gGearPairSymbol(ref,p,u,k,hit,[-shaftDelta,deltaB])+gRotationIndex(ref,a,gShaftIndexRadius(m,l,q,A,project,k),angleA,k,ink,hit)+gRotationIndex(ref,b,gShaftIndexRadius(m,l,q,B,project,k),angleB,k,ink,hit);caption='Ideal gear · i='+fmt(c.ratio,3);
  }
  if(labels)body+=gGlyphCaption(ref,mid,caption,k,ink,hit);
  svg+=gGlyphGroup(ref,kind,body);
 }
 return svg;
}
