"use strict";
/* The import dialog uses the same JSON checks, normalization and model-loading
   transaction as Open. No AI calls, code evaluation, or network dependency. */
function gJsonTemplate(key){
 let m=gPreset(key==='slider-input'||key==='slider-rotation'?'slider':key==='coordinated-sequence'?'robot-pr':key);
 m=gNormalize(m);
 if(key==='slider-input'||key==='slider-rotation'){
  m.name=key==='slider-input'?'Slider-driven offset linkage (demo)':'Offset slider-crank (demo)';
  if(key==='slider-input'){
   // Positive assembly branch, 25° to 120° crank: monotone slider stroke.
   const x=a=>100*Math.cos(a*GDEG)+Math.sqrt(260**2-(-35-100*Math.sin(a*GDEG))**2);
   m.drive={joint:'J4',start:m.bodies.find(b=>b.id==='B3').x,end:x(120),steps:241};
  }
  m.physics={mode:'kinematics',duration:5,law:'smooth',gravity:[0,0],loads:[],efforts:[],resistances:[]};
  m.traces=[{id:'TR1',name:'Crank pin path',body:'B1',local:[100,0],visible:true,envelope:false}];
  m.measurements=[
   {id:'MS1',name:'Pivot-to-slider distance',type:'distance',points:[{body:'G',local:[0,0]},{body:'B3',local:[0,0]}],visible:true},
   {id:'MS2',name:'Crank included angle',type:'angle',points:[{body:'B1',local:[100,0]},{body:'G',local:[0,0]},{body:'G',local:[100,0]}],visible:true}
  ];m.measureSerial=2;
 }
 if(key==='coordinated-sequence'){
  // Same PR mechanism as the curated gallery: this is a motion experiment,
  // not a duplicate mechanical asset. Both waits bind by stable joint ID.
  m.name='Coordinated PR transfer · conditional sequence';
  m.physics.duration=5;m.drive.steps=201;
  const linear=m.drive,rotary=m.drives[0],rotate=rotary.start,slide=linear.start;
  linear.motion={type:'sequence',start:slide,stages:[
   {mode:'wait',condition:'coordinate',joint:rotary.joint,coordinate:rotate-45,direction:'decreasing'},
   {mode:'move',basis:'relative',target:25,duration:1.5},
   {mode:'wait',condition:'coordinate',joint:rotary.joint,coordinate:rotate-45,direction:'increasing'},
   {mode:'move',basis:'relative',target:-25,duration:1.25},
   {mode:'wait',condition:'time',time:5}
  ]};
  rotary.motion={type:'sequence',start:rotate,stages:[
   {mode:'move',basis:'relative',target:-90,duration:2},
   {mode:'wait',condition:'stage',joint:linear.joint,stage:2},
   {mode:'move',basis:'relative',target:90,duration:1.5}
  ]};
  linear.end=slide;rotary.end=rotate;
 }
 if(key==='arm'){
  m.traces=[{id:'TR1',name:'Tool path',body:'B2',local:[85,0],visible:true,envelope:false}];
  m.measurements=[{id:'MS1',name:'Reach',type:'distance',points:[{body:'G',local:[0,0]},{body:'B2',local:[85,0]}],visible:true}];m.measureSerial=1;
 }
 if(key==='damped-slider'){
  m.measurements=[{id:'MS1',name:'Travel magnitude',type:'distance',points:[{body:'G',local:[0,0]},{body:'B1',local:[0,0]}],visible:true}];m.measureSerial=1;
 }
 m.traces??=[];m.measurements??=[];m.measureSerial??=0;
 return gNormalize(m);
}
function gParseAssemblyJSON(text){
 if(typeof text!=='string'||!text.trim())throw Error('Paste an assembly JSON object first.');
 if(text.length>2e6)throw Error('JSON exceeds the 2 MB text limit.');
 let source=text.trim().replace(/^\uFEFF/,'');
 const fence=source.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
 if(fence)source=fence[1].trim();
 let m;try{m=JSON.parse(source)}catch(e){throw Error('JSON syntax: '+e.message)}
 if(!m||Array.isArray(m)||typeof m!=='object')throw Error('Expected one assembly object, not an array or a description.');
 gCheck(m);gPhysicsCheck(m);return m;
}
function gJsonPreflight(raw){
 // Work on a private normalized copy: Validate must not mutate the editor.
 const m=gNormalize(gCopy(raw)),l=gLayout(m),c=gConstraints(m,l,l.q0),n=l.q0.length,rank=gRank(c.J,n),dof=n-rank,ds=gDriveList(m),inputs=typeof gMotionTargets==='function'?gMotionTargets(m,0).inputs:Object.fromEntries(ds.map(d=>[d.joint,d.start])),driven=gConstraints(m,l,l.q0,inputs),aug=gRank(driven.J,n),mode=gResolvedPhysicsMode(m),warnings=[];
 const closure=gMax(c.r),startResidual=gMax(driven.r);
 if(closure>1e-8)warnings.push('Initial joint closure is not exact. Assemble may reposition bodies; check local anchors and the intended branch.');
 if(startResidual>1e-8&&ds.length)warnings.push('Driver starts do not match the initial pose. Check absolute signed joint coordinates.');
 if(n===0)warnings.push('Empty model: add moving bodies and joints before Run.');
 else if(mode==='forward'){
  if(aug-rank!==ds.length||ds.length>=dof)warnings.push('Forward dynamics requires independent drivers and at least one passive DOF.');
  if(l.moving.some(b=>!(b.mass>0&&b.inertia>0)))warnings.push('Forward dynamics requires positive moving-body mass and inertia.');
 }else if(ds.length===0||ds.length!==dof||aug!==n)warnings.push('Prescribed analysis needs independent drivers equal to the physical DOF (at this pose).');
 if(raw.probe&&!m.bodies.some(b=>b.id===raw.probe))warnings.push('Probe body does not exist.');
 if(raw.probeMarker&&!raw.probeLocal&&!m.bodies.find(b=>b.id===raw.probe)?.markers?.some(p=>p.id===raw.probeMarker))warnings.push('Probe marker does not exist on the probe body.');
 for(const j of raw.joints)for(const s of ['a','b']){
  if(j[s+'m']!==undefined){
   const p=m.bodies.find(b=>b.id===j[s.toUpperCase()])?.markers?.find(p=>p.id===j[s+'m']);
   if(!p||Math.hypot(p.x-j[s+'x'],p.y-j[s+'y'])>1e-6)warnings.push(j.id+' marker '+s.toUpperCase()+' differs from its numerical anchor; marker references take precedence when they exist.');
  }
 }
 return {mode,dof,drivers:ds.length,closure,startResidual,warnings,summary:m.name+' · '+l.moving.length+' moving bodies · '+gActiveJoints(m).length+' active joints\n'+mode+' · '+dof+' physical DOF · '+ds.length+' driver(s)\nInitial scaled closure '+closure.toExponential(2)+' · driven '+startResidual.toExponential(2)};
}
const gJsonDescriptionPrompt=`You are a planar rigid-body mechanism modeling engineer. Convert my description, dimensions and/or drawing into ONE valid assembly JSON object for PlanarLinkModelAnalysis (VU1.0; legacy MechanismWorkbench v16–v22 JSON remains valid).
Website: https://daydreamer2812.github.io/PlanarLinkModelAnalysis/
Do not output HTML, JavaScript or an app. Ask only for essential missing geometry/connection/driver data. Never invent actual research dimensions or mass properties; label illustrative assumptions separately. Do not claim the model runs unless tested.

MODEL DESCRIPTION (replace or fill; Vietnamese or English is OK)
- Model name and XY plane (top view or side view):
- Fixed chassis / ground: origin, pivot coordinates, guide datum points:
- Each moving rigid body: name, physical link lengths, locations of attachment points, known initial position and orientation, or enough dimensions to solve them:
- Connections: each R/P/F joint, connected bodies A and B, pin/guide point, guide direction and orientation if P or F:
- Which coordinate is the independent input? R rotation or P translation, start, end, direction, duration and samples; passive joints:
- Loads: force vector or magnitude/direction and point, global/local frame; torque, resistance; mass, local COM, centroidal inertia, gravity if relevant:
- Outputs: monitored body point, path/trace, two-point distances, three-point angles, reaction or driving effort:
- Intended initial assembly branch / range / forbidden singular positions:

FORMAT RULES
1. Required root keys: name, bodies, joints, drive. Use arrays drives, traces, measurements; physics object; probe body ID (optional probeMarker or probeLocal). Ground is exactly one body id "G" with x,y,a = 0 for a convenient world reference; give all objects stable unique IDs (B1, J1, L1, TR1, MS1...). Body/joint names in English. JSON numbers, not expression strings, comments, NaN or Infinity.
2. Body: {id,name,x,y,a,kind,markers:[{id,x,y}],mass,comX,comY,inertia}. x,y are WORLD coordinates of body origin (mm); a is positive CCW WORLD angle (deg). Markers, COM and every attachment are BODY-LOCAL mm. Local x-axis along each simple link from its first pin; use exactly two distinct markers for a straight two-pin link. Use kind "link", "block", "ground", or "profile"; profile needs outline:[[x,y],...] in local mm, a simple non-self-intersecting closed polygon (implicit closing edge, 3–60 distinct vertices, no repeated first point). mass kg, centroidal inertia kg*m^2; forward dynamics needs positive values. Do not supply invented dynamics parameters for a real case. Optional appearance:{color:"#6D8497",outline:[[x,y],...]} on a moving body: a #RRGGBB fill and/or 3–60 vertex simple closed VISUAL-ONLY polygon in body-local mm. Same vertex validation as physical profile. Appearance never changes mass, inertia, body markers, joints, clearance, contact or DXF geometry. Use kind:"profile" and its physical outline for actual modeled polygon geometry. Do not add appearance to ground.
3. Joint: {id,name,type,A,B,ax,ay,bx,by,axis,rel}; type "R", "P", or "F"; A and B are distinct existing body IDs. ax,ay belong to A; bx,by to B. Optional am,bm marker IDs must agree with coordinates (otherwise marker wins). R: both anchors must meet in world XY, axis=0, rel=0 normally. P: A=guide body, B=slider; axis is positive sliding direction measured from A's LOCAL +X (deg); rel is fixed B orientation minus A orientation (deg). P anchors may be separated along the guide, but normal offset must be zero. P requires travelLimit:[min,max], finite signed coordinates in mm, max-min >= 0.001 mm; choose limits that contain the initial pose and all requested motion. The rail length equals max-min. Legacy visualGuide is normalized as a compatibility alias; it must not contradict travelLimit. Outside the interval the solver stops; this is not an impact force law. F: coincident anchors and rel=B.a-A.a. Never add a second revolute joint across a prismatic pair to make it slide.
4. Transform: worldPoint = [x,y] + R(a)*localPoint. For known world coordinates localPoint = R(-a)*(worldPoint-[x,y]). Calculate initial pose from actual geometry (circle intersection/loop equations as appropriate), choose the specified branch, and retain sufficient precision (at least 9 significant digits for derived poses). Check initial world anchor coincidence or P normal offset and angle for every joint. Never reposition points independently to conceal closure error.
5. drive:{joint,start,end,steps}; R start/end are absolute signed B.a-A.a in deg, P start/end are signed axial coordinates dot(world anchor B - world anchor A, unit guide), in mm (NOT automatically 0 to travel). For a slider input drive the P joint only, leave crank passive. drive.start matches initial coordinate. Extra drives:[{joint,start,end}] reference distinct independent R/P joints, share primary steps and duration. For fully force-driven use drive:{joint:"",start:0,end:0,steps:241} and drives:[]. 2–2001 samples. Choose range on same branch; flag dead center, reversal and singularity rather than silently traversing impossible range.
6. physics:{mode:"auto",duration:5,law:"linear",gravity:[0,0],loads:[],efforts:[],resistances:[]}. mode choices auto, kinematics, quasistatic, inverse, forward. linear, smooth (quintic), cycloidal, or cosine; seconds, m/s^2. Point load {id,body,x,y,fx,fy,torque,frame:"global"}: body-local application point mm, Fx/Fy N, torque N*m, global or local components. efforts:[{joint,effort}] one signed N (P) or N*m (R) effort per joint. Optional controller:{type:"pd",target,amplitude,frequency,phase,kp,kd,maxEffort} on that effort. target/offset and signed sinusoidal amplitude are absolute mm(P) or deg(R), optional frequency Hz and phase deg (amplitude=0 for fixed target); kp units N/m or N*m/rad, kd N*s/m or N*m*s/rad, gains nonnegative and at least one positive; maxEffort positive N or N*m. The effort field is feedforward, optionally scaled by profile; feedback uses actual position/speed, with target-minus-actual errors in SI internally. Clamp total feedforward+PD to ±maxEffort. No extra constraint or electrical motor dynamics. Suppress any same-joint prescribed motion for free servo response. resistances:[{joint,coulomb,viscous}] nonnegative; P N and N*s/m, R N*m and N*m*s/rad. Optional body vx0,vy0 (global COM m/s), omega0 (rad/s), projected to consistent constraints for forward response. physics.springs:[{joint,stiffness,rest}] stiffness N/m (P), N*m/rad (R); rest signed absolute mm or deg. physics.gears:[{id,name,jointA,jointB,ratio,phase}] ideal rotary coupling between distinct R joints, thetaB=ratio*thetaA+phase, unwrapped deg. Signed ratio; phase in deg. Independent driver count must include gear constraint. physics.stops:[{joint,min,max,stiffness,damping}] compliant limits (finite penetration, not rigid); min/max absolute mm or deg, stiffness/damping SI. physics.connectors:[{id,name,type:"spring"|"cable",A,B,ax,ay,bx,by,stiffness,damping,rest}] endpoints local mm, stiffness N/m, damping N*s/m, unstretched length mm. Type defaults to "spring" (bilateral). "cable" is compliant tension-only: T=max(0,k*(L-L0)+c*dL/dt) when L>L0, else 0; not a rigid rope or pulley. Rest shorter than initial span gives pretension. Body load and effort optional profile:{type:"constant"|"ramp"|"harmonic",startScale,endScale,frequency,phase,bias,amplitude}; multiplier times base signed load, time seconds, frequency Hz, phase deg. No loads on G. Auto: no active load/initial velocity/elastic element -> kinematics; loaded full prescribed DOF -> inverse; loaded free DOF -> forward. Prescribed motion is not force-driven motion. Explicit quasistatic neglects inertia.
7. probe:"B1", probeLocal:[x,y] or probeMarker:"M2" denotes monitored local point. traces:[{id:"TR1",name:"Point path",body:"B1",local:[x,y],visible:true,envelope:false}]. measurements:[{id:"MS1",name:"Distance",type:"distance",points:[{body:"G",local:[x,y]},{body:"B1",local:[x,y]}],visible:true}]. Angle uses type:"angle" and three points ordered A, vertex V, B; included unsigned 0–180 deg. Distance mm. measureSerial is highest numeric MS ID (0 if none). A point on G is fixed. No extra constraint for measurements. Use suppressed:true only to deactivate a defined body/joint/driver/load; hide trace/measurement with visible:false.
8. Limits: 20 moving bodies + G, 50 joints, 60 markers per body, 20 drivers, 12 traces, 32 measurements. Only R/P/F ideal planar rigid joints. No arbitrary outline collision, rigid impact, static friction, arbitrary curved-slot/cam CONTACT, rigid rope/pulley, 3D or arbitrary expression code. Ideal cam coordinate coupling and belt ratio described below are permitted. Explicit compliant elements described above are allowed. Approximate only if explicitly approved. Plot channels are chosen in the web UI after Run.
9. Before output, check JSON syntax, IDs, references, units, closed initial geometry and DOF/independent driver consistency (Jacobian rank rather than simple count for redundant constraints). For forward leave at least one passive DOF. If you can execute the current source checks, use gCheck, gPhysicsCheck, gNormalize and gRunCalculation in their real script context; otherwise state validation not executed. Provide any assumptions or warnings separately, never embedded in the JSON. Return one JSON code block or downloadable .json file, not pseudo-JSON.

After import I will Validate, Assemble, Run, inspect diagnostics and create plots from Measurements/Traces/Results. Keep the model suitable for that workflow.
V20 transmission extensions (optional):
- Use physics.gears for all ideal transmissions. Gear (kind omitted or "gear") remains R/R. Belt {kind:"belt",id,name,jointA,jointB,ratio,phase,radiusA,radiusB}: two distinct R joints; +ratio open belt, -ratio crossed belt. Optional pulley radii both positive mm and abs(ratio)=radiusA/radiusB. No center-distance, circumference/length constraint, tension, slip, elasticity or tooth/contact model.
- Cam {kind:"cam",id,name,jointA,jointB,phase,base,lift,rise,dwell,return,direction:1}: jointA R, jointB P, phase signed start angle in deg, base signed P coordinate in mm, lift positive mm. rise and return >=0.1 deg, high dwell >=0 deg, rise+dwell+return <=360 deg, remainder low dwell. direction +1 or -1 (default +1). The ideal guided follower satisfies signed P displacement = base + cyclic cycloidal lift evaluated at direction*(relative cam angle - phase). Set initial pose compatible, prescribe only independent drivers; do not also drive the constrained follower. This is a bilateral coordinate law, NOT geometric cam contact, liftoff, pressure angle or stress.
V17/V18 extensions (optional, do not invent values):
- R joint bearing: {diameter:20,length:15,shearPlanes:2}, diameter and loaded engagement length mm, one/two shear planes. Omit unless supplied. Nominal projected pressure and average pin shear only (not FEA or actual bearing rating).
- Per-driver motion: optional motion:{type:"range",law:"linear"|"smooth"|"cycloidal"|"cosine"}; or {type:"sinusoidal",offset,amplitude,cycles,phase} (coordinate in mm/deg, cycles per run >0 <=100, phase deg); or {type:"keyframes",points:[{t:0,value:...},{t:0.5,value:...},{t:1,value:...}]} (normalized time, strict order, 2–200 points, zero velocity/acceleration at keys via quintic ease). Set start,end equal to actual first/last program coordinate. Programmed runs output physical time, not monotonic input angle. Use initial pose compatible with program start.
- Absolute-second sequences: motion:{type:"sequence",start:0,stages:[{mode:"timedRate",speed:-90,duration:2},{mode:"hold",duration:1},{mode:"rate",basis:"absolute",target:0,speed:90}]}. All stages begin at the preceding endpoint. mode move: basis absolute/relative, target (position or signed increment), duration s; rate: same basis/target plus positive average speed deg/s or mm/s (duration=abs(delta)/speed); timedRate: signed average speed and duration; hold: duration only. Quintic means rest-to-rest and speed is average, not constant. 1–100 stages, move/hold durations ≥1e-6 s, total ≤1e8 s, abs coordinate ≤1e7. Optional coordinated wait stages: {mode:"wait",condition:"time",time:2.5} holds until absolute seconds; {mode:"wait",condition:"stage",joint:"J2",stage:1} holds until the other active sequence's 1-based ordered stage completes; {mode:"wait",condition:"coordinate",joint:"J2",coordinate:-45,direction:"decreasing"} holds until the other active sequence's programmed coordinate first reaches the threshold in the selected direction (either/increasing/decreasing, native units of the referenced joint). Already-past time/stage conditions complete immediately; either may match an already-equal coordinate. A directional condition requires arrival from the corresponding side. No zero-duration move; wait may be instantaneous. All cross-axis references must be to other active sequence drivers; reachable reciprocal dependencies are permitted, deadlock and unreachable events are rejected. Stage numbers refer to current list order. Every sequence uses the shared physical clock; set physics.duration ≥ longest sequence to run every stage. Finished axes hold their last position; a shorter run truncates. Include complete-program start/end metadata. R +CCW, −CW; P signed along A axis. Waits resolve from prescribed setpoints before the solver runs, not sensor feedback, passive joint state, or effort/contact events.
- physics.contacts:[{id,name,body,cx,cy,radius,px,py,normal,stiffness,damping,mu,slipVelocity}] explicit circular contact proxy on one moving body against a stationary infinite world plane. center local mm, radius mm, plane point world mm, outward normal deg, positive stiffness N/m, damping N*s/m, mu>=0, positive regularizing slip velocity m/s. This is unilateral compliant contact; not hard impact, arbitrary outline collision or static friction. Do not infer physical geometry from schematic body shape.
- V18 circle-pair syntax: physics.contacts:[{id,name,type:"circle-circle",body,cx,cy,radius,bodyB,cxB,cyB,radiusB,stiffness,damping,mu,slipVelocity}]. body is moving circle A, bodyB is a distinct moving body or G. Both centers and radii are BODY-LOCAL mm. All previous circle-plane fields remain valid (type omitted or "circle-plane"); circle-pair force acts on A, normal points B to A; opposite force acts on B at the common point between facing rims. Never infer proxies from drawing or use coincident centers. Penalty model permits overlap; no general arbitrary-body collision or stick-slip.
`;
function gJsonSetStatus(message,state=''){const s=ge('gJsonStatus');if(typeof gNoticeInline==='function')gNoticeInline(s,message,state,'json');else{s.textContent=message;s.dataset.state=state}}
function gJsonTab(prompt=false){
 ge('gJsonModelPane').hidden=prompt;ge('gJsonPromptPane').hidden=!prompt;
 ge('gJsonTabModel').setAttribute('aria-pressed',String(!prompt));ge('gJsonTabPrompt').setAttribute('aria-pressed',String(prompt));
 ge('gJsonCopy').textContent=prompt?'Copy prompt':'Copy JSON';
 for(const id of ['gJsonValidate','gJsonImport','gJsonCurrent','gJsonDownload'])ge(id).disabled=prompt;
}
function gJsonSetText(model){const input=ge('gJsonText');input.value=JSON.stringify(model,null,2);input.setSelectionRange?.(0,0);input.scrollTop=0;gJsonTab(false);gJsonSetStatus('Ready. Validate or import this assembly.')}
function gJsonRead(){return gParseAssemblyJSON(ge('gJsonText').value)}
function gJsonValidate(){try{const m=gJsonRead(),r=gJsonPreflight(m);gJsonSetStatus('Valid JSON and schema.\n'+r.summary+(r.warnings.length?'\nWarnings: '+r.warnings.join('\n'):'\nInitial pose and motion assignments are consistent at the sampled starting configuration.'),r.warnings.length?'warning':'ok');return m}catch(e){gJsonSetStatus(e.message,'error');return null}}
function gBindJsonWorkspace(){
 const dlg=ge('gJsonDialog'),opener=ge('gJsonTool');if(!dlg||!opener)return;
 opener.onclick=()=>{if(dlg.open)return;gStop();gSpaceHeld=false;gSpaceUsed=false;ge('gJsonPrompt').value=gJsonDescriptionPrompt;gJsonTab(false);if(!ge('gJsonText').value)gJsonSetText(gJsonTemplate('slider-input'));gJsonSetStatus('Paste JSON or choose a template.');dlg.showModal();ge('gJsonText').focus({preventScroll:true});ge('gJsonText').setSelectionRange?.(0,0);ge('gJsonText').scrollTop=0};
 ge('gJsonClose').onclick=()=>dlg.close();
 dlg.addEventListener('close',()=>opener.focus?.({preventScroll:true}));
 dlg.addEventListener('keydown',e=>e.stopPropagation());dlg.addEventListener('keyup',e=>e.stopPropagation());
 ge('gJsonTabModel').onclick=()=>gJsonTab(false);ge('gJsonTabPrompt').onclick=()=>{gJsonTab(true);gJsonSetStatus('Copy the prompt, describe your mechanism, and paste the AI’s JSON response back here.')};
 ge('gJsonUseTemplate').onclick=()=>gJsonSetText(gJsonTemplate(ge('gJsonTemplate').value));
 ge('gJsonCurrent').onclick=()=>gJsonSetText(gm);
 ge('gJsonText').oninput=()=>gJsonSetStatus('Edited. Validate before importing.');
 ge('gJsonValidate').onclick=gJsonValidate;
 ge('gJsonImport').onclick=()=>{const m=gJsonValidate();if(!m)return;if(gDirty&&!confirm('Replace the current assembly? Save it first if you need these edits.'))return;try{gLoad(m,false);ge('gPreset').value='';gPresetChoice='';dlg.close();gTell('Ready','Imported '+gm.name+'. Assemble and Run to verify motion.')}catch(e){gJsonSetStatus(e.message,'error')}};
 ge('gJsonDownload').onclick=()=>{const m=gJsonValidate();if(m)gDownload((m.name.replace(/[^a-z0-9_-]+/gi,'_')||'Assembly')+'.json',JSON.stringify(m,null,2),'application/json')};
 ge('gJsonCopy').onclick=async()=>{const el=ge(ge('gJsonPromptPane').hidden?'gJsonText':'gJsonPrompt');try{await navigator.clipboard.writeText(el.value);gJsonSetStatus('Copied to clipboard.','ok')}catch{el.focus();el.select();gJsonSetStatus('Text selected. Press Ctrl+C to copy.')}};
}
