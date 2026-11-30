"use strict";
/* Selection is inspection only. Explicit contextual actions route to scoped editors.
   Neither the candidate chooser nor the action bar creates model/history changes. */
function gPickFilterMatches(ref,filter='all'){
 return filter==='all'||(filter==='motion'?gIsMotionRef(ref):filter==='load'?gIsLoadRef(ref)&&!ref.startsWith('gear:'):filter==='transmission'?ref.startsWith('gear:'):ref.startsWith(filter+':'));
}
// An armed target picker temporarily narrows inspection to eligible targets.
 // Explicit construction and snapping never call this override.
function gSmartTargetCandidates(keys){
 if(typeof gLoadPickAction!=='undefined'&&gLoadPickAction==='target'&&gLoadDraft){
  const prefix=gLoadIsBodyKind(gLoadDraft.kind)?'body:':'joint:';
  const valid=new Set(gLoadTargets(gm,gLoadDraft.kind,gLoadDraft.ref).filter(o=>!o.disabled).map(o=>prefix+o.id));
  return keys.filter(k=>valid.has(k));
 }
 if(typeof gMotionPicking!=='undefined'&&gMotionPicking){
  const direct=keys.filter(k=>/^(joint|drive):/.test(k)&&gMotionTargetFromRef(k));
  return direct.length?direct:keys.filter(k=>k.startsWith('body:')&&gMotionTargetFromRef(k));
 }
 return null;
}
function gSmartKind(ref){
 const [kind,id]=ref.split(':');
 if(kind==='joint'){const j=gm.joints.find(j=>j.id===id);return j?.type==='R'?'Revolute':j?.type==='P'?'Prismatic':'Fixed joint'}
 if(kind==='body')return id==='G'?'Ground':'Body';
 if(kind==='drive')return 'Motion';
 if(kind==='gear'){const v=gSuppressionObject(ref);return v?.kind==='cam'?'Cam':v?.kind==='belt'?'Belt':'Gear'}
 if(kind==='load'){const l=gSuppressionObject(ref);return l&&gLoadType(l)==='torque'?'Torque':'Force'}
 if(kind==='effort')return gSuppressionObject(ref)?.controller?'Servo':'Joint effort';
 return ({resistance:'Resistance',stop:'Travel limit',spring:'Spring',connector:'Connector',contact:'Contact',trace:'Trace',measure:'Measurement',physics:'Analysis'})[kind]||'Object';
}
function gSmartConfigure(ref=gSelected){
 if(ref==='model'){gSetSidebar('properties');return}
 if(ref==='physics'&&typeof gOpenForceWorkspace==='function'){gOpenForceWorkspace(ref,'setup');return}
 if(gIsMotionRef(ref)||gIsLoadRef(ref)){gOpenSettings(ref);return}
 gSelect(ref);gSetSidebar('properties');
}
function gSmartActions(ref){
 const off=gIsSuppressed(gm,ref),[kind,id]=ref.split(':'),o=gObjectRecord(ref),actions=[{label:'Configure',action:()=>gSmartConfigure(ref),primary:true}];
 if(!o&&ref!=='physics'&&ref!=='drive')return [];
 if(off)return actions.concat({label:'Restore',action:()=>gToggleSuppression(ref)});
 const measure={label:'Measure…',action:()=>gOpenDirectMeasure(ref,ge('gContextBar'))};
 const forces={label:'Force results',action:()=>gOpenForceWorkspace(ref,'results')};
 if(kind==='body'&&id!=='G'){
  actions.push({label:'+ Force',action:()=>gTargetBodyTool('force',ref)},{label:'+ Torque',action:()=>typeof gBeginBodyLoad==='function'?gBeginBodyLoad(id,[0,0],'torque'):gCreateBodyLoad(id,[0,0],'torque')},measure);
 }else if(kind==='joint'){
  if(o.type!=='F')actions.push({label:gAllDrives(gm).some(d=>d.joint===id)?'Motion…':'+ Motion',action:()=>gOpenJointMotion(id)},{label:'+ Effort',action:()=>typeof gBeginJointLoad==='function'?gBeginJointLoad(id,'effort'):gCreateJointLoad(id)});
  actions.push(forces,measure);
 }else if(gIsLoadRef(ref))actions.push(measure,forces);
 else if(kind==='drive'&&id)actions.push(measure);
 else if(kind==='trace')actions.push({label:'Plot X/Y…',action:()=>gPlotOpenObject(ref)});
 else if(kind==='measure')actions.push({label:'Plot X/Y…',action:()=>gPlotOpenObject(ref)});
 return actions;
}
function gSmartNearby(){
 const p=gLastPickClick;
 if(!p||!p.keys.includes(gSelected)||!gViewTransform||gTool!=='select')return [];
 // Last clicked screen point may have moved since a seek, pan, edit or resize.
 const nearby=gFilteredPickCandidates(gScreenWorld(...p.screen));
 return nearby.includes(gSelected)?nearby:[];
}
let gSmartSignature='',gSmartButtons=[];
function gSmartRefresh(){
 const el=ge('gContextBar');if(!el)return;
 if(!gm||!['select','pose','move'].includes(gTool)||gSelected==='model'){
  el.hidden=true;gSmartSignature='';return;
 }
 const multi=gSelectionRefs().length>1,ref=gSelected,near=multi?[]:gSmartNearby();
 const actions=multi?[{label:'Actions…',action:()=>gShowPopup('Selected objects',gGroupMenuItems(),gSmartBarAnchor())},{label:'Clear',action:()=>gSelect('model')}]:gSmartActions(ref);
 const label=multi?gSelectionRefs().length+' objects selected':gTreeName(ref),type=multi?'Selection':gSmartKind(ref);
 const signature=JSON.stringify([ref,multi,label,type,near,actions.map(a=>a.label)]);
 if(signature===gSmartSignature&&!el.hidden)return;
 gSmartSignature=signature;gSmartButtons=actions;
 el.hidden=false;el.innerHTML='<span class="mw-context-type">'+gEsc(type)+'</span><strong class="mw-context-name" title="'+gEsc(label)+'">'+gEsc(label)+'</strong><span class="mw-context-sep"></span>'+actions.map((a,i)=>'<button type="button" data-smart-action="'+i+'" '+(a.primary?'class="mw-context-primary"':'')+'>'+gEsc(a.label)+'</button>').join('')+
 (near.length>1?'<button type="button" data-smart-action="nearby" class="mw-context-near" title="Choose an overlapping object" aria-haspopup="menu">Nearby ('+near.length+') ▾</button>':'')+
 '<button type="button" class="mw-context-clear" data-smart-action="clear" title="Clear selection" aria-label="Clear selection">×</button>';
}
function gSmartBarAnchor(){const r=ge('gContextBar')?.getBoundingClientRect?.();return r?{clientX:r.left+8,clientY:r.top}:gContextPoint}
function gSmartChooseNearby(){
 const near=gSmartNearby();if(near.length<2){gSmartRefresh();return}
 gShowPopup('Choose overlapping object',near.map(k=>({label:gTreeName(k),key:(k===gSelected?'✓ ':'')+gSmartKind(k),action:()=>{
  if(!gSmartNearby().includes(k))return;
  const p=gLastPickClick;if(p){p.i=p.keys.indexOf(k);p.time=Date.now()}
  gSelect(k);gSmartRefresh();
 }})),gSmartBarAnchor());
}
function gSmartClickPick(keys,screen,detail=1,now=Date.now()){
 // A real double click must configure the first chosen target, not a
 // neighbouring object. Deliberate later repeat clicks still cycle.
 const p=gLastPickClick;
 if(detail>=2&&p&&keys.includes(gSelected)&&p.signature===keys.join('|')&&gDistance(screen,p.screen)<gHitRadius()*1.3)return gSelected;
 return gCycleClick(keys,screen,now);
}
function gBindSmartSelection(){
 const el=ge('gContextBar');if(!el)return;
 el.onclick=e=>{const b=e.target.closest('[data-smart-action]');if(!b)return;const id=b.dataset.smartAction;if(id==='nearby')gSmartChooseNearby();else if(id==='clear'){gLastPickClick=null;gSelect('model')}else gSmartButtons[Number(id)]?.action()};
 gSmartRefresh();
}
