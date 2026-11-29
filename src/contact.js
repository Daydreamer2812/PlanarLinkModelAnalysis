"use strict";
/* Explicit compliant circular-proxy contacts (circle–plane or circle–circle).
   These elements do not detect arbitrary body collisions, rigid impacts,
   static/rolling friction, restitution events, or profile interference.
   Contact length model inputs are mm; geometry/forces/energy outputs are SI. */
function gContactPair(c){return c.type==='circle-circle'}
function gContactNormalize(m){
 const p=m.physics;if(!p||typeof p!=='object')return m;
 p.contacts=p.contacts??[];
 if(Array.isArray(p.contacts))p.contacts=p.contacts.filter(c=>c&&m.bodies.some(b=>b.id===c.body&&b.id!=='G')&&(!gContactPair(c)||m.bodies.some(b=>b.id===c.bodyB&&b.id!==c.body)));
 return m;
}
function gContactCheck(m){
 const cs=m.physics?.contacts;if(cs===undefined)return m;
 if(!Array.isArray(cs)||cs.length>50)throw Error('Limit: 50 explicit compliant contacts.');
 const ids=new Set(),finite=(x,limit)=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=limit;
 for(const c of cs){
  if(!c||typeof c!=='object'||Array.isArray(c)||typeof c.id!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,30}$/.test(c.id)||ids.has(c.id)||
    (c.name!==undefined&&typeof c.name!=='string')||(c.suppressed!==undefined&&typeof c.suppressed!=='boolean')||!m.bodies.some(b=>b.id===c.body&&b.id!=='G')||
    !['cx','cy','radius'].every(k=>finite(c[k],1e7))||c.radius<=0||
    (c.type!==undefined&&!['circle-plane','circle-circle'].includes(c.type))||
    (gContactPair(c)?(!m.bodies.some(b=>b.id===c.bodyB&&b.id!==c.body)||!['cxB','cyB','radiusB'].every(k=>finite(c[k],1e7))||c.radiusB<=0):!['px','py','normal'].every(k=>finite(c[k],1e7)))||
    !['stiffness','damping'].every(k=>finite(c[k],1e12))||c.stiffness<=0||c.damping<0||
    !finite(c.mu??0,10)||(c.mu??0)<0||!finite(c.slipVelocity??.01,1e4)||(c.slipVelocity??.01)<1e-5)
   throw Error(gContactPair(c||{})?'Invalid circle-circle contact. Use distinct bodies A and B, moving A, finite local centers and positive radii (mm), k > 0 N/m, c ≥ 0 N·s/m, 0 ≤ μ ≤ 10, slip velocity ≥ 0.00001 m/s.':'Invalid circle-plane contact. Use one moving body, finite mm center/radius/plane point (radius > 0), global normal angle (deg), k > 0 N/m, c ≥ 0 N·s/m, 0 ≤ μ ≤ 10, slip velocity ≥ 0.00001 m/s.');
  ids.add(c.id);
 }return m;
}
function gContactHasActive(m){
 const active=new Set(gActiveBodies(m).map(b=>b.id));
 return (m.physics?.contacts||[]).some(c=>!c.suppressed&&active.has(c.body)&&(!gContactPair(c)||active.has(c.bodyB)));
}
function gCirclePlaneStats(c,pose,vel){
 // pose is [origin x_m,y_m,theta_rad], vel is same coordinate derivatives.
 const angle=c.normal*Math.PI/180,n=[Math.cos(angle),Math.sin(angle)],t=[-n[1],n[0]],th=pose[2],R=c.radius/1000,
  rc=[(Math.cos(th)*c.cx-Math.sin(th)*c.cy)/1000,(Math.sin(th)*c.cx+Math.cos(th)*c.cy)/1000],
  center=[pose[0]+rc[0],pose[1]+rc[1]],r=[rc[0]-R*n[0],rc[1]-R*n[1]],
  p=[pose[0]+r[0],pose[1]+r[1]],
  v=[vel[0]-vel[2]*r[1],vel[1]+vel[2]*r[0]],
  vn=n[0]*v[0]+n[1]*v[1],vt=t[0]*v[0]+t[1]*v[1],
  gap=(center[0]-c.px/1000)*n[0]+(center[1]-c.py/1000)*n[1]-R,
  penetration=Math.max(0,-gap),active=penetration>0,elastic=c.stiffness*penetration,
  normalForce=active?Math.max(0,elastic-c.damping*vn):0,
  mu=c.mu??0,slipVelocity=c.slipVelocity??.01,frictionForce=-mu*normalForce*Math.tanh(vt/slipVelocity),
  Fx=n[0]*normalForce+t[0]*frictionForce,Fy=n[1]*normalForce+t[1]*frictionForce,
  torque=r[0]*Fy-r[1]*Fx,
  potential=.5*c.stiffness*penetration**2,elasticPower=elastic*vn,
  dampingPower=(normalForce-elastic)*vn,frictionPower=frictionForce*vt;
 const output={gap,penetration,active,loaded:normalForce>0,normalForce,frictionForce,normalSpeed:vn,slipSpeed:vt,forceX:Fx,forceY:Fy,torque,x:p[0],y:p[1],potential,elasticPower,dampingPower,frictionPower,power:normalForce*vn+frictionPower};
 if(Object.entries(output).some(([k,v])=>typeof v==='number'&&!Number.isFinite(v)))throw Error('Nonfinite circle-plane contact state.');
 return {output,r,n,t};
}
// For overlapping circular proxies choose ONE common point midway between
// the facing rims. Equal/opposite forces at that point preserve total linear
// and angular momentum, even when the penalty overlap is nonzero.
// n points from center B to center A. All force/moment channels act on A.
function gCircleCircleStats(c,poseA,velA,poseB,velB){
 const offset=(x,y,a)=>[(Math.cos(a)*x-Math.sin(a)*y)/1000,(Math.sin(a)*x+Math.cos(a)*y)/1000],
  ca=offset(c.cx,c.cy,poseA[2]),cb=offset(c.cxB,c.cyB,poseB[2]),A=[poseA[0]+ca[0],poseA[1]+ca[1]],B=[poseB[0]+cb[0],poseB[1]+cb[1]],
  delta=[A[0]-B[0],A[1]-B[1]],distance=Math.hypot(...delta),RA=c.radius/1000,RB=c.radiusB/1000;
 if(!(distance>1e-12))throw Error('Coincident circle-circle centers: contact normal is undefined. Separate the proxies.');
 const n=delta.map(v=>v/distance),t=[-n[1],n[0]],gap=distance-RA-RB,penetration=Math.max(0,-gap),active=penetration>0,
  point=A.map((v,i)=>v+n[i]*(-RA-gap/2)),r=point.map((v,i)=>v-poseA[i]),rB=point.map((v,i)=>v-poseB[i]),
  vA=[velA[0]-velA[2]*r[1],velA[1]+velA[2]*r[0]],vB=[velB[0]-velB[2]*rB[1],velB[1]+velB[2]*rB[0]],
  v=vA.map((x,i)=>x-vB[i]),vn=n[0]*v[0]+n[1]*v[1],vt=t[0]*v[0]+t[1]*v[1],elastic=c.stiffness*penetration,
  normalForce=active?Math.max(0,elastic-c.damping*vn):0,mu=c.mu??0,slipVelocity=c.slipVelocity??.01,
  frictionForce=-mu*normalForce*Math.tanh(vt/slipVelocity),Fx=n[0]*normalForce+t[0]*frictionForce,Fy=n[1]*normalForce+t[1]*frictionForce,
  torque=r[0]*Fy-r[1]*Fx,torqueB=-rB[0]*Fy+rB[1]*Fx,
  potential=.5*c.stiffness*penetration**2,elasticPower=elastic*vn,dampingPower=(normalForce-elastic)*vn,frictionPower=frictionForce*vt;
 const output={gap,penetration,active,loaded:normalForce>0,normalForce,frictionForce,normalSpeed:vn,slipSpeed:vt,forceX:Fx,forceY:Fy,torque,torqueB,x:point[0],y:point[1],potential,elasticPower,dampingPower,frictionPower,power:normalForce*vn+frictionPower};
 if(Object.values(output).some(v=>typeof v==='number'&&!Number.isFinite(v)))throw Error('Nonfinite circle-circle contact state.');
 return {output,r,rB,n,t,distance};
}
function gContactEvaluate(m,l,q,qd,wrench,record=true){
 const result={},rows=[];let potential=0,powerElastic=0,powerResistance=0,maxStep=Infinity;
 if(!m.physics?.contacts?.length)return {result,potential,powerElastic,powerResistance,rows,maxStep};
 const Ls=GL/1000,pose=id=>{const p=gPose(l,q,id);return [p[0]*Ls,p[1]*Ls,p[2]]},
  vel=id=>{const k=l.map.get(id);return k===undefined?[0,0,0]:[qd[k]*Ls,qd[k+1]*Ls,qd[k+2]]};
 for(const c of m.physics.contacts){
  const k=l.map.get(c.body),pair=gContactPair(c),kb=pair?l.map.get(c.bodyB):undefined;
  if(c.suppressed||k===undefined||(pair&&c.bodyB!=='G'&&kb===undefined))continue;
  const vA=vel(c.body),vB=pair?vel(c.bodyB):null;
  const {output:o,r,rB,n,t,distance}=pair?gCircleCircleStats(c,pose(c.body),vA,pose(c.bodyB),vB):gCirclePlaneStats(c,pose(c.body),vA);
  if(pair){
   // The existing RK stages check this travel bound even before penetration.
   // Use a finite fraction of the gap when far apart, and of the contact
   // dimension/center separation when close. Prevent typical high-speed
   // numerical tunneling; this is not certified event-based collision detection.
   const speed=Math.hypot(vA[0]-vB[0],vA[1]-vB[1])+(Math.abs(vA[2])*Math.hypot(c.cx,c.cy)+Math.abs(vB[2])*Math.hypot(c.cxB,c.cyB))/1000;
   if(speed>0)maxStep=Math.min(maxStep,.2*Math.min(distance,Math.max(o.gap,(c.radius+c.radiusB)/1000))/speed);
  }
  wrench(c.body,r,o.forceX,o.forceY);if(pair&&kb!==undefined)wrench(c.bodyB,rB,-o.forceX,-o.forceY);
  potential+=o.potential;powerElastic+=o.elasticPower;powerResistance+=o.dampingPower+o.frictionPower;
  if(record)result[c.id]=o;
  if(o.active){
   const gradient=u=>{const g=Array(q.length).fill(0);g[k]=Ls*u[0];g[k+1]=Ls*u[1];g[k+2]=r[0]*u[1]-r[1]*u[0];
    if(pair&&kb!==undefined){g[kb]=-Ls*u[0];g[kb+1]=-Ls*u[1];g[kb+2]=-rB[0]*u[1]+rB[1]*u[0]}return g};
   // Local penalty-step bound; use relative Jacobian for both bodies.
   const mu=c.mu??0,curvature=pair?o.normalForce/distance:0;
   rows.push({gradient:gradient(n),stiffness:c.stiffness*(1+mu),damping:c.damping*(1+2*mu)});
   if(pair||(mu>0&&o.loaded))rows.push({gradient:gradient(t),stiffness:mu*c.stiffness+curvature,damping:mu*o.normalForce/(c.slipVelocity??.01)+2*mu*c.damping});
  }
 }
 return {result,potential,powerElastic,powerResistance,rows,maxStep};
}
// Contact geometry for preview and canvas fitting (world mm). The infinite
// plane is represented by an explicitly finite illustrative guide segment.
function gContactBounds(m,l,q){
 const out=[];
 for(const c of m.physics?.contacts||[]){
  if(gIsSuppressed(m,'contact:'+c.id)||!l.map.has(c.body))continue;
  const center=gWorld(gPose(l,q,c.body),c.cx,c.cy).map(v=>v*GL);
  const circle=(z,r)=>out.push([z[0]-r,z[1]-r],[z[0]+r,z[1]+r]);
  circle(center,c.radius);
  if(gContactPair(c)){circle(gWorld(gPose(l,q,c.bodyB),c.cxB,c.cyB).map(v=>v*GL),c.radiusB);continue}
  const a=c.normal*GDEG,n=[Math.cos(a),Math.sin(a)],t=[-n[1],n[0]],h=(center[0]-c.px)*n[0]+(center[1]-c.py)*n[1],p=center.map((v,i)=>v-h*n[i]),e=Math.max(c.radius*2.5,30);
  out.push(p.map((v,i)=>v-e*t[i]),p.map((v,i)=>v+e*t[i]));
 }
 return out;
}
function gContactOverlay(l,q,project,css,m=gm){
 // Circle proxy and visible plane extent are explanatory model symbols;
 // the force law's plane itself is mathematically infinite.
 const unit=1/Math.max(.001,css),line=(a,b,c,w=1.5)=>gSvgLine(a,b,c,w*unit),live=typeof gm!=='undefined'&&m===gm&&typeof gHitIndex!=='undefined'&&Array.isArray(gHitIndex),hit=live?gHitIndex:null,labels=!live||typeof gShowLabels==='undefined'||gShowLabels;
 let svg='';
 for(const c of m.physics?.contacts||[]){
  if(gIsSuppressed(m,'contact:'+c.id)||!l.map.has(c.body))continue;
  if(gContactPair(c)){svg+=gContactPairOverlay(c,l,q,project,css,m);continue}
  const p=gPose(l,q,c.body),center=gWorld(p,c.cx,c.cy),a=c.normal*Math.PI/180,n=[Math.cos(a),Math.sin(a)],t=[-n[1],n[0]],
   R=c.radius/GL,base=[c.px/GL,c.py/GL],h=(center[0]-base[0])*n[0]+(center[1]-base[1])*n[1],
   anchor=[center[0]-h*n[0],center[1]-h*n[1]],extent=Math.max(R*2.5,30/GL),offset=(p,u,s)=>p.map((x,k)=>x+s*u[k]),
   col=h<R?'#A06B37':gPassiveInk,C=project(center),rim=project(offset(center,n,R)),radius=Math.hypot(rim[0]-C[0],rim[1]-C[1]);
  if(![...C,radius].every(Number.isFinite))continue;
  const A=project(offset(anchor,t,-extent)),B=project(offset(anchor,t,extent)),P=project(anchor),ref='contact:'+c.id;
  if(hit){hit.push({key:ref,kind:'point',p:P,r:5*unit,priority:1,overlayOnly:true});hit.push({key:ref,kind:'segment',a:A,b:B,r:3*unit,priority:3,overlayOnly:true});hit.push({key:ref,kind:'ring',p:C,radius,r:3*unit,priority:3,overlayOnly:true})}
  svg+='<g class="g-object g-load-object g-analysis-glyph" data-glyph-kind="contact" data-gpick="'+gEsc(ref)+'" pointer-events="none">'+line(A,B,col,1.6)+
   '<circle cx="'+C[0]+'" cy="'+C[1]+'" r="'+radius+'" fill="none" stroke="'+col+'" stroke-width="'+1.2*unit+'" stroke-dasharray="'+4*unit+' '+3*unit+'"/>'+
   gSvgCircle(P,2.2*unit,col,col,.5*unit);
  // Ground hatch lines extend behind the allowed half-space.
  for(let i=-3;i<=3;i++){
   const u=offset(anchor,t,i*extent/3),v=offset(offset(u,t,-extent*.07),n,-extent*.08);
   svg+=line(project(u),project(v),col,.8);
  }
  // The open normal arrow is geometry only, not a force magnitude.
  const normal=gGlyphArrow(ref,P,[n[0],-n[1]],19,unit,col,hit,{open:true,dash:3*unit+' '+2*unit,width:1.3,priority:3});
  svg+=normal.html+(labels?gSvgText([normal.tip[0]+3*unit,normal.tip[1]-3*unit],'n',col,9*unit):'');
  if(labels)svg+=gGlyphCaption(ref,B,(c.name||c.id)+' · circle/plane',unit,col,hit);
  const current=typeof gCurrent==='function'?gCurrent():null,solved=live&&typeof gp!=='undefined'&&(!current||current.q===q)&&!(typeof gDraggingPose!=='undefined'&&gDraggingPose)?gp?.frames?.[gi]:null,o=solved?.ok?solved.contact?.[c.id]:null;
  if(o?.loaded){
   const F=Math.hypot(o.forceX,o.forceY);
   if(Number.isFinite(F)&&F>0){
    const from=project([o.x*1000/GL,o.y*1000/GL]),u=[o.forceX/F,-o.forceY/F],shape=gGlyphArrow(ref,from,u,35,unit,gResultInk,hit,{dash:2*unit+' '+2*unit,width:1.8});
    svg+='<g data-glyph-kind="result">'+shape.html+(labels?gGlyphCaption(ref,shape.tip,c.id+' |Fc| '+F.toFixed(2)+' N',unit,gResultInk,hit):'')+'</g>';
   }
  }
  svg+='</g>';
 }
 return svg;
}
function gContactPairOverlay(c,l,q,project,css,m){
 const u=1/Math.max(.001,css),A=gWorld(gPose(l,q,c.body),c.cx,c.cy),B=gWorld(gPose(l,q,c.bodyB),c.cxB,c.cyB),d=Math.hypot(A[0]-B[0],A[1]-B[1]),gap=d-(c.radius+c.radiusB)/GL,
  a=project(A),b=project(B),extent=(z,R)=>Math.hypot(...project([z[0]+R/GL,z[1]]).map((v,i)=>v-project(z)[i])),
  ra=extent(A,c.radius),rb=extent(B,c.radiusB),ref='contact:'+c.id,col=gap<0?'#A06B37':gPassiveInk;
 if(![...a,...b,ra,rb].every(Number.isFinite))return '';
 const live=typeof gm!=='undefined'&&m===gm,hit=live&&typeof gHitIndex!=='undefined'&&Array.isArray(gHitIndex)?gHitIndex:null,labels=!live||typeof gShowLabels==='undefined'||gShowLabels;
 const ring=(p,r)=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+r+'" fill="none" stroke="'+col+'" stroke-width="'+1.2*u+'" stroke-dasharray="'+4*u+' '+3*u+'"/>';
 let svg='<g class="g-object g-load-object g-analysis-glyph" data-glyph-kind="contact" data-gpick="'+gEsc(ref)+'" pointer-events="none">'+ring(a,ra)+ring(b,rb);
 if(hit)for(const [p,radius] of [[a,ra],[b,rb]])hit.push({key:ref,kind:'ring',p,radius,r:3*u,priority:3,overlayOnly:true});
 const P=d>1e-12?project(A.map((v,i)=>v+(A[i]-B[i])/d*(-c.radius/GL-gap/2))):a;
 svg+=gSvgLine(a,b,col,.8*u)+gSvgCircle(P,2.7*u,col,'white',.8*u)+(labels?gGlyphCaption(ref,P,(c.name||c.id)+' · circle/circle',u,col,hit):'');
 if(hit)hit.push({key:ref,kind:'point',p:P,r:6*u,priority:1,overlayOnly:true});
 const current=typeof gCurrent==='function'?gCurrent():null,z=live&&typeof gp!=='undefined'&&(!current||current.q===q)&&!(typeof gDraggingPose!=='undefined'&&gDraggingPose)?gp?.frames?.[gi]:null,o=z?.ok?z.contact?.[c.id]:null,F=o?.loaded?Math.hypot(o.forceX,o.forceY):0;
 if(Number.isFinite(F)&&F>0){
  const from=project([o.x*1000/GL,o.y*1000/GL]),dir=[o.forceX/F,-o.forceY/F],a1=gGlyphArrow(ref,from,dir,35,u,gResultInk,hit,{dash:2*u+' '+2*u,width:1.8}),a2=gGlyphArrow(ref,from,dir.map(v=>-v),35,u,gResultInk,hit,{dash:2*u+' '+2*u,width:1.8});
  svg+='<g data-glyph-kind="result">'+a1.html+a2.html+(labels?gGlyphCaption(ref,a1.tip,c.id+' |Fc| '+F.toFixed(2)+' N',u,gResultInk,hit):'')+'</g>';
 }
 return svg+'</g>';
}
function gContactOpen(id=null){
 let d=document.getElementById('gContactDialog');
 if(!d){
  d=document.createElement('dialog');d.id='gContactDialog';d.className='g-json-dialog';d.setAttribute('aria-labelledby','gContactHeading');
  d.innerHTML=`<div class="g-json-header"><div><h2 id="gContactHeading">Compliant contact</h2><p>Explicit circular proxy pairs · penalty force · no automatic collision solver</p></div><button id="gContactClose" type="button" aria-label="Close contact setup">×</button></div>
  <div class="g-json-body" style="gap:10px">
   <p class="g-json-note">Choose moving circle A against a fixed plane or another circular proxy B (moving or grounded). Penalty stiffness allows finite penetration; smooth kinetic friction does not enforce sticking or rolling.</p>
   <label for="gContactWhich">Contact element</label><select id="gContactWhich"></select>
   <label for="gContactType">Contact geometry</label><select id="gContactType"><option value="circle-plane">Circle A / fixed plane</option><option value="circle-circle">Circle A / circle B</option></select>
   <label for="gContactBody">Moving body A</label><select id="gContactBody"></select>
   <div id="gContactPairBody" hidden><label for="gContactBodyB">Reference body B</label><select id="gContactBodyB"></select></div>
   <div class="mw-eng-grid">
   <label class="mw-eng-field">Center x (body mm)<input type="number" id="gContactCX" step="any"></label><label class="mw-eng-field">Center y (body mm)<input type="number" id="gContactCY" step="any"></label>
   <label class="mw-eng-field">Radius (mm; explicit proxy)<input type="number" id="gContactRadius" min="0" step="any"></label>
   <label class="mw-eng-field g-contact-plane">Plane point x (world mm)<input type="number" id="gContactPX" step="any"></label><label class="mw-eng-field g-contact-plane">Plane point y (world mm)<input type="number" id="gContactPY" step="any"></label>
   <label class="mw-eng-field g-contact-plane">Outward normal (° CCW from +X)<input type="number" id="gContactNormal" step="any"></label>
   <label class="mw-eng-field g-contact-pair" hidden>Center B x (local mm)<input type="number" id="gContactCXB" step="any"></label><label class="mw-eng-field g-contact-pair" hidden>Center B y (local mm)<input type="number" id="gContactCYB" step="any"></label>
   <label class="mw-eng-field g-contact-pair" hidden>Radius B (mm)<input type="number" id="gContactRadiusB" min="0" step="any"></label>
   <p class="mw-eng-note g-contact-pair" hidden>Reported force is on A; positive normal points B → A. B receives the opposite force at the same contact point.</p>
   <label class="mw-eng-field">Normal stiffness (N/m)<input type="number" id="gContactK" min="0" step="any"></label><label class="mw-eng-field">Normal damping (N·s/m)<input type="number" id="gContactD" min="0" step="any"></label>
   <label class="mw-eng-field">Sliding friction μ<input type="number" id="gContactMu" min="0" max="10" step="any"></label><label class="mw-eng-field">Friction transition (m/s)<input type="number" id="gContactSlip" min="0.00001" step="any"></label>
   </div>
   <div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" id="gContactGround">Horizontal floor</button><button type="button" id="gContactCOM">Use body COM</button><button type="button" id="gContactEnable">Suppress</button><button type="button" id="gContactDelete">Delete</button><button type="button" id="gContactMeasure">Measure contact</button></div>
   <div id="gContactStatus" class="g-json-status" aria-live="polite">Specify the contact geometry and material parameters.</div>
   <p class="g-json-note">A high stiffness/damping or a very small regularization speed can force small integration steps; check penetration, force convergence and solver status. The drawn proxy is not inferred from a schematic outline. Motion constraints take priority: a fully prescribed model reports required effort, while a free body responds dynamically.</p>
  </div><div class="g-json-footer"><button type="button" id="gContactApply" class="primary">Add contact</button><span></span><button id="gContactDone" type="button">Done</button></div>`;
  document.body.appendChild(d);
  const get=id=>document.getElementById(id),P='gContact',fields={cx:'CX',cy:'CY',radius:'Radius',px:'PX',py:'PY',normal:'Normal',cxB:'CXB',cyB:'CYB',radiusB:'RadiusB',stiffness:'K',damping:'D',mu:'Mu',slipVelocity:'Slip'};
  const status=(msg,state='')=>{const e=get(P+'Status');if(typeof gNoticeInline==='function')gNoticeInline(e,msg,state,'contact');else{e.textContent=msg;e.dataset.state=state}};
  const contacts=()=>gm.physics?.contacts||[],activeBodies=()=>gActiveBodies(gm).filter(b=>b.id!=='G');
  const option=(el,value,label)=>{const o=document.createElement('option');o.value=value;o.textContent=label;el.append(o)};
  let contactSnapshot='';
  function refresh(id=''){
   if(typeof gModelSnapshot==='function')contactSnapshot=gModelSnapshot();
   const e=get(P+'Which');e.replaceChildren();option(e,'','New contact element');
   for(const c of contacts())option(e,c.id,(c.name||c.id)+' · '+(gm.bodies.find(b=>b.id===c.body)?.name||c.body)+(c.suppressed?' (suppressed)':''));
   e.value=id;load();
  }
  function showType(){
   const pair=get(P+'Type').value==='circle-circle';
   for(const e of Array.from(d.querySelectorAll('.g-contact-plane')))e.style.display=pair?'none':'';
   for(const e of Array.from(d.querySelectorAll('.g-contact-pair'))){e.hidden=!pair;e.style.display=pair?'':'none'}
   get(P+'PairBody').hidden=!pair;get(P+'PairBody').style.display=pair?'':'none';get(P+'Ground').style.display=pair?'none':'';
   get(P+'Apply').disabled=!get(P+'Body').value||(pair&&!get(P+'BodyB').value);
  }
  function selectB(id){
   const s=get(P+'BodyB'),A=get(P+'Body').value,bodies=gActiveBodies(gm).filter(b=>b.id!==A);s.replaceChildren();
   for(const b of bodies)option(s,b.id,b.name+' ['+b.id+']');
   if(id&&!bodies.some(b=>b.id===id)&&id!==A)option(s,id,id+' (inactive)');
   s.value=id&&id!==A?id:(bodies.find(b=>b.id!=='G')?.id||'G');
   showType();
  }
  function load(){
   const c=contacts().find(x=>x.id===get(P+'Which').value),bodies=activeBodies(),sel=get(P+'Body');sel.replaceChildren();
   for(const b of bodies)option(sel,b.id,b.name+' ['+b.id+']');
   if(c&&!bodies.some(b=>b.id===c.body))option(sel,c.body,c.body+' (inactive)');
   const selected=String(typeof gSelected==='undefined'?'':gSelected).startsWith('body:')?gSelected.slice(5):'';
   sel.value=c?.body??(bodies.some(b=>b.id===selected)?selected:bodies[0]?.id||'');
   const b=gm.bodies.find(b=>b.id===sel.value),radius=b?.kind==='profile'&&Array.isArray(b.outline)?Math.max(...b.outline.map(v=>Math.hypot(v[0]-(b.comX||0),v[1]-(b.comY||0)))):25;
   get(P+'Type').value=gContactPair(c||{})?'circle-circle':'circle-plane';selectB(c?.bodyB);
   const other=gm.bodies.find(b=>b.id===get(P+'BodyB').value),radiusB=other?.kind==='profile'&&Array.isArray(other.outline)?Math.max(...other.outline.map(v=>Math.hypot(v[0]-(other.comX||0),v[1]-(other.comY||0)))):25;
   const defaults={cx:b?.comX??0,cy:b?.comY??0,radius:pxRadius(radius),px:0,py:0,normal:90,cxB:other?.comX??0,cyB:other?.comY??0,radiusB:pxRadius(radiusB),stiffness:10000,damping:30,mu:0,slipVelocity:.01};
   for(const [k,suffix] of Object.entries(fields))get(P+suffix).value=String(c?.[k]??defaults[k]);
   get(P+'Enable').disabled=!c;get(P+'Delete').disabled=!c;get(P+'Measure').disabled=!c||typeof gOpenDirectMeasure!=='function';get(P+'Enable').textContent=c?.suppressed?'Restore':'Suppress';get(P+'Apply').disabled=!sel.value;get(P+'Apply').textContent=c?'Update contact':'Add contact';showType();
   const frame=typeof gp!=='undefined'?gp?.frames?.[gi]:null,o=c&&frame?.contact?.[c.id];
   status(o&&frame.ok?'Frame '+(gi+1)+': gap '+(o.gap*1000).toFixed(4)+' mm; normal force '+o.normalForce.toFixed(4)+' N; tangential force '+o.frictionForce.toFixed(4)+' N.':c?'Contact configured. Run dynamics to evaluate normal force and penetration.':'Specify the contact geometry and material parameters.');
  }
  function pxRadius(r){return Number.isFinite(r)&&r>0?Math.round(r*1e4)/1e4:25}
  function commit(edit,msg){
   if(d.hasAttribute?.('data-mw-dock-dialog')&&typeof gModelSnapshot==='function'&&contactSnapshot!==gModelSnapshot())throw Error('Model changed. Reopen contact setup to reload the current assembly.');
   if(typeof gEngCommit==='function')gEngCommit(edit,msg);
   else{const next=JSON.parse(JSON.stringify(gm));edit(next);gCheck(next);gPhysicsCheck(next);gContactCheck(next);gm=gNormalize(next);gInvalidate(msg)}
  }
  function idNow(){return get(P+'Which').value}
  function read(){
   const c={body:get(P+'Body').value,type:get(P+'Type').value},pair=gContactPair(c),keys=['cx','cy','radius','stiffness','damping','mu','slipVelocity',...(pair?['cxB','cyB','radiusB']:['px','py','normal'])];
   if(pair)c.bodyB=get(P+'BodyB').value;
   for(const k of keys){const e=get(P+fields[k]);if(e.value===''||!Number.isFinite(Number(e.value)))throw Error('Enter finite contact geometry/material parameters.');c[k]=Number(e.value)}
   return c;
  }
  get(P+'Apply').onclick=()=>{
   try{
    const props=read(),existing=contacts().find(c=>c.id===idNow());let n=1;while(contacts().some(c=>c.id==='CT'+n)||(typeof gInstrumentReservedIDs==='function'&&gInstrumentReservedIDs(gm,'contact').has('CT'+n)))n++;const id=existing?.id||'CT'+n;
    commit(m=>{m.physics.contacts??=[];const c={...props,id,name:existing?.name||((m.bodies.find(b=>b.id===props.body)?.name||props.body)+' / '+(gContactPair(props)?m.bodies.find(b=>b.id===props.bodyB)?.name||props.bodyB:'plane')).slice(0,100),suppressed:existing?.suppressed??false};const idx=m.physics.contacts.findIndex(v=>v.id===id);if(idx<0)m.physics.contacts.push(c);else m.physics.contacts[idx]=c;if(m.physics.mode==='kinematics')m.physics.mode='auto';gContactCheck(m)},'Updated compliant contact. Run dynamics to inspect force.');
    refresh(id);status('Saved '+id+'. A free body will respond to this compliant contact; prescribed motion reports required effort.','ok');
   }catch(e){status(e.message,'error')}
  };
  get(P+'Delete').onclick=()=>{try{const id=idNow();if(!id)return;commit(m=>{m.physics.contacts=m.physics.contacts.filter(c=>c.id!==id)},'Removed contact '+id+'.');refresh();status('Contact removed.','ok')}catch(e){status(e.message,'error')}};
  get(P+'Enable').onclick=()=>{try{const id=idNow();if(!id)return;commit(m=>{const c=m.physics.contacts.find(c=>c.id===id);c.suppressed=!c.suppressed},'Updated contact activation.');refresh(id)}catch(e){status(e.message,'error')}};
  get(P+'Which').onchange=load;
  get(P+'Measure').onclick=()=>{const id=idNow();if(id&&typeof gOpenDirectMeasure==='function'){d.close();gOpenDirectMeasure('contact:'+id)}};
  get(P+'Body').onchange=()=>{const b=gm.bodies.find(b=>b.id===get(P+'Body').value);if(!idNow()&&b){get(P+'CX').value=b.comX??0;get(P+'CY').value=b.comY??0}selectB(get(P+'BodyB').value)};
  get(P+'Type').onchange=showType;
  get(P+'BodyB').onchange=()=>{const b=gm.bodies.find(b=>b.id===get(P+'BodyB').value);if(b){get(P+'CXB').value=b.comX??0;get(P+'CYB').value=b.comY??0}showType()};
  get(P+'Ground').onclick=()=>{get(P+'PX').value=0;get(P+'PY').value=0;get(P+'Normal').value=90};
  get(P+'COM').onclick=()=>{const b=gm.bodies.find(b=>b.id===get(P+'Body').value);if(b){get(P+'CX').value=b.comX??0;get(P+'CY').value=b.comY??0}};
  get(P+'Close').onclick=get(P+'Done').onclick=()=>d.close();
  d.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();d.close()}});d.addEventListener('keyup',e=>e.stopPropagation());d._gContactRefresh=refresh;
 }
 gStop();const selected=String(typeof gSelected==='undefined'?'':gSelected);const ref=typeof id==='string'?id.replace(/^contact:/,''):selected.startsWith('contact:')?selected.slice(8):'';d._gContactRefresh(ref);if(typeof gDockDialogOpen==='function'&&gDockDialogOpen(d,'Contact setup'))return;if(!d.open)d.showModal();
}
if(typeof document!=='undefined'){const b=document.getElementById('gContactTool');if(b)b.onclick=gContactOpen}
