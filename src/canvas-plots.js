"use strict";
/* Independent live canvas plots. A pin freezes its channel definitions,
 * point-local coordinates, axis, title and style; not its simulation samples.
 * Each window owns only a plot cache and cursor. All data/CSV/SVG still use
 * the dimensionally consistent scientific renderer from plots.js. */
const gCanvasPlotPins=new Map();
let gCanvasPlotSerial=0;
const gCanvasPlotLimit=8;
let gCanvasPlotModel=null;
function gCanvasPlotDefinition(pin){
 const clone=s=>s?JSON.parse(JSON.stringify(s)):null;
 return {id:pin.id,title:pin.title,style:pin.style,display:pin.display||'graph',xmode:pin.xmode,xspec:clone(pin.xspec),specs:pin.specs.map(clone)};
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
 const m=gm,p=gAdvPhysics(),invalid=pin.specs.filter(s=>!gCanvasPlotSpecValid(m,s));
 const data=gAdvData(m,gr,p,pin.specs,pin.xmode,pin.xspec);
 // Never redirect a pin to another body/joint if its original target is
 // unavailable. Missing/suppressed channels export blanks, not invented zeros.
 if(invalid.length){
  const keys=new Set(invalid.map(s=>s.key));
  for(const r of data.records)if(keys.has(r.key)){
   r.values=r.values.map(()=>NaN);
   if(r.trajectory)r.trajectory=r.trajectory.map(()=>[NaN,NaN]);
   r.note='Original target missing or suppressed.';
  }
 }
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
 if(typeof gPopupIsOpen==='function'&&!gPopupIsOpen(pin.id))return;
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
 if(removeDefinition&&gm.instruments?.some(v=>v.id===id)){
  gm.instruments=gm.instruments.filter(v=>v.id!==id);if(typeof gDirty!=='undefined')gDirty=true;if(typeof gRecord==='function')gRecord();
 }
}
function gClearCanvasPlots(){for(const id of [...gCanvasPlotPins.keys()])gRemoveCanvasPlot(id,false);gCanvasPlotModel=null}
function gRefreshCanvasPlots(){gCanvasPlotRestore();for(const pin of [...gCanvasPlotPins.values()])gRefreshCanvasPlot(pin)}
function gPinCanvasPlot(config=null,restoring=false){
 if(typeof gPopupRegister!=='function'||typeof gPopupOpen!=='function'||typeof document.createElementNS!=='function')return null;
 if(!restoring&&gCanvasPlotModel!==gm)gCanvasPlotRestore();
 if(gCanvasPlotPins.size>=gCanvasPlotLimit){
  if(typeof gTell==='function')gTell('Ready','Up to '+gCanvasPlotLimit+' canvas plots can be open. Close a plot to add another.');
  return null;
 }
 gAdvSyncModel();gAdvSyncControls();
 // Local coordinates come from the selected probe; clone by value so later
 // measurement selection and trace configuration cannot alter this pin.
 const specs=(config?.specs||gAdvSpecList()).map(s=>JSON.parse(JSON.stringify(s)));
 const validStyles=['line','markers','both'],rawStyle=config?.style||gAdvControl('gPlotStyle','line'),style=validStyles.includes(rawStyle)?rawStyle:'line';
 const number=restoring?Number(config.id.slice(12)):++gCanvasPlotSerial,id=restoring?config.id:'canvas-plot-'+number,custom=(config?config.title||'':gAdvControl('gPlotTitle','')).trim().slice(0,120),
  title=(custom||gm.name+' · Motion results').slice(0,120),summary=custom||(specs.length===1?specs[0].label:specs.length+' channels');
 gCanvasPlotSerial=Math.max(gCanvasPlotSerial,number);
 const element=gCanvasPlotElement('section','g-canvas-plot');element.setAttribute('role','region');element.setAttribute('aria-label','Canvas plot '+number);
 const header=gCanvasPlotElement('header','g-popup-header'),handle=gCanvasPlotButton('','Move canvas plot '+number+' · '+summary,'g-popup-handle');
 handle.setAttribute('title','Drag to move; arrow keys reposition the window');
 const grip=document.createElementNS('http://www.w3.org/2000/svg','svg');
 grip.setAttribute('viewBox','0 0 20 20');grip.setAttribute('aria-hidden','true');
 const gripPath=document.createElementNS('http://www.w3.org/2000/svg','path');gripPath.setAttribute('d','M5 6h10M5 10h10M5 14h10');grip.appendChild(gripPath);
 handle.append(grip,gCanvasPlotElement('span','','Instrument '+number+' · '+summary));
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
 commands.append(csv,svg);actions.append(minimize,expand,close);header.append(handle,commands,actions);
 const scroll=gCanvasPlotElement('div','g-canvas-plot-scroll'),chart=document.createElementNS('http://www.w3.org/2000/svg','svg');
 chart.setAttribute('class','g-canvas-plot-chart');chart.setAttribute('role','img');chart.setAttribute('aria-label','Motion plot. Click to seek a simulation frame; arrow keys step through frames.');chart.setAttribute('tabindex','0');chart.setAttribute('preserveAspectRatio','xMidYMid meet');
 chart.style.display='block';chart.style.width='100%';chart.style.height='auto';
 const status=gCanvasPlotElement('div','g-canvas-plot-status');
 const readout=gCanvasPlotElement('div','g-meter-readouts');
 scroll.append(chart,readout);element.append(header,tools,scroll,status,resize);
 const pin={id,model:gm,specs,xmode,xspec:xspec?{...xspec,local:xspec.local?.slice()||null}:null,display,title,style,element,scroll,chart,readout,csv,svg,status,cache:null,cursor:null,cursorIndex:-1,message:''};
 gCanvasPlotPins.set(id,pin);axis.addEventListener('change',()=>{pin.xmode=axis.value;pin.cache=null;gCanvasPlotRemember(pin);gRefreshCanvasPlot(pin)});
 mode.addEventListener('change',()=>{gCanvasPlotMode(pin,mode.value);gCanvasPlotRemember(pin);gRefreshCanvasPlot(pin)});
 if(!gPopupRegister({id,element,header,handle,resize,minimize,expand,close,minWidth:display==='digital'?260:420,minHeight:display==='digital'?140:230,width:display==='digital'?315:600,height:display==='digital'?180:specs.some(s=>s.quantity==='xy')?395:355,placement:'cascade',onClose:()=>gRemoveCanvasPlot(id)})){gRemoveCanvasPlot(id,false);return null}
 chart.addEventListener('click',e=>gCanvasPlotSeek(pin,e));
 chart.addEventListener('keydown',e=>{
  if(!pin.cache?.data.n||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  const target=e.key==='Home'?0:e.key==='End'?pin.cache.data.n-1:gi+(e.key==='ArrowLeft'?-1:1);
  gStop();gSeek(target);e.preventDefault();e.stopPropagation();
 });
 csv.addEventListener('click',()=>gCanvasPlotExport(pin,'csv'));
 svg.addEventListener('click',()=>gCanvasPlotExport(pin,'svg'));
 if(gPopupOpen(id)===false){gRemoveCanvasPlot(id,false);return null}
 gCanvasPlotMode(pin,display);gRefreshCanvasPlot(pin);if(!restoring)gCanvasPlotRemember(pin);
 if(typeof ResizeObserver==='function'){
  pin.observer=new ResizeObserver(()=>{if(gCanvasPlotPins.has(id)&&pin.scroll.clientWidth>10&&(gCanvasPlotWidth(pin)!==pin.cache?.width||gCanvasPlotHeight(pin)!==pin.cache?.availableHeight||pin.cursorIndex!==gi||pin.cache?.gr!==gr||pin.cache?.gp!==gAdvPhysics()))gRefreshCanvasPlot(pin)});
  pin.observer.observe(scroll);
 }
 if(!restoring&&typeof gTell==='function')gTell('Ready','Created '+(display==='digital'?'digital meter ':'graph ')+number+' · '+gCanvasPlotPins.size+' instruments.');
 return id;
}

function gTileCanvasPlots(){
 const windows=[...gCanvasPlotPins.values()].map(p=>gPopupWindows.get(p.id)).filter(w=>w&&!w.element.hidden);if(!windows.length)return;
 const {width:W,height:H}=gPopupViewport(),gap=8;
 const columns=Math.max(1,Math.min(windows.length,Math.floor(W/435))),rows=Math.ceil(windows.length/columns),w=(W-gap*(columns+1))/columns,h=(H-gap*(rows+1))/rows;
 windows.forEach((s,i)=>{s.minimized=false;s.expanded=false;s.preferred={left:gap+(i%columns)*(w+gap),top:gap+Math.floor(i/columns)*(h+gap),width:w,height:h};gPopupChrome(s);gPopupApply(s)});
 gTell('Ready',w<420||h<230?'Plots arranged; resize or minimize windows for additional space.':'Plots tiled on canvas.');gRefreshCanvasPlots();
}
