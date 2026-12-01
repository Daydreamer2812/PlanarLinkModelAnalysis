"use strict";
/* Configurable, dimensionally honest scientific motion plots.
   Body-local coordinates in mm, solver coordinates /GL, physical rates SI.
   Rendering and exporting share the same series records; no external dependencies. */
const gAdvPalette=['#176F73','#AA662E','#3E6299','#825A8B','#61767E','#A64B55','#5B7846','#786635'];
const gAdvChannels={
 sampleTime:['Time','s','model'],sampleInput:['Input position',null,'model'],sampleFrame:['Frame','1','model'],
 distance:['Distance','mm','measurement'],angle:['Included angle','deg','measurement'],
 x:['X position','mm','body'],y:['Y position','mm','body'],xy:['Point trajectory','mm','body'],a:['Orientation','deg','body'],
 vx:['X velocity','m/s','body'],vy:['Y velocity','m/s','body'],speed:['Point speed','m/s','body'],
 ax:['X acceleration','m/s²','body'],ay:['Y acceleration','m/s²','body'],acc:['Point acceleration','m/s²','body'],
 omega:['Angular velocity','rad/s','body'],alpha:['Angular acceleration','rad/s²','body'],
 dx:['dX / dInput',null,'body'],dy:['dY / dInput',null,'body'],da:['dθ / dInput',null,'body'],
 driverEffort:['Additional drive effort',null,'driver'],driverTotalEffort:['Total drive effort',null,'driver'],driverPower:['Drive power','W','driver'],
 jointFx:['Reaction Fx','N','joint'],jointFy:['Reaction Fy','N','joint'],jointF:['Reaction force','N','joint'],
 jointTorque:['Reaction couple','N·m','joint'],jointNormal:['Guide normal reaction','N','joint'],
 jointTotalF:['Transmitted resultant force on B','N','joint'],jointTotalFx:['Transmitted force on B, world X','N','joint'],jointTotalFy:['Transmitted force on B, world Y','N','joint'],
 jointTotalCouple:['Transmitted couple at B anchor','N·m','joint'],jointForceAngle:['Transmitted force direction (world)','deg','joint'],
 jointLocalFx:['Transmitted force, B local X','N','joint'],jointLocalFy:['Transmitted force, B local Y','N','joint'],
 jointAxial:['Total axial force on B','N','joint'],jointTransverse:['Total guide normal force on B','N','joint'],jointDriveAxial:['Additional prescribed axial drive','N','joint'],
 jointBearingPressure:['Nominal projected pin bearing pressure','MPa','joint'],jointPinShearStress:['Nominal average pin direct shear stress','MPa','joint'],
 controllerTarget:['PD target coordinate',null,'joint'],controllerError:['PD position error (target − actual)',null,'joint'],
 controllerTargetSpeed:['PD target speed',null,'joint'],controllerSpeedError:['PD velocity error',null,'joint'],
 controllerCommand:['PD requested effort before clipping',null,'joint'],controllerEffort:['PD delivered effort',null,'joint'],
 controllerLimit:['PD absolute effort limit',null,'joint'],controllerFeedforward:['PD feedforward request',null,'joint'],
 controllerSaturation:['PD saturation (1 = clipped)','1','joint'],controllerPower:['PD actuator mechanical power','W','joint'],
 appliedJointEffort:['Applied joint effort',null,'joint'],loadFx:['Applied force X','N','load'],loadFy:['Applied force Y','N','load'],loadForce:['Applied force magnitude','N','load'],loadTorque:['Applied torque','N·m','load'],loadScale:['Load multiplier','1','load'],
 jointPosition:['Relative joint position',null,'joint'],jointSpeed:['Relative joint speed',null,'joint'],resistanceEffort:['Joint resistance effort',null,'joint'],resistancePower:['Joint resistance power','W','joint'],springEffort:['Joint spring effort',null,'joint'],springPotential:['Joint spring energy','J','joint'],springPower:['Joint spring power','W','joint'],
 stopEffort:['End-stop effort',null,'joint'],stopPenetration:['End-stop penetration',null,'joint'],stopPotential:['End-stop elastic energy','J','joint'],stopPower:['End-stop total power','W','joint'],stopElasticPower:['End-stop elastic power','W','joint'],stopDampingPower:['End-stop damping power','W','joint'],stopDampingEffort:['End-stop damping effort',null,'joint'],
 gearTorqueA:['Transmission input torque A','N·m','gear'],gearTorqueB:['Transmission output torque B','N·m','gear'],gearPowerA:['Transmission power A','W','gear'],gearPowerB:['Transmission power B','W','gear'],gearSpeedA:['Transmission angular rate A','rad/s','gear'],gearSpeedB:['Transmission angular rate B','rad/s','gear'],gearRatio:['Rotary transmission ratio','1','gear'],gearClosure:['Rotary transmission closure error','rad','gear'],
 camDisplacement:['Cam follower coordinate','mm','gear'],camLift:['Cam lift from base','mm','gear'],camSlope:['Cam lift slope','mm/rad','gear'],camCurvature:['Cam lift curvature','mm/rad²','gear'],camFollowerSpeed:['Cam follower speed','m/s','gear'],camForceB:['Cam generalized follower force B','N','gear'],camClosure:['Cam coordinate closure error','mm','gear'],
 connectorLength:['Connector length','m','connector'],connectorExtension:['Connector extension','m','connector'],connectorSpeed:['Extension rate','m/s','connector'],connectorEffort:['Axial effort','N','connector'],connectorSpringEffort:['Axial spring effort','N','connector'],connectorDampingEffort:['Axial damping effort','N','connector'],connectorFx:['Force on B, X','N','connector'],connectorFy:['Force on B, Y','N','connector'],connectorPotential:['Connector elastic energy','J','connector'],connectorSpringPower:['Connector spring power','W','connector'],connectorDampingPower:['Connector damping power','W','connector'],connectorTension:['Tensile force','N','connector'],connectorSlack:['Cable slack length','m','connector'],connectorLoaded:['Cable under tension','1','connector'],connectorPower:['Connector total power','W','connector'],
 contactGap:['Signed contact gap','mm','contact'],contactPenetration:['Contact penetration','mm','contact'],
 contactNormalForce:['Contact normal force','N','contact'],contactFrictionForce:['Contact tangential force','N','contact'],contactResultant:['Contact resultant force','N','contact'],contactFx:['Contact force, world X','N','contact'],contactFy:['Contact force, world Y','N','contact'],contactTorque:['Contact moment about A origin','N·m','contact'],contactTorqueB:['Contact moment about B origin (circle-pair)','N·m','contact'],contactNormalSpeed:['Contact normal velocity','m/s','contact'],contactSlipSpeed:['Contact slip velocity','m/s','contact'],contactPotential:['Contact elastic energy','J','contact'],contactPower:['Contact force power','W','contact'],contactElasticPower:['Contact elastic power','W','contact'],contactDampingPower:['Contact damping power','W','contact'],contactFrictionPower:['Contact friction power','W','contact'],
 contactEnergyTotal:['Total contact elastic energy','J','model'],contactPowerTotal:['Total contact elastic power','W','model'],
 momentumX:['COM linear momentum, X','kg·m/s','body'],momentumY:['COM linear momentum, Y','kg·m/s','body'],momentumMagnitude:['COM linear momentum magnitude','kg·m/s','body'],angularMomentum:['Angular momentum about COM','kg·m²/s','body'],
 netForceX:['Net force, X','N','body'],netForceY:['Net force, Y','N','body'],netForceMagnitude:['Net force magnitude','N','body'],netMomentCOM:['Net moment about COM','N·m','body'],
 forceX:['External Fx','N','body'],forceY:['External Fy','N','body'],forceMag:['External force','N','body'],torque:['External moment','N·m','body'],
 kinetic:['Kinetic energy','J','model'],potential:['Potential energy','J','model'],energyTotal:['Mechanical energy','J','model'],elasticEnergy:['Spring elastic energy','J','model'],elasticPower:['Spring elastic power','W','model'],limitEnergy:['End-stop elastic energy','J','model'],limitPower:['End-stop elastic power','W','model'],
 powerExternal:['External power','W','model'],powerResistance:['Total resistance power','W','model'],powerDriver:['Total driver power','W','model'],powerBalance:['Power balance error','W','model'],
 res:['Scaled closure residual','1','model'],rank:['Constraint rank','1','model'],pivot:['Driven Jacobian pivot ratio','1','model'],
 physicalSigma:['Physical singular-value ratio','1','model'],drivenSigma:['Augmented singular-value ratio','1','model'],physicalCondition:['Physical Jacobian condition','1','model'],drivenCondition:['Augmented Jacobian condition','1','model'],
 closureError:['Scaled closure error','1','model'],equationResidual:['Scaled equilibrium residual','N·m','model']
};
const gAdvBodyWideChannels=['a','omega','alpha','da','forceX','forceY','forceMag','torque','momentumX','momentumY','momentumMagnitude','angularMomentum','netForceX','netForceY','netForceMagnitude','netMomentCOM'];
let gAdvPinned=[],gAdvModel=null,gAdvCache=null,gAdvTarget={},gAdvLastTitle='',gAdvXAxisSpec=null,gAdvExplicitY=false;
const gAdvNum=v=>typeof v==='number'&&Number.isFinite(v)?v:NaN;
const gAdvFinitePair=(a,b,op)=>Number.isFinite(a)&&Number.isFinite(b)?op(a,b):NaN;
const gAdvControl=(id,fallback='')=>ge(id)?.value||fallback;
function gAdvSyncModel(){
 if(gAdvModel===gm)return;
 gAdvModel=gm;gAdvPinned=[];gAdvCache=null;gAdvTarget={};gAdvXAxisSpec=null;gAdvExplicitY=false;
 const t=ge('gPlotTitle');if(t&&t.value===gAdvLastTitle)t.value='';gAdvLastTitle=t?.value||'';const x=ge('gPlotX');if(x?.value==='channel')x.value='input';
}
function gAdvLocal(m,id,marker,local){
 if(Array.isArray(local)&&local.length===2&&local.every(Number.isFinite))return local.slice();
 const p=m.bodies.find(b=>b.id===id)?.markers?.find(p=>p.id===marker);
 return p?[p.x,p.y]:[0,0];
}
function gAdvPoint(m,l,q,id,local){
 if(!l||!Array.isArray(q)||!gActiveBodies(m).some(b=>b.id===id))return [NaN,NaN,NaN];
 const pose=gPose(l,q,id),p=gWorld(pose,...local);
 return [p[0]*GL,p[1]*GL,pose[2]];
}
/* Expose world x/y in mm and orientation in rad for arbitrary probe point. */
function gProbeCoord(m,l,q){
 return gAdvPoint(m,l,q,m.probe,gAdvLocal(m,m.probe,m.probeMarker,m.probeLocal));
}
// Joint load channels are not universal: only P joints define guide axes,
// and the circular-pin approximation applies to an explicitly sized R joint.
const gAdvJointWrenchFields={
 jointTotalF:'resultant',jointTotalFx:'totalFx',jointTotalFy:'totalFy',jointTotalCouple:'couple',jointForceAngle:'angle',
 jointLocalFx:'localFx',jointLocalFy:'localFy',jointAxial:'axial',jointTransverse:'transverse',jointDriveAxial:'driveAxial',
 jointBearingPressure:'bearingPressure',jointPinShearStress:'pinShearStress'
};
function gAdvJointChannelAllowed(j,q){
 if(!j)return false;
 if(['jointNormal','jointAxial','jointTransverse','jointDriveAxial'].includes(q))return j.type==='P';
 if(['jointBearingPressure','jointPinShearStress'].includes(q))return j.type==='R';
 if(q.startsWith('controller'))return j.type!=='F';
 if(['jointPosition','jointSpeed','resistanceEffort','resistancePower','springEffort','springPotential','springPower','stopEffort','stopPenetration','stopPotential','stopPower','stopElasticPower','stopDampingPower','stopDampingEffort','appliedJointEffort'].includes(q))return j.type!=='F';
 return true;
}
function gAdvTimedInput(m,r,p){
 return r?.kind==='programmed'||r?.kind==='forward'||r?.mode==='forward'||p?.mode==='forward'||(!r&&(gResolvedPhysicsMode(m)==='forward'||(typeof gProgrammedMotion==='function'&&gProgrammedMotion(m))));
}
function gAdvDriverUnit(id,m=gm){return m.joints.find(j=>j.id===id)?.type==='R'?'N·m':'N'}
function gAdvUnit(q,id,m=gm){
 if(q==='sampleInput')return gAdvTimedInput(m)?'s':gDriveList(m).length>1?'%':m.joints.find(j=>j.id===gDriveList(m)[0]?.joint)?.type==='R'?'deg':'mm';
 if(q==='dx'||q==='dy'||q==='da'){
  const multi=gDriveList(m).length>1,u=gAdvTimedInput(m)?'s':multi?'%':m.joints.find(j=>j.id===gDriveList(m)[0]?.joint)?.type==='R'?'rad':'mm';
  return (q==='da'?'rad':'mm')+'/'+u;
 }
 if(q==='stopPenetration')return m.joints.find(j=>j.id===id)?.type==='R'?'rad':'m';
 if(['jointPosition','controllerTarget','controllerError'].includes(q))return m.joints.find(j=>j.id===id)?.type==='R'?'deg':'mm';
 if(['jointSpeed','controllerTargetSpeed','controllerSpeedError'].includes(q))return m.joints.find(j=>j.id===id)?.type==='R'?'rad/s':'m/s';
 return (q==='driverEffort'||q==='driverTotalEffort'||q==='resistanceEffort'||q==='springEffort'||q==='stopEffort'||q==='stopDampingEffort'||q==='appliedJointEffort'||['controllerCommand','controllerEffort','controllerLimit','controllerFeedforward'].includes(q))?gAdvDriverUnit(id,m):gAdvChannels[q]?.[1]||'1';
}
function gAdvQuantity(){
 const q=gAdvControl('gQuantity','x');
 return Object.prototype.hasOwnProperty.call(gAdvChannels,q)?q:'x';
}
function gAdvTransmissionChannelAllowed(c,q){
 if(!c)return false;const cam=c.kind==='cam';
 return q.startsWith('cam')?cam:!cam||!['gearTorqueB','gearSpeedB','gearRatio','gearClosure'].includes(q);
}
function gAdvTargetUI(){
 const el=ge('gPlotObject'),field=ge('gPlotObjectField');if(!el)return;
 const q=gAdvQuantity(),kind=gAdvChannels[q][2],show=kind==='joint'||kind==='driver'||kind==='measurement'||kind==='connector'||kind==='gear'||kind==='load'||kind==='contact';
 const bf=ge('gPlotBodyField');if(bf){bf.hidden=kind!=='body';if(bf.style)bf.style.display=kind==='body'?'':'none'}
 if(field){field.hidden=!show;if(field.style)field.style.display=show?'':'none'}else{el.hidden=!show;if(el.style)el.style.display=show?'':'none'}
 el.disabled=!show;if(!show)return;
 const eligible=kind==='driver'?new Set(gDriveList(gm).map(d=>d.joint)):null;
 const list=kind==='contact'?(gm.physics?.contacts||[]).filter(c=>!gIsSuppressed(gm,'contact:'+c.id)).map(c=>({id:c.id,name:c.name||'Contact '+c.id})):kind==='load'?(gm.physics?.loads||[]).filter(c=>!gIsSuppressed(gm,'load:'+c.id)).map(c=>({id:c.id,name:c.name||'Load '+c.id})):kind==='gear'?(gm.physics?.gears||[]).filter(c=>!gIsSuppressed(gm,'gear:'+c.id)&&gAdvTransmissionChannelAllowed(c,q)).map(c=>({id:c.id,name:c.name||'Transmission '+c.id})):kind==='connector'?(gm.physics?.connectors||[]).filter(c=>!gIsSuppressed(gm,'connector:'+c.id)&&(!['connectorSlack','connectorLoaded'].includes(q)||c.type==='cable')).map(c=>({id:c.id,name:c.name||'Connector '+c.id})):kind==='measurement'?gMeasureDefs(gm).filter(t=>t.type===q&&gMeasureActive(gm,t)).map(t=>({id:t.id,name:gMeasureName(t)})):gActiveJoints(gm).filter(j=>(!eligible||eligible.has(j.id))&&gAdvJointChannelAllowed(j,q));
 let id=gAdvTarget[kind]||gAdvControl('gPlotObject');if(!list.some(j=>j.id===id))id=list[0]?.id||'';
 const prev=list.map(j=>j.id+'|'+j.name).join(';')+'|'+kind;
 if(el.dataset?.options!==prev){el.innerHTML=list.map(j=>'<option value="'+gEsc(j.id)+'">'+gEsc(j.name+' ('+j.id+')')+'</option>').join('');if(el.dataset)el.dataset.options=prev}
 el.value=id;gAdvTarget[kind]=id;
}
function gAdvSpec(quantity=gAdvQuantity()){
 const info=gAdvChannels[quantity]||gAdvChannels.x,kind=info[2];
 let id='',local=null,where='';
 if(kind==='body'){
  id=gm.probe;local=gAdvLocal(gm,id,gm.probeMarker,gm.probeLocal);
  const body=gm.bodies.find(b=>b.id===id);
  where=body?.name||id||'No body';
  if(!gAdvBodyWideChannels.includes(quantity)){
   if(Array.isArray(gm.probeLocal))where+=' · ('+local.map(n=>gAdvFormat(n)).join(', ')+') mm';
   else if(gm.probeMarker)where+=' · '+gm.probeMarker;
   else where+=' · origin';
  }
 }else if(kind==='measurement'){
  id=gAdvTarget.measurement||gAdvControl('gPlotObject');const t=gMeasureDefs(gm).find(t=>t.id===id&&t.type===quantity)||gMeasureDefs(gm).find(t=>t.type===quantity&&gMeasureActive(gm,t));if(t)return gMeasureSpec(t);id='';where='No measurement';
 }else if(kind==='contact'){
  id=gAdvTarget.contact||gAdvControl('gPlotObject')||(gm.physics?.contacts||[]).find(c=>!gIsSuppressed(gm,'contact:'+c.id))?.id||'';
  where=(gm.physics?.contacts||[]).find(c=>c.id===id)?.name||id||'No contact';
 }else if(kind==='load'){
  id=gAdvTarget.load||gAdvControl('gPlotObject')||(gm.physics?.loads||[]).find(c=>!gIsSuppressed(gm,'load:'+c.id))?.id||'';
  where=(gm.physics?.loads||[]).find(c=>c.id===id)?.name||id||'No load';
 }else if(kind==='gear'){
  const eligible=(gm.physics?.gears||[]).filter(c=>!gIsSuppressed(gm,'gear:'+c.id)&&gAdvTransmissionChannelAllowed(c,quantity));
  id=gAdvTarget.gear||gAdvControl('gPlotObject');if(!eligible.some(c=>c.id===id))id=eligible[0]?.id||'';
  where=eligible.find(c=>c.id===id)?.name||id||'No compatible transmission';
 }else if(kind==='connector'){
  id=gAdvTarget.connector||gAdvControl('gPlotObject')||(gm.physics?.connectors||[]).find(c=>!gIsSuppressed(gm,'connector:'+c.id))?.id||'';
  where=(gm.physics?.connectors||[]).find(c=>c.id===id)?.name||id||'No connector';
 }else if(kind==='driver'||kind==='joint'){
  id=gAdvTarget[kind]||gAdvControl('gPlotObject');
  if(kind==='driver'&&!gDriveList(gm).some(d=>d.joint===id))id=gDriveList(gm)[0]?.joint||'';
  if(kind==='joint'&&!gActiveJoints(gm).some(j=>j.id===id&&gAdvJointChannelAllowed(j,quantity)))id=gActiveJoints(gm).find(j=>gAdvJointChannelAllowed(j,quantity))?.id||'';
  where=gm.joints.find(j=>j.id===id)?.name||id||'No joint';
 }
 const label=gAdvSignalName(gm,quantity)+(where?' · '+where:'');
 return {quantity,kind,id,local,unit:gAdvUnit(quantity,id),label,key:JSON.stringify([quantity,id,local])};
}
/* Build an explicit channel without changing the global probe or editor. */
function gAdvBoundSpec(m,quantity,id='',local=null,labelOverride=''){
 const info=gAdvChannels[quantity];if(!info)return null;
 const kind=info[2];
 if(kind==='measurement'){const t=gMeasureDefs(m).find(t=>t.id===id&&t.type===quantity);return t?{quantity:t.type,kind,id:t.id,local:null,unit:gMeasureUnit(t),label:gMeasureName(t,m),key:JSON.stringify([t.type,t.id])}:null}
 if(kind==='body'){if(!m.bodies.some(v=>v.id===id))return null;local=gAdvLocal(m,id,'',local)}
 if(kind==='joint'||kind==='driver'){if(!m.joints.some(v=>v.id===id&&gAdvJointChannelAllowed(v,quantity)))return null}
 if(kind==='contact'&&!(m.physics?.contacts||[]).some(c=>c.id===id))return null
 if(kind==='connector'&&!(m.physics?.connectors||[]).some(c=>c.id===id&&(!['connectorSlack','connectorLoaded'].includes(quantity)||c.type==='cable')))return null
 if(kind==='gear'&&!(m.physics?.gears||[]).some(c=>c.id===id&&gAdvTransmissionChannelAllowed(c,quantity)))return null
 if(kind==='load'&&!(m.physics?.loads||[]).some(c=>c.id===id))return null
 const name=kind==='body'?m.bodies.find(v=>v.id===id)?.name:kind==='joint'||kind==='driver'?m.joints.find(v=>v.id===id)?.name:kind==='contact'?(m.physics?.contacts||[]).find(c=>c.id===id)?.name||id:kind==='connector'?(m.physics?.connectors||[]).find(c=>c.id===id)?.name||id:kind==='gear'?(m.physics?.gears||[]).find(c=>c.id===id)?.name||id:kind==='load'?(m.physics?.loads||[]).find(c=>c.id===id)?.name||id:'';
 const label=labelOverride||gAdvSignalName(m,quantity)+(name?' · '+name:'')+(kind==='body'&&!gAdvBodyWideChannels.includes(quantity)?' · ('+local.map(gAdvFormat).join(', ')+') mm':'');
 return {quantity,kind,id,local,unit:gAdvUnit(quantity,id,m),label,key:JSON.stringify([quantity,id,local])};
}
/* No expression execution: a bounded binary derived channel combines two
   explicitly bound scalar streams. Units are never silently converted. */
