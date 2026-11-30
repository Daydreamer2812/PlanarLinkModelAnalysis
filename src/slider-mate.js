"use strict";
/* Exact finite rail coordinates and atomic P-joint construction. Geometry is
 * authored in world XY millimetres; the resulting joint uses the existing
 * body-A local anchor, axis and signed travel schema. No solver state or
 * other body is modified by a draft. */
const gRailMateNumber=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e7;
const gRailMatePoint=v=>Array.isArray(v)&&v.length===2&&v.every(gRailMateNumber);
function gRailMateGeometry(start,end,min=0){
 if(!gRailMatePoint(start)||!gRailMatePoint(end))throw Error('Enter two finite rail endpoints in world XY (mm, magnitude ≤ 10⁷).');
 if(!gRailMateNumber(min))throw Error('Enter a finite signed travel datum (mm).');
 const dx=end[0]-start[0],dy=end[1]-start[1],length=Math.hypot(dx,dy),max=min+length;
 if(!gTravelValid([min,max]))throw Error('Rail endpoints must define a length of at least 0.001 mm and keep signed travel within ±10⁷ mm.');
 const unit=[dx/length,dy/length],angle=Math.atan2(dy,dx)/GDEG,datum=start.map((v,i)=>v-min*unit[i]);
 if(!gRailMatePoint(datum))throw Error('The rail coordinate-zero datum is outside the supported world coordinate range.');
 return {start:start.slice(),end:end.slice(),min,max,datum,length,angle,unit};
}
function gRailMateWorld(b,p){
 const c=Math.cos(b.a*GDEG),s=Math.sin(b.a*GDEG);
 return [b.x+c*p[0]-s*p[1],b.y+s*p[0]+c*p[1]];
}
function gRailMateLocal(b,p){
 const c=Math.cos(b.a*GDEG),s=Math.sin(b.a*GDEG),dx=p[0]-b.x,dy=p[1]-b.y;
 return [c*dx+s*dy,-s*dx+c*dy];
}
function gRailMateID(m,kind){
 const items=kind==='body'?m.bodies:m.joints,prefix=kind==='body'?'B':'J',
  reserved=typeof gInstrumentReservedIDs==='function'?gInstrumentReservedIDs(m,kind):null;
 let n=1;while(items.some(v=>v.id===prefix+n)||reserved?.has(prefix+n))n++;
 return prefix+n;
}
function gRailMatePlan(model,config){
 if(!config||!model||!Array.isArray(model.bodies)||!Array.isArray(model.joints))throw Error('Invalid rail mate or assembly.');
 // Work only on a private candidate. The caller adopts it once and records
 // one history action, so invalid drafts and canceled edits change nothing.
 const candidate=JSON.parse(JSON.stringify(model)),
  old=config.jointId===undefined||config.jointId===null||config.jointId===''?null:candidate.joints.find(j=>j.id===config.jointId);
 if(config.jointId!==undefined&&config.jointId!==null&&config.jointId!==''&&(!old||old.type!=='P'||gIsSuppressed(candidate,'joint:'+old.id)))throw Error('Choose an active prismatic joint to edit.');
 if(old&&(config.guide!==undefined&&config.guide!==old.A||config.slider!==undefined&&config.slider!==old.B))throw Error('Editing a rail cannot replace its guide or carriage bodies.');
 const guideId=old?.A??config.guide,sliderId=old?.B??config.slider,a=candidate.bodies.find(b=>b.id===guideId);
 if(!a||gIsSuppressed(candidate,'body:'+guideId))throw Error('Choose an active guide body A.');
 if(sliderId===guideId)throw Error('Guide and slider must be different bodies.');
 if(sliderId==='G'&&(!old||config.mode==='align'))throw Error('Ground cannot be translated as the slider. Select a moving body B or keep the existing ground attachment.');
 if(!old&&candidate.joints.length>=50)throw Error('Maximum 50 joints.');
 const min=old?gTravelSpan(candidate,old)[0]:config.min??0;
 if(old&&config.min!==undefined&&config.min!==min)throw Error('The existing signed travel datum is preserved when editing a rail.');
 const geom=gRailMateGeometry(config.start,config.end,min),
  {start,end,datum,length,angle,unit,max}=geom, tol=gTravelTolerance,
  aLocal=gRailMateLocal(a,datum), mode=config.mode??'keep';
 if(!gRailMatePoint(aLocal))throw Error('The rail datum lies outside the guide body’s supported local coordinates.');
 if(!['keep','align'].includes(mode))throw Error('Choose Keep position or Align carriage.');
 const modeNew=sliderId==='__new';
 if(modeNew&&candidate.bodies.length>=21)throw Error('Maximum 20 moving bodies.');
 let b=modeNew?null:candidate.bodies.find(z=>z.id===sliderId),local=[0,0],marker=null;
 if(!modeNew){
  if(!b||gIsSuppressed(candidate,'body:'+sliderId))throw Error('Choose an active slider body B or create a new carriage.');
  if(old){
   // Existing edit preserves B's attachment and original relative angle.
   const p=b.markers?.find(p=>p.id===old.bm);local=p?[p.x,p.y]:[old.bx,old.by];marker=p?.id||null;
   if(Math.abs((b.a-a.a-old.rel)*GDEG)>1e-8)throw Error('The existing relative rotation is not aligned. Assemble the joint before editing its rail.');
  }else if(config.marker!==undefined&&config.marker!==null&&config.marker!==''){
   const p=b.markers?.find(p=>p.id===config.marker);if(!p)throw Error('The selected slider marker does not exist.');
   local=[p.x,p.y];marker=p.id;
  }else{
   if(!gRailMatePoint(config.local))throw Error('Enter a finite local X/Y attachment on slider body B.');
   local=config.local.slice();
  }
  if(!gRailMatePoint(local))throw Error('The slider attachment lies outside supported local coordinates.');
 }
 let anchor=modeNew?null:gRailMateWorld(b,local),gap=0,offset=0,target,translation=[0,0];
 if(anchor){const dx=anchor[0]-start[0],dy=anchor[1]-start[1];offset=dx*unit[0]+dy*unit[1];gap=-dx*unit[1]+dy*unit[0]}
 if(modeNew||mode==='align'){
  const s=config.position;
  if(!Number.isFinite(s)||typeof s!=='number'||s<0||s>length)throw Error('Initial carriage position must be between 0 and '+length.toFixed(6)+' mm from the first rail endpoint.');
  offset=s;target=start.map((v,i)=>v+offset*unit[i]);
  if(modeNew){
   const id=gRailMateID(candidate,'body');
   b={...gb(id,'Slider '+id.slice(1),target[0],target[1],angle),kind:'block',markers:[{id:'M1',x:0,y:0}]};
   marker='M1';candidate.bodies.push(b);anchor=target.slice();
  }else{
   translation=target.map((v,i)=>v-anchor[i]);b.x+=translation[0];b.y+=translation[1];
  }
 }else{
  if(Math.abs(gap)>tol)throw Error('Selected attachment is '+Math.abs(gap).toFixed(6)+' mm off the rail. Choose Align carriage to translate it onto the guide.');
  if(offset< -tol||offset>length+tol)throw Error('Selected attachment is outside the finite rail. Choose Align carriage with an initial position inside the travel range.');
  target=anchor.slice();
 }
 if(!gRailMatePoint([b.x,b.y]))throw Error('The carriage origin is outside the supported coordinate range after alignment.');
 // Use a bounded equivalent local axis. The relative angle remains the
 // existing unwrapped orientation in an edit, and current B-A on creation.
 const rawAxis=angle-a.a,axis=((rawAxis+180)%360+360)%360-180,
  rel=old?old.rel:b.a-a.a,id=old?.id??gRailMateID(candidate,'joint');
 let joint=old||gj(id,('Slide · '+a.name+' / '+b.name).slice(0,100),'P',a.id,b.id,...aLocal,...local,axis,rel);
 Object.assign(joint,{ax:aLocal[0],ay:aLocal[1],bx:local[0],by:local[1],axis,rel,travelLimit:[min,max],visualGuide:[min,max]});
 // Retain a reference marker only if the new datum coincides with it.
 // Never move an existing shared marker merely because a rail was edited.
 if(joint.am&&!a.markers?.some(p=>p.id===joint.am&&Math.hypot(p.x-aLocal[0],p.y-aLocal[1])<1e-7))delete joint.am;
 if(marker)joint.bm=marker;else delete joint.bm;
 if(!old)candidate.joints.push(joint);
 gNormalize(candidate);gCheck(candidate);
 // Existing programs keep their original signed units and values. Reject
 // an edit which would knowingly truncate an active prescribed excursion.
 const warnings=[],drive=gDriveList(candidate).find(d=>d.joint===joint.id);
 if(drive){
  const error=gTravelDriverError(candidate,drive);if(error)throw Error(error);
  const initial=gDriveProfileAt(candidate,drive,0).value;
  if(Math.abs(initial-(min+offset))>tol)warnings.push('The existing motion starts at a different coordinate; Assemble/Run will enforce the prescribed start.');
 }
 for(const cam of gActiveGears(candidate).filter(c=>gTransmissionKind(c)==='cam'&&c.jointB===joint.id)){
  if(cam.base<min-tol||cam.base+cam.lift>max+tol)throw Error('The existing cam follower lift range exceeds the edited rail travel limits.');
 }
 // Confirm the normalized joint still represents the stated endpoints and
 // closes exactly enough for the established P constraint acceptance.
 const l=gLayout(candidate),q=l.q0,p=gTravelCoordinate(l,q,joint),
  c=gConstraints(candidate,l,q),r=c.meta.map((k,i)=>k.startsWith(joint.id+' ')?Math.abs(c.r[i]):0),
  d=gRailMateWorld(a,[joint.ax,joint.ay]),t=(a.a+joint.axis)*GDEG,
  world=v=>[d[0]+v*Math.cos(t),d[1]+v*Math.sin(t)],
  endpointError=Math.max(...[world(min),world(max)].map((v,i)=>Math.hypot(v[0]-[start,end][i][0],v[1]-[start,end][i][1])));
 if(endpointError>tol||Math.abs(p-(min+offset))>tol||p<min-tol||p>max+tol||Math.max(0,...r)>1e-8)throw Error('Rail mate could not maintain coordinate/constraint tolerance. Use smaller coordinates or check the initial pose.');
 const connected=gActiveJoints(candidate).filter(j=>j.id!==joint.id&&(j.A===b.id||j.B===b.id));
 if(connected.length)warnings.push('Other joints are attached to '+b.name+'. Assemble to check compatibility; only the chosen carriage was translated.');
 return {ok:true,candidate,model:candidate,joint,slider:b,guide:a,...geom,coordinate:p,offset:p-min,gap,translation,target,anchor,warning:warnings.join(' ')};
}
