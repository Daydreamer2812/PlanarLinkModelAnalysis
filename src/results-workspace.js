"use strict";
/* Non-modal engineering windows. All positions use viewport-local CSS pixels.
   The canvas is never reparented, resized or panned by opening a result. */
const gPopupWindows=new Map();
let gPopupView=null,gPopupGesture=null,gPopupSerial=0,gPopupInitialized=false;
const gPopupGap=8,gPopupHeaderHeight=34;
function gPopupClamp(rect,W,H,minWidth=240,minHeight=160){
 W=Math.max(1,Number(W)||1);H=Math.max(1,Number(H)||1);
 const m=Math.min(gPopupGap,(W-1)/2,(H-1)/2),w=Math.max(1,W-2*m),h=Math.max(1,H-2*m);
 const limit=(v,a,b,fallback)=>Math.min(b,Math.max(a,Number.isFinite(v)?v:fallback));
 const width=limit(rect.width,Math.min(minWidth,w),w,w),height=limit(rect.height,Math.min(minHeight,h),h,h);
 return {left:limit(rect.left,m,Math.max(m,W-m-width),m),top:limit(rect.top,m,Math.max(m,H-m-height),m),width,height};
}
function gPopupViewport(){
 const r=gPopupView.getBoundingClientRect();return {left:r.left,top:r.top,width:gPopupView.clientWidth||r.width,height:gPopupView.clientHeight||r.height};
}
function gPopupRegister(o){
 if(!gPopupView||!o?.id||!o.element||gPopupWindows.has(o.id))return null;
 const s={...o,preferred:null,actual:null,expanded:false,minimized:false,order:++gPopupSerial,
  minWidth:o.minWidth||260,minHeight:o.minHeight||180,width:o.width||480,height:o.height||300};
 gPopupWindows.set(s.id,s);s.element.classList.add('g-popup-window');s.element.hidden=true;s.element.classList.remove('hidden');
 if(s.element.parentElement!==gPopupView)gPopupView.appendChild(s.element);
 s.element.addEventListener('pointerdown',()=>gPopupBringFront(s.id));
 s.element.addEventListener('focusin',()=>gPopupBringFront(s.id));
 s.element.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'&&!gPopupGesture){if(s.boarded&&typeof gCanvasPlotHideWorkspace==='function')gCanvasPlotHideWorkspace();else if(s.id.startsWith('canvas-plot-')&&s.id!=='canvas-plot-board'){if(!s.minimized)gPopupMinimize(s.id)}else gPopupClose(s.id);e.preventDefault()}});
 s.header?.addEventListener('pointerdown',e=>{const b=e.target.closest?.('button,input,select,a,textarea');if(!b||b===s.handle)gPopupBeginGesture(s,e,'move')});
 s.handle?.addEventListener('keydown',e=>gPopupKey(s,e,'move'));
 s.resize?.addEventListener('pointerdown',e=>gPopupBeginGesture(s,e,'resize'));
 s.resize?.addEventListener('keydown',e=>gPopupKey(s,e,'resize'));
 s.element.addEventListener('lostpointercapture',e=>gPopupEndGesture(e,true));
 if(s.minimize)s.minimize.onclick=()=>gPopupMinimize(s.id);
 if(s.close)s.close.onclick=()=>gPopupClose(s.id);
 if(s.expand)s.expand.onclick=()=>gPopupExpand(s.id);
 if(typeof gManagerRegisterPopup==='function')gManagerRegisterPopup(s);
 gPopupChrome(s);return s;
}
function gPopupRegistered(id){return gPopupWindows.has(id)}
function gPopupIsOpen(id){const s=gPopupWindows.get(id);return !!s&&!s.element.hidden}
function gPopupIsForeground(id){const s=gPopupWindows.get(id);return !!s&&!s.element.hidden&&(s.boarded&&typeof gCanvasPlotVisible==='function'?gCanvasPlotVisible(id):typeof gManagerForeground!=='function'||gManagerForeground(s))}
function gPopupBringFront(id){
 const s=gPopupWindows.get(id);if(!s||s.element.hidden)return;
 if(s.boarded&&typeof gCanvasPlotBoardId!=='undefined')return gPopupBringFront(gCanvasPlotBoardId);
 s.order=++gPopupSerial;
 // Normalize z layers. Menus always remain above all engineering windows.
 [...gPopupWindows.values()].sort((a,b)=>a.order-b.order).forEach((x,i)=>x.element.style.zIndex=String(30+i));
}
function gPopupDefaultRect(s){
 const {width:W,height:H}=gPopupViewport(),width=Math.min(s.width,W-2*gPopupGap),height=Math.min(s.height,H-2*gPopupGap),m=12;
 const coords={
  'top-left':[m,m+23],'top-right':[W-width-m,m+23],
  'bottom-left':[m,H-height-m],'bottom-right':[W-width-m,H-height-m],
  'center':[(W-width)/2,(H-height)/2]
 };
 if(s.placement&&s.placement!=='cascade'&&coords[s.placement]){
  const [left,top]=coords[s.placement];return gPopupClamp({left,top,width,height},W,H,s.minWidth,s.minHeight);
 }
 // Prefer a free corner, then cascade. Never reserve layout space.
 const open=[...gPopupWindows.values()].filter(x=>x!==s&&!x.element.hidden&&!x.docked&&!x.boarded&&x.actual);
 const overlap=(a,b)=>Math.max(0,Math.min(a.left+a.width,b.left+b.width)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.top+a.height,b.top+b.height)-Math.max(a.top,b.top));
 const candidates=[coords['bottom-right'],coords['top-right'],coords['bottom-left'],coords['top-left'],coords.center,...Array.from({length:8},(_,i)=>[W-width-m-24*(i+1),m+23+24*(i+1)])].map(([left,top])=>gPopupClamp({left,top,width,height},W,H,s.minWidth,s.minHeight));
 return candidates.reduce((best,r)=>open.reduce((a,b)=>a+overlap(r,b.actual),0)<open.reduce((a,b)=>a+overlap(best,b.actual),0)?r:best,candidates[0]);
}
function gPopupApply(s){
 if(!s||s.element.hidden||!gPopupView||s.docked||s.boarded)return;
 const {width:W,height:H}=gPopupViewport();if(W<1||H<1)return;
 if(!s.preferred)s.preferred=gPopupDefaultRect(s);
 let r=s.preferred,minWidth=s.minWidth,minHeight=s.minHeight;
 if(s.expanded)r={left:0,top:0,width:W,height:H};
 if(s.minimized){r={...r,width:Math.min(r.width,300),height:gPopupHeaderHeight};minWidth=160;minHeight=gPopupHeaderHeight}
 s.actual=gPopupClamp(r,W,H,minWidth,minHeight);
 Object.assign(s.element.style,{left:s.actual.left+'px',top:s.actual.top+'px',width:s.actual.width+'px',height:s.actual.height+'px'});
}
function gPopupChrome(s){
 s.element.classList.toggle('g-popup-minimized',s.minimized);s.element.classList.toggle('g-popup-expanded',s.expanded);
 if(s.resize)s.resize.disabled=s.minimized||s.expanded;
 if(s.minimize){s.minimize.setAttribute('aria-pressed',String(s.minimized));s.minimize.title=s.minimized?'Restore window':'Minimize window';s.minimize.setAttribute('aria-label',s.minimize.title)}
 if(s.expand){s.expand.disabled=s.minimized;s.expand.setAttribute('aria-pressed',String(s.expanded));s.expand.title=s.expanded?'Restore window size':'Fill canvas';s.expand.setAttribute('aria-label',s.expand.title)}
}
function gPopupOpen(id){
 const s=gPopupWindows.get(id);if(!s)return false;
 if(s.boarded&&typeof gCanvasPlotShowPin==='function')return gCanvasPlotShowPin(id);
 const was=s.element.hidden;s.element.hidden=false;s.minimized=false;
 gPopupChrome(s);if(typeof gManagerWindowOpen!=='function'||!gManagerWindowOpen(s)){gPopupApply(s);gPopupBringFront(id)}if(was)s.onVisibility?.(true);
 return true;
}
function gPopupClose(id){
 const s=gPopupWindows.get(id);if(!s||s.element.hidden)return false;
 if(gPopupGesture?.s===s)gPopupEndGesture(null,true);
 s.element.hidden=true;s.minimized=false;s.expanded=false;gPopupChrome(s);s.onVisibility?.(false);s.onClose?.();if(typeof gManagerWindowClosed==='function')gManagerWindowClosed(s);return true;
}
function gPopupToggle(id){const s=gPopupWindows.get(id);if(!s)return false;if(s.minimized||!gPopupIsForeground(id))return gPopupOpen(id);return gPopupClose(id)}
function gPopupUnregister(id){
 const s=gPopupWindows.get(id);if(!s)return false;
 if(gPopupGesture?.s===s)gPopupEndGesture(null,true);gPopupWindows.delete(id);if(typeof gManagerWindowClosed==='function')gManagerWindowClosed(s);s.element.remove();return true;
}
function gPopupMinimize(id){
 const s=gPopupWindows.get(id);if(!s||s.element.hidden)return;
 if(s.boarded&&typeof gCanvasPlotBoardId!=='undefined')return gPopupMinimize(gCanvasPlotBoardId);
 if(typeof gManagerMinimize==='function'&&gManagerMinimize(s))return;
 s.minimized=!s.minimized;s.expanded=false;gPopupChrome(s);gPopupApply(s);gPopupBringFront(id);
}
function gPopupExpand(id){
 const s=gPopupWindows.get(id);if(!s||s.minimized||s.element.hidden)return;
 if(s.boarded&&typeof gCanvasPlotFocus==='function')return gCanvasPlotFocus(id);
 s.expanded=!s.expanded;gPopupChrome(s);gPopupApply(s);gPopupBringFront(id);
}
function gPopupBeginGesture(s,e,kind){
 if(s.docked||s.boarded||gPopupGesture||s.expanded||(kind==='resize'&&s.minimized)||e.button!==0||e.isPrimary===false||!s.actual)return;
 gPopupBringFront(s.id);gPopupGesture={s,kind,id:e.pointerId,x:e.clientX,y:e.clientY,origin:{...s.actual},preferred:{...s.preferred},active:false};
 try{s.element.setPointerCapture(e.pointerId)}catch(_){}
 e.preventDefault();e.stopPropagation();
}
function gPopupMoveGesture(e){
 const g=gPopupGesture;if(!g||g.id!==e.pointerId)return;
 const dx=e.clientX-g.x,dy=e.clientY-g.y;if(!g.active&&Math.hypot(dx,dy)<5)return;g.active=true;
 const s=g.s,{width:W,height:H}=gPopupViewport(),r=g.origin;
 if(g.kind==='move'){
  const fit=gPopupClamp({...r,left:r.left+dx,top:r.top+dy},W,H,s.minimized?160:s.minWidth,s.minimized?gPopupHeaderHeight:s.minHeight);
  s.preferred={...g.preferred,left:fit.left,top:fit.top};
 }else{
  const maxW=Math.max(1,W-r.left-gPopupGap),maxH=Math.max(1,H-r.top-gPopupGap);
  s.preferred={...r,width:Math.max(Math.min(s.minWidth,maxW),Math.min(maxW,r.width+dx)),height:Math.max(Math.min(s.minHeight,maxH),Math.min(maxH,r.height+dy))};
 }
 gPopupApply(s);e.preventDefault();e.stopPropagation();
}
function gPopupEndGesture(e,cancel=false){
 const g=gPopupGesture;if(!g||e&&e.pointerId!==g.id)return;gPopupGesture=null;
 if(cancel){g.s.preferred=g.preferred;gPopupApply(g.s)}else if(g.active)g.s.userRect=true;
 try{if(g.s.element.hasPointerCapture(g.id))g.s.element.releasePointerCapture(g.id)}catch(_){}
 if(e){e.preventDefault();e.stopPropagation()}
}
function gPopupKey(s,e,kind){
 if(s.docked||s.boarded||s.expanded||kind==='resize'&&s.minimized||!s.actual)return;
 const step=e.shiftKey?30:8,d={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key];if(!d)return;
 const r=s.actual,{width:W,height:H}=gPopupViewport();
 if(kind==='move'){const fit=gPopupClamp({...r,left:r.left+d[0],top:r.top+d[1]},W,H,s.minimized?160:s.minWidth,s.minimized?gPopupHeaderHeight:s.minHeight);s.preferred={...s.preferred,left:fit.left,top:fit.top}}
 else s.preferred=gPopupClamp({...r,width:Math.min(W-r.left-gPopupGap,r.width+d[0]),height:Math.min(H-r.top-gPopupGap,r.height+d[1])},W,H,s.minWidth,s.minHeight);
 s.userRect=true;gPopupApply(s);e.preventDefault();e.stopPropagation();
}
function gPopupInit(view){
 if(gPopupInitialized||!view?.appendChild)return false;gPopupView=view;gPopupInitialized=true;
 document.addEventListener('pointermove',gPopupMoveGesture,true);
 document.addEventListener('pointerup',e=>gPopupEndGesture(e),true);
 document.addEventListener('pointercancel',e=>gPopupEndGesture(e,true),true);
 document.addEventListener('keydown',e=>{if(gPopupGesture&&e.key==='Escape'){gPopupEndGesture(null,true);e.preventDefault();e.stopImmediatePropagation()}},true);
 globalThis.addEventListener?.('blur',()=>gPopupEndGesture(null,true));
 const changed=()=>gPopupWindows.forEach(gPopupApply);
 if(typeof ResizeObserver==='function'){const observer=new ResizeObserver(changed);observer.observe(view)}
 else globalThis.addEventListener?.('resize',changed);
 return true;
}
const gResultKeys=['plot','table','diagnostics','log','help','status','comparison','canvas-plot-board'];
function gResultIsOpen(p){return gPopupRegistered(p)?gPopupIsOpen(p):typeof gPlot!=='undefined'&&gPlot===p}
function gResultWindowVisibility(){gResultVisible=gResultKeys.some(gPopupIsOpen)||(typeof gCanvasPlotPins!=='undefined'&&[...gCanvasPlotPins.keys()].some(id=>gPopupIsForeground(id)));ge('gToggleResults')?.setAttribute('aria-pressed',String(gResultVisible))}
function gResultsMenu(open){
 const menu=ge('gResultsMenu'),button=ge('gToggleResults');if(!menu||!button)return;
 menu.hidden=!open;button.setAttribute('aria-expanded',String(open));
 if(open){
  // Show all named instruments (including minimized windows) without adding a
  // separate sidebar. Rebuild only this list, leaving built-in result tools.
  if(typeof gCanvasPlotPins!=='undefined'&&menu.appendChild&&typeof document.createElement==='function'){
   menu.querySelector?.('.g-instrument-list')?.remove?.();
   if(gCanvasPlotPins.size){
    const list=document.createElement('div');list.className='g-instrument-list';
    const label=document.createElement('div');label.className='g-results-menu-label';label.textContent='INSTRUMENTS';list.appendChild(label);
    for(const pin of gCanvasPlotPins.values()){
     const b=document.createElement('button'),span=document.createElement('span'),small=document.createElement('small');
     b.type='button';b.title=pin.summary||pin.title;b.setAttribute('data-result-instrument',pin.id);span.textContent='Instrument '+pin.id.slice(12)+' · '+(pin.summary||pin.title);small.textContent=pin.display==='digital'?'Meter':'Graph';b.append(span,small);list.appendChild(b);
    }
    menu.appendChild(list);
   }
  }
  menu.querySelector('button')?.focus();menu.querySelectorAll('[data-result]').forEach(b=>b.setAttribute('aria-pressed',String(gPopupIsOpen(b.dataset.result==='tileplots'?'canvas-plot-board':b.dataset.result))))
 }
}
function gOpenResult(p){
 if(p==='comparison'&&typeof gOpenComparison==='function')return gOpenComparison();
 if(!gPopupRegistered(p))return false;
 gPlot=p;gResultsMenu(false);gPopupOpen(p);
 if(p==='plot'){gChart();if(typeof gPlotSourceSync==='function')gPlotSourceSync()}if(p==='table')gTable();if(p==='diagnostics')gDiagnosticsUI();
 gResultWindowVisibility();return true;
}
function gPlotShowSetup(open){
 const plot=ge('gResultDock'),configure=ge('gResultsConfigure');
 if(!plot||!configure)return;
 plot.classList.toggle('g-results-config-open',open);configure.setAttribute('aria-pressed',String(open));configure.textContent=open?'Hide setup':'Setup';
 const window=gPopupWindows.get('plot');
 // Give the signal browser and chart useful space on first setup, while
 // preserving manually resized windows and the original canvas camera.
 if(open&&window&&!window.userRect&&!window.expanded){
  const {height:H,width:W}=gPopupViewport(),r=window.preferred||gPopupDefaultRect(window);
  window.preferred=gPopupClamp({...r,width:Math.max(r.width,850),height:Math.max(r.height,530)},W,H,window.minWidth,window.minHeight);gPopupApply(window);
 }
 gPlotRefresh();
}
function gOpenPlotSetup(ref=gSelected){
 gAdvSyncModel();gPlotResetSeries();gAdvExplicitY=true;ge('gPlotX').value='time';
 const title=ge('gPlotTitle');if(title)title.value='';
 if(typeof gPlotSourceReset==='function')gPlotSourceReset(ref);
 if(!gOpenResult('plot'))return false;
 gPlotShowSetup(true);return true;
}
function gCloseResultWindows(){
 gResultKeys.forEach(gPopupClose); // Workspace hides; instrument definitions stay intact.
 gResultsMenu(false);gResultWindowVisibility();
}
function gBindResultsWorkspace(){
 if(gPopupInitialized)return;
 const view=ge('gDrawing')?.parentElement;if(!gPopupInit(view))return;
 const reg=(id,root,header,handle,resize,minimize,close,expand,options={})=>gPopupRegister({id,element:ge(root),header:ge(header),handle:ge(handle),resize:ge(resize),minimize:ge(minimize),close:ge(close),expand:ge(expand),onVisibility:gResultWindowVisibility,...options});
 reg('plot','gResultDock','gResultsTitlebar','gResultsHandle','gResultsResize','gResultsMinimize','gCloseResults','gExpandResults',{width:610,height:365,minWidth:420,minHeight:230,placement:'bottom-right'});
 for(const [id,prefix,width,height,placement] of [['table','gTable',680,340,'bottom-right'],['diagnostics','gDiag',495,345,'top-right'],['log','gLog',480,280,'bottom-left'],['help','gHelp',530,400,'top-right'],['status','gStatusWin',330,222,'top-left']])
  reg(id,prefix+'Window',prefix+'Header',prefix+'Handle',prefix+'Resize',prefix+'Minimize',prefix+'Close',prefix+'Expand',{width,height,placement,minWidth:id==='status'?210:300,minHeight:id==='status'?150:180});
 reg('trace','gTracePanel','gTraceHeader','gTraceHandle','gTraceResize','gTraceMinimize','gTraceClose','gTraceExpand',{width:310,height:300,minWidth:270,minHeight:190,placement:'top-left',onVisibility:()=>gTraceRefreshUI()});
 const plot=ge('gResultDock'),configure=ge('gResultsConfigure'),chart=ge('gChart');
 configure.onclick=()=>gPlotShowSetup(!plot.classList.contains('g-results-config-open'));
 const sync=()=>{const h=Number(chart.getAttribute('viewBox')?.trim().split(/[ ,]+/)[3])||200;plot.classList.toggle('g-results-multipanel',h>420)};
 if(typeof MutationObserver==='function'){const observer=new MutationObserver(sync);observer.observe(chart,{attributes:true,attributeFilter:['viewBox']})}sync();
 if(typeof ResizeObserver==='function'&&chart.parentElement){const observer=new ResizeObserver(()=>{if(gPopupIsOpen('plot')&&chart.parentElement.clientWidth>20&&typeof gAdvPlotWidth==='function'&&(gAdvPlotWidth()!==gAdvCache?.width||gAdvPlotHeight()!==gAdvCache?.availableHeight))gChart()});observer.observe(chart.parentElement)}
 ge('gToggleResults').onclick=()=>gResultsMenu(ge('gResultsMenu').hidden);
 ge('gToggleResults').setAttribute('aria-haspopup','true');
 ge('gResultsMenu').onclick=e=>{const instrument=e.target.closest?.('[data-result-instrument]');if(instrument){const id=instrument.getAttribute('data-result-instrument');gResultsMenu(false);gPopupOpen(id);const pin=gCanvasPlotPins.get(id);if(pin)gRefreshCanvasPlot(pin);return}const b=e.target.closest?.('[data-result]');if(b){if(b.dataset.result==='newplot'){gOpenPlotSetup()}else if(b.dataset.result==='tileplots'){gResultsMenu(false);gOpenCanvasPlotsWorkspace()}else gOpenResult(b.dataset.result);}else if(e.target.closest?.('button'))gResultsMenu(false)};
 ge('gResultsMenu').addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){gResultsMenu(false);ge('gToggleResults').focus()}});
 document.addEventListener('pointerdown',e=>{if(!ge('gResultsMenu').hidden&&!e.target.closest?.('#gResultsMenu,#gToggleResults'))gResultsMenu(false)},true);
 ge('gTableExport').onclick=()=>ge('gExport').click();
 ge('gStatusPopup').onclick=()=>gPopupToggle('status');
 ge('gPinPlot').onclick=()=>{if(typeof gPinCanvasPlot==='function'&&gPinCanvasPlot())gPopupClose('plot')};
 gResultWindowVisibility();
}