const gAdvBinarySymbols={'+':'+','-':'−','*':'×','/':'÷'};
function gAdvDerivedUnit(a,b,op){
 if(op==='+'||op==='-')return a===b?a:null;
 if(op==='*')return a==='1'?b:b==='1'?a:a+'·'+b;
 if(op==='/')return a===b?'1':b==='1'?a:'('+a+')/('+b+')';
 return null;
}
function gAdvDerivedSpec(m,left,right,op,label=''){
 if(!left||!right||left.kind==='derived'||right.kind==='derived'||left.quantity==='xy'||right.quantity==='xy'||!Object.prototype.hasOwnProperty.call(gAdvBinarySymbols,op))return null;
 const a=gAdvResolvedSpec(m,left),b=gAdvResolvedSpec(m,right);if(!a||!b)return null;
 const unit=gAdvDerivedUnit(a.unit,b.unit,op);if(!unit)return null;
 const title=label||(a.label+' '+gAdvBinarySymbols[op]+' '+b.label);
 return {quantity:'derived',kind:'derived',id:'',local:null,unit,label:title.slice(0,400),op,lhs:{...left,local:left.local?.slice()||null},rhs:{...right,local:right.local?.slice()||null},key:JSON.stringify(['derived',op,a.quantity,a.id,a.local,b.quantity,b.id,b.local])};
}
function gAdvBinaryValue(a,b,op){
 if(!Number.isFinite(a)||!Number.isFinite(b)||op==='/'&&b===0)return NaN;
 const v=op==='+'?a+b:op==='-'?a-b:op==='*'?a*b:op==='/'?a/b:NaN;
 return Number.isFinite(v)?v:NaN;
}
function gAdvDiagnosticTargets(specs){
 return specs.filter(Boolean).flatMap(s=>s.kind==='derived'?[s.lhs,s.rhs]:[s]).some(s=>['physicalSigma','drivenSigma','physicalCondition','drivenCondition'].includes(s?.quantity));
}
function gAdvResolvedSpec(m,s){
 if(!s||s.detached)return null;
 if(s.kind==='derived'){const d=gAdvDerivedSpec(m,s.lhs,s.rhs,s.op,s.label);return d?{...s,unit:d.unit}:null}
 if(!gAdvChannels[s.quantity]||gAdvChannels[s.quantity][2]!==s.kind)return null;
 const b=gAdvBoundSpec(m,s.quantity,s.id,s.local,s.label);
 if(!b)return null;
 if(s.kind==='body'&&!gActiveBodies(m).some(v=>v.id===s.id)||s.kind==='joint'&&!gActiveJoints(m).some(v=>v.id===s.id)||s.kind==='driver'&&!gDriveList(m).some(v=>v.joint===s.id)||s.kind==='contact'&&gIsSuppressed(m,'contact:'+s.id)||s.kind==='load'&&gIsSuppressed(m,'load:'+s.id)||s.kind==='gear'&&gIsSuppressed(m,'gear:'+s.id)||s.kind==='connector'&&gIsSuppressed(m,'connector:'+s.id)||s.kind==='measurement'&&!gMeasureActive(m,gMeasureDefs(m).find(t=>t.id===s.id)))return null;
 return {...s,unit:b.unit,...(s.quantity==='sampleInput'?{label:gAdvSignalName(m,s.quantity)}:{})};
}
function gAdvSignalName(m,q){
 return q==='sampleInput'&&gAdvTimedInput(m)?'Simulation time (input)':gAdvChannels[q]?.[0]||q;
}
function gAdvSpecList(){return gAdvPinned.length||gAdvExplicitY?gAdvPinned.slice():[gAdvSpec()]}
function gAdvSyncControls(){
 gAdvTargetUI();gAdvSyncXAxisPicker();
 const box=ge('gPlotSeries');if(!box)return;
 const specs=gAdvSpecList();
 const displaySpecs=specs.map(s=>gAdvResolvedSpec(gm,s)||s);
 const html=displaySpecs.map((s,i)=>'<span class="g-series-chip" title="'+gEsc(s.label+' ['+s.unit+']')+'"><i aria-hidden="true" style="background:'+gAdvPalette[i%gAdvPalette.length]+'"></i><span>'+gEsc(s.label)+' <small>['+gEsc(s.unit)+']</small></span>'+(gAdvResolvedSpec(gm,s)&&s.quantity!=='xy'?'<button type="button" data-series-as-x="'+i+'" aria-label="'+gEsc('Use '+s.label+' as X axis')+'" title="Use this signal as X axis">→ X</button>':'')+(gAdvPinned.length?'<button type="button" data-series-remove="'+i+'" aria-label="'+gEsc('Remove '+s.label)+'" title="Remove Y series">×</button>':'')+'</span>').join('')+(gAdvPinned.length?'':gAdvExplicitY?'<small class="g-plot-note">No Y curves yet. Choose any signal and click + Y.</small>':'<small class="g-plot-note">Preview · Add a Y signal to start an explicit plot.</small>');
 if(box._gAdvHTML!==html){box.innerHTML=html;box._gAdvHTML=html}
 const clear=ge('gPlotClearSeries'),add=ge('gPlotAddSeries'),pin=ge('gPinPlot'),count=ge('gPlotSeriesCount'),combine=ge('gPlotCombine');
 if(clear)clear.disabled=!specs.length;
 if(pin)pin.disabled=!specs.length;
 if(count)count.textContent=specs.length+' / 12'+(gAdvExplicitY?'':' · preview');
 if(combine)combine.disabled=gAdvPinned.filter(s=>s.kind!=='derived'&&s.quantity!=='xy'&&gAdvResolvedSpec(gm,s)).length<2;
 const useX=ge('gPlotUseX');if(useX){const s=gAdvSpec();useX.disabled=s.quantity==='xy'||!gAdvResolvedSpec(gm,s)}
 if(add){const s=gAdvSpec();add.disabled=gAdvPinned.length>=12||gAdvPinned.some(p=>p.key===s.key)||!gAdvResolvedSpec(gm,s);add.title=gAdvPinned.length>=12?'Limit: 12 Y channels':add.disabled?'Already added or signal unavailable':'Add selected signal to Y (up to 12)'}
}
function gAdvPhysics(){return typeof gp!=='undefined'&&gp&&Array.isArray(gp.frames)?gp:null}
function gAdvFrameTimes(m,r,p){
 const f=r?.frames||[],duration=m.physics?.duration,law=m.physics?.law;
 return f.map((s,i)=>{
  const t=gAdvNum(p?.frames?.[i]?.time);if(Number.isFinite(t))return t;
  if(Number.isFinite(s.time))return s.time;
  if(gAdvTimedInput(m,r,p)&&Number.isFinite(s.drive))return s.drive;
  if(Number.isFinite(duration)&&duration>0){
   const u=i/Math.max(1,m.drive.steps-1);
   if(typeof gMotionTime==='function')return duration*gMotionTime(u,law);
   if(!law||law==='linear')return duration*u;
  }
  return NaN;
 });
}
/* Derivatives through 3-point local quadratic interpolation on nonuniform x.
   First/last use the nearest three samples; with 2 points only a first derivative.
   Degenerate coordinates remain NaN instead of fabricating zero acceleration. */
