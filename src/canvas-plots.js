"use strict";
/* Independent live canvas plots. A pin freezes its channel definitions,
 * point-local coordinates, axis, title and style; not its simulation samples.
 * Each window owns only a plot cache and cursor. All data/CSV/SVG still use
 * the dimensionally consistent scientific renderer from plots.js. */
const gCanvasPlotPins=new Map();
let gCanvasPlotSerial=0;
const gCanvasPlotLimit=8;
let gCanvasPlotModel=null;
// Plot layout is view state, never part of the saved mechanism definition.
// A single bounded overlay owns all docked instruments. Floating is opt-in.
const gCanvasPlotBoardId='canvas-plot-board';
let gCanvasPlotBoard=null,gCanvasPlotLayout='grid',gCanvasPlotActive='';
function gCanvasPlotDefinition(pin){
 const clone=s=>s?JSON.parse(JSON.stringify(s)):null;
 return {id:pin.id,title:pin.title,style:pin.style,display:pin.display||'graph',xmode:pin.xmode,xspec:clone(pin.xspec),specs:pin.specs.map(clone)};
}
// Identity comes from bound targets, not user-editable labels or imported keys.
// Body-wide channels do not depend on a point on the link. A derived channel
// is identified by its operation AND operands; different expressions can have
// the same quantity/id/local fields.
function gCanvasPlotChannelIdentity(s){
 if(!s)return '';
 if(s.kind==='derived')return JSON.stringify(['derived',!!s.detached,s.op,gCanvasPlotChannelIdentity(s.lhs),gCanvasPlotChannelIdentity(s.rhs)]);
 const local=s.kind==='body'&&(typeof gAdvBodyWideChannels==='undefined'||!gAdvBodyWideChannels.includes(s.quantity))?(s.local||[0,0]):null;
 return JSON.stringify([s.kind,s.quantity,s.id||'',local,!!s.detached]);
}
function gCanvasPlotAxisIdentity(mode,spec){return mode==='channel'?'channel:'+gCanvasPlotChannelIdentity(spec):mode}
function gCanvasPlotAxisLabel(mode,spec){return mode==='time'?'Time (s)':mode==='frame'?'Frame':mode==='channel'?(spec?.label||'Unavailable channel')+' ['+(spec?.unit||'1')+']':'Input coordinate'}
function gCanvasPlotAxes(pins){
 const choices=['input','time','frame'].map(mode=>({key:mode,mode,spec:null,label:gCanvasPlotAxisLabel(mode,null)}));
 for(const pin of pins){
  for(const spec of [pin.xmode==='channel'?pin.xspec:null,...pin.specs]){
   if(!spec||spec.quantity==='xy')continue;
   const key=gCanvasPlotAxisIdentity('channel',spec);
   if(!choices.some(a=>a.key===key))choices.push({key,mode:'channel',spec,label:gCanvasPlotAxisLabel('channel',spec)});
  }
 }
 return choices;
}
function gCanvasPlotSharedAxis(pins){
 // Spatial trajectories have their own XY axes and don't impose a common
 // scalar X coordinate on the other curves in a merged plot.
 const scalar=pins.filter(pin=>pin.specs.some(s=>s.quantity!=='xy'));
 const keys=new Set(scalar.map(pin=>gCanvasPlotAxisIdentity(pin.xmode,pin.xspec)));
 return keys.size>1?'':keys.size===1?[...keys][0]:'input';
}
function gCanvasPlotMergeDefinition(pins,axis){
 if(pins.length<2||new Set(pins.map(p=>p.id)).size!==pins.length)return {error:'Select at least two distinct instruments.'};
 if(!axis||!gCanvasPlotAxes(pins).some(a=>a.key===axis.key))return {error:'Choose one common scalar X axis for the merged plot.'};
 axis=gCanvasPlotAxes(pins).find(a=>a.key===axis.key);
 const unique=new Map();
 for(const pin of pins)for(const spec of pin.specs){
  const key=gCanvasPlotChannelIdentity(spec);
  if(!unique.has(key))unique.set(key,JSON.parse(JSON.stringify(spec)));
 }
 const specs=[...unique.values()];
 if(!specs.length||specs.length>12)return {error:'A merged graph must contain 1–12 distinct channels. Selected: '+specs.length+'.'};
 const xmode=specs.every(s=>s.quantity==='xy')?'input':axis.mode,xspec=xmode==='channel'?JSON.parse(JSON.stringify(axis.spec)):null;
 return {config:{title:('Merged · '+pins.map(p=>p.title).join(' / ')).slice(0,120),display:'graph',style:'line',xmode,xspec,specs}};
}
function gCanvasPlotRemember(pin){
 const def=gCanvasPlotDefinition(pin),list=gm.instruments??=[],i=list.findIndex(v=>v.id===pin.id);
 if(i<0)list.push(def);else list[i]=def;
 if(typeof gDirty!=='undefined')gDirty=true;
 if(typeof gRecord==='function')gRecord();
}
function gCanvasPlotDefinitions(){return gm.instruments||[]}
function gCanvasPlotRestore(){
 if(gCanvasPlotModel===gm)return;
 const list=gm.instruments||[];
 // A new model object may be loaded or restored from undo. Preserve identical
 // windows and their screen positions; reconstruct changed definitions only.
 for(const pin of [...gCanvasPlotPins.values()]){
  const d=list.find(x=>x.id===pin.id);
  if(!d||JSON.stringify(d)!==JSON.stringify(gCanvasPlotDefinition(pin)))gRemoveCanvasPlot(pin.id,false);
  else{pin.model=gm;pin.cache=null}
 }
 gCanvasPlotModel=gm;
 for(const d of list)if(!gCanvasPlotPins.has(d.id))gPinCanvasPlot(d,true);
}
const gCanvasDiagnosticChannels=new Set(['physicalSigma','drivenSigma','physicalCondition','drivenCondition']);
function gCanvasPlotElement(tag,classes='',label=''){
 const el=document.createElement(tag);
 if(classes)el.className=classes;
 if(label)el.textContent=label;
 return el;
}
function gCanvasPlotButton(label,title,classes=''){
 const el=gCanvasPlotElement('button',classes,label);
 el.type='button';el.title=title;el.setAttribute('aria-label',title);
 return el;
}
function gCanvasPlotSpecValid(m,s){
 if(!s||s.detached)return false;
 if(s.kind==='derived')return !!gAdvResolvedSpec(m,s);
 if(s.kind==='model')return true;
 if(s.kind==='contact')return (m.physics?.contacts||[]).some(c=>c.id===s.id&&!gIsSuppressed(m,'contact:'+c.id));
 if(s.kind==='load')return (m.physics?.loads||[]).some(c=>c.id===s.id&&!gIsSuppressed(m,'load:'+c.id));
 if(s.kind==='gear')return (m.physics?.gears||[]).some(c=>c.id===s.id&&!gIsSuppressed(m,'gear:'+c.id));
 if(s.kind==='connector')return (m.physics?.connectors||[]).some(c=>c.id===s.id&&!gIsSuppressed(m,'connector:'+c.id));
 if(s.kind==='measurement')return gMeasureActive(m,gMeasureDefs(m).find(t=>t.id===s.id&&t.type===s.quantity));
 if(s.kind==='body')return gActiveBodies(m).some(b=>b.id===s.id);
 const j=gActiveJoints(m).find(j=>j.id===s.id);
 return !!j&&gAdvJointChannelAllowed(j,s.quantity)&&(s.kind!=='driver'||gDriveList(m).some(d=>d.joint===s.id));
}
function gCanvasPlotWidth(pin){
 const measured=pin.scroll?.clientWidth;
 // Container windows can be registered while hidden or minimized. Keep a
 // stable logical width until the live content has a measurable width.
 return measured>10?Math.max(420,Math.min(1400,Math.round((measured-10)/8)*8)):(pin.cache?.width||560);
}
function gCanvasPlotHeight(pin){
 const h=pin.scroll?.clientHeight;return h>20?Math.max(155,Math.floor((h-5)/4)*4):0;
}
function gCanvasPlotBuild(pin,width,availableHeight){
 const m=gm,p=gAdvPhysics(),invalid=[];
 const data=gAdvData(m,gr,p,pin.specs,pin.xmode,pin.xspec);
 // Never redirect a pin to another body/joint if its original target is
 // unavailable. Missing/suppressed channels export blanks, not invented zeros.
 pin.specs.forEach((s,i)=>{
  if(gCanvasPlotSpecValid(m,s))return;
  invalid.push(s);
  const r=data.records[i];if(!r)return;
  r.values=r.values.map(()=>NaN);
  if(r.trajectory)r.trajectory=r.trajectory.map(()=>[NaN,NaN]);
  r.note='Original target missing or suppressed.';
 });
 if(pin.xmode==='channel'&&!gCanvasPlotSpecValid(m,pin.xspec))invalid.push(pin.xspec);
 return {gr,gp:p,data,render:gAdvPlotRender(data,pin.title,pin.style,{width,availableHeight}),title:pin.title,invalid,width,availableHeight};
}
function gCanvasPlotMessage(pin,message){
 if(pin.message===message&&!pin.cursor)return;
 // Use textContent, not a string assembled from model names/errors.
 pin.message=message;pin.cursor=null;
 pin.chart.replaceChildren();
 pin.chart.setAttribute('viewBox','0 0 560 165');
 pin.chart.setAttribute('width','560');pin.chart.setAttribute('height','165');
 pin.chart.classList.remove('g-canvas-plot-stacked');
 pin.chart.style.aspectRatio='560 / 165';
 const t=document.createElementNS('http://www.w3.org/2000/svg','text');
 t.setAttribute('x','280');t.setAttribute('y','82');t.setAttribute('text-anchor','middle');
 t.setAttribute('fill','#596873');t.setAttribute('font-size','13');t.setAttribute('font-family','Segoe UI, Arial, sans-serif');
 t.textContent=message;pin.chart.appendChild(t);
 pin.csv.disabled=pin.svg.disabled=true;pin.status.textContent=message;if(pin.readout){pin.readout.replaceChildren();pin.readout.appendChild(gCanvasPlotElement('p','g-meter-empty',message))}
}
function gRefreshCanvasPlot(pin){
 if(pin.model!==gm){pin.model=gm;pin.cache=null}
 if(!gCanvasPlotVisible(pin.id))return;
 try{
  const p=gAdvPhysics();
  if(gr?.frames?.length&&gAdvDiagnosticTargets([...pin.specs,pin.xspec])&&typeof gRequestDiagnostics==='function'&&!gRequestDiagnostics()){
   pin.cache=null;gCanvasPlotMessage(pin,'Assessing constraint Jacobians…');return;
  }
  const width=gCanvasPlotWidth(pin),availableHeight=gCanvasPlotHeight(pin),newData=!pin.cache||pin.cache.gr!==gr||pin.cache.gp!==p;
  if(newData||pin.cache.width!==width||pin.cache.availableHeight!==availableHeight||!pin.cursor){
   const cache=newData?gCanvasPlotBuild(pin,width,availableHeight):{...pin.cache,width,availableHeight,render:gAdvPlotRender(pin.cache.data,pin.title,pin.style,{width,availableHeight})},r=cache.render;
   pin.cache=cache;pin.message='';pin.cursorIndex=-1;
   pin.chart.setAttribute('viewBox','0 0 '+r.W+' '+r.H);
   pin.chart.setAttribute('width',String(r.W));pin.chart.setAttribute('height',String(r.H));
   pin.chart.style.aspectRatio=r.W+' / '+r.H;
   pin.chart.classList.toggle('g-canvas-plot-stacked',r.panels.length>1);
   pin.chart.innerHTML=r.body;
   const cursor=document.createElementNS('http://www.w3.org/2000/svg','g');
   cursor.setAttribute('data-plot-cursor','');cursor.setAttribute('pointer-events','none');
   pin.chart.appendChild(cursor);pin.cursor=cursor;
   pin.csv.disabled=pin.svg.disabled=!cache.data.n;
  }
  if(pin.cursorIndex!==gi){
   pin.cursor.innerHTML=gAdvCursor(pin.cache.render,gi);pin.cursorIndex=gi;
   if(pin.display==='digital')gCanvasPlotReadout(pin);
  }
  const n=pin.cache.data.n,invalid=pin.cache.invalid.length;
  pin.status.title='';
  pin.status.textContent=(n?'Frame '+Math.min(n,gi+1)+' / '+n+' · '+pin.cache.data.records.length+' channel'+(pin.cache.data.records.length===1?'':'s'):'No run data · Run the analysis to populate')+(invalid?' · '+invalid+' target'+(invalid===1?'':'s')+' unavailable':'');
 }catch(e){
  pin.cache=null;gCanvasPlotMessage(pin,'Plot unavailable for this analysis.');pin.status.title=String(e?.message||e);
 }
}
function gCanvasPlotSeek(pin,e){
 const r=pin.cache?.render;
 if(!r||!pin.cache.data.n||pin.cache.gr!==gr)return;
 let x,y;
 try{
  let pt=pin.chart.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;
  pt=pt.matrixTransform(pin.chart.getScreenCTM().inverse());x=pt.x;y=pt.y;
 }catch(_){
  const rect=pin.chart.getBoundingClientRect(),s=Math.min(rect.width/r.W,rect.height/r.H);
  if(!(s>0))return;
  x=(e.clientX-rect.left-(rect.width-r.W*s)/2)/s;y=(e.clientY-rect.top-(rect.height-r.H*s)/2)/s;
 }
 const panel=r.panels.find(p=>x>=p.L&&x<=p.R&&y>=p.T&&y<=p.B);if(!panel)return;
 let k=-1,best=Infinity;
 if(panel.xy||panel.crossPlot){for(const rec of panel.records)rec.pts.forEach((v,i)=>{const d=Math.hypot(v[0]-x,v[1]-y);if(Number.isFinite(d)&&d<best){best=d;k=i}})}
 else panel.axis.forEach((v,i)=>{const d=Math.abs(panel.X(v)-x);if(Number.isFinite(d)&&d<best){best=d;k=i}});
 if(k>=0){gStop();gSeek(k)}
}
function gCanvasPlotExport(pin,format){
 if(!pin.cache?.data.n||pin.cache.gr!==gr||pin.cache.gp!==gAdvPhysics())gRefreshCanvasPlot(pin);
 if(!pin.cache?.data.n||pin.cache.gr!==gr||pin.cache.gp!==gAdvPhysics())return;
 const file='motion-'+pin.id;
 if(format==='csv')gDownload(file+'.csv',gAdvCsv(pin.cache.data),'text/csv;charset=utf-8');
 else gDownload(file+'.svg',gAdvSvg(pin.cache,gi),'image/svg+xml;charset=utf-8');
}
function gCanvasPlotReadout(pin){
 if(!pin.readout)return;
 pin.readout.replaceChildren();
 const data=pin.cache?.data;if(!data?.n){pin.readout.appendChild(gCanvasPlotElement('p','g-meter-empty','Run analysis to calculate values.'));return}
 for(const s of data.records){
  const row=gCanvasPlotElement('div','g-meter-row'),name=gCanvasPlotElement('div','g-meter-channel',s.label),value=gCanvasPlotElement('strong','g-meter-value'),unit=gCanvasPlotElement('span','g-meter-unit',s.unit==='1'?'':s.unit);
  value.textContent=s.trajectory?s.trajectory[gi]?.every(Number.isFinite)?s.trajectory[gi].map(gAdvFormat).join(' / '):'—':gAdvFormat(s.values[gi]);
  if(s.note)name.title=s.note;
  value.title=(value.textContent==='—'?'Unavailable, undefined or invalid at this sample. ':'')+(s.note||'');
  row.append(name,value,unit);pin.readout.appendChild(row);
 }
}
function gCanvasPlotMode(pin,mode){
 pin.display=mode==='digital'?'digital':'graph';pin.chart.hidden=pin.display==='digital';pin.readout.hidden=pin.display!=='digital';pin.svg.hidden=pin.display==='digital';
 pin.element.classList.toggle('g-digital-meter',pin.display==='digital');
 if(typeof gPopupWindows!=='undefined'){const w=gPopupWindows.get(pin.id);if(w){w.minWidth=pin.display==='digital'?260:420;w.minHeight=pin.display==='digital'?140:230;gPopupApply(w)}}
 gCanvasPlotReadout(pin);
}
function gRemoveCanvasPlot(id,removeDefinition=true){
 const pin=gCanvasPlotPins.get(id);if(!pin)return;
 gCanvasPlotPins.delete(id);
 pin.observer?.disconnect();
 if(typeof gPopupUnregister==='function')gPopupUnregister(id);
 // Manager versions may detach on unregister or only remove registration.
 if(pin.element.parentNode)pin.element.remove();
 gCanvasPlotSyncBoard();
 const active=gCanvasPlotPins.get(gCanvasPlotActive);if(active&&gCanvasPlotVisible(active.id))gRefreshCanvasPlot(active);
 if(removeDefinition&&gm.instruments?.some(v=>v.id===id)){
  gm.instruments=gm.instruments.filter(v=>v.id!==id);if(typeof gDirty!=='undefined')gDirty=true;if(typeof gRecord==='function')gRecord();
 }
}
function gClearCanvasPlots(){for(const id of [...gCanvasPlotPins.keys()])gRemoveCanvasPlot(id,false);gCanvasPlotModel=null;gCanvasPlotActive='';gCanvasPlotHideWorkspace()}
function gRefreshCanvasPlots(){gCanvasPlotRestore();for(const pin of [...gCanvasPlotPins.values()])gRefreshCanvasPlot(pin)}
function gPinCanvasPlot(config=null,restoring=false,replaceIds=[]){
 if(typeof gPopupRegister!=='function'||typeof gPopupOpen!=='function'||typeof document.createElementNS!=='function')return null;
 if(!restoring&&gCanvasPlotModel!==gm)gCanvasPlotRestore();
 const replace=!restoring&&Array.isArray(replaceIds)?[...new Set(replaceIds)]:[];
 if(replace.some(id=>!gCanvasPlotPins.has(id))){gTell('Failed','One of the selected instruments no longer exists.');return null}
 if(gCanvasPlotPins.size-replace.length>=gCanvasPlotLimit){
  if(typeof gTell==='function')gTell('Ready','Up to '+gCanvasPlotLimit+' instruments can be saved in a model. Delete an instrument to add another.');
  return null;
 }
 gAdvSyncModel();gAdvSyncControls();
 // Local coordinates come from the selected probe; clone by value so later
 // measurement selection and trace configuration cannot alter this pin.
 const specs=(config?.specs||gAdvSpecList()).map(s=>JSON.parse(JSON.stringify(s)));
 if(!specs.length||specs.length>12){gTell('Ready','Select 1–12 Y channels before creating a plot.');return null}
 const validStyles=['line','markers','both'],rawStyle=config?.style||gAdvControl('gPlotStyle','line'),style=validStyles.includes(rawStyle)?rawStyle:'line';
 const number=restoring?Number(config.id.slice(12)):++gCanvasPlotSerial,id=restoring?config.id:'canvas-plot-'+number,custom=(config?config.title||'':gAdvControl('gPlotTitle','')).trim().slice(0,120),
  defaultTitle=(gm.name+' · Motion results').slice(0,120),
  channelSummary=(specs.length===1?(specs[0]?.label||'Channel'):specs.length+' channels · '+specs.map(s=>s.label).join(' / ')).slice(0,400),
  title=(custom||channelSummary||defaultTitle).slice(0,120),
  // Legacy unnamed instruments persisted the generic model result title.
  // Keep even an explicit identical title literally, but prefix its channel
  // identity in selectors/cards so old files still distinguish instruments.
  summary=custom===defaultTitle?channelSummary+' · '+custom:custom||channelSummary;
 gCanvasPlotSerial=Math.max(gCanvasPlotSerial,number);
 const element=gCanvasPlotElement('section','g-canvas-plot');element.setAttribute('role','region');element.setAttribute('aria-label','Canvas plot '+number);
 const header=gCanvasPlotElement('header','g-popup-header'),handle=gCanvasPlotButton('','Move canvas plot '+number+' · '+summary,'g-popup-handle');
 handle.setAttribute('title','Drag to move; arrow keys reposition the window');
 const grip=document.createElementNS('http://www.w3.org/2000/svg','svg');
 grip.setAttribute('viewBox','0 0 20 20');grip.setAttribute('aria-hidden','true');
 const gripPath=document.createElementNS('http://www.w3.org/2000/svg','path');gripPath.setAttribute('d','M5 6h10M5 10h10M5 14h10');grip.appendChild(gripPath);
 const heading=gCanvasPlotElement('span','','Instrument '+number+' · '+summary);handle.append(grip,heading);
 const commands=gCanvasPlotElement('div','g-popup-commands'),actions=gCanvasPlotElement('div','g-popup-actions'),
  csv=gCanvasPlotButton('CSV','Export this plot data as CSV'),svg=gCanvasPlotButton('SVG','Export this plot as SVG'),
  minimize=gCanvasPlotButton('−','Minimize canvas plot','g-window-min'),expand=gCanvasPlotButton('□','Fill drawing area'),close=gCanvasPlotButton('×','Delete instrument','g-window-close'),resize=gCanvasPlotButton('','Resize canvas plot','g-popup-resize');
 const axis=gCanvasPlotElement('select','g-pin-axis');axis.title='Horizontal axis';axis.setAttribute('aria-label','Horizontal axis for plot '+number);
 const xspec=(config?.xspec||(config===null&&typeof gAdvXAxisSpec!=='undefined'?gAdvXAxisSpec:null)),requestedAxis=config?.xmode||gAdvXMode(),xmode=requestedAxis==='channel'&&!xspec?'input':requestedAxis,display=config?.display==='digital'?'digital':'graph';
 axis.innerHTML='<option value="input">Input</option><option value="time">Time (s)</option><option value="frame">Frame</option>'+(xspec?'<option value="channel">Channel: '+gEsc(xspec.label)+'</option>':'');
 axis.value=xmode;axis.disabled=specs.every(s=>s.quantity==='xy');
 const mode=gCanvasPlotElement('select','g-meter-mode');mode.setAttribute('aria-label','Instrument display');mode.innerHTML='<option value="graph">Graph</option><option value="digital">Digital</option>';mode.value=display;
 const tools=gCanvasPlotElement('div','g-meter-tools');tools.append(mode,axis);
 if(typeof gOpenComparison==='function'){const capture=gCanvasPlotButton('Compare','Capture a frozen curve from this graph');capture.onclick=()=>gOpenComparison(id);tools.append(capture)}
 if(typeof gOpenPlotDefinition==='function'){const edit=gCanvasPlotButton('Edit copy','Open a copy of the instrument in the plot builder');edit.onclick=()=>gOpenPlotDefinition(gCanvasPlotDefinition(pin));tools.append(edit)}
 commands.append(csv,svg);actions.append(minimize,expand,close);header.append(handle,commands,actions);
 const scroll=gCanvasPlotElement('div','g-canvas-plot-scroll'),chart=document.createElementNS('http://www.w3.org/2000/svg','svg');
 chart.setAttribute('class','g-canvas-plot-chart');chart.setAttribute('role','img');chart.setAttribute('aria-label','Motion plot. Click to seek a simulation frame; arrow keys step through frames.');chart.setAttribute('tabindex','0');chart.setAttribute('preserveAspectRatio','xMidYMid meet');
 chart.style.display='block';chart.style.width='100%';chart.style.height='auto';
 const status=gCanvasPlotElement('div','g-canvas-plot-status');
 const readout=gCanvasPlotElement('div','g-meter-readouts');
 scroll.append(chart,readout);element.append(header,tools,scroll,status,resize);
 const pin={id,model:gm,specs,xmode,summary,handle,heading,expand,xspec:xspec?JSON.parse(JSON.stringify(xspec)):null,display,title,style,element,scroll,chart,readout,csv,svg,status,cache:null,cursor:null,cursorIndex:-1,message:''};
 gCanvasPlotPins.set(id,pin);axis.addEventListener('change',()=>{pin.xmode=axis.value;pin.cache=null;gCanvasPlotRemember(pin);gRefreshCanvasPlot(pin);gCanvasPlotSyncMerge()});
 mode.addEventListener('change',()=>{gCanvasPlotMode(pin,mode.value);gCanvasPlotRemember(pin);gRefreshCanvasPlot(pin)});
 if(!gPopupRegister({id,element,header,handle,resize,minimize,expand,close,minWidth:display==='digital'?260:420,minHeight:display==='digital'?140:230,width:display==='digital'?315:600,height:display==='digital'?180:specs.some(s=>s.quantity==='xy')?395:355,placement:'cascade',onClose:()=>gRemoveCanvasPlot(id),onVisibility:gResultWindowVisibility})){gRemoveCanvasPlot(id,false);return null}
 chart.addEventListener('click',e=>gCanvasPlotSeek(pin,e));
 chart.addEventListener('keydown',e=>{
  if(!pin.cache?.data.n||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  const target=e.key==='Home'?0:e.key==='End'?pin.cache.data.n-1:gi+(e.key==='ArrowLeft'?-1:1);
  gStop();gSeek(target);e.preventDefault();e.stopPropagation();
 });
 csv.addEventListener('click',()=>gCanvasPlotExport(pin,'csv'));
 svg.addEventListener('click',()=>gCanvasPlotExport(pin,'svg'));
 handle.onclick=()=>{if(gPopupWindows.get(id)?.boarded)gCanvasPlotFocus(id)};
 if(gCanvasPlotLayout!=='float'&&gCanvasPlotEnsureBoard())gCanvasPlotSyncBoard(id);
 if(gPopupOpen(id)===false){gRemoveCanvasPlot(id,false);return null}
 gCanvasPlotMode(pin,display);gRefreshCanvasPlot(pin);
 // Explicit replacement is undoable and atomic at the model level: source
 // instruments survive any failed registration/open, and a successful merge
 // writes a single history snapshot with the new graph and remaining sources.
 if(!restoring){
  if(replace.length){for(const rid of replace)gRemoveCanvasPlot(rid,false);gm.instruments=(gm.instruments||[]).filter(v=>!replace.includes(v.id))}
  gCanvasPlotRemember(pin);
 }
 if(typeof ResizeObserver==='function'){
  pin.observer=new ResizeObserver(()=>{if(gCanvasPlotPins.has(id)&&pin.scroll.clientWidth>10&&(gCanvasPlotWidth(pin)!==pin.cache?.width||gCanvasPlotHeight(pin)!==pin.cache?.availableHeight||pin.cursorIndex!==gi||pin.cache?.gr!==gr||pin.cache?.gp!==gAdvPhysics()))gRefreshCanvasPlot(pin)});
  pin.observer.observe(scroll);
 }
 if(!restoring&&typeof gTell==='function')gTell('Ready','Created '+(display==='digital'?'digital meter ':'graph ')+number+' · '+gCanvasPlotPins.size+' instruments.');
 return id;
}

function gCanvasPlotVisible(id){
 const s=gPopupWindows.get(id);if(!s||s.element.hidden||s.minimized)return false;
 if(!s.boarded)return true;
 const w=gPopupWindows.get(gCanvasPlotBoardId);
 return !!w&&!w.element.hidden&&!w.minimized&&(gCanvasPlotLayout!=='focus'||id===gCanvasPlotActive);
}
function gCanvasPlotCloseMerge(){
 const b=gCanvasPlotBoard;if(!b)return;
 b.mergeBox.hidden=true;b.merge.setAttribute('aria-pressed','false');b.mergeSourceSignature='';
}
function gCanvasPlotSelectedMerge(){
 const b=gCanvasPlotBoard;
 return b?[...b.mergeSources.querySelectorAll('input:checked')].map(el=>gCanvasPlotPins.get(el.value)).filter(Boolean):[];
}
function gCanvasPlotSyncMerge(resetAxis=false){
 const b=gCanvasPlotBoard;if(!b||b.mergeBox.hidden)return;
 const pins=[...gCanvasPlotPins.values()],old=gCanvasPlotSelectedMerge().map(p=>p.id),
  signature=JSON.stringify(pins.map(p=>[p.id,p.title,p.xmode,p.xspec,p.specs.map(gCanvasPlotChannelIdentity)]));
 if(b.mergeSourceSignature!==signature){
  const first=!b.mergeSourceSignature;
  b.mergeSourceSignature=signature;b.mergeSources.replaceChildren();resetAxis=true;
  for(const p of pins){
   const row=gCanvasPlotElement('label','g-plot-merge-source'),box=gCanvasPlotElement('input'),desc=gCanvasPlotElement('span'),name=gCanvasPlotElement('strong','','Instrument '+p.id.slice(12)+' · '+p.title),
    detail=gCanvasPlotElement('small','',p.specs.length+' channel'+(p.specs.length===1?'':'s')+' · '+(p.specs.every(s=>s.quantity==='xy')?'Spatial XY':gCanvasPlotAxisLabel(p.xmode,p.xspec)));
   box.type='checkbox';box.value=p.id;box.checked=old.includes(p.id)||(first&&p.id===gCanvasPlotActive);
   name.title=name.textContent;detail.title=detail.textContent;desc.append(name,detail);row.append(box,desc);b.mergeSources.append(row);
  }
 }
 const selected=gCanvasPlotSelectedMerge(),choices=gCanvasPlotAxes(selected),
  shared=gCanvasPlotSharedAxis(selected),prev=resetAxis?shared:b.mergeAxis.value;
 const options=gCanvasPlotElement('option','','Choose common X…');options.value='';
 b.mergeAxis.replaceChildren(options);
 for(const a of choices){const o=gCanvasPlotElement('option','',a.label);o.value=a.key;b.mergeAxis.append(o)}
 b.mergeAxis.value=choices.some(a=>a.key===prev)?prev:'';
 const allXY=selected.length>0&&selected.every(p=>p.specs.every(s=>s.quantity==='xy'));
 b.mergeAxis.disabled=allXY;b.mergeAxis.value=allXY?'input':b.mergeAxis.value;
 const plan=gCanvasPlotMergeDefinition(selected,choices.find(a=>a.key===b.mergeAxis.value));
 const full=b.mergeKeep.checked&&pins.length>=gCanvasPlotLimit;
 b.mergeApply.disabled=!!plan.error||full;
 b.mergeApply.textContent=b.mergeKeep.checked?'Create merged plot':'Merge & replace selected';
 const units=plan.config?[...new Set(plan.config.specs.map(s=>s.unit))]:[];
 b.mergeStatus.textContent=plan.error||(full?'Instrument limit reached. Uncheck Keep originals to merge and replace selected plots.':plan.config.specs.length+' distinct channels · '+(units.length>1?'Different units use separate stacked panels.':'Same-unit curves share axes when compatible.')+(plan.config.specs.some(s=>s.quantity==='xy')?' Spatial trajectories stay in an equal-scale XY panel.':'')+(!b.mergeKeep.checked?' Original plots will be replaced (Undo restores them).':''));
}
function gCanvasPlotEnsureBoard(){
 if(gCanvasPlotBoard)return true;
 if(!gPopupView||typeof document.createElement!=='function')return false;
 const element=gCanvasPlotElement('section','g-plot-board');element.setAttribute('role','region');element.setAttribute('aria-label','Plots workspace');
 const header=gCanvasPlotElement('header','g-popup-header'),handle=gCanvasPlotButton('Plots workspace','Drag to move the plots workspace','g-popup-handle'),actions=gCanvasPlotElement('div','g-popup-actions');
 const minimize=gCanvasPlotButton('−','Minimize workspace','g-window-min'),expand=gCanvasPlotButton('□','Fill drawing area'),close=gCanvasPlotButton('Hide','Hide workspace without deleting plots','g-plot-board-hide'),resize=gCanvasPlotButton('','Resize plots workspace','g-popup-resize');
 actions.append(minimize,expand,close);header.append(handle,actions);
 const tools=gCanvasPlotElement('div','g-plot-board-tools'),layoutLabel=gCanvasPlotElement('label','g-plot-board-layout','Layout'),layout=gCanvasPlotElement('select','g-plot-board-layout-select');
 layout.setAttribute('aria-label','Plot layout');
 layout.innerHTML='<option value="grid">Grid · all plots</option><option value="focus">Focus · one plot</option><option value="float">Floating windows</option>';
 layoutLabel.appendChild(layout);
 const jumpLabel=gCanvasPlotElement('label','g-plot-board-jump','Instrument'),jump=gCanvasPlotElement('select');
 jump.setAttribute('aria-label','Select result instrument');jumpLabel.appendChild(jump);
 const add=gCanvasPlotButton('+ Plot','Create another plot'),rename=gCanvasPlotButton('Rename','Rename selected instrument'),merge=gCanvasPlotButton('Merge plots','Merge channels from selected instruments'),count=gCanvasPlotElement('span','g-plot-board-count');
 merge.setAttribute('aria-pressed','false');
 const renameBox=gCanvasPlotElement('div','g-plot-board-rename'),renameInput=gCanvasPlotElement('input');
 renameInput.type='text';renameInput.maxLength=120;renameInput.setAttribute('aria-label','Instrument title');renameInput.placeholder='Instrument title';
 const renameSave=gCanvasPlotButton('Apply','Apply instrument title'),renameCancel=gCanvasPlotButton('Cancel','Cancel renaming');
 renameBox.append(renameInput,renameSave,renameCancel);renameBox.hidden=true;
 const mergeBox=gCanvasPlotElement('div','g-plot-board-merge'),mergeTitle=gCanvasPlotElement('div','g-plot-merge-title','Select plots to merge'),
  mergeSources=gCanvasPlotElement('div','g-plot-merge-sources'),mergeControls=gCanvasPlotElement('div','g-plot-merge-controls'),mergeAxisLabel=gCanvasPlotElement('label','g-plot-merge-axis','Common X axis'),
  mergeAxis=gCanvasPlotElement('select'),keepLabel=gCanvasPlotElement('label','g-plot-merge-keep',''),mergeKeep=gCanvasPlotElement('input'),mergeApply=gCanvasPlotButton('Create merged plot','Create merged plot from selected channels'),mergeCancel=gCanvasPlotButton('Cancel','Cancel merging'),mergeStatus=gCanvasPlotElement('p','g-plot-merge-status');
 mergeSources.setAttribute('aria-label','Plots to merge');mergeSources.setAttribute('role','group');mergeAxis.setAttribute('aria-label','Common X axis for merged plot');
 mergeAxisLabel.append(mergeAxis);mergeKeep.type='checkbox';mergeKeep.checked=true;keepLabel.append(mergeKeep,gCanvasPlotElement('span','','Keep originals'));
 mergeControls.append(mergeAxisLabel,keepLabel,mergeApply,mergeCancel);mergeStatus.setAttribute('aria-live','polite');mergeBox.hidden=true;
 mergeBox.append(mergeTitle,mergeSources,mergeControls,mergeStatus);
 count.setAttribute('aria-live','polite');count.setAttribute('role','status');
 const grid=gCanvasPlotElement('div','g-plot-board-grid');grid.setAttribute('aria-label','Instrument panels');grid.setAttribute('tabindex','0');
 const empty=gCanvasPlotElement('p','g-plot-board-empty','No instruments yet. Create a plot, configure its channels, then pin it to this workspace.');
 tools.append(layoutLabel,jumpLabel,add,rename,merge,count);element.append(header,tools,renameBox,mergeBox,grid,empty,resize);
 const state=gPopupRegister({id:gCanvasPlotBoardId,element,header,handle,resize,minimize,expand,close,width:610,height:375,minWidth:330,minHeight:250,placement:'bottom-right',onVisibility:visible=>{if(!visible&&gCanvasPlotBoard){gCanvasPlotBoard.renameBox.hidden=true;gCanvasPlotBoard.renameTarget='';gCanvasPlotCloseMerge()}gResultWindowVisibility()}});
 if(!state)return false;
 // The prefix deliberately bypasses the left task manager: plots are an
 // independent analysis surface, and hiding the overlay restores the canvas.
 gCanvasPlotBoard={element,layout,jump,add,rename,renameBox,renameInput,renameTarget:'',merge,mergeBox,mergeSources,mergeAxis,mergeKeep,mergeApply,mergeStatus,mergeSourceSignature:'',count,grid,empty,sizedForMultiple:false};
 layout.addEventListener('change',()=>gCanvasPlotSetLayout(layout.value));
 jump.addEventListener('change',()=>gCanvasPlotShowPin(jump.value));
 add.onclick=()=>gOpenPlotSetup();
 const finishRename=apply=>{
  if(apply&&!gCanvasPlotRename(gCanvasPlotBoard.renameTarget,renameInput.value))return;
  renameBox.hidden=true;gCanvasPlotBoard.renameTarget='';rename.focus();
 };
 rename.onclick=()=>{const pin=gCanvasPlotPins.get(gCanvasPlotActive);if(!pin)return;gCanvasPlotCloseMerge();gCanvasPlotBoard.renameTarget=pin.id;renameInput.value=pin.title;renameBox.hidden=false;renameInput.focus();renameInput.select()};
 renameSave.onclick=()=>finishRename(true);renameCancel.onclick=()=>finishRename(false);
 renameInput.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();e.stopPropagation();finishRename(e.key==='Enter')}});
 merge.onclick=()=>{
  if(!mergeBox.hidden){gCanvasPlotCloseMerge();return}
  renameBox.hidden=true;gCanvasPlotBoard.renameTarget='';
  mergeKeep.checked=true;mergeSources.replaceChildren();mergeBox.hidden=false;merge.setAttribute('aria-pressed','true');
  gCanvasPlotSyncMerge(true);mergeSources.querySelector('input')?.focus();
 };
 mergeSources.addEventListener('change',()=>gCanvasPlotSyncMerge(true));
 mergeAxis.addEventListener('change',()=>gCanvasPlotSyncMerge());
 mergeKeep.addEventListener('change',()=>gCanvasPlotSyncMerge());
 mergeCancel.onclick=()=>{gCanvasPlotCloseMerge();merge.focus()};
 mergeApply.onclick=()=>{
  const selected=gCanvasPlotSelectedMerge(),axis=gCanvasPlotAxes(selected).find(a=>a.key===mergeAxis.value),plan=gCanvasPlotMergeDefinition(selected,axis);
  if(plan.error){gCanvasPlotSyncMerge();return}
  const id=gPinCanvasPlot(plan.config,false,mergeKeep.checked?[]:selected.map(p=>p.id));
  if(!id)return;
  gCanvasPlotCloseMerge();gCanvasPlotShowPin(id);gTell('Ready','Merged '+selected.length+' plots · '+plan.config.specs.length+' distinct channels.');
 };
 return true;
}
function gCanvasPlotSyncBoard(id=''){
 const b=gCanvasPlotBoard;if(!b)return;
 const pins=[...gCanvasPlotPins.values()];
 if(pins.length>1&&!b.sizedForMultiple){
  b.sizedForMultiple=true;const state=gPopupWindows.get(gCanvasPlotBoardId);
  if(state){state.width=940;state.height=470;if(!state.userRect){state.preferred=null;gPopupApply(state)}}
 }
 if(gCanvasPlotPins.has(id))gCanvasPlotActive=id;
 else if(!gCanvasPlotPins.has(gCanvasPlotActive))gCanvasPlotActive=pins[0]?.id||'';
 if(gCanvasPlotLayout!=='float')for(const pin of pins){
  const s=gPopupWindows.get(pin.id);if(!s)continue;
  if(!s.boarded){
   if(gPopupGesture?.s===s)gPopupEndGesture(null,true);
   s.boarded=true;s.minimized=false;s.expanded=false;s.actual=null;
   gPopupChrome(s);
   pin.element.classList.add('g-plot-card');
   b.grid.appendChild(pin.element);
  }
  pin.element.hidden=false;
  const active=pin.id===gCanvasPlotActive,focused=gCanvasPlotLayout==='focus';
  pin.element.classList.toggle('g-plot-card-inactive',focused&&!active);
  pin.element.classList.toggle('g-plot-card-active',active);
  pin.handle.title='Focus this instrument (select again for grid)';pin.handle.setAttribute('aria-label',(active&&focused?'Return to grid: ':'Focus instrument: ')+(pin.summary||pin.title));
  const action=active&&focused?'Return to grid':'Focus this instrument';
  pin.expand.title=action;pin.expand.setAttribute('aria-label',action);pin.expand.setAttribute('aria-pressed',String(active&&focused));
 }
 b.element.dataset.layout=gCanvasPlotLayout;b.layout.value=gCanvasPlotLayout;
 const signature=pins.map(p=>p.id+'\x1f'+p.summary).join('\x1e');
 if(b.jump.dataset.signature!==signature){
  b.jump.replaceChildren();
  for(const pin of pins){const opt=gCanvasPlotElement('option','','Instrument '+pin.id.slice(12)+' · '+(pin.summary||pin.title));opt.value=pin.id;b.jump.appendChild(opt)}
  b.jump.dataset.signature=signature;
 }
 b.jump.value=gCanvasPlotActive;b.jump.disabled=!pins.length;
 b.count.textContent=pins.length+' / '+gCanvasPlotLimit+' instruments';
 b.add.disabled=pins.length>=gCanvasPlotLimit;b.rename.disabled=!pins.length;
 b.merge.disabled=pins.length<2;
 if(b.merge.disabled)gCanvasPlotCloseMerge();else gCanvasPlotSyncMerge();
 if(b.renameTarget&&b.renameTarget!==gCanvasPlotActive){b.renameTarget='';b.renameBox.hidden=true}
 b.grid.hidden=!pins.length;b.empty.hidden=!!pins.length;
 gResultWindowVisibility();
}
function gCanvasPlotRename(id,value){
 const p=gCanvasPlotPins.get(id),title=String(value||'').trim();
 if(!p||!title||title.length>120){if(typeof gTell==='function')gTell('Failed','Instrument title must be 1–120 characters.');return false}
 if(p.title===title)return true;
 p.title=title;p.summary=title;p.cache=null;p.heading.textContent='Instrument '+id.slice(12)+' · '+title;
 p.element.setAttribute('aria-label','Instrument '+id.slice(12)+' · '+title);
 gCanvasPlotRemember(p);gCanvasPlotSyncBoard(id);gRefreshCanvasPlot(p);return true;
}
function gCanvasPlotHideWorkspace(){if(gCanvasPlotBoard){gCanvasPlotBoard.renameBox.hidden=true;gCanvasPlotBoard.renameTarget='';gCanvasPlotCloseMerge();gPopupClose(gCanvasPlotBoardId)}}
function gCanvasPlotShowPin(id){
 if(!gCanvasPlotPins.has(id)||!gCanvasPlotEnsureBoard())return false;
 if(gCanvasPlotLayout==='float')gCanvasPlotLayout='grid';
 gCanvasPlotSyncBoard(id);
 if(!gPopupOpen(gCanvasPlotBoardId))return false;
 for(const p of gCanvasPlotPins.values())gRefreshCanvasPlot(p);
 if(gCanvasPlotLayout==='grid'){
  // Scroll only the results grid, not ancestors or the geometry viewport.
  const grid=gCanvasPlotBoard.grid,r=gCanvasPlotPins.get(id).element.getBoundingClientRect(),box=grid.getBoundingClientRect();
  if(r.top<box.top||r.bottom>box.bottom)grid.scrollTop+=r.top-box.top;
 }
 return true;
}
function gCanvasPlotSetLayout(mode,id=''){
 if(!['grid','focus','float'].includes(mode)||!gCanvasPlotEnsureBoard())return false;
 gCanvasPlotLayout=mode;
 if(mode==='float'){
  for(const pin of gCanvasPlotPins.values()){
   const s=gPopupWindows.get(pin.id);if(!s)continue;
   if(s.boarded){
    // Recover the old floating rectangle if available, not a garden of
    // unsatisfiable tiles. Ordinary popup clamping keeps each one bounded.
    s.boarded=false;s.actual=null;s.minimized=false;s.expanded=false;
    pin.element.classList.remove('g-plot-card','g-plot-card-inactive','g-plot-card-active');
    pin.handle.title='Drag to move; arrow keys reposition the window';pin.handle.setAttribute('aria-label','Move instrument: '+(pin.summary||pin.title));
    gPopupView.appendChild(pin.element);gPopupChrome(s);
   }
   gPopupOpen(pin.id);gRefreshCanvasPlot(pin);
  }
  gCanvasPlotHideWorkspace();gResultWindowVisibility();return true;
 }
 gCanvasPlotSyncBoard(id);
 gPopupOpen(gCanvasPlotBoardId);
 for(const pin of gCanvasPlotPins.values())gRefreshCanvasPlot(pin);
 return true;
}
function gCanvasPlotFocus(id){
 if(!gCanvasPlotPins.has(id))return false;
 return gCanvasPlotSetLayout(gCanvasPlotLayout==='focus'&&gCanvasPlotActive===id?'grid':'focus',id);
}
function gOpenCanvasPlotsWorkspace(){return gCanvasPlotSetLayout(gCanvasPlotLayout==='float'?'grid':gCanvasPlotLayout)}
function gTileCanvasPlots(){
 // Retained as a compatibility command. Grid cards scroll vertically instead
 // of pretending that eight 230px-high popups can fit in a 500px canvas.
 if(gCanvasPlotSetLayout('grid')&&typeof gTell==='function')gTell('Ready','Plots workspace · scroll grid or focus one instrument.');
}
