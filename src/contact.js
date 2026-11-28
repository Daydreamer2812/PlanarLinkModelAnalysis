"use strict";
/* Explicit, compliant circular contact against a stationary infinite plane.
   This element does not detect arbitrary body collisions, rigid impacts,
   static/rolling friction, restitution events, or profile interference.
   Contact length model inputs are mm; geometry/forces/energy outputs are SI. */
function gContactNormalize(m){
 const p=m.physics;if(!p||typeof p!=='object')return m;
 p.contacts=p.contacts??[];
 if(Array.isArray(p.contacts))p.contacts=p.contacts.filter(c=>c&&m.bodies.some(b=>b.id===c.body&&b.id!=='G'));
 return m;
}
function gContactCheck(m){
 const cs=m.physics?.contacts;if(cs===undefined)return m;
 if(!Array.isArray(cs)||cs.length>50)throw Error('Limit: 50 explicit circle-plane contacts.');
 const ids=new Set(),finite=(x,limit)=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=limit;
 for(const c of cs){
  if(!c||typeof c!=='object'||Array.isArray(c)||typeof c.id!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,30}$/.test(c.id)||ids.has(c.id)||
    (c.name!==undefined&&typeof c.name!=='string')||(c.suppressed!==undefined&&typeof c.suppressed!=='boolean')||!m.bodies.some(b=>b.id===c.body&&b.id!=='G')||
    !['cx','cy','px','py','radius','normal'].every(k=>finite(c[k],1e7))||c.radius<=0||
    !['stiffness','damping'].every(k=>finite(c[k],1e12))||c.stiffness<=0||c.damping<0||
    !finite(c.mu??0,10)||(c.mu??0)<0||!finite(c.slipVelocity??.01,1e4)||(c.slipVelocity??.01)<1e-5)
   throw Error('Invalid circle-plane contact. Use one moving body, finite mm center/radius/plane point (radius > 0), global normal angle (deg), k > 0 N/m, c ≥ 0 N·s/m, 0 ≤ μ ≤ 10, slip velocity ≥ 0.00001 m/s.');
  ids.add(c.id);
 }return m;
}
function gContactHasActive(m){
 const active=new Set(gActiveBodies(m).map(b=>b.id));
 return (m.physics?.contacts||[]).some(c=>!c.suppressed&&active.has(c.body));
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
function gContactEvaluate(m,l,q,qd,wrench,record=true){
 const result={},rows=[];let potential=0,powerElastic=0,powerResistance=0;
 if(!m.physics?.contacts?.length)return {result,potential,powerElastic,powerResistance,rows};
 const Ls=GL/1000;
 for(const c of m.physics.contacts){
  const k=l.map.get(c.body);if(c.suppressed||k===undefined)continue;
  const pose=gPose(l,q,c.body),v=qd.slice(k,k+3),{output:o,r,n,t}=gCirclePlaneStats(c,[pose[0]*Ls,pose[1]*Ls,pose[2]],[v[0]*Ls,v[1]*Ls,v[2]]);
  wrench(c.body,r,o.forceX,o.forceY);potential+=o.potential;powerElastic+=o.elasticPower;powerResistance+=o.dampingPower+o.frictionPower;
  if(record)result[c.id]=o;
  if(o.active){
   const gradient=u=>{const g=Array(q.length).fill(0);g[k]=Ls*u[0];g[k+1]=Ls*u[1];g[k+2]=r[0]*u[1]-r[1]*u[0];return g};
   // Bound local elastic and damping rates for existing explicit RK
   // contact-step restriction. Include conservative friction coupling
   // and regularized Coulomb slope; adaptivity still decides acceptance.
   const mu=c.mu??0;
   rows.push({gradient:gradient(n),stiffness:c.stiffness*(1+mu),damping:c.damping*(1+2*mu)});
   if(mu>0&&o.loaded)rows.push({gradient:gradient(t),stiffness:mu*c.stiffness,damping:mu*o.normalForce/(c.slipVelocity??.01)+2*mu*c.damping});
  }
 }
 return {result,potential,powerElastic,powerResistance,rows};
}
function gContactOverlay(l,q,project,css,m=gm){
 // Circle proxy and visible plane extent are explanatory model symbols;
 // the force law's plane itself is mathematically infinite.
 const unit=1/Math.max(.001,css),line=(a,b,c,w=1.5)=>gSvgLine(a,b,c,w*unit);
 let svg='';
 for(const c of m.physics?.contacts||[]){
  if(c.suppressed||!l.map.has(c.body))continue;
  const p=gPose(l,q,c.body),center=gWorld(p,c.cx,c.cy),a=c.normal*Math.PI/180,n=[Math.cos(a),Math.sin(a)],t=[-n[1],n[0]],
   R=c.radius/GL,base=[c.px/GL,c.py/GL],h=(center[0]-base[0])*n[0]+(center[1]-base[1])*n[1],
   anchor=[center[0]-h*n[0],center[1]-h*n[1]],extent=Math.max(R*2.5,30/GL),offset=(p,u,s)=>p.map((x,k)=>x+s*u[k]),
   col=h<R?'#b04b33':'#647d8b',C=project(center),rim=project(offset(center,n,R)),radius=Math.hypot(rim[0]-C[0],rim[1]-C[1]);
  if(![...C,radius].every(Number.isFinite))continue;
  const A=project(offset(anchor,t,-extent)),B=project(offset(anchor,t,extent)),P=project(anchor),ref='contact:'+c.id;
  if(typeof gHitIndex!=='undefined'&&Array.isArray(gHitIndex)){gHitIndex.push({key:ref,kind:'point',p:P,r:5*unit,priority:1});gHitIndex.push({key:ref,kind:'segment',a:A,b:B,r:3*unit,priority:3})}
  svg+='<g class="g-object g-load-object" data-gpick="'+gEsc(ref)+'" pointer-events="none">'+line(A,B,col,1.6)+
   '<circle cx="'+C[0]+'" cy="'+C[1]+'" r="'+radius+'" fill="none" stroke="'+col+'" stroke-width="'+1.2*unit+'" stroke-dasharray="'+4*unit+' '+3*unit+'"/>'+
   gSvgCircle(P,2.2*unit,col,col,.5*unit);
  // Ground hatch lines extend behind the allowed half-space.
  for(let i=-3;i<=3;i++){
   const u=offset(anchor,t,i*extent/3),v=offset(offset(u,t,-extent*.07),n,-extent*.08);
   svg+=line(project(u),project(v),col,.8);
  }
  const target=project(offset(anchor,n,Math.max(R*.45,10/GL))),dx=target[0]-P[0],dy=target[1]-P[1],len=Math.hypot(dx,dy),ux=dx/Math.max(len,1e-9),uy=dy/Math.max(len,1e-9),hh=Math.min(7*unit,len*.45);
  svg+=line(P,target,col,1.3)+'<polygon fill="'+col+'" points="'+[target,[target[0]-hh*ux+hh*.48*uy,target[1]-hh*uy-hh*.48*ux],[target[0]-hh*ux-hh*.48*uy,target[1]-hh*uy+hh*.48*ux]].map(p=>p.join(',')).join(' ')+'"/>'+
   gSvgText([B[0]+4*unit,B[1]-5*unit],(c.name||c.id)+' · circle/plane',col,10*unit,'paint-order="stroke fill" stroke="#fff" stroke-width="'+2*unit+'"');
  const solved=typeof gp!=='undefined'?gp?.frames?.[gi]:null,o=solved?.ok?solved.contact?.[c.id]:null;
  if(o?.loaded){
   const F=Math.hypot(o.forceX,o.forceY);
   if(Number.isFinite(F)&&F>0){
    const from=project([o.x*1000/GL,o.y*1000/GL]),u=[o.forceX/F,-o.forceY/F],len=35*unit,to=[from[0]+u[0]*len,from[1]+u[1]*len],back=[to[0]-u[0]*6*unit,to[1]-u[1]*6*unit],v=[-u[1]*3*unit,u[0]*3*unit],colF='#ac5732';
    svg+=line(from,to,colF,1.6)+'<polygon fill="'+colF+'" points="'+[to,[back[0]+v[0],back[1]+v[1]],[back[0]-v[0],back[1]-v[1]]].map(p=>p.join(',')).join(' ')+'"/>'+gSvgText([to[0]+4*unit,to[1]+4*unit],(c.id+' |F| '+F.toFixed(2)+' N'),colF,10*unit,'paint-order="stroke fill" stroke="#fff" stroke-width="'+2*unit+'"');
   }
  }
  svg+='</g>';
 }
 return svg;
}
function gContactOpen(id=null){
 let d=document.getElementById('gContactDialog');
 if(!d){
  d=document.createElement('dialog');d.id='gContactDialog';d.className='g-json-dialog';d.setAttribute('aria-labelledby','gContactHeading');
  d.innerHTML=`<div class="g-json-header"><div><h2 id="gContactHeading">Circle–plane contact</h2><p>Explicit compliant element · stationary plane · no general collision solver</p></div><button id="gContactClose" type="button" aria-label="Close contact setup">×</button></div>
  <div class="g-json-body" style="gap:10px">
   <p class="g-json-note">Define a circular contact proxy attached to a rigid body, and an infinite stationary plane in world XY. The plane normal points toward the allowed side. Contact permits penetration and uses a non-adhesive spring–damper. Optional kinetic friction is smooth; it does not enforce sticking or rolling.</p>
   <label for="gContactWhich">Contact element</label><select id="gContactWhich"></select>
   <label for="gContactBody">Moving body</label><select id="gContactBody"></select>
   <div class="mw-eng-grid">
   <label class="mw-eng-field">Center x (body mm)<input type="number" id="gContactCX" step="any"></label><label class="mw-eng-field">Center y (body mm)<input type="number" id="gContactCY" step="any"></label>
   <label class="mw-eng-field">Radius (mm; explicit proxy)<input type="number" id="gContactRadius" min="0" step="any"></label>
   <label class="mw-eng-field">Plane point x (world mm)<input type="number" id="gContactPX" step="any"></label><label class="mw-eng-field">Plane point y (world mm)<input type="number" id="gContactPY" step="any"></label>
   <label class="mw-eng-field">Outward normal (° CCW from +X)<input type="number" id="gContactNormal" step="any"></label>
   <label class="mw-eng-field">Normal stiffness (N/m)<input type="number" id="gContactK" min="0" step="any"></label><label class="mw-eng-field">Normal damping (N·s/m)<input type="number" id="gContactD" min="0" step="any"></label>
   <label class="mw-eng-field">Sliding friction μ<input type="number" id="gContactMu" min="0" max="10" step="any"></label><label class="mw-eng-field">Friction transition (m/s)<input type="number" id="gContactSlip" min="0.00001" step="any"></label>
   </div>
   <div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" id="gContactGround">Horizontal floor</button><button type="button" id="gContactCOM">Use body COM</button><button type="button" id="gContactEnable">Suppress</button><button type="button" id="gContactDelete">Delete</button><button type="button" id="gContactMeasure">Measure contact</button></div>
   <div id="gContactStatus" class="g-json-status" aria-live="polite">Specify the contact geometry and material parameters.</div>
   <p class="g-json-note">A high stiffness/damping or a very small regularization speed can force small integration steps; check penetration, force convergence and solver status. The drawn proxy is not inferred from a schematic outline. Motion constraints take priority: a fully prescribed model reports required effort, while a free body responds dynamically.</p>
  </div><div class="g-json-footer"><button type="button" id="gContactApply" class="primary">Add contact</button><span></span><button id="gContactDone" type="button">Done</button></div>`;
  document.body.appendChild(d);
  const get=id=>document.getElementById(id),P='gContact',fields={cx:'CX',cy:'CY',radius:'Radius',px:'PX',py:'PY',normal:'Normal',stiffness:'K',damping:'D',mu:'Mu',slipVelocity:'Slip'};
  const status=(msg,state='')=>{const e=get(P+'Status');e.textContent=msg;e.dataset.state=state};
  const contacts=()=>gm.physics?.contacts||[],activeBodies=()=>gActiveBodies(gm).filter(b=>b.id!=='G');
  const option=(el,value,label)=>{const o=document.createElement('option');o.value=value;o.textContent=label;el.append(o)};
  function refresh(id=''){
   const e=get(P+'Which');e.replaceChildren();option(e,'','New contact element');
   for(const c of contacts())option(e,c.id,(c.name||c.id)+' · '+(gm.bodies.find(b=>b.id===c.body)?.name||c.body)+(c.suppressed?' (suppressed)':''));
   e.value=id;load();
  }
  function load(){
   const c=contacts().find(x=>x.id===get(P+'Which').value),bodies=activeBodies(),sel=get(P+'Body');sel.replaceChildren();
   for(const b of bodies)option(sel,b.id,b.name+' ['+b.id+']');
   if(c&&!bodies.some(b=>b.id===c.body))option(sel,c.body,c.body+' (inactive)');
   const selected=String(typeof gSelected==='undefined'?'':gSelected).startsWith('body:')?gSelected.slice(5):'';
   sel.value=c?.body??(bodies.some(b=>b.id===selected)?selected:bodies[0]?.id||'');
   const b=gm.bodies.find(b=>b.id===sel.value),radius=b?.kind==='profile'&&Array.isArray(b.outline)?Math.max(...b.outline.map(v=>Math.hypot(v[0]-(b.comX||0),v[1]-(b.comY||0)))):25;
   const defaults={cx:b?.comX??0,cy:b?.comY??0,radius:pxRadius(radius),px:0,py:0,normal:90,stiffness:10000,damping:30,mu:0,slipVelocity:.01};
   for(const [k,suffix] of Object.entries(fields))get(P+suffix).value=String(c?.[k]??defaults[k]);
   get(P+'Enable').disabled=!c;get(P+'Delete').disabled=!c;get(P+'Measure').disabled=!c||typeof gOpenDirectMeasure!=='function';get(P+'Enable').textContent=c?.suppressed?'Restore':'Suppress';get(P+'Apply').disabled=!sel.value;get(P+'Apply').textContent=c?'Update contact':'Add contact';
   const frame=typeof gp!=='undefined'?gp?.frames?.[gi]:null,o=c&&frame?.contact?.[c.id];
   status(o&&frame.ok?'Frame '+(gi+1)+': gap '+(o.gap*1000).toFixed(4)+' mm; normal force '+o.normalForce.toFixed(4)+' N; tangential force '+o.frictionForce.toFixed(4)+' N.':c?'Contact configured. Run dynamics to evaluate normal force and penetration.':'Specify the contact geometry and material parameters.');
  }
  function pxRadius(r){return Number.isFinite(r)&&r>0?Math.round(r*1e4)/1e4:25}
  function commit(edit,msg){
   if(typeof gEngCommit==='function')gEngCommit(edit,msg);
   else{const next=JSON.parse(JSON.stringify(gm));edit(next);gCheck(next);gPhysicsCheck(next);gContactCheck(next);gm=gNormalize(next);gInvalidate(msg)}
  }
  function idNow(){return get(P+'Which').value}
  function read(){
   const c={body:get(P+'Body').value};
   for(const [k,suffix] of Object.entries(fields)){const e=get(P+suffix);if(e.value===''||!Number.isFinite(Number(e.value)))throw Error('Enter finite contact geometry/material parameters.');c[k]=Number(e.value)}
   return c;
  }
  get(P+'Apply').onclick=()=>{
   try{
    const props=read(),existing=contacts().find(c=>c.id===idNow());let n=1;while(contacts().some(c=>c.id==='CT'+n)||(typeof gInstrumentReservedIDs==='function'&&gInstrumentReservedIDs(gm,'contact').has('CT'+n)))n++;const id=existing?.id||'CT'+n;
    commit(m=>{m.physics.contacts??=[];const c={...existing,...props,id,name:existing?.name||'Contact '+id};const idx=m.physics.contacts.findIndex(v=>v.id===id);if(idx<0)m.physics.contacts.push(c);else m.physics.contacts[idx]=c;if(m.physics.mode==='kinematics')m.physics.mode='auto';gContactCheck(m)},'Updated circle-plane contact. Run dynamics to inspect force.');
    refresh(id);status('Saved '+id+'. A free body will respond to this compliant contact; prescribed motion reports required effort.','ok');
   }catch(e){status(e.message,'error')}
  };
  get(P+'Delete').onclick=()=>{try{const id=idNow();if(!id)return;commit(m=>{m.physics.contacts=m.physics.contacts.filter(c=>c.id!==id)},'Removed contact '+id+'.');refresh();status('Contact removed.','ok')}catch(e){status(e.message,'error')}};
  get(P+'Enable').onclick=()=>{try{const id=idNow();if(!id)return;commit(m=>{const c=m.physics.contacts.find(c=>c.id===id);c.suppressed=!c.suppressed},'Updated contact activation.');refresh(id)}catch(e){status(e.message,'error')}};
  get(P+'Which').onchange=load;
  get(P+'Measure').onclick=()=>{const id=idNow();if(id&&typeof gOpenDirectMeasure==='function'){d.close();gOpenDirectMeasure('contact:'+id)}};
  get(P+'Body').onchange=()=>{const b=gm.bodies.find(b=>b.id===get(P+'Body').value);if(!idNow()&&b){get(P+'CX').value=b.comX??0;get(P+'CY').value=b.comY??0}};
  get(P+'Ground').onclick=()=>{get(P+'PX').value=0;get(P+'PY').value=0;get(P+'Normal').value=90};
  get(P+'COM').onclick=()=>{const b=gm.bodies.find(b=>b.id===get(P+'Body').value);if(b){get(P+'CX').value=b.comX??0;get(P+'CY').value=b.comY??0}};
  get(P+'Close').onclick=get(P+'Done').onclick=()=>d.close();
  d.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();d.close()}});d.addEventListener('keyup',e=>e.stopPropagation());d._gContactRefresh=refresh;
 }
 gStop();const selected=String(typeof gSelected==='undefined'?'':gSelected);const ref=typeof id==='string'?id.replace(/^contact:/,''):selected.startsWith('contact:')?selected.slice(8):'';d._gContactRefresh(ref);if(!d.open)d.showModal();
}
if(typeof document!=='undefined'){const b=document.getElementById('gContactTool');if(b)b.onclick=gContactOpen}