function gAdvDerivative(x,y,order=1){
 const n=x.length;
 return x.map((v,i)=>{
  if(n<2||!Number.isFinite(v))return NaN;
  if(n===2){const den=x[1]-x[0];return order===1&&Number.isFinite(den)&&den!==0&&y.every(Number.isFinite)?(y[1]-y[0])/den:NaN}
  const k=Math.max(0,Math.min(n-3,i-1)),xs=x.slice(k,k+3).map(z=>z-v),ys=y.slice(k,k+3);
  if(!xs.every(Number.isFinite)||!ys.every(Number.isFinite))return NaN;
  const scale=Math.max(...xs.map(Math.abs));if(!(scale>0))return NaN;
  for(let j=0;j<3;j++)xs[j]/=scale;
  let out=0;
  for(let j=0;j<3;j++){
   const a=(j+1)%3,b=(j+2)%3,den=(xs[j]-xs[a])*(xs[j]-xs[b]);
   if(!Number.isFinite(den)||Math.abs(den)<Number.EPSILON)return NaN;
   out+=ys[j]*(order===1?-(xs[a]+xs[b]):2)/den;
  }
  return out/(scale**order);
 });
}
function gAdvMagnitude(a,b){return gAdvFinitePair(gAdvNum(a),gAdvNum(b),Math.hypot)}
/* Total transmitted wrench ON body B, about the B-side joint anchor.
   Solver identifies components independently: never infer unknowns as zero,
   and don't gate finite components on an aggregate uniqueness flag.
   The pin formula uses exact mm geometry; N/mm² = MPa. These scalar
   averages are not contact-pressure distributions, FEA or stress limits. */
