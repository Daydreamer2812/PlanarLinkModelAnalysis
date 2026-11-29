"use strict";
/* V20: task-specific mechanical element editors. Only the formal model record
   is committed, using the same validator and undo history as model settings.
   The popup can be moved/resized without moving the mechanism. */
const gSpecialKinds={
 gear:{title:'Gear transmission',name:'Gear',note:'Ideal angular coupling · no tooth contact, backlash or center-distance constraint.'},
 belt:{title:'Belt transmission',name:'Belt',note:'Ideal no-slip ratio · no belt tension, slip, elasticity or wrap/contact calculation.'},
 cam:{title:'Cam & follower',name:'Cam',note:'Ideal guided follower displacement law · not a cam surface or contact-force model.'},
 cable:{title:'Elastic cable',name:'Cable',note:'Straight, tension-only elastic cable · no pulley routing, bending or rigid rope constraint.'},
 contact:{title:'Compliant contact',name:'Contact',note:'Explicit circular proxies; compliant contact, not automatic collision detection.'}
};
let gSpecialState=null;
function gSpecialKind(record){return record?.kind==='cam'?'cam':record?.kind==='belt'?'belt':'gear'}
function gSpecialLabel(kind){return gSpecialKinds[kind]?.title||'Transmission'}
function gSpecialRecords(kind,m=gm){return kind==='cable'?(m.physics?.connectors||[]).filter(c=>c.type==='cable'):(m.physics?.gears||[]).filter(c=>gSpecialKind(c)===kind)}
function gSpecialRef(kind,id){return (kind==='cable'?'connector:':'gear:')+id}
function gSpecialTargetId(target){return String(target||'').replace(/^(gear|connector|contact):/,'')}
function gSpecialInitialCoord(id,m=gm){const j=m.joints.find(j=>j.id===id),l=gLayout(m);return j?gDriveAt(l.q0,l,j):NaN}
function gSpecialEligible(kind,side,m=gm,keep=''){
 const type=kind==='cam'&&side==='B'?'P':'R';
 return m.joints.filter(j=>j.type===type&&(!gIsSuppressed(m,'joint:'+j.id)||j.id===keep));
}
function gSpecialDefault(kind,m=gm,selected=''){
 if(kind==='cable'){
  const body=selected.startsWith('body:')?selected.slice(5):'';
  const B=gActiveBodies(m).find(b=>b.id===body&&b.id!=='G')?.id||gActiveBodies(m).find(b=>b.id!=='G')?.id||'';
  const rec={type:'cable',A:'G',B,ax:0,ay:0,bx:0,by:0,stiffness:1000,damping:10,rest:100};
  const span=gSpecialCableSpan(rec,m);if(Number.isFinite(span))rec.rest=span;return rec;
 }
 const joint=selected.startsWith('joint:')?selected.slice(6):'';
 const body=selected.startsWith('body:')?selected.slice(5):'';
 const A=gSpecialEligible(kind,'A',m),B=gSpecialEligible(kind,'B',m);
 const jointA=A.find(j=>j.id===joint||j.B===body)?.id||A[0]?.id||'';
 const jointB=B.find(j=>j.id!==jointA&&j.id===joint)?.id||B.find(j=>j.id!==jointA)?.id||'';
 const rec=kind==='cam'?{kind,jointA,jointB,phase:gSpecialInitialCoord(jointA,m)||0,base:gSpecialInitialCoord(jointB,m)||0,lift:30,rise:120,dwell:30,return:120,direction:1}:{kind,jointA,jointB,ratio:kind==='belt'?1:-1,phase:0,...(kind==='belt'?{radiusA:40,radiusB:40}:{})};
 if(kind!=='cam'&&jointA&&jointB)rec.phase=gSpecialInitialCoord(jointB,m)-rec.ratio*gSpecialInitialCoord(jointA,m);
 return rec;
}
function gSpecialNumber(value,label){if(value===null||value===undefined||String(value).trim()===''||!Number.isFinite(Number(value))||Math.abs(Number(value))>1e12)throw Error('Enter a finite '+label+'.');return Number(value)}
function gSpecialRatioFromSizes(kind,a,b,direction){
 a=gSpecialNumber(a,'input size');b=gSpecialNumber(b,'output size');
 if(a<=0||b<=0)throw Error('Both sizes must be positive.');
 if(kind==='gear'&&(!Number.isInteger(a)||!Number.isInteger(b)))throw Error('Gear tooth counts must be whole numbers.');
 if(direction!==1&&direction!==-1)throw Error('Select a direction.');
 const ratio=direction*a/b;
 if(Math.abs(ratio)<1e-4||Math.abs(ratio)>1e4)throw Error('Ratio magnitude must be 0.0001–10000.');
 return ratio;
}
function gSpecialCableSpan(c,m=gm){
 const l=gLayout(m),a=gWorld(gPose(l,l.q0,c.A),c.ax,c.ay),b=gWorld(gPose(l,l.q0,c.B),c.bx,c.by);
 return GL*Math.hypot(b[0]-a[0],b[1]-a[1]);
}
function gSpecialProps(kind,values){
 const name=String(values.name||'').trim();
 if(!name||name.length>100)throw Error('Enter a name of 1–100 characters.');
 const n=(key,label)=>gSpecialNumber(values[key],label||key);
 if(kind==='cable'){
  if(!values.A||!values.B||values.A===values.B)throw Error('Choose two distinct attachment bodies.');
  const r={name,type:'cable',A:values.A,B:values.B,ax:n('ax'),ay:n('ay'),bx:n('bx'),by:n('by'),stiffness:n('stiffness'),damping:n('damping'),rest:n('rest')};
  if(r.stiffness<0||r.damping<0||r.rest<0)throw Error('Use nonnegative cable stiffness, damping and unstretched length.');
  return r;
 }
 if(!values.jointA||!values.jointB||values.jointA===values.jointB)throw Error(kind==='cam'?'Choose one revolute cam joint and one prismatic follower joint.':'Choose two distinct revolute joints.');
 const r={kind,name,jointA:values.jointA,jointB:values.jointB,phase:n('phase','phase offset')};
 if(kind==='cam'){
  Object.assign(r,{base:n('base'),lift:n('lift'),rise:n('rise'),dwell:n('dwell'),return:n('return'),direction:n('direction')});
  if(r.lift<=0||r.lift>1e7||Math.abs(r.phase)>1e7||Math.abs(r.base)>1e7||r.rise<.1||r.return<.1||r.dwell<0||r.rise+r.dwell+r.return>360+1e-10)throw Error('Use positive lift, rise/return ≥ 0.1°, high dwell ≥ 0; total rise + dwell + return ≤ 360°, finite base and phase.');
  if(![1,-1].includes(r.direction))throw Error('Select a cam rotation direction.');
 }else{
  const direction=n('direction','direction'),ratio=kind==='belt'&&values.useDiameters?Math.abs(gSpecialRatioFromSizes('belt',values.sizeA,values.sizeB,direction)):n('ratio','ratio magnitude');
  if(![1,-1].includes(direction)||ratio<1e-4||ratio>1e4)throw Error('Ratio magnitude must be 0.0001–10000.');
  r.ratio=ratio*direction;if(kind==='belt'&&values.useDiameters){r.radiusA=n('sizeA','input pitch diameter')/2;r.radiusB=n('sizeB','output pitch diameter')/2;}
 }
 return r;
}
function gSpecialNextId(kind,m=gm){
 const cable=kind==='cable',prefix=cable?'C':kind==='cam'?'CAM':kind==='belt'?'BELT':'GC',key=cable?'connector':'gear';
 const ids=new Set((cable?m.physics.connectors:m.physics.gears||[]).map(v=>v.id));
 if(typeof gInstrumentReservedIDs==='function')for(const id of gInstrumentReservedIDs(m,key))ids.add(id);
 let n=1;while(ids.has(prefix+n))n++;
 return {id:prefix+n,name:gSpecialKinds[kind].name+' '+n};
}
function gSpecialCommitRecord(m,kind,props,id=''){
 const list=kind==='cable'?m.physics.connectors:m.physics.gears,existing=list.find(v=>v.id===id);
 if(id&&!existing)throw Error('This element no longer exists. Reload the panel.');
 if(existing&&(kind==='cable'?existing.type!=='cable':gSpecialKind(existing)!==kind))throw Error('The selected element is a different type.');
 const identity=existing?{id:existing.id,name:existing.name}:{...gSpecialNextId(kind,m)};
 // Only replace properties in this panel. Suppression survives an edit.
 const record={...existing,...identity,...props,suppressed:existing?.suppressed??false};
 if(kind==='belt'&&props.radiusA===undefined){delete record.radiusA;delete record.radiusB}
 if(existing)list[list.indexOf(existing)]=record;else list.push(record);
 if(kind==='cable'&&m.physics.mode==='kinematics')m.physics.mode='auto';
 return record;
}
function gSpecialCycle(rec,angle){
 // Exact solver profile, evaluated on an increasing cycle coordinate with
 // direction selecting rotation sense, not the signed follower lift.
 return gCamProfile(rec,angle*GDEG).displacementMm;
}
function gSpecialFit(rec,kind,m=gm){
 if(kind==='cable')return {...rec,rest:gSpecialCableSpan(rec,m)};
 const a=gSpecialInitialCoord(rec.jointA,m),b=gSpecialInitialCoord(rec.jointB,m);
 if(!Number.isFinite(a)||!Number.isFinite(b))throw Error('Choose both joints before fitting the initial pose.');
 return kind==='cam'?{...rec,phase:a,base:b}:{...rec,phase:b-rec.ratio*a};
}
function gSpecialPreviewMarkup(kind,p){
 const f=n=>gFmt(n,3),ink='currentColor',graphic=(body,label)=>'<svg viewBox="0 0 328 104" aria-label="'+gEsc(label)+'" role="img" focusable="false">'+body+'</svg>';
 if(kind==='cam'){
  const coords=Array.from({length:145},(_,i)=>gSpecialCycle(p,p.phase+(p.direction??1)*360*i/144));
  if(!coords.every(Number.isFinite))throw Error('The displacement law is invalid.');
  const min=Math.min(...coords),max=Math.max(...coords),range=Math.max(max-min,1e-12),x=t=>32+282*t/360,y=v=>75-54*(v-min)/range;
  const pts=coords.map((v,i)=>x(i*360/144).toFixed(2)+','+y(v).toFixed(2)).join(' ');
  const bounds=[p.rise,p.rise+p.dwell,p.rise+p.dwell+p.return].filter((v,i,a)=>v>0&&v<360&&a.indexOf(v)===i);
  const marks=bounds.map(v=>'<path d="M'+x(v)+' 13V76" stroke-dasharray="3 3" opacity=".35"/>').join('');
  const lowDwell=Math.max(0,360-p.rise-p.dwell-p.return);
  const box=graphic('<g fill="none" stroke="'+ink+'"><path d="M32 13V76H314" opacity=".5"/>'+marks+'<path d="M32 21H314M32 48H314" opacity=".13"/><polyline points="'+pts+'" stroke="var(--accent,#246f6d)" stroke-width="2"/></g><g fill="'+ink+'" font-size="10"><text x="4" y="14">mm</text><text x="28" y="24" text-anchor="end">'+f(max)+'</text><text x="28" y="79" text-anchor="end">'+f(min)+'</text><text x="32" y="90">0°</text><text x="314" y="90" text-anchor="end">360°</text><text x="173" y="102" text-anchor="middle">Cam cycle progress (°)</text></g>','Cycloidal cam displacement for one revolution');
  return '<div class="mw-special-figure">'+box+'</div><div class="mw-special-readout"><span>Follower range</span><b>'+f(min)+' … '+f(max)+' mm</b><span>Low dwell</span><b>'+f(lowDwell)+'°</b></div>';
 }
 if(kind==='cable'){
  const span=gSpecialCableSpan(p),extension=span-p.rest,tension=Math.max(0,extension*p.stiffness/1000);
  if(!Number.isFinite(span))throw Error('Choose valid cable attachment bodies.');
  const line=graphic('<g stroke="'+ink+'" fill="none"><circle cx="32" cy="48" r="6" stroke-width="1.5"/><circle cx="296" cy="48" r="6" stroke-width="1.5"/><path d="M38 48'+(extension<=0?'Q164 86 290 48':'H290')+'" stroke-width="2" '+(extension<=0?'stroke-dasharray="6 4"':'')+'/><path d="M32 23V14M296 23V14M32 18H296" opacity=".55"/></g><g font-size="11" fill="'+ink+'"><text x="32" y="68" text-anchor="middle">A</text><text x="296" y="68" text-anchor="middle">B</text><text x="164" y="13" text-anchor="middle">Initial span '+f(span)+' mm</text><text x="164" y="96" text-anchor="middle">Schematic · '+(extension<=0?'slack':'extended')+'</text></g>','Cable attachment and initial span');
  return '<div class="mw-special-figure">'+line+'</div><div class="mw-special-readout"><span>Initial span</span><b>'+f(span)+' mm</b><span>'+(extension<=0?'Slack':'Elastic pretension')+'</span><b>'+f(extension<=0?-extension:tension)+(extension<=0?' mm':' N')+'</b></div>';
 }
 const same=p.ratio>0,belt=kind==='belt',r=38,rr=32,cx=98,cy=48,dx=230;
 const ring=(x,r,label)=>'<circle cx="'+x+'" cy="'+cy+'" r="'+r+'" fill="none" stroke="'+ink+'" stroke-width="1.5"/><circle cx="'+x+'" cy="'+cy+'" r="4" fill="none" stroke="'+ink+'"/><path d="M'+(x-r-5)+' '+cy+'H'+(x+r+5)+'M'+x+' '+(cy-r-5)+'V'+(cy+r+5)+'" stroke="'+ink+'" stroke-dasharray="3 3" opacity=".3"/><text x="'+x+'" y="52" text-anchor="middle" transform="translate(13,0)" fill="'+ink+'" font-size="11">'+label+'</text>';
 const runs=belt?'<path d="M'+cx+' '+(cy-r)+'L'+dx+' '+(same?cy-rr:cy+rr)+'M'+cx+' '+(cy+r)+'L'+dx+' '+(same?cy+rr:cy-rr)+'" stroke="#627d82" stroke-width="2" fill="none"/>':'<path d="M'+(cx+r+9)+' '+cy+'H'+(dx-rr-9)+'" stroke="'+ink+'" stroke-dasharray="4 3" opacity=".55"/>';
 const arrow=(x,dir)=>'<path d="M'+(x-17)+' 89H'+(x+17)+'m'+(dir===1?'-7 -5 7 5 -7 5':'-20 -5 -7 5 7 5')+'" stroke="var(--accent,#246f6d)" fill="none" stroke-width="1.4"/>';
 return '<div class="mw-special-figure">'+graphic(runs+ring(cx,r,'A')+ring(dx,rr,'B')+arrow(cx,1)+arrow(dx,same?1:-1)+'<text x="164" y="102" text-anchor="middle" fill="'+ink+'" font-size="10">Symbolic relation · not a geometric layout</text>',belt?'Ideal belt direction schematic':'Ideal gear direction schematic')+'</div><div class="mw-special-readout"><span>ωB / ωA</span><b>'+f(p.ratio)+' ('+(same?'same':'opposite')+' direction)</b><span>Relation</span><b>θB = '+f(p.ratio)+' × θA '+(p.phase<0?'−':'+')+' '+f(Math.abs(p.phase))+'°</b></div>';
}
function gSpecialFields(kind,rec){
 const val=(key,d='')=>rec[key]??d,num=(key,label,min='',step='any')=>gEngNum('mwSp_'+key,label,val(key),min,step),sel=(key,label,opts)=>gEngSelect('mwSp_'+key,label,opts);
 const pick=(side,markup)=>'<div class="mw-special-pick">'+markup+'<button type="button" data-special-pick="'+side+'" title="Use the currently selected object">Use selection</button></div>';
 const name='<label class="mw-eng-field"><span>Element name</span><input id="mwSp_name" value="'+gEsc(rec.name)+'" maxlength="100" autocomplete="off"></label>';
 if(kind==='cable'){
  const opt=id=>gm.bodies.filter(b=>!gIsSuppressed(gm,'body:'+b.id)||b.id===id).map(b=>gEngOpt(b.id,b.name+' ['+b.id+']'+(gIsSuppressed(gm,'body:'+b.id)?' · suppressed':''),b.id===id)).join('');
  return name+'<div class="mw-special-section-label">1 · Attach cable</div>'+pick('A',sel('A','End A / reference',opt(rec.A)))+pick('B',sel('B','End B',opt(rec.B)))+
  '<details class="mw-special-details" '+([rec.ax,rec.ay,rec.bx,rec.by].some(v=>v!==0)?'open':'')+'><summary>Local attachment points</summary><div class="mw-eng-grid">'+sel('anchorA','Anchor A',gEngConnectorAnchorOptions(rec.A,rec.ax,rec.ay))+sel('anchorB','Anchor B',gEngConnectorAnchorOptions(rec.B,rec.bx,rec.by))+num('ax','A local X (mm)')+num('bx','B local X (mm)')+num('ay','A local Y (mm)')+num('by','B local Y (mm)')+'</div></details><div class="mw-special-section-label">2 · Cable properties</div><div class="mw-eng-grid">'+num('stiffness','Stiffness (N/m)',0)+num('damping','Damping (N·s/m)',0)+num('rest','Unstretched length (mm)',0)+'<button type="button" id="mwSpFit" class="mw-special-fit">Use initial span</button></div>';
 }
 const opt=(side,id)=>gSpecialEligible(kind,side,gm,id).map(j=>gEngOpt(j.id,j.name+' ['+j.id+']'+(gIsSuppressed(gm,'joint:'+j.id)?' · suppressed':''),j.id===id)).join('');
 const js=name+'<div class="mw-special-section-label">1 · Select joints</div>'+pick('jointA',sel('jointA',kind==='cam'?'Cam rotation · revolute A':'Input · revolute A',opt('A',rec.jointA)))+pick('jointB',sel('jointB',kind==='cam'?'Follower slide · prismatic B':'Output · revolute B',opt('B',rec.jointB)));
 if(kind==='cam'){
  return js+'<div class="mw-special-section-label">2 · Displacement program</div><div class="mw-eng-grid">'+num('base','Base coordinate (mm)')+num('lift','Lift (mm)',0)+num('rise','Rise (deg)',0)+num('dwell','High dwell (deg)',0)+num('return','Return (deg)',0)+num('phase','Start of rise (deg)')+'</div>'+sel('direction','Cam rotation direction',gEngOpt(1,'Positive / counterclockwise',(rec.direction??1)>0)+gEngOpt(-1,'Negative / clockwise',rec.direction<0))+'<div class="mw-special-actions"><button type="button" id="mwSpFit">Use initial pose as base</button><small>Cycloidal rise / return · lift along +P guide</small></div>';
 }
 const signed=(rec.ratio??1)>0;
 const sizes=kind==='belt'&&Number.isFinite(rec.radiusA)&&Number.isFinite(rec.radiusB);
 const calculator=kind==='belt'
 ?'<label class="mw-special-check"><input id="mwSpUseDiameters" type="checkbox" '+(sizes?'checked':'')+'> Use pulley pitch diameters</label><div id="mwSpDiameters" class="mw-eng-grid" '+(sizes?'':'hidden')+'>'+gEngNum('mwSp_sizeA','Input pitch diameter (mm)',sizes?2*rec.radiusA:80*Math.abs(rec.ratio??1),.0001)+gEngNum('mwSp_sizeB','Output pitch diameter (mm)',sizes?2*rec.radiusB:80,.0001)+'</div>'
 :'<details class="mw-special-details"><summary>Calculate from tooth counts</summary><div class="mw-eng-grid">'+gEngNum('mwSp_sizeA','Input teeth',24,1,1)+gEngNum('mwSp_sizeB','Output teeth',48,1,1)+'</div><button type="button" id="mwSpCalc">Calculate ratio</button></details>';
 return js+'<div class="mw-special-section-label">2 · Ratio and initial phase</div>'+sel('direction','Transmission direction',gEngOpt(1,kind==='belt'?'Open belt · same direction':'Same direction (internal / train)',signed)+gEngOpt(-1,kind==='belt'?'Crossed belt · opposite direction':'Opposite direction (external)',!signed))+
 (kind==='belt'?calculator:'')+'<div class="mw-eng-grid">'+gEngNum('mwSp_ratio','Ratio magnitude |ωB/ωA|',Math.abs(rec.ratio??1),.0001)+num('phase','Phase offset (deg)')+'</div><button type="button" id="mwSpFit">Use initial phase</button>'+(kind==='gear'?calculator:'');
}
function gSpecialRowMarkup(kind,c,selected=''){
 const detail=kind==='cam'?c.jointA+' → '+c.jointB+' · '+c.lift+' mm':kind==='cable'?c.A+' ↔ '+c.B+' · rest '+c.rest+' mm':c.jointA+' → '+c.jointB+' · '+gFmt(c.ratio,3);
 const suppressed=gIsSuppressed(gm,gSpecialRef(kind,c.id));
 return '<div class="mw-special-list-row"><button type="button" class="mw-special-list-item" aria-pressed="'+(selected===c.id)+'" data-special-edit="'+gEsc(c.id)+'"><b>'+gEsc(c.name||c.id)+'</b><small>'+gEsc(detail)+(suppressed?' · Inactive':'')+'</small></button><button type="button" data-special-toggle="'+gEsc(c.id)+'">'+(c.suppressed?'Restore':'Suppress')+'</button><button type="button" data-special-delete="'+gEsc(c.id)+'" title="Delete '+gEsc(c.name||c.id)+'" aria-label="Delete '+gEsc(c.name||c.id)+'">×</button></div>';
}
function gSpecialFormRead(){
 const {kind}=gSpecialState,keys=kind==='cable'?['name','A','B','ax','ay','bx','by','stiffness','damping','rest']:kind==='cam'?['name','jointA','jointB','phase','base','lift','rise','dwell','return','direction']:['name','jointA','jointB','phase','direction','ratio'];
 const values=Object.fromEntries(keys.map(k=>[k,ge('mwSp_'+k)?.value??'']));
 if(kind==='belt')Object.assign(values,{useDiameters:ge('mwSpUseDiameters').checked,sizeA:ge('mwSp_sizeA').value,sizeB:ge('mwSp_sizeB').value});
 return gSpecialProps(kind,values);
}
function gSpecialStatus(msg,severity=''){
 const node=ge('mwSpecialStatus');if(!node)return;
 if(typeof gNoticeInline==='function')gNoticeInline(node,msg,severity,'transmission');else{node.textContent=msg;node.dataset.state=severity}
}
function gSpecialCurrent(){
 if(!gSpecialState)return false;
 if(gSpecialState.model!==gModelSnapshot()){gSpecialStatus('Assembly definition changed. Reload this editor before applying to avoid changing a different model.','warning');return false}
 return true;
}
function gSpecialPreviewWarnings(kind,rec,m=gm,id=''){
 if(kind==='cable')return [];
 const activeDrives=new Set(gDriveList(m).map(d=>d.joint)),notes=[];
 if(activeDrives.has(rec.jointA)&&activeDrives.has(rec.jointB))notes.push('Both selected joints have prescribed motion. Suppress one driver before running this ideal coupling.');
 const repeated=(m.physics?.gears||[]).some(c=>c.id!==id&&!gIsSuppressed(m,'gear:'+c.id)&&((c.jointA===rec.jointA&&c.jointB===rec.jointB)||(c.jointB===rec.jointA&&c.jointA===rec.jointB)));
 if(repeated)notes.push('Another active coupling joins these two coordinates. Review independent constraints in Check model.');
 return notes;
}
function gSpecialRefreshPreview(){
 const node=ge('mwSpecialPreview'),button=ge('mwSpApply');if(!node)return;
 try{
  const {kind,id}=gSpecialState,rec=gSpecialFormRead();
  if(kind==='belt'&&ge('mwSpUseDiameters').checked)ge('mwSp_ratio').value=Math.abs(rec.ratio);
  node.innerHTML=gSpecialPreviewMarkup(kind,rec)+gSpecialPreviewWarnings(kind,rec,gm,id).map(n=>'<p class="mw-special-warning">'+gEsc(n)+'</p>').join('');
  button.disabled=false;
 }catch(e){node.textContent=e.message;button.disabled=true}
}
function gSpecialFillFit(){
 const p=gSpecialFormRead(),f=gSpecialFit(p,gSpecialState.kind);
 if(gSpecialState.kind==='cam')ge('mwSp_base').value=f.base.toPrecision(10);
 if(gSpecialState.kind==='cable')ge('mwSp_rest').value=f.rest.toPrecision(10);
 else ge('mwSp_phase').value=f.phase.toPrecision(10);
 gSpecialRefreshPreview();gSpecialStatus('Initial pose values filled. Apply to commit.');
}
function gSpecialPlotOptions(kind,c){
 if(!c)return [];
 const ref=gSpecialRef(kind,c.id),groups=x=>typeof gMeasureDirectGroups==='function'?gMeasureDirectGroups(x).flatMap(g=>g[1]):[];
 const specs=groups(ref),joints=kind==='cam'?groups('joint:'+c.jointB):[];
 const find=(list,keys)=>keys.map(k=>list.find(v=>v.quantity===k)).find(Boolean);
 const options=kind==='cam'?[['Follower displacement',find(specs,['camDisplacement','camPositionB','camFollowerPosition'])||find(joints,['jointPosition'])],['Follower force',find(specs,['camForceB','camFollowerForce','camEffortB'])],['Input torque',find(specs,['camTorqueA','gearTorqueA'])],['Power',find(specs,['camPowerA','gearPowerA'])]]:
 kind==='cable'?[['Tension',find(specs,['connectorTension'])],['Span',find(specs,['connectorLength'])],['Power',find(specs,['connectorPower'])]]:
 [['Output torque',find(specs,['gearTorqueB'])],['Output speed',find(specs,['gearSpeedB'])],['Power',find(specs,['gearPowerB'])]];
 return options.filter(([,s])=>s);
}
function gSpecialRender(kind,target='',status=''){
 const list=gSpecialRecords(kind),id=gSpecialTargetId(target),existing=list.find(c=>c.id===id),model=gModelSnapshot(),rec=existing||{...gSpecialDefault(kind,gm,gSelected),...gSpecialNextId(kind)};
 gSpecialState={kind,id:existing?.id||'',model};
 const title=ge('mwSpecialTitle');title.textContent=gSpecialLabel(kind);ge('mwSpecialPanel').setAttribute('aria-label',gSpecialLabel(kind));
 const box=ge('mwSpecialContent'),plotOptions=gSpecialPlotOptions(kind,existing);
 const plots=existing?'<div class="mw-special-actions mw-special-plot-actions"><b>Plot</b>'+plotOptions.map(([name],i)=>'<button type="button" data-special-plot="'+i+'">'+gEsc(name)+'</button>').join('')+'<button type="button" id="mwSpMeasure">More channels…</button></div>':'';
 box.innerHTML='<div class="mw-special-intro">'+gEsc(gSpecialKinds[kind].note)+'</div><div class="mw-special-list-head"><b>Configured elements · '+list.length+'</b><button type="button" id="mwSpNew">+ New</button></div><div class="mw-special-list">'+(list.length?list.map(c=>gSpecialRowMarkup(kind,c,existing?.id)).join(''):'<p class="mw-special-muted">No elements of this type.</p>')+'</div>'+plots+'<form id="mwSpForm" autocomplete="off"><div class="mw-special-editor-head"><b>'+ (existing?'Edit '+gEsc(existing.id):'New '+gEsc(gSpecialKinds[kind].name.toLowerCase()))+'</b><small>'+ (existing&&gIsSuppressed(gm,gSpecialRef(kind,existing.id))?'Inactive':'')+'</small></div>'+gSpecialFields(kind,rec)+'<div class="mw-special-section-label">3 · Preview</div><div id="mwSpecialPreview" class="mw-special-preview"></div></form>';

 ge('mwSpApply').textContent=existing?'Update '+gSpecialKinds[kind].name.toLowerCase():'Add '+gSpecialKinds[kind].name.toLowerCase();
 ge('mwSpNew').onclick=()=>gSpecialRender(kind);
 ge('mwSpForm').onsubmit=e=>e.preventDefault();
 ge('mwSpForm').oninput=gSpecialRefreshPreview;
 box.querySelectorAll('[data-special-edit]').forEach(b=>b.onclick=()=>gSpecialRender(kind,b.dataset.specialEdit));
 box.querySelectorAll('[data-special-toggle]').forEach(b=>b.onclick=()=>gSpecialChange(kind,b.dataset.specialToggle,false));
 box.querySelectorAll('[data-special-delete]').forEach(b=>b.onclick=()=>gSpecialChange(kind,b.dataset.specialDelete,true));
 box.querySelectorAll('[data-special-pick]').forEach(b=>b.onclick=()=>{
  const key=b.dataset.specialPick,prefix=kind==='cable'?'body:':'joint:',id=gSelected.startsWith(prefix)?gSelected.slice(prefix.length):'',s=ge('mwSp_'+key);
  if(!id||!Array.from(s.options).some(o=>o.value===id)){gSpecialStatus('Select an eligible '+(kind==='cable'?'body':'joint')+' on the canvas or model tree first.','warning');return}
  s.value=id;s.onchange?.();gSpecialRefreshPreview();
 });
 if(kind==='cable'){
  for(const side of ['A','B']){
   const body=ge('mwSp_'+side),marker=ge('mwSp_anchor'+side),x=ge('mwSp_'+side.toLowerCase()+'x'),y=ge('mwSp_'+side.toLowerCase()+'y');
   body.onchange=()=>{x.value=y.value=0;marker.innerHTML=gEngConnectorAnchorOptions(body.value,0,0);gSpecialRefreshPreview()};
   marker.onchange=()=>{const p=marker.value==='origin'?{x:0,y:0}:gm.bodies.find(v=>v.id===body.value)?.markers?.find(p=>'marker:'+p.id===marker.value);if(p){x.value=p.x;y.value=p.y}gSpecialRefreshPreview()};
   x.oninput=y.oninput=()=>marker.value='custom';
  }
 }else{
  for(const key of ['jointA','jointB'])ge('mwSp_'+key).onchange=()=>{if(!existing)try{gSpecialFillFit()}catch{}gSpecialRefreshPreview()};
  if(kind==='belt'){
   const sync=()=>{const use=ge('mwSpUseDiameters').checked;ge('mwSp_ratio').readOnly=use;ge('mwSpDiameters').hidden=!use;gSpecialRefreshPreview()};
   ge('mwSpUseDiameters').onchange=sync;sync();
  }
  if(kind==='gear'){
   ge('mwSpCalc').onclick=()=>{try{const r=gSpecialRatioFromSizes(kind,ge('mwSp_sizeA').value,ge('mwSp_sizeB').value,Number(ge('mwSp_direction').value));ge('mwSp_ratio').value=Math.abs(r);if(!existing)gSpecialFillFit();gSpecialRefreshPreview()}catch(e){gSpecialStatus(e.message,'error')}};
  }
 }
 ge('mwSpFit').onclick=()=>{try{gSpecialFillFit()}catch(e){gSpecialStatus(e.message,'error')}};
 ge('mwSpApply').onclick=gSpecialApply;
 ge('mwSpReload').onclick=()=>gSpecialRender(kind,gSpecialState?.id);
 box.querySelectorAll('[data-special-plot]').forEach(b=>b.onclick=()=>{if(!gSpecialCurrent())return;const s=plotOptions[Number(b.dataset.specialPlot)]?.[1];if(s)gPinCanvasPlot({specs:[s],title:s.label.slice(0,120),xmode:'time',display:'graph'});gSpecialState.model=gModelSnapshot()});
 if(existing)ge('mwSpMeasure').onclick=()=>{if(gSpecialCurrent())gOpenDirectMeasure(gSpecialRef(kind,existing.id),ge('mwSpMeasure'))};
 gSpecialRefreshPreview();gSpecialStatus(status||((kind==='cam'||kind==='gear'||kind==='belt')?'Prescribed motions must remain independent.':'Select attachment bodies and cable properties.'));
}
function gSpecialApply(){
 if(!gSpecialCurrent())return;
 try{
  const {kind,id}=gSpecialState,props=gSpecialFormRead();let nextId='';
  if(typeof gRunJob!=='undefined'&&gRunJob)throw Error('Cancel or wait for the active calculation before editing.');
  gEngCommit(m=>{nextId=gSpecialCommitRecord(m,kind,props,id).id},'Updated '+gSpecialKinds[kind].name.toLowerCase()+' '+props.name+'. Run to calculate.');
  gSelect(gSpecialRef(kind,nextId));gSpecialRender(kind,nextId,'Saved '+nextId+'. Run to calculate the updated assembly.');
 }catch(e){gSpecialStatus(e.message,'error')}
}
function gSpecialChange(kind,id,remove){
 if(!gSpecialCurrent())return;
 try{
  if(typeof gRunJob!=='undefined'&&gRunJob)throw Error('Cancel or wait for the active calculation before editing.');
  // Use the model object's deletion/suppression path so instruments detach and
  // undo follows every other object operation.
  const ref=gSpecialRef(kind,id);if(remove){if(!gDeleteObject(ref)||gSpecialRecords(kind).some(c=>c.id===id)){gSpecialStatus('Removal canceled; element unchanged.');return}}else gToggleSuppression(ref);
  gSpecialRender(kind,remove?'':id,remove?'Element removed. Ctrl+Z restores the edit.':'Updated element activation.');
 }catch(e){gSpecialStatus(e.message,'error')}
}
function gSpecialEnsurePanel(){
 if(gPopupRegistered('special-elements'))return true;
 const panel=document.createElement('section');panel.id='mwSpecialPanel';panel.className='mw-special-panel';panel.hidden=true;
 panel.innerHTML='<header class="g-popup-header" id="mwSpecialHeader"><button type="button" class="g-popup-handle" id="mwSpecialHandle" aria-label="Move mechanical element editor" title="Drag to move · arrow keys to nudge"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 6h10M5 10h10M5 14h10"/></svg><span id="mwSpecialTitle">Mechanical elements</span></button><div class="g-popup-actions"><button id="mwSpecialMin" class="g-window-min" type="button" title="Minimize">−</button><button id="mwSpecialClose" class="g-window-close" type="button" title="Close editor" aria-label="Close editor">×</button></div></header><div id="mwSpecialContent" class="g-resultbody"></div><footer class="mw-special-footer"><span id="mwSpecialStatus" role="status" aria-live="polite"></span><div><button type="button" id="mwSpReload">Reload</button><button type="button" class="primary" id="mwSpApply">Apply</button></div></footer><button type="button" class="g-popup-resize" id="mwSpecialResize" aria-label="Resize mechanical element editor"></button>';
 ge('gDrawing').parentElement.appendChild(panel);
 const popup=gPopupRegister({id:'special-elements',element:panel,header:ge('mwSpecialHeader'),handle:ge('mwSpecialHandle'),minimize:ge('mwSpecialMin'),close:ge('mwSpecialClose'),resize:ge('mwSpecialResize'),width:420,height:630,minWidth:330,minHeight:230,placement:'top-right'});
 return !!popup;
}
function gSpecialOpen(kind,target=''){
 if(!gSpecialKinds[kind])return false;
 if(typeof gRunJob!=='undefined'&&gRunJob){gTell('Warning','Wait for the active calculation before editing.');return false}
 if(kind==='contact'){gPopupClose('special-elements');gContactOpen(target||undefined);return true}
 gStop();if(ge('mwEngineering')?.open)ge('mwEngineering').close();
 if(!gSpecialEnsurePanel())return false;
 const selected=gSpecialTargetId(target||((kind==='cable'&&gSelected.startsWith('connector:')||kind!=='cable'&&gSelected.startsWith('gear:'))?gSelected:''));
 const list=gSpecialRecords(kind),id=list.some(c=>c.id===selected)?selected:list[0]?.id||'';
 gSpecialRender(kind,id);gPopupOpen('special-elements');ge('mwSpecialHandle')?.focus?.({preventScroll:true});return true;
}
function gBindSpecializedTools(){
 for(const [id,kind] of [['gGearSetup','gear'],['gGearTool','gear'],['gBeltTool','belt'],['gCamTool','cam'],['gCableTool','cable']]){
  const b=ge(id);if(b)b.onclick=()=>gSpecialOpen(kind);
 }
}
