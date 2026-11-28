/* Results workspace: one live results tree, with docked and floating presentation.
 * Geometry is stored in viewport-local CSS pixels (not model coordinates).
 * Reparenting keeps plot controls, trace settings and event listeners intact.
 */
let gResultsWindow=null;
const gResultsGap=7;
function gResultsClampRect(rect,viewportWidth,viewportHeight){
 const W0=Math.max(1,Number(viewportWidth)||1),H0=Math.max(1,Number(viewportHeight)||1),m=Math.min(gResultsGap,(W0-1)/2,(H0-1)/2),W=Math.max(1,W0-2*m),H=Math.max(1,H0-2*m);
 const limit=(v,lo,hi,fallback)=>Math.max(lo,Math.min(hi,Number.isFinite(v)?v:fallback));
 const width=limit(rect.width,Math.min(400,W),W,W),height=limit(rect.height,Math.min(210,H),H,H);
 return {left:limit(rect.left,m,Math.max(m,W0-m-width),m),top:limit(rect.top,m,Math.max(m,H0-m-height),m),width,height};
}
function gResultsViewport(s){
 const r=s.view.getBoundingClientRect();
 return {left:r.left,top:r.top,width:s.view.clientWidth||r.width,height:s.view.clientHeight||r.height};
}
function gResultsDefaultRect(s){
 const v=gResultsViewport(s),width=Math.min(650,Math.max(480,Math.round(v.width*.57))),height=Math.min(410,Math.max(280,Math.round(v.height*.56)));
 return gResultsClampRect({left:v.width-width-16,top:v.height-height-16,width,height},v.width,v.height);
}
function gResultsApplyRect(s=gResultsWindow){
 if(!s||s.mode!=='float'||s.dock.classList.contains('hidden'))return;
 const v=gResultsViewport(s);
 if(!(v.width>0&&v.height>0))return;
 if(!s.preferred)s.preferred=gResultsDefaultRect(s);
 const r=s.expanded?gResultsClampRect({left:gResultsGap,top:gResultsGap,width:v.width,height:v.height},v.width,v.height):gResultsClampRect(s.preferred,v.width,v.height);
 s.actual=r;
 Object.assign(s.dock.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
}
function gResultsClearRect(s){
 for(const key of ['left','top','width','height'])s.dock.style[key]='';
}
function gResultsMaxDockHeight(s){
 const H=s.center.clientHeight||s.center.getBoundingClientRect().height;
 const bars=Array.from(s.center.children||[]).reduce((sum,n)=>sum+((n===s.dock||n===s.view)?0:n.getBoundingClientRect().height),0);
 return Math.max(150,H-bars-Math.min(150,H*.32));
}
function gResultsApplyDockHeight(s){
 if(s.mode!=='dock')return;
 if(s.dockHeight!=null){
  const h=Math.max(150,Math.min(s.dockHeight,gResultsMaxDockHeight(s)));
  s.dock.style.setProperty('--g-result-dock-height',h+'px');
 }else s.dock.style.removeProperty('--g-result-dock-height');
}
function gResultsSyncChart(){
 const s=gResultsWindow;if(!s)return;
 const height=s.chart?.viewBox?.baseVal?.height||Number(s.chart?.getAttribute('viewBox')?.trim().split(/[ ,]+/)[3])||200;
 s.dock.classList.toggle('g-results-multipanel',height>420);
 s.configure.hidden=!!s.plot?.classList.contains('hidden');
}
function gResultsSyncChrome(s){
 const floating=s.mode==='float',config=s.config[s.mode];
 s.dock.classList.toggle('g-results-floating',floating);
 s.dock.classList.toggle('g-results-config-hidden',!config);
 s.dock.classList.toggle('g-results-maximized',s.expanded);
 s.center.classList.toggle('g-results-expanded',s.expanded&&!floating);
 s.placement.textContent=floating?'Dock':'Float';
 s.placement.title=floating?'Dock results below canvas':'Float results on canvas';
 s.placement.setAttribute('aria-pressed',String(floating));
 s.configure.setAttribute('aria-pressed',String(config));
 s.configure.title=config?'Hide plot setup':'Show plot setup';
 s.expand.setAttribute('aria-pressed',String(s.expanded));
 const command=s.expanded?'Restore results window':floating?'Fill drawing area':'Expand results';
 s.expand.title=command;s.expand.setAttribute('aria-label',command);
 s.resize.disabled=s.expanded;
 s.resize.setAttribute('aria-label',floating?'Resize floating results':'Resize docked results');
 s.resize.title=floating?'Drag corner to resize; Shift + arrow keys for larger steps':'Drag to resize; use Up / Down to adjust';
 gResultsSyncChart();
}
function gResultsRedraw(){
 if(typeof gBounds!=='undefined'&&gBounds&&typeof gDraw==='function')gDraw();
}
function gResultsSetMode(mode,redraw=true){
 const s=gResultsWindow;if(!s||!['float','dock'].includes(mode))return;
 const changed=s.mode!==mode;
 if(changed){
  s.expanded=false;s.mode=mode;
  // Focus survives by explicitly restoring the active control after reparenting.
  const focused=document.activeElement,keep=focused&&s.dock.contains(focused);
  const next=mode==='float'?s.view:s.center;
  if(s.dock.parentElement!==next)next.appendChild(s.dock);
  if(keep)focused.focus({preventScroll:true});
 }
 if(mode==='float'){s.dock.style.removeProperty('--g-result-dock-height');gResultsApplyRect(s)}
 else {gResultsClearRect(s);gResultsApplyDockHeight(s)}
 gResultsSyncChrome(s);
 if(changed&&redraw)gResultsRedraw();
}
function gResultsExpand(){
 const s=gResultsWindow;if(!s)return;
 s.expanded=!s.expanded;
 gResultsSyncChrome(s);
 gResultsApplyRect(s);
 gResultsRedraw();
}
function gResultsTogglePlacement(){const s=gResultsWindow;if(s)gResultsSetMode(s.mode==='dock'?'float':'dock')}
function gResultsVisibilityChanged(visible){
 const s=gResultsWindow;if(!s)return;
 if(!visible){
  if(s.gesture)gResultsEndGesture(null,true);
  s.expanded=false;s.view.classList.remove('g-results-docking');
 }
 gResultsSyncChrome(s);
 if(visible){gResultsApplyDockHeight(s);gResultsApplyRect(s)}
}
function gResultsBeginGesture(e,kind){
 const s=gResultsWindow;
 if(!s||s.gesture||s.expanded||e.button!==0||e.isPrimary===false)return;
 const r=s.dock.getBoundingClientRect(),v=gResultsViewport(s);
 s.gesture={kind,id:e.pointerId,startX:e.clientX,startY:e.clientY,from:s.mode,preferred:s.preferred&&{...s.preferred},dockHeight:s.dockHeight,
  origin:s.actual?{...s.actual}:null,startDockHeight:r.height,
  offsetX:Math.max(8,e.clientX-r.left),offsetY:Math.max(8,e.clientY-r.top),active:false,drop:false,
  viewLeft:v.left,viewTop:v.top};
 // Capture on the stable layout ancestor, never the moving window.
 try{s.center.setPointerCapture(e.pointerId)}catch(_){}
 e.preventDefault();e.stopPropagation();
}
function gResultsResizeFloating(s,base,dx,dy){
 const v=gResultsViewport(s),maxW=Math.max(1,v.width-base.left-gResultsGap),maxH=Math.max(1,v.height-base.top-gResultsGap);
 s.preferred={left:base.left,top:base.top,width:Math.max(Math.min(400,maxW),Math.min(maxW,base.width+dx)),height:Math.max(Math.min(210,maxH),Math.min(maxH,base.height+dy))};
 gResultsApplyRect(s);
}
function gResultsMoveGesture(e){
 const s=gResultsWindow,g=s?.gesture;if(!g||e.pointerId!==g.id)return;
 const dx=e.clientX-g.startX,dy=e.clientY-g.startY;
 if(!g.active&&Math.hypot(dx,dy)<5)return;
 g.active=true;s.dock.classList.add('g-results-gesturing');
 if(g.kind==='resize'){
  if(s.mode==='float'){if(g.origin)gResultsResizeFloating(s,g.origin,dx,dy)}
  else{s.dockHeight=Math.max(150,Math.min(gResultsMaxDockHeight(s),g.startDockHeight-dy));gResultsApplyDockHeight(s);gResultsRedraw()}
 }else{
  let v=gResultsViewport(s);
  if(s.mode==='dock'){
   // Only detach when the handle moves onto the drawing area.
   if(e.clientX<v.left||e.clientX>v.left+v.width||e.clientY<v.top||e.clientY>v.top+v.height)return;
   gResultsSetMode('float');
   v=gResultsViewport(s);
   g.offsetX=Math.min(g.offsetX,Math.max(16,(s.actual||gResultsDefaultRect(s)).width-62));
   g.offsetY=Math.min(27,g.offsetY);
  }
  g.drop=e.clientX>=v.left&&e.clientX<=v.left+v.width&&e.clientY>v.top+v.height+4;
  s.view.classList.toggle('g-results-docking',g.drop);
  const r=s.actual||gResultsDefaultRect(s);
  s.preferred=gResultsClampRect({left:e.clientX-v.left-g.offsetX,top:e.clientY-v.top-g.offsetY,width:r.width,height:r.height},v.width,v.height);
  gResultsApplyRect(s);
 }
 e.preventDefault();e.stopPropagation();
}
function gResultsEndGesture(e,cancel=false){
 const s=gResultsWindow,g=s?.gesture;if(!g||(e&&e.pointerId!==g.id))return;
 // Clear first: releasePointerCapture can synchronously dispatch lostpointercapture.
 s.gesture=null;s.dock.classList.remove('g-results-gesturing');s.view.classList.remove('g-results-docking');
 if(cancel){
  s.preferred=g.preferred;s.dockHeight=g.dockHeight;
  gResultsSetMode(g.from);gResultsApplyRect(s);gResultsApplyDockHeight(s);gResultsRedraw();
 }else if(g.active&&g.drop&&g.kind==='move')gResultsSetMode('dock');
 try{if(s.center.hasPointerCapture(g.id))s.center.releasePointerCapture(g.id)}catch(_){}
 if(e){e.preventDefault();e.stopPropagation()}
}
function gResultsWorkspaceKey(e,kind){
 const s=gResultsWindow;if(!s||s.expanded)return;
 const step=e.shiftKey?32:8,deltas={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]},d=deltas[e.key];
 if(!d)return;
 if(kind==='move'&&s.mode==='float'){
  const r=s.actual||gResultsDefaultRect(s),v=gResultsViewport(s);
  s.preferred=gResultsClampRect({...r,left:r.left+d[0],top:r.top+d[1]},v.width,v.height);gResultsApplyRect(s);
 }else if(kind==='resize'){
  if(s.mode==='float')gResultsResizeFloating(s,s.actual||gResultsDefaultRect(s),d[0],d[1]);
  else if(d[1]){s.dockHeight=Math.max(150,Math.min(gResultsMaxDockHeight(s),s.dock.getBoundingClientRect().height-d[1]));gResultsApplyDockHeight(s);gResultsRedraw()}
  else return;
 }else return;
 e.preventDefault();e.stopPropagation();
}
function gBindResultsWorkspace(){
 if(gResultsWindow)return;
 const dock=ge('gResultDock'),center=dock?.parentElement,view=center?.querySelector?.('.g-view'),handle=ge('gResultsHandle'),placement=ge('gResultsPlacement'),configure=ge('gResultsConfigure'),expand=ge('gExpandResults'),resize=ge('gResultsResize');
 if(!dock||!view?.appendChild||!center?.appendChild||!handle?.addEventListener||!resize?.addEventListener||!placement||!configure||!expand)return;
 const s=gResultsWindow={dock,center,view,handle,placement,configure,expand,resize,chart:ge('gChart'),plot:ge('gPlotPanel'),titlebar:ge('gResultsTitlebar')||handle,
  mode:'dock',expanded:false,config:{dock:true,float:false},preferred:null,actual:null,dockHeight:null,gesture:null};
 placement.onclick=gResultsTogglePlacement;
 configure.onclick=()=>{s.config[s.mode]=!s.config[s.mode];gResultsSyncChrome(s)};
 expand.onclick=gResultsExpand;
 s.titlebar.addEventListener('pointerdown',e=>{const b=e.target.closest?.('button');if(!b||b===handle)gResultsBeginGesture(e,'move')});
 // Enter/Space toggles placement without requiring a drag; mouse click is inert.
 handle.addEventListener('click',e=>{if(e.detail===0)gResultsTogglePlacement()});
 handle.addEventListener('keydown',e=>gResultsWorkspaceKey(e,'move'));
 resize.addEventListener('pointerdown',e=>gResultsBeginGesture(e,'resize'));
 resize.addEventListener('keydown',e=>gResultsWorkspaceKey(e,'resize'));
 // Do not let chart or configuration shortcuts manipulate the model behind the panel.
 dock.addEventListener('keydown',e=>e.stopPropagation());
 dock.addEventListener('contextmenu',e=>{if(e.target===handle||handle.contains(e.target)||e.target===resize)e.preventDefault()});
 center.addEventListener('lostpointercapture',e=>gResultsEndGesture(e,true));
 document.addEventListener('pointermove',gResultsMoveGesture,true);
 document.addEventListener('pointerup',e=>gResultsEndGesture(e),true);
 document.addEventListener('pointercancel',e=>gResultsEndGesture(e,true),true);
 document.addEventListener('keydown',e=>{if(s.gesture&&e.key==='Escape'){gResultsEndGesture(null,true);e.preventDefault();e.stopImmediatePropagation()}},true);
 const changed=()=>{gResultsApplyRect(s);gResultsApplyDockHeight(s)};
 if(typeof ResizeObserver==='function'){
  s.observer=new ResizeObserver(changed);s.observer.observe(view);s.observer.observe(center);
 }else if(typeof window!=='undefined')window.addEventListener('resize',changed);
 if(typeof MutationObserver==='function'){
  s.plotObserver=new MutationObserver(gResultsSyncChart);
  if(s.chart)s.plotObserver.observe(s.chart,{attributes:true,attributeFilter:['viewBox']});
  if(s.plot)s.plotObserver.observe(s.plot,{attributes:true,attributeFilter:['class']});
 }
 gResultsSyncChrome(s);
}