function gAdvJointWrench(m,r,f,z,id){
 const out=Object.fromEntries(Object.values(gAdvJointWrenchFields).map(v=>[v,NaN]));
 const j=m.joints.find(j=>j.id===id),v=z?.joint?.[id];
 if(!j||!v||!f||f.ok===false||z.ok===false)return out;
 out.totalFx=gAdvNum(v.totalFx);out.totalFy=gAdvNum(v.totalFy);
 out.couple=gAdvNum(v.totalTorque);
 out.resultant=gAdvMagnitude(out.totalFx,out.totalFy);
 if(Number.isFinite(out.resultant)){
  if(out.resultant>0)out.angle=Math.atan2(out.totalFy,out.totalFx)/GDEG;
  if(r?.l&&Array.isArray(f.q)){
   const b=gPose(r.l,f.q,j.B),c=Math.cos(b[2]),s=Math.sin(b[2]);
   out.localFx=c*out.totalFx+s*out.totalFy;out.localFy=-s*out.totalFx+c*out.totalFy;
  }
 }
 if(j.type==='P'){
  out.axial=gAdvNum(v.totalAxial);out.transverse=gAdvNum(v.totalNormal);
  const d=z.driver?.[id];out.driveAxial=gAdvNum(v.driveAxial);
  if(!Number.isFinite(out.driveAxial)&&d?.unique!==false)out.driveAxial=gAdvNum(d?.effort);
 }
 const {diameter:d,length:L,shearPlanes:n}=j.bearing||{};
 if(j.type==='R'&&Number.isFinite(out.resultant)&&Number.isFinite(d)&&d>0&&Number.isFinite(L)&&L>0&&(n===1||n===2)){
  out.bearingPressure=gAdvNum(out.resultant/(d*L));
  out.pinShearStress=gAdvNum(4*out.resultant/(n*Math.PI*d*d));
 }
 return out;
}
function gAdvJointWrenchNote(q){
 const common='Transmitted ideal-joint wrench on body B, including identified constraint and joint effort contributions. Unknown/non-unique components are unavailable.';
 if(q==='jointBearingPressure')return 'Nominal average projected pin bearing pressure = resultant radial force / (pin diameter × engagement length). N/mm² = MPa. Requires explicit circular-pin dimensions and shear-plane count. No contact stress distribution or FEA.';
 if(q==='jointPinShearStress')return 'Nominal average direct pin shear stress = 4 × resultant radial force / (shear-plane count × π × diameter²). MPa; single/double shear, excludes bending/torsion/stress concentration. Requires explicit pin dimensions and shear-plane count; not FEA.';
 if(q==='jointForceAngle')return common+' Direction measured counterclockwise from world +X (−180° to 180°); undefined for a zero vector.';
 if(q==='jointLocalFx'||q==='jointLocalFy')return common+' Force projected onto solved body-B local axes.';
 if(q==='jointAxial'||q==='jointTransverse')return common+' +Axial follows body-A guide axis; +Normal is 90° CCW to that axis.';
 if(q==='jointDriveAxial')return 'Signed additional prescribed P-drive effort, along body-A guide +axis. Separate from total axial force; no prescribed drive contributes zero, an unidentified prescribed effort is unavailable.';
 if(q==='jointTotalCouple')return common+' Signed out-of-plane moment about body-B joint anchor, positive CCW.';
 return common+' Components follow world axes; resultant is the magnitude of the transmitted force, not the couple.';
}
function gAdvPointRate(b,local){
 if(!b)return null;
 const rot=gAdvNum(b.theta),rx=(Math.cos(rot)*local[0]-Math.sin(rot)*local[1])/1000,ry=(Math.sin(rot)*local[0]+Math.cos(rot)*local[1])/1000;
 const w=gAdvNum(b.omega),al=gAdvNum(b.alpha);
 return {vx:gAdvNum(b.vx)-w*ry,vy:gAdvNum(b.vy)+w*rx,ax:gAdvNum(b.ax)-al*ry-w*w*rx,ay:gAdvNum(b.ay)+al*rx-w*w*ry,omega:w,alpha:al};
}
function gAdvData(m,r,p,specs,xmode='input',xspec=null){
 const frames=r?.frames||[],time=gAdvFrameTimes(m,r,p),timed=gAdvTimedInput(m,r,p),input=timed?time.slice():frames.map(f=>gAdvNum(f.drive)),n=frames.length;
 const inpUnit=timed?'s':gDriveList(m).length>1?'%':m.joints.find(j=>j.id===gDriveList(m)[0]?.joint)?.type==='R'?'deg':'mm';
 let axis=xmode==='time'?{values:time.slice(),label:'Time',unit:'s'}:xmode==='frame'?{values:frames.map((_,i)=>i+1),label:'Frame',unit:'1'}:{values:input.slice(),label:timed?'Time':'Input position',unit:inpUnit};
 const diagnosticChannels=['physicalSigma','drivenSigma','physicalCondition','drivenCondition'];
 const diagnostics=typeof gRunDiagnostics==='function'&&specs.some(s=>diagnosticChannels.includes(s.quantity))?gRunDiagnostics(m,r).frames:[];
 const pointCache=new Map(),wrenchCache=new Map();
 const getPoints=s=>{
  const key=JSON.stringify([s.id,s.local]);
  if(!pointCache.has(key))pointCache.set(key,frames.map(f=>gAdvPoint(m,r.l,f.q,s.id,s.local||[0,0])));
  return pointCache.get(key);
 };
 const records=specs.map(raw=>{
  const valid=gAdvResolvedSpec(m,raw),s=valid?(valid.quantity==='sampleInput'?{...valid,label:timed?'Simulation time (input)':'Input position',unit:inpUnit}:valid):raw;
  const q=s.quantity,points=valid&&s.kind==='body'?getPoints(s):null;
  if(!valid)return {...s,values:frames.map(()=>NaN),trajectory:q==='xy'?frames.map(()=>[NaN,NaN]):null,note:'Original target missing or suppressed.'};
  let values=[],trajectory=null,note='';
  if(s.kind==='derived'){
   const inputs=gAdvData(m,r,p,[s.lhs,s.rhs],'frame').records;
   values=inputs[0].values.map((v,i)=>gAdvBinaryValue(v,inputs[1].values[i],s.op));
   note='Derived scalar: '+s.lhs.label+' '+gAdvBinarySymbols[s.op]+' '+s.rhs.label+'. Operands use displayed units; invalid or zero denominator samples are unavailable.';
  }
  else if(s.kind==='measurement'){const t=gMeasureDefs(m).find(t=>t.id===s.id&&t.type===q);values=frames.map(f=>t?gMeasureSample(m,r,t,f):NaN);note=q==='distance'?'Distance between two rigid-body local points in world space.':'Unsigned included angle A–V–B (0–180°); undefined for zero-length rays.'}
  else if(Object.prototype.hasOwnProperty.call(gAdvJointWrenchFields,q)){
   if(!wrenchCache.has(s.id))wrenchCache.set(s.id,frames.map((f,i)=>gAdvJointWrench(m,r,f,p?.frames?.[i],s.id)));
   values=wrenchCache.get(s.id).map(v=>v[gAdvJointWrenchFields[q]]);note=gAdvJointWrenchNote(q);
  }
  else if(s.kind==='connector'&&['connectorLength','connectorExtension','connectorSlack','connectorSpeed'].includes(q)){
   const c=(m.physics?.connectors||[]).find(c=>c.id===s.id),length=frames.map(f=>{
    if(f.ok===false||!c||!Array.isArray(f.q)||!r?.l)return NaN;
    const a=gWorld(gPose(r.l,f.q,c.A),c.ax,c.ay),b=gWorld(gPose(r.l,f.q,c.B),c.bx,c.by);
    return Math.hypot(b[0]-a[0],b[1]-a[1])*GL/1000;
   }),extension=length.map(v=>v-c.rest/1000);
   if(q==='connectorLength')values=length;
   else if(q==='connectorExtension')values=extension;
   else if(q==='connectorSlack')values=c.type==='cable'?extension.map(v=>Math.max(0,-v)):length.map(()=>NaN);
   else {
    // A zero-length connector has no defined instantaneous axial direction.
    // With dynamic results use recorded analytic rate; kinematics alone
    // differentiates actual time samples (never a fabricated load).
    values=p?frames.map((f,i)=>f.ok===false||p.frames?.[i]?.ok!==true?NaN:gAdvNum(p.frames[i]?.connector?.[s.id]?.speed)):gAdvDerivative(time,length).map((v,i)=>length[i]>1e-12?v:NaN);
   }
   note=q==='connectorSpeed'?(p?'Analytical axial rate from relative attachment velocities.':'Numerical derivative of connector length from solved time samples. Undefined at coincidence.'):q==='connectorSlack'?'Cable geometric slack = max(0, unstretched length − span); defined only for elastic cables.':'Distance between the solved body-local attachment points; extension = span − unstretched length (signed).';
  }
  else if(q==='jointPosition'){
   const j=m.joints.find(j=>j.id===s.id);
   values=frames.map(f=>{if(f.ok===false||!j)return NaN;const a=gPose(r.l,f.q,j.A),b=gPose(r.l,f.q,j.B);if(j.type==='R')return (b[2]-a[2])/GDEG;const pa=gWorld(a,j.ax,j.ay),pb=gWorld(b,j.bx,j.by),t=a[2]+j.axis*GDEG;return GL*((pb[0]-pa[0])*Math.cos(t)+(pb[1]-pa[1])*Math.sin(t))});
   note='Signed relative angle (R) or guide travel (P).';
  }
  else if(q==='xy'){trajectory=points.map(p=>p.slice(0,2));values=trajectory.map(z=>z[1])}
  else if(q==='x'||q==='y'||q==='a')values=points.map(v=>q==='a'?v[2]/GDEG:v[q==='x'?0:1]);
  else if(q==='dx'||q==='dy'||q==='da'){
   const u=input.map(v=>inpUnit==='deg'?v*GDEG:v),k=q==='dx'?0:q==='dy'?1:2;
   values=gAdvDerivative(u,points.map((v,i)=>frames[i].positionOnly?NaN:v[k]));note='Numerical derivative of solved positions; undefined near verified singular branch events.';
  }else if(['vx','vy','speed','ax','ay','acc','omega','alpha'].includes(q)){
   const k=q==='omega'||q==='alpha'?2:q==='vx'||q==='ax'?0:1,order=['ax','ay','acc','alpha'].includes(q)?2:1;
   // Analytical body-origin velocity plus rigid local point transport wherever dynamics supplied it.
   const rates=frames.map((_,i)=>gAdvPointRate(p?.frames?.[i]?.body?.[s.id],s.local||[0,0]));
   const rate=v=>!v?NaN:q==='speed'?gAdvMagnitude(v.vx,v.vy):q==='acc'?gAdvMagnitude(v.ax,v.ay):gAdvNum(v[q]);
   values=rates.map(rate);
   if(!p&&values.every(v=>!Number.isFinite(v))){
    const diff=j=>gAdvDerivative(time,points.map(v=>v[j]*(j===2?1:.001)),order);
    if(q==='speed'||q==='acc'){const a=diff(0),b=diff(1);values=a.map((v,i)=>gAdvMagnitude(v,b[i]))}else values=diff(k);
    note='Numerical differentiation of prescribed time samples';
   }
  }else values=frames.map((f,i)=>{
   const z=p?.frames?.[i],b=z?.body?.[s.id],j=z?.joint?.[s.id],d=z?.driver?.[s.id],c=z?.connector?.[s.id],g=z?.gear?.[s.id],a=z?.load?.[s.id],ct=z?.contact?.[s.id];
   switch(q){
    case 'sampleTime':return time[i];case 'sampleInput':return input[i];case 'sampleFrame':return i+1;
    case 'res':return gAdvNum(f.res);case 'rank':return gAdvNum(f.rank);case 'pivot':return gAdvNum(f.pivot);
    case 'physicalSigma':return diagnostics[i]?.closureOK?gAdvNum(diagnostics[i]?.physical?.ratio):NaN;case 'drivenSigma':return diagnostics[i]?.closureOK?gAdvNum(diagnostics[i]?.driven?.ratio):NaN;
    case 'physicalCondition':return diagnostics[i]?.closureOK?gAdvNum(diagnostics[i]?.physical?.condition):NaN;case 'drivenCondition':return diagnostics[i]?.closureOK?gAdvNum(diagnostics[i]?.driven?.condition):NaN;
    case 'driverEffort':return gAdvNum(d?.effort);case 'driverTotalEffort':return gAdvFinitePair(d?.effort,d?.userEffort,(a,b)=>a+b);case 'driverPower':return gAdvNum(d?.power);
    case 'springEffort':return gAdvNum(j?.springEffort);case 'springPotential':return gAdvNum(j?.springPotential);case 'springPower':return gAdvNum(j?.springPower);case 'elasticEnergy':return gAdvNum(z?.springPotential);case 'elasticPower':return gAdvNum(z?.powerSpring);
    case 'stopEffort':return gAdvNum(j?.stopEffort);case 'stopPenetration':return gAdvNum(j?.stopPenetration);case 'stopPotential':return gAdvNum(j?.stopPotential);case 'stopPower':return gAdvNum(j?.stopPower);case 'stopElasticPower':return gAdvNum(j?.stopElasticPower);case 'stopDampingPower':return gAdvNum(j?.stopDampingPower);case 'stopDampingEffort':return gAdvNum(j?.stopDampingEffort);case 'limitEnergy':return gAdvNum(z?.stopPotential);case 'limitPower':return gAdvNum(z?.powerStop);
    case 'controllerTarget':case 'controllerError':case 'controllerTargetSpeed':case 'controllerSpeedError':case 'controllerCommand':case 'controllerEffort':case 'controllerLimit':case 'controllerFeedforward':case 'controllerSaturation':case 'controllerPower':return f.ok===false||z?.ok!==true?NaN:gAdvNum(j?.[q]);
    case 'appliedJointEffort':return gAdvNum(j?.userEffort);case 'loadFx':return gAdvNum(a?.forceX);case 'loadFy':return gAdvNum(a?.forceY);case 'loadForce':return gAdvMagnitude(a?.forceX,a?.forceY);case 'loadTorque':return gAdvNum(a?.torque);case 'loadScale':return gAdvNum(a?.scale);
    case 'gearTorqueA':return g?.unique===false?NaN:gAdvNum(g?.torqueA);case 'gearTorqueB':return g?.unique===false?NaN:gAdvNum(g?.torqueB);case 'gearPowerA':return g?.unique===false?NaN:gAdvNum(g?.powerA);case 'gearPowerB':return g?.unique===false?NaN:gAdvNum(g?.powerB);case 'gearSpeedA':return gAdvNum(g?.speedA);case 'gearSpeedB':return gAdvNum(g?.speedB);case 'gearRatio':return gAdvNum(g?.ratio);case 'gearClosure':return gAdvNum(g?.closureError);
    case 'camDisplacement':return gAdvNum(g?.displacementMm);case 'camLift':return gAdvNum(g?.liftMm);case 'camSlope':return gAdvNum(g?.slopeMmPerRad);case 'camCurvature':return gAdvNum(g?.curvatureMmPerRad2);case 'camFollowerSpeed':return gAdvNum(g?.followerSpeed);case 'camForceB':return g?.unique===false?NaN:gAdvNum(g?.forceB);case 'camClosure':return gAdvNum(g?.camClosureMm);
    case 'connectorLength':return gAdvNum(c?.length);case 'connectorExtension':return gAdvNum(c?.extension);case 'connectorSpeed':return gAdvNum(c?.speed);case 'connectorEffort':return gAdvNum(c?.effort);case 'connectorSpringEffort':return gAdvNum(c?.springEffort);case 'connectorDampingEffort':return gAdvNum(c?.dampingEffort);case 'connectorFx':return gAdvNum(c?.forceX);case 'connectorFy':return gAdvNum(c?.forceY);case 'connectorPotential':return gAdvNum(c?.potential);case 'connectorSpringPower':return gAdvNum(c?.springPower);case 'connectorDampingPower':return gAdvNum(c?.dampingPower);case 'connectorTension':return gAdvNum(c?.tension);case 'connectorLoaded':return gAdvNum(c?.loaded);case 'connectorPower':return gAdvNum(c?.power);
    case 'contactGap':return gAdvNum(ct?.gap)*1000;case 'contactPenetration':return gAdvNum(ct?.penetration)*1000;
    case 'contactNormalForce':return gAdvNum(ct?.normalForce);case 'contactFrictionForce':return gAdvNum(ct?.frictionForce);case 'contactResultant':return gAdvMagnitude(ct?.forceX,ct?.forceY);case 'contactFx':return gAdvNum(ct?.forceX);case 'contactFy':return gAdvNum(ct?.forceY);case 'contactTorque':return gAdvNum(ct?.torque);case 'contactTorqueB':return gAdvNum(ct?.torqueB);
    case 'contactNormalSpeed':return gAdvNum(ct?.normalSpeed);case 'contactSlipSpeed':return gAdvNum(ct?.slipSpeed);case 'contactPotential':return gAdvNum(ct?.potential);case 'contactPower':return gAdvNum(ct?.power);case 'contactElasticPower':return gAdvNum(ct?.elasticPower);case 'contactDampingPower':return gAdvNum(ct?.dampingPower);case 'contactFrictionPower':return gAdvNum(ct?.frictionPower);
    case 'contactEnergyTotal':return gAdvNum(z?.contactPotential);case 'contactPowerTotal':return gAdvNum(z?.powerContact);
    case 'jointSpeed':return gAdvNum(j?.speed);case 'resistanceEffort':return gAdvNum(j?.resistanceEffort);case 'resistancePower':return gAdvNum(j?.resistancePower);case 'powerResistance':return gAdvNum(z?.powerResistance);
    case 'jointFx':return gAdvNum(j?.fx);case 'jointFy':return gAdvNum(j?.fy);case 'jointF':return gAdvMagnitude(j?.fx,j?.fy);case 'jointTorque':return gAdvNum(j?.torque);case 'jointNormal':return gAdvNum(j?.normal);
    case 'momentumX':return f.ok===false||z?.ok!==true?NaN:gAdvFinitePair(b?.mass,b?.comVx,(m,v)=>m*v);case 'momentumY':return f.ok===false||z?.ok!==true?NaN:gAdvFinitePair(b?.mass,b?.comVy,(m,v)=>m*v);
    case 'momentumMagnitude':return f.ok===false||z?.ok!==true?NaN:gAdvFinitePair(b?.mass,gAdvMagnitude(b?.comVx,b?.comVy),(m,v)=>m*v);case 'angularMomentum':return f.ok===false||z?.ok!==true?NaN:gAdvFinitePair(b?.inertia,b?.omega,(I,w)=>I*w);
    case 'netForceX':return f.ok===false||z?.ok!==true||!['inverse','forward'].includes(z.mode||p?.mode)?NaN:gAdvNum(b?.inertiaFx);case 'netForceY':return f.ok===false||z?.ok!==true||!['inverse','forward'].includes(z.mode||p?.mode)?NaN:gAdvNum(b?.inertiaFy);case 'netForceMagnitude':return f.ok===false||z?.ok!==true||!['inverse','forward'].includes(z.mode||p?.mode)?NaN:gAdvMagnitude(b?.inertiaFx,b?.inertiaFy);
    case 'netMomentCOM':return f.ok===false||z?.ok!==true||!['inverse','forward'].includes(z.mode||p?.mode)?NaN:gAdvFinitePair(b?.inertia,b?.alpha,(I,a)=>I*a);
    case 'forceX':return gAdvNum(b?.forceX);case 'forceY':return gAdvNum(b?.forceY);case 'forceMag':return gAdvMagnitude(b?.forceX,b?.forceY);case 'torque':return gAdvNum(b?.torque);
    case 'kinetic':return gAdvNum(z?.kinetic);case 'potential':return gAdvNum(z?.potential);case 'energyTotal':return gAdvFinitePair(z?.kinetic,z?.potential,(a,b)=>a+b);
    case 'powerExternal':return gAdvNum(z?.powerExternal);case 'powerDriver':return gAdvNum(z?.powerDriver);case 'powerBalance':return gAdvNum(z?.powerBalance);
    case 'closureError':return gAdvNum(z?.closureError);case 'equationResidual':return gAdvNum(z?.residual);
    default:return NaN;
   }
  });
  if(diagnosticChannels.includes(q))note='SVD of the scaled constraint Jacobian (100 mm position scale; radians). Physical: joints only; augmented: joints and active motions. Condition is undefined at detected rank loss.';
  if(s.kind==='joint'&&['jointFx','jointFy','jointF','jointTorque','jointNormal'].includes(q))note='Constraint reaction on joint body B; non-unique reactions are not plotted.';
  if(q==='resistanceEffort'||q==='resistancePower'||q==='jointSpeed')note='Relative joint coordinate. Negative resistance power denotes dissipation; no static friction.';
  if(q==='springEffort'||q==='springPotential'||q==='springPower')note='Elastic joint contribution only; signed relative generalized effort and its power.';
  if(s.kind==='contact'){
   note='Explicit compliant circle–plane or circle–circle contact; forces on A in world XY. Not arbitrary collision or contact pressure.';
   if(q==='contactGap')note+=' Positive separation, negative penetration.';
   if(q==='contactNormalForce'||q==='contactNormalSpeed')note+=' +Normal follows outward plane normal or B → A centerline. Velocity is relative.';
   if(q==='contactFrictionForce'||q==='contactSlipSpeed')note+=' Signed tangent is 90° CCW from the normal.';
   if(q==='contactTorque')note+=' Moment is about body A origin.';
   if(q==='contactTorqueB')note+=' Opposite-force moment about B origin; circle-circle only (undefined for plane).';
   if(q==='contactPower'||q==='contactElasticPower'||q==='contactFrictionPower'||q==='contactDampingPower')note+=' Power sums work on both bodies (fixed plane has zero velocity); negative friction/damping power means dissipation.';
   values=values.map((v,i)=>p?.frames?.[i]?.ok===false||frames[i].ok===false?NaN:v);
  }
  if(q==='contactEnergyTotal'||q==='contactPowerTotal')note='Sum of explicit compliant contact elastic contributions (included in mechanical potential energy).';
  if(s.kind==='load')note='Actual applied point load in global frame at the current time, including load profile multiplier.';
  if(s.kind==='gear'){const c=(m.physics?.gears||[]).find(x=>x.id===s.id);note=c?.kind==='cam'?'Ideal guided cam coordinate law; signed follower force is a generalized force along joint B, not contact normal or Hertz stress. Unidentified efforts/powers are unavailable.':(c?.kind==='belt'?'Ideal no-slip belt ratio, not belt tension or slip. ':'Ideal holonomic rotary gear coupling, not tooth force. ')+'Angular rates are relative; non-unique constraint torques/powers are unavailable.';}
  if(s.kind==='connector'){
   note=note||'Axial connector; signed effort on body B along A→B, tension negative and compression positive. SI units.';
   if((m.physics?.connectors||[]).find(c=>c.id===s.id)?.type==='cable')note+=' Compliant elastic cable: tension only, not a rigid rope. Effective damping can include rapid-unloading force clipping.';
   if(q==='connectorTension')note+=' Nonnegative tensile component of total axial force.';
   if(q==='connectorLoaded')note+=' Binary cable state: 1 = positive tension, 0 = unloaded (including slack or clipped unloading). Undefined for bilateral springs.';
   if(q==='connectorPower')note+=' Total mechanical power over both attachment ends; includes spring and dissipation.';
   values=values.map((v,i)=>frames[i].ok===false||(!['connectorLength','connectorExtension','connectorSlack'].includes(q)&&p?.frames?.[i]?.ok===false)?NaN:v);
  }
  if(q.startsWith('stop'))note='Compliant unilateral R/P travel stop. Penetration is a physical compliance displacement, not an exact kinematic limit.';
  if(q.startsWith('controller'))note='PD feedback on the actual signed joint coordinate and speed. Delivered actuator effort is clipped including feedforward; prescribed driver reactions, resistance and springs are separate. Unset/suppressed feedback is unavailable.';
  if(q==='driverEffort')note='Signed additional drive effort required after known user effort; unavailable if not unique.';
  if(q==='driverTotalEffort')note='Additional plus known user drive effort; unavailable if not unique.';
  if(q==='driverPower')note='Signed additional prescribed driver power; unavailable if not unique.';
  if(q==='momentumX'||q==='momentumY'||q==='momentumMagnitude')note='Computed linear momentum m·v_COM using the body mass and center-of-mass velocity, not the selected probe point.';
  if(q==='angularMomentum')note='Computed planar spin angular momentum I_COM·ω about the body center of mass (not about the world origin).';
  if(q==='netForceX'||q==='netForceY'||q==='netForceMagnitude'||q==='netMomentCOM')note='Newton–Euler net inertial loading (m·a_COM or I_COM·α) in inverse/forward dynamics including ideal constraints. Not the sum of known external loads. Quasi-static and kinematic force results are unavailable for this channel.';
  if(s.kind==='body'&&['forceX','forceY','forceMag','torque'].includes(q))note='Sum of known body generalized loading (including gravity, spring, damping and applied loads when enabled); excludes ideal constraint reactions. Moment is about body origin.';
  if((s.kind==='driver'||s.kind==='joint'&&['jointFx','jointFy','jointF','jointTorque','jointNormal'].includes(q))&&p?.frames)values=values.map((v,i)=>(s.kind==='joint'?p.frames[i]?.joint?.[s.id]:p.frames[i]?.driver?.[s.id])?.unique===false?NaN:v);
  // No physical channel should retain a finite value from a failed frame.
  // Pose-derived series may still be valid when the separate force solve failed.
  if(s.kind==='gear'||s.kind==='contact'||s.kind==='load'||s.kind==='driver'||s.kind==='joint'&&q!=='jointPosition'||s.kind==='body'&&['forceX','forceY','forceMag','torque','netForceX','netForceY','netForceMagnitude','netMomentCOM'].includes(q))values=values.map((v,i)=>frames[i]?.ok===false||p?.frames?.[i]?.ok===false?NaN:v);
  return {...s,values,trajectory,note};
 });
 if(xmode==='channel'){
  const resolved=xspec&&xspec.quantity!=='xy'?gAdvResolvedSpec(m,xspec):null;
  const xrecord=resolved?gAdvData(m,r,p,[resolved],'frame').records[0]:null;
  axis={values:xrecord?.values?.slice()||frames.map(()=>NaN),label:xrecord?.label||xspec?.label||'Unavailable channel',unit:xrecord?.unit||xspec?.unit||'1'};
 }
 return {records,axis,frame:frames.map((_,i)=>i+1),input,time,inpUnit,n,xmode,xspec};
}
function gAdvFormat(v){
 if(!Number.isFinite(v))return '—';
 if(v===0)return '0';
 if(Math.abs(v)>=1e5||Math.abs(v)<1e-3)return v.toExponential(2);
 return Number(v.toPrecision(5)).toString();
}
function gAdvRange(v){
 const arr=v.filter(Number.isFinite);if(!arr.length)return [0,1];
 let a=Math.min(...arr),b=Math.max(...arr);
 if(b-a<=Math.max(1e-15,Math.max(Math.abs(a),Math.abs(b))*1e-8)){const mid=(a+b)/2,pad=Math.max(1e-15,Math.abs(mid)*.08,Math.abs(mid)<1e-12?1e-6:0);return [mid-pad,mid+pad]}
 const pad=(b-a)*.06;return [a-pad,b+pad];
}
function gAdvTicks(a,b,count=5){
 if(!(b>a))return [a];
 const raw=(b-a)/Math.max(1,count),p=Math.pow(10,Math.floor(Math.log10(raw))),step=[1,2,2.5,5,10].map(v=>v*p).find(v=>v>=raw)||10*p,ticks=[];
 for(let v=Math.ceil(a/step)*step,i=0;v<=b+step*1e-8&&i<32;i++,v+=step)ticks.push(Math.abs(v)<step*1e-8?0:v);
 return ticks.length?ticks:[a,b];
}
function gAdvTickLabels(ticks){
 for(let precision=5;precision<=15;precision++){
  const labels=ticks.map(v=>v===0?'0':Number(v.toPrecision(precision)).toString());
  if(new Set(labels).size===labels.length)return labels;
 }
 return ticks.map(v=>v.toPrecision(15));
}
const gAdvText=(x,y,t,opt='')=>'<text x="'+x+'" y="'+y+'" font-family="Segoe UI, Arial, sans-serif" '+(opt.includes('font-size=')?'':'font-size="11" ')+(opt.includes('fill=')?'':'fill="#26343d" ')+opt+'>'+gEsc(t)+'</text>';
const gAdvLine=(x1,y1,x2,y2,opt='')=>'<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" '+opt+'/>';
function gAdvPath(pts){
 let d='',pen=false;
 for(const p of pts){if(!p?.every(Number.isFinite)){pen=false;continue}d+=(pen?'L':'M')+p[0].toFixed(3)+' '+p[1].toFixed(3);pen=true}
 return d;
}
// Titles stay inside the scientific viewport at every supported width. The
// full name remains available in the SVG title/metadata and saved instrument.
function gAdvFitPlotTitle(text,W,y){
 const full=String(text||'Motion results'),chars=[...full],max=Math.max(32,W-35),size=13;
 const width=c=>size*(/\s/.test(c) ? .34 : /[ilI1.,:;!|'\x60]/.test(c) ? .36 : /[MW@%#&]/.test(c) ? .98 : c.codePointAt(0)>0x2e80 ? 1.03 : /[A-Z]/.test(c) ? .73 : .62);
 let used=0,cut=chars.length;
 for(let i=0;i<chars.length;i++){const w=width(chars[i]);if(used+w>max){cut=i;break}used+=w}
 let display=full;if(cut<chars.length){while(cut>0&&used>max-width('…'))used-=width(chars[--cut]);display=chars.slice(0,cut).join('').trimEnd()+'…'}
 return '<g><title>'+gEsc(full)+'</title>'+gAdvText(16,y,display,'font-size="13" font-weight="600"')+'</g>';
}
function gAdvPlotRender(data,title='',style='line',layout={}){
 const W=Math.max(420,Math.min(1400,Math.round(layout.width)||840)),compact=W<650,L=compact?72:86,R=W-24,available=Number(layout.availableHeight)||0,short=available>0&&available<290;let top=short?23:29;
 let body='<rect width="'+W+'" height="100%" fill="#fff"/>'+gAdvFitPlotTitle(title,W,short?16:20);
 const groups=new Map(),panels=[];
 data.records.forEach((s,i)=>{
  // Dimensionless diagnostics have meaningfully different scales and semantics.
  const key=s.trajectory?'xy':s.quantity==='sampleFrame'?'frame':s.quantity==='rank'?'rank':s.quantity==='pivot'?'pivot':['physicalSigma','drivenSigma'].includes(s.quantity)?'sigma':['physicalCondition','drivenCondition'].includes(s.quantity)?'condition':['res','closureError'].includes(s.quantity)?'closure':s.unit==='1'?'dimensionless':s.unit;
  if(!groups.has(key))groups.set(key,{key,unit:s.unit,records:[]});
  groups.get(key).records.push({...s,color:gAdvPalette[i%gAdvPalette.length],dash:i>=gAdvPalette.length?'5 3':''});
 });
 for(const group of groups.values()){
  const xy=group.key==='xy',records=group.records,columns=compact?1:2,rows=Math.ceil(records.length/columns),rowStep=short?15:18,T=top+(short?22:26)+rows*rowStep,foot=short?37:49,
   ph=available&&groups.size===1?Math.max(65,Math.min(480,available-T-foot-6)):(xy?205:Math.max(160,Math.min(340,Number(layout.plotHeight)||160))),B=T+ph,bot=B+foot;
  const xp=xy?records.flatMap(s=>s.trajectory.map(v=>v[0])):data.axis.values,yp=xy?records.flatMap(s=>s.trajectory.map(v=>v[1])):records.flatMap(s=>s.values);
  let [xa,xb]=gAdvRange(xp),[ya,yb]=gAdvRange(yp);
  if(xy){const s=Math.min((R-L)/(xb-xa),ph/(yb-ya)),mx=(xa+xb)/2,my=(ya+yb)/2,dx=(R-L)/s/2,dy=ph/s/2;xa=mx-dx;xb=mx+dx;ya=my-dy;yb=my+dy}
  const X=v=>L+(R-L)*(v-xa)/(xb-xa),Y=v=>B-ph*(v-ya)/(yb-ya);
  let msg=xy?'Point trajectory · equal scale':group.key==='frame'?'Frame index':group.key==='rank'?'Constraint rank':group.key==='pivot'?'Driven Jacobian pivot ratio':group.key==='sigma'?'Constraint singular-value ratio':group.key==='condition'?'Constraint condition number':group.key==='closure'?'Scaled closure / residual':group.key==='dimensionless'?'Dimensionless response':'Response · '+group.unit;
  if(!xp.some(Number.isFinite))msg+=' · X axis unavailable';
  body+=gAdvText(16,top+13,msg,'font-weight="600"');
  for(let i=0;i<records.length;i++){
   const s=records[i],lx=L+(i%columns)*(R-L)/columns,ly=top+(short?27:32)+Math.floor(i/columns)*rowStep;
   const limit=Math.max(22,Math.min(70,Math.floor(((R-L)/columns-30)/6.3))),label=s.label.length>limit?s.label.slice(0,limit-1)+'…':s.label;
   body+='<g><title>'+gEsc(s.label+' ['+s.unit+']'+(s.note?' — '+s.note:''))+'</title>'+gAdvLine(lx,ly-4,lx+16,ly-4,'stroke="'+s.color+'" stroke-width="2"'+(s.dash?' stroke-dasharray="'+s.dash+'"':''))+gAdvText(lx+22,ly,label)+'</g>';
  }
  body+='<rect x="'+L+'" y="'+T+'" width="'+(R-L)+'" height="'+ph+'" fill="#fff" stroke="#a9b5bd" stroke-width=".8"/>';
  const yt=gAdvTicks(ya,yb,ph<115?3:5),yl=gAdvTickLabels(yt);for(const [i,tick] of yt.entries()){const y=Y(tick);body+=gAdvLine(L,y,R,y,'stroke="#e2e7eb" stroke-width=".8"')+gAdvText(L-8,y+4,yl[i],'text-anchor="end" fill="#536773" font-size="10"')}
  const xt=gAdvTicks(xa,xb,compact?5:8),xl=gAdvTickLabels(xt);for(const [i,tick] of xt.entries()){const x=X(tick);body+=gAdvLine(x,T,x,B,'stroke="#e8edf0" stroke-width=".8"')+gAdvText(x,B+(short?13:16),xl[i],'text-anchor="middle" fill="#536773" font-size="10"')}
  const xUnit=data.axis.unit==='1'?'':' ['+data.axis.unit+']',xLabel=data.axis.label,trimX=Math.max(24,Math.floor((R-L)/6.4)-xUnit.length),labelX=xy?'X position [mm]':(xLabel.length>trimX?xLabel.slice(0,trimX-1)+'…':xLabel)+xUnit;
  const labelY=xy?'Y position [mm]':group.key==='sigma'?'σmin / σmax':group.key==='condition'?'κ₂':group.key==='frame'?'Frame':group.key==='rank'?'Rank':group.key==='pivot'?'Pivot ratio':group.unit==='1'?'Dimensionless':'Value ['+group.unit+']';
  body+=gAdvText((L+R)/2,B+(short?26:34),labelX,'text-anchor="middle"')+'<g transform="translate(16 '+((T+B)/2)+') rotate(-90)">'+gAdvText(0,0,labelY,'text-anchor="middle"')+'</g>';
  if(ya<0&&yb>0)body+=gAdvLine(L,Y(0),R,Y(0),'stroke="#a9b5bd" stroke-width=".8" stroke-dasharray="3 3"');
  const mapped=records.map(s=>{const pts=s.trajectory?s.trajectory.map(p=>[X(p[0]),Y(p[1])]):s.values.map((v,i)=>[X(data.axis.values[i]),Y(v)]);return {...s,pts}});
  const has=mapped.some(s=>s.pts.some(p=>p.every(Number.isFinite)));
  const warn=mapped.filter(s=>!s.pts.some(p=>p.every(Number.isFinite)));
  for(const s of mapped){
   const d=gAdvPath(s.pts);
   if(style!=='markers'&&d)body+='<path d="'+d+'" fill="none" stroke="'+s.color+'" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"'+(s.dash?' stroke-dasharray="'+s.dash+'"':'')+'/>';
   if(style!=='line'||s.pts.filter(p=>p.every(Number.isFinite)).length===1){
    // Marker mode preserves all samples up to a sensible SVG representation limit.
    const skip=Math.max(1,Math.ceil(s.pts.length/500));
    body+=s.pts.map((p,i)=>p.every(Number.isFinite)&&(i%skip===0||i===s.pts.length-1)?'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="2.3" fill="#fff" stroke="'+s.color+'" stroke-width="1.2"/>':'').join('');
   }
  }
  if(!has)body+=gAdvText((L+R)/2,(T+B)/2-6,'No finite samples for this channel / axis.','text-anchor="middle" fill="#8a4c28" font-size="10"')+gAdvText((L+R)/2,(T+B)/2+9,'Run motion or enable required physics.','text-anchor="middle" fill="#8a4c28" font-size="10"');
  else if(warn.length)body+=gAdvText((L+R)/2,B+(short?36:45),warn.length+' channel(s) unavailable; missing values are omitted.','text-anchor="middle" fill="#8a4c28" font-size="10"');
  panels.push({xy,crossPlot:!xy&&data.xmode==='channel',L,R,T,B,records:mapped,X,Y,axis:data.axis.values});
  top=bot;
  if(group!==[...groups.values()].at(-1))body+=gAdvLine(16,top-1,R,top-1,'stroke="#d3dde3" stroke-width=".8"');
 }
 const H=Math.max(short?165:230,top+6);
 if(!data.n||!data.records.length){body='<rect width="'+W+'" height="'+H+'" fill="#fff"/>'+gAdvFitPlotTitle(title,W,20)+gAdvText(W/2,H/2,!data.records.length?'Add a Y series to display a curve.':'Run analysis to populate this instrument.','text-anchor="middle" fill="#677782"');panels.length=0}
 return {body,W,H,panels};
}
function gAdvCursor(render,index){
 let s='';
 for(const panel of render.panels){
  const {xy,records,X,T,B,L,R}=panel;
  if(!xy&&!panel.crossPlot){const x=X(panel.axis[index]);if(Number.isFinite(x)&&x>=L&&x<=R)s+=gAdvLine(x,T,x,B,'stroke="#ac6e29" stroke-width="1" stroke-dasharray="4 3"')}
  for(const r of records){const p=r.pts[index];if(p?.every(Number.isFinite))s+='<circle cx="'+p[0]+'" cy="'+p[1]+'" r="3.5" fill="white" stroke="'+r.color+'" stroke-width="1.6"/>'}
 }
 return s;
}
function gAdvXMode(){const v=gAdvControl('gPlotX','input');return v==='channel'&&gAdvXAxisSpec?'channel':['input','time','frame'].includes(v)?v:'input'}
function gAdvPickerTargets(m,q){
 const kind=gAdvChannels[q]?.[2],active=(type,list)=>(list||[]).filter(v=>!gIsSuppressed(m,type+':'+v.id));
 if(kind==='body')return gActiveBodies(m);
 if(kind==='measurement')return gMeasureDefs(m).filter(t=>t.type===q&&gMeasureActive(m,t)).map(t=>({id:t.id,name:gMeasureName(t,m)}));
 if(kind==='contact')return active('contact',m.physics?.contacts);
 if(kind==='load')return active('load',m.physics?.loads);
 if(kind==='gear')return active('gear',m.physics?.gears).filter(c=>gAdvTransmissionChannelAllowed(c,q));
 if(kind==='connector')return active('connector',m.physics?.connectors).filter(c=>!['connectorSlack','connectorLoaded'].includes(q)||c.type==='cable');
 if(kind==='joint'||kind==='driver'){const drivers=new Set(gDriveList(m).map(d=>d.joint));return gActiveJoints(m).filter(j=>gAdvJointChannelAllowed(j,q)&&(kind!=='driver'||drivers.has(j.id)))}
 return [];
}
function gAdvXAxisPointChoices(m,id,local=null){
 const body=m.bodies.find(b=>b.id===id),points=[{local:[0,0],name:'Body origin'},...(body?.markers||[]).map(p=>({local:[p.x,p.y],name:p.id+' ('+gAdvFormat(p.x)+', '+gAdvFormat(p.y)+') mm'}))];
 if(id===m.probe&&Array.isArray(m.probeLocal))points.push({local:m.probeLocal,name:'Tracked point ('+m.probeLocal.map(gAdvFormat).join(', ')+') mm'});
 if(Array.isArray(local))points.push({local,name:'Tracked point ('+local.map(gAdvFormat).join(', ')+') mm'});
 const seen=new Set();return points.filter(p=>{const k=JSON.stringify(p.local);if(seen.has(k))return false;seen.add(k);return true});
}
function gAdvPickerOptions(el,items,value){
 if(!el)return;
 const html=items.map(v=>'<option value="'+gEsc(v.value)+'">'+gEsc(v.label)+'</option>').join('');
 if(el._gAdvOptions!==html){el.innerHTML=html;el._gAdvOptions=html}
 if(el.value!==value)el.value=value;
}
function gAdvSyncXAxisPicker(){
 const mode=ge('gPlotX'),picker=ge('gPlotXPicker'),quantity=ge('gPlotXQuantity'),target=ge('gPlotXTarget'),point=ge('gPlotXPoint'),readout=ge('gPlotXReadout');
 if(!mode||!picker||!quantity||!target||!point)return;
 const enabled=mode.value==='channel',saved=gAdvXAxisSpec,resolved=saved&&gAdvResolvedSpec(gm,saved),s=resolved||saved,valid=!!resolved;
 picker.hidden=!enabled;
 const option=[...(mode.options||[])].find(o=>o.value==='channel');
 if(option)option.textContent='Custom signal…';
 if(readout)readout.textContent=enabled&&s?s.label+' ['+s.unit+']'+(!valid?' · unavailable (original target missing or suppressed)':''):'';
 if(!enabled)return;
 const derived=[...(quantity.options||[])].find(o=>o.value==='__derived');
 if(s?.kind==='derived'&&!derived&&typeof document.createElement==='function'){
  const opt=document.createElement('option');opt.value='__derived';opt.textContent='Derived signal (from Y series)';quantity.appendChild(opt);
 }else if(s?.kind!=='derived'&&derived)derived.remove();
 quantity.value=s?.kind==='derived'?'__derived':s?.quantity||'sampleTime';
 const kind=s?.kind,hasTarget=!!kind&&!['model','derived'].includes(kind),targets=hasTarget?gAdvPickerTargets(gm,s.quantity):[];
 const tl=ge('gPlotXTargetLabel'),pl=ge('gPlotXPointLabel'),hasPoint=kind==='body'&&!gAdvBodyWideChannels.includes(s.quantity);
 target.hidden=!hasTarget;if(tl)tl.hidden=!hasTarget;
 point.hidden=!hasPoint;if(pl)pl.hidden=!hasPoint;
 if(hasTarget){
  const items=targets.map(v=>({value:v.id,label:(v.name||v.id)+' ('+v.id+')'}));
  if(s.id&&!items.some(v=>v.value===s.id))items.unshift({value:s.id,label:s.id+' (unavailable)'});
  gAdvPickerOptions(target,items,s.id);target.disabled=!targets.length;
 }
 if(hasPoint){const local=s.local||[0,0];gAdvPickerOptions(point,gAdvXAxisPointChoices(gm,s.id,local).map(p=>({value:JSON.stringify(p.local),label:p.name})),JSON.stringify(local));point.disabled=!valid}
}
function gAdvSetXSpec(s,quiet=false){
 if(!s||s.quantity==='xy'||!gAdvResolvedSpec(gm,s)){if(!quiet&&typeof gTell==='function')gTell('Ready','Choose a valid scalar channel for the X axis.');return false}
 gAdvXAxisSpec=JSON.parse(JSON.stringify(s));
 const x=ge('gPlotX');if(x){
  let opt=[...(x.options||[])].find(o=>o.value==='channel');
  if(!opt&&typeof document.createElement==='function'&&x.appendChild){opt=document.createElement('option');opt.value='channel';opt.textContent='Custom signal…';x.appendChild(opt)}
  x.value='channel';
 }
 gPlotRefresh();return true;
}
function gAdvSetXChannel(){
 const s=gAdvSpec();if(gAdvSetXSpec(s)&&typeof gTell==='function')gTell('Ready','X axis set to '+s.label+'. Add or change Y signals independently.');
}
function gAdvSelectXQuantity(q,id='',local=null){
 const info=gAdvChannels[q];if(!info||q==='xy')return false;
 const kind=info[2],targets=gAdvPickerTargets(gm,q),old=gAdvXAxisSpec;
 if(kind!=='model'){
  if(!targets.length){if(typeof gTell==='function')gTell('Ready','No compatible target for '+info[0]+'. Select a different X quantity.');gAdvSyncXAxisPicker();return false}
  if(!targets.some(t=>t.id===id)){
   id=old?.kind===kind&&targets.some(t=>t.id===old.id)?old.id:kind==='body'&&targets.some(t=>t.id===gm.probe)?gm.probe:targets[0].id;
  }
  if(kind==='body'&&!local)local=old?.kind==='body'&&old.id===id?old.local:id===gm.probe?gAdvLocal(gm,id,gm.probeMarker,gm.probeLocal):[0,0];
 }else id='';
 return gAdvSetXSpec(gAdvBoundSpec(gm,q,id,local),true);
}
function gPlotResetSeries(){gAdvPinned=[];gAdvExplicitY=false;gAdvXAxisSpec=null;const x=ge('gPlotX');if(x?.value==='channel')x.value='input';gAdvCache=null}
function gOpenPlotDefinition(config){
 if(!config?.specs?.length||config.specs.length>12||typeof gOpenPlotSetup!=='function'||!gOpenPlotSetup())return false;
 gAdvPinned=JSON.parse(JSON.stringify(config.specs));gAdvExplicitY=true;
 gAdvXAxisSpec=config.xspec?JSON.parse(JSON.stringify(config.xspec)):null;
 const mode=ge('gPlotX'),title=ge('gPlotTitle'),style=ge('gPlotStyle');
 if(mode)mode.value=config.xmode==='channel'&&gAdvXAxisSpec?'channel':['input','frame','time'].includes(config.xmode)?config.xmode:'input';
 if(title){title.value=config.title||'';gAdvLastTitle=title.value}
 if(style)style.value=['line','markers','both'].includes(config.style)?config.style:'line';
 gPlotRefresh();return true;
}
function gAdvPlotWidth(){
 const measured=ge('gChart')?.parentElement?.clientWidth;
 return measured>20?Math.max(420,Math.min(1400,Math.round((measured-12)/8)*8)):(gAdvCache?.width||840);
}
function gAdvPlotHeight(){
 const chart=ge('gChart'),container=chart?.parentElement,window=ge('gResultDock');
 if(window?.classList?.contains('g-results-config-open'))return 0;
 const h=container?.clientHeight;return h>20?Math.max(155,Math.floor((h-5)/4)*4):0;
}
function gAdvBuild(){
 gAdvSyncModel();gAdvSyncControls();
 const specs=gAdvSpecList(),xmode=gAdvXMode(),title=gAdvControl('gPlotTitle','').trim().slice(0,120)||gm.name+' · Motion results',style=gAdvControl('gPlotStyle','line'),phys=gAdvPhysics(),sig=JSON.stringify([specs,xmode,gAdvXAxisSpec,title,style]),width=gAdvPlotWidth(),availableHeight=gAdvPlotHeight();
 if(!gAdvCache||gAdvCache.gr!==gr||gAdvCache.gp!==phys||gAdvCache.sig!==sig){
  const data=gAdvData(gm,gr,phys,specs,xmode,gAdvXAxisSpec),render=gAdvPlotRender(data,title,style,{width,availableHeight});gAdvCache={gr,gp:phys,sig,data,render,title,width,availableHeight};
 }else if(gAdvCache.width!==width||gAdvCache.availableHeight!==availableHeight){gAdvCache={...gAdvCache,width,availableHeight,render:gAdvPlotRender(gAdvCache.data,title,style,{width,availableHeight})}}
 return gAdvCache;
}
function gAdvancedChart(){
 const el=ge('gChart');if(!el)return;
 gAdvSyncModel();gAdvSyncControls();
 if(typeof gRequestDiagnostics==='function'&&gr?.frames?.length&&gAdvDiagnosticTargets([...gAdvSpecList(),gAdvXAxisSpec])&&!gRequestDiagnostics()){
  el._gAdvCache=null;el.setAttribute('viewBox','0 0 840 180');el.innerHTML='<text x="24" y="32" fill="#48525b" font-size="13">Assessing constraint singular values…</text>';
  if(ge('gResultMeta'))ge('gResultMeta').textContent='Assessing Jacobians · '+(gDiagnosticTask?.index||0)+' / '+gr.frames.length;
  if(ge('gPlotExport'))ge('gPlotExport').disabled=true;if(ge('gPlotSVG'))ge('gPlotSVG').disabled=true;return;
 }
 const c=gAdvBuild(),r=c.render,cur=gAdvCursor(r,gi),cacheChanged=el._gAdvCache!==c;
 if(cacheChanged||!el.querySelector?.('[data-plot-cursor]')){
  el.setAttribute?.('viewBox','0 0 '+r.W+' '+r.H);el.setAttribute?.('height',r.H);el.setAttribute?.('width',r.W);
  if(el.style){el.style.width='100%';el.style.height='auto';el.style.aspectRatio=r.W+' / '+r.H;el.style.maxHeight='none'}
  el.innerHTML=r.body+'<g data-plot-cursor pointer-events="none">'+cur+'</g>';el._gAdvCache=c;
 }else el.querySelector('[data-plot-cursor]').innerHTML=cur;
 const meta=ge('gResultMeta'),exp=ge('gPlotExport'),svg=ge('gPlotSVG');if(meta)meta.textContent=c.data.n?c.data.n+' samples · '+c.data.records.length+' channel'+(c.data.records.length===1?'':'s'):'No result';if(exp)exp.disabled=!c.data.n||!c.data.records.length;if(svg)svg.disabled=!c.data.n||!c.data.records.length;
}
function gPlotRefresh(){gAdvCache=null;if(ge('gChart')&&ge('gPlotX'))gAdvancedChart();if(typeof gPlotSourceSync==='function')gPlotSourceSync()}
function gAdvCsv(data){
 const quote=s=>'"'+String(s).replace(/"/g,'""')+'"',num=v=>Number.isFinite(v)?Number(v.toPrecision(13)).toString():'';
 const headers=['Frame','Time [s]','Input ['+data.inpUnit+']'];
 const cols=[];
 if(data.xmode==='channel'){headers.push('X axis: '+data.axis.label+' ['+data.axis.unit+']');cols.push(data.axis.values)}
 for(const r of data.records){
  if(r.trajectory){for(let k=0;k<2;k++){headers.push('Series: '+r.label+' · '+(k===0?'X':'Y')+' [mm]');cols.push(r.trajectory.map(p=>p[k]))}}
  else{headers.push('Series: '+r.label+' ['+r.unit+']');cols.push(r.values)}
 }
 return headers.map(quote).join(',')+'\r\n'+data.frame.map((f,i)=>[f,num(data.time[i]),num(data.input[i]),...cols.map(c=>num(c[i]))].join(',')).join('\r\n')+'\r\n';
}
function gAdvSvg(cache,index=gi){
 const r=cache.render;
 return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="'+r.W+'" height="'+r.H+'" viewBox="0 0 '+r.W+' '+r.H+'"><title>'+gEsc(cache.title)+'</title>'+r.body+'<g>'+gAdvCursor(r,index)+'</g></svg>';
}
function gAdvSeekClick(e){
 if(!gr?.frames.length||ge('gPlotExport')?.disabled)return;
 const el=ge('gChart'),c=gAdvBuild(),r=c.render;
 let x,y;
 try{let p=el.createSVGPoint();p.x=e.clientX;p.y=e.clientY;p=p.matrixTransform(el.getScreenCTM().inverse());x=p.x;y=p.y}
 catch(_){const box=el.getBoundingClientRect(),s=Math.min(box.width/r.W,box.height/r.H);x=(e.clientX-box.left-(box.width-r.W*s)/2)/s;y=(e.clientY-box.top-(box.height-r.H*s)/2)/s}
 const panel=r.panels.find(p=>x>=p.L&&x<=p.R&&y>=p.T&&y<=p.B);if(!panel)return;
 let best=Infinity,k=-1;
 if(panel.xy||panel.crossPlot){for(const rec of panel.records)rec.pts.forEach((p,i)=>{const d=Math.hypot(p[0]-x,p[1]-y);if(Number.isFinite(d)&&d<best){best=d;k=i}})}
 else panel.axis.forEach((v,i)=>{const d=Math.abs(panel.X(v)-x);if(Number.isFinite(d)&&d<best){best=d;k=i}});
 if(k>=0){gStop();gSeek(k)}
}
function gAdvCombineChannels(anchor){
 gAdvSyncModel();const specs=gAdvPinned.filter(s=>s.kind!=='derived'&&s.quantity!=='xy'&&gAdvResolvedSpec(gm,s));
 if(specs.length<2){gTell('Ready','Add at least two scalar Y signals, then Combine channels.');return}
 const r=anchor.getBoundingClientRect(),pt={clientX:r.left,clientY:r.bottom+4};
 const chooseOperator=(a,b)=>gShowPopup('Combine channels',Object.entries(gAdvBinarySymbols).map(([op,symbol])=>{
  const d=gAdvDerivedSpec(gm,a,b,op);return {label:({'+':'Add','-':'Subtract','*':'Multiply','/':'Divide'})[op]+' ('+symbol+')',key:d?.unit||'Units differ',disabled:!d,action:()=>{if(d)gPinCanvasPlot({title:d.label.slice(0,120),specs:[d],xmode:'time',display:'graph'})}}
 }),pt);
 const chooseRight=a=>gShowPopup('B · Right operand',specs.map(s=>({label:s.label,key:s.unit,action:()=>chooseOperator(a,s)})),pt);
 gShowPopup('A · Left operand',specs.map(s=>({label:s.label,key:s.unit,action:()=>chooseRight(s)})),pt);
}
function gBindAdvancedPlot(){
 const el=ge('gChart'),x=ge('gPlotX');if(!el||!x)return;
 // Bind once; original gChart.onclick is replaced only when enhanced UI exists.
 if(el._gAdvBound)return;el._gAdvBound=true;
 el.onclick=gAdvSeekClick;
 const q=ge('gQuantity'),style=ge('gPlotStyle'),title=ge('gPlotTitle'),target=ge('gPlotObject');
 // New physical channels are registered dynamically; preserve the original
 // categorized select and add only channels absent from its static options.
 if(q?.options&&q.appendChild&&typeof document.createElement==='function'){
  const known=new Set([...q.options].map(o=>o.value));
  const groups=new Map();for(const [key,info] of Object.entries(gAdvChannels))if(!known.has(key)){
   const label=key.startsWith('sample')?'Sample coordinates':Object.prototype.hasOwnProperty.call(gAdvJointWrenchFields,key)?'Joint transmitted loads and nominal pin stress':info[2]==='contact'?'Compliant contacts':info[2]==='connector'?'Axial connectors':info[2]==='gear'?(key.startsWith('cam')?'Cam & follower':'Transmission couplings'):info[2]==='load'?'Applied body loads':info[2]==='joint'?'Joint constitutive loads':info[2]==='body'?'Body momentum and net loads':'Additional model results';
   if(!groups.has(label)){const group=document.createElement('optgroup');group.label=label;q.appendChild(group);groups.set(label,group)}
   const option=document.createElement('option');option.value=key;option.textContent=info[0]+(info[1]?' ('+info[1]+')':'');groups.get(label).appendChild(option);
  }
 }
 const xq=ge('gPlotXQuantity'),xt=ge('gPlotXTarget'),xp=ge('gPlotXPoint');
 if(xq&&q?.innerHTML!==undefined){
  xq.innerHTML=q.innerHTML;[...(xq.options||[])].find(o=>o.value==='xy')?.remove?.();
  xq.onchange=()=>{if(xq.value!=='__derived')gAdvSelectXQuantity(xq.value)};
 }
 if(xt)xt.onchange=()=>{const s=gAdvXAxisSpec;if(s)gAdvSelectXQuantity(s.quantity,xt.value,s.kind==='body'&&s.id===xt.value?s.local:null)};
 if(xp)xp.onchange=()=>{const s=gAdvXAxisSpec;if(s)gAdvSelectXQuantity(s.quantity,s.id,JSON.parse(xp.value))};
 x.onchange=()=>{
  if(x.value==='channel'&&!gAdvXAxisSpec){
   const s=gAdvSpec();if(s.quantity==='xy'||!gAdvSetXSpec(s,true))gAdvSelectXQuantity('sampleTime');
   return;
  }
  gPlotRefresh();
 };
 if(q)q.addEventListener?.('change',()=>{gAdvTargetUI();gPlotRefresh()});
 const useX=ge('gPlotUseX'),combine=ge('gPlotCombine');
 if(useX)useX.onclick=gAdvSetXChannel;
 if(combine)combine.onclick=()=>gAdvCombineChannels(combine);
 if(style)style.onchange=gPlotRefresh;
 if(title)title.oninput=()=>{gAdvLastTitle=title.value;gPlotRefresh()};
 if(target)target.onchange=()=>{const kind=gAdvChannels[gAdvQuantity()][2];gAdvTarget[kind]=target.value;gPlotRefresh()};
 const add=ge('gPlotAddSeries'),clear=ge('gPlotClearSeries'),box=ge('gPlotSeries'),exp=ge('gPlotExport'),svg=ge('gPlotSVG');
 if(add)add.onclick=()=>{gAdvSyncModel();gAdvTargetUI();const s=gAdvSpec();if(gAdvPinned.length<12&&!gAdvPinned.some(p=>p.key===s.key)&&gAdvResolvedSpec(gm,s)){gAdvPinned.push(s);gAdvExplicitY=true}gPlotRefresh()};
 if(clear)clear.onclick=()=>{gAdvPinned=[];gAdvExplicitY=true;gPlotRefresh()};
 if(box)box.onclick=e=>{const asX=e.target.closest?.('[data-series-as-x]');if(asX){gAdvSetXSpec(gAdvSpecList()[Number(asX.dataset.seriesAsX)]);return}const b=e.target.closest?.('[data-series-remove]');if(!b)return;const k=Number(b.dataset.seriesRemove);if(Number.isInteger(k)){gAdvPinned.splice(k,1);gAdvExplicitY=true}gPlotRefresh()};
 if(exp)exp.onclick=()=>{const c=gAdvBuild();if(c.data.n&&c.data.records.length)gDownload('motion-plot.csv',gAdvCsv(c.data),'text/csv;charset=utf-8')};
 if(svg)svg.onclick=()=>{const c=gAdvBuild();if(c.data.n&&c.data.records.length)gDownload('motion-plot.svg',gAdvSvg(c),'image/svg+xml;charset=utf-8')};
 if(typeof gBindPlotSourcePicker==='function')gBindPlotSourcePicker();
 gPlotRefresh();
}
