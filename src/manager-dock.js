"use strict";
/* Single left task manager. The registered editor element is moved, never
   cloned. A background task retains its draft, handlers and scroll position.
   Floating charts stay independent from the task manager. */
const gManagerTasks=new Map();
let gManagerActive='',gManagerReady=false,gManagerResize=null;
function gManagerCanDock(s){return gManagerReady&&s?.element&&!s.id.startsWith('canvas-plot-')}
function gManagerDefaultDock(s){return gManagerCanDock(s)&&!['plot','comparison'].includes(s.id)}
function gManagerIsDocked(s){return !!s?.docked&&gManagerReady}
function gManagerTitle(entry){
 const s=entry.popup;
 return (s?.handle?.textContent||s?.element?.getAttribute('aria-label')||entry.element?.getAttribute('aria-label')||entry.title||'Task').trim();
}
function gManagerSync(){
 if(!gManagerReady)return;
 const open=[...gManagerTasks.values()].filter(t=>t.popup?!t.element.hidden:!!t.element.open);
 if(!open.some(t=>t.id===gManagerActive))gManagerActive=open.at(-1)?.id||'';
 for(const t of gManagerTasks.values())t.element.classList.toggle('mw-manager-inactive',t.id!==gManagerActive);
 const sel=ge('gManagerTask'),signature=open.map(t=>t.id+'\x1f'+gManagerTitle(t)).join('\x1e');
 if(sel.dataset.signature!==signature){sel.innerHTML=open.map(t=>'<option value="'+gEsc(t.id)+'">'+gEsc(gManagerTitle(t))+'</option>').join('');sel.dataset.signature=signature}
 sel.value=gManagerActive;sel.disabled=!open.length;
 const active=gManagerTasks.get(gManagerActive);
 ge('gManagerEmpty').hidden=!!active;ge('gManagerHost').hidden=!active;ge('gManagerFloat').hidden=!active?.popup;
 for(const id of ['gTasksTab','gTasksTab2','gTasksTab3']){
  const el=ge(id);if(!el)continue;el.textContent='Tasks'+(open.length?' ('+open.length+')':'');
  el.setAttribute('aria-label','Tasks'+(open.length?' · '+open.length+' open':''));
 }
}
function gManagerActivate(id){
 const t=gManagerTasks.get(id);if(!t||t.popup&&t.element.hidden||!t.popup&&!t.element.open)return false;
 gManagerActive=id;gManagerSync();gSetSidebar('tasks');return true;
}
function gManagerRegisterPopup(s){
 if(!gManagerCanDock(s))return;
 s.docked=gManagerDefaultDock(s);
 const actions=s.header?.querySelector('.g-popup-actions');
 if(actions&&document.createElement){
  const b=document.createElement('button');b.type='button';b.className='mw-dock-switch';b.title='Dock in task manager';b.setAttribute('aria-label',b.title);
  b.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="4" width="14" height="12"/><path d="M8 4v12M11 10H5m3-3-3 3 3 3"/></svg>';
  b.onclick=()=>gManagerDockPopup(s);actions.insertBefore(b,s.close?.parentElement===actions?s.close:null);s.dockButton=b;
 }
}
function gManagerWindowOpen(s){
 if(!gManagerIsDocked(s))return false;
 if(s.element.parentElement!==ge('gManagerHost'))ge('gManagerHost').appendChild(s.element);
 s.element.classList.add('mw-manager-pane');s.actual=null;
 gManagerTasks.set(s.id,{id:s.id,element:s.element,popup:s});
 gManagerActivate(s.id);return true;
}
function gManagerRemove(id,returnTree=true){
 const t=gManagerTasks.get(id);if(!t)return;
 gManagerTasks.delete(id);t.element.classList.remove('mw-manager-inactive');
 if(gManagerActive===id){gManagerActive='';gManagerSync();if(returnTree&&gSideMode==='tasks'&&!gManagerActive)gSetSidebar('objects',gSideHidden)}
 else gManagerSync();
}
function gManagerWindowClosed(s){if(gManagerIsDocked(s))gManagerRemove(s.id)}
function gManagerDockPopup(s){
 if(!gManagerCanDock(s))return false;
 if(gPopupGesture?.s===s)gPopupEndGesture(null,true);
 s.docked=true;s.minimized=false;s.expanded=false;gPopupChrome(s);
 if(s.element.hidden)return gPopupOpen(s.id);
 return gManagerWindowOpen(s);
}
function gManagerFloatPopup(s){
 if(!gManagerIsDocked(s)||!gPopupView)return false;
 s.docked=false;s.minimized=false;s.expanded=false;s.element.classList.remove('mw-manager-pane','mw-manager-inactive');
 gPopupView.appendChild(s.element);gManagerRemove(s.id);gPopupChrome(s);gPopupApply(s);gPopupBringFront(s.id);return true;
}
function gManagerShowTree(){gSetSidebar('objects')}
function gManagerMinimize(s){if(!gManagerIsDocked(s))return false;gManagerShowTree();return true}
function gManagerForeground(s){
 return !gManagerIsDocked(s)||gManagerActive===s.id&&gSideMode==='tasks'&&!gSideHidden;
}
// Native non-modal dialogs share the same host while preserving their native
// close event and caller-owned rendering. Wide transactional dialogs remain modal.
function gDockDialogOpen(d,title){
 if(!gManagerReady||!d||typeof d.show!=='function')return false;
 const id='dialog:'+d.id;
 if(d.open&&!d.hasAttribute('data-mw-dock-dialog'))return false;
 if(!d.hasAttribute('data-mw-dock-dialog')){
  d.setAttribute('data-mw-dock-dialog','');d.classList.add('g-docked-dialog','mw-manager-pane');
  d.addEventListener('close',()=>{if(!d.open)gManagerRemove(id)});
  d.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();d.close()}});
 }
 if(d.parentElement!==ge('gManagerHost'))ge('gManagerHost').appendChild(d);
 d.classList.remove('mw-manager-inactive');if(!d.open)d.show();
 gManagerTasks.set(id,{id,element:d,title:title||d.id});gManagerActivate(id);return true;
}
function gDockDialogClose(d){if(!d?.open)return false;d.close();gManagerRemove('dialog:'+d.id);return true}
function gManagerModelLoaded(){
 if(!gManagerReady)return;
 for(const t of [...gManagerTasks.values()]){if(t.popup)gPopupClose(t.id);else gDockDialogClose(t.element)}
 gManagerActive='';gManagerSync();if(gSideMode==='tasks')gSetSidebar('objects',gSideHidden);
}
function gManagerWidth(width){
 const layout=ge('gObjectsDock').parentElement,limit=Math.max(270,Math.min(520,layout.clientWidth-420||520)),w=Math.round(Math.max(270,Math.min(limit,width)));
 layout.style.setProperty('--manager-width',w+'px');ge('gManagerDivider').setAttribute('aria-valuenow',String(w));return w;
}
function gBindManagerDock(){
 const host=ge('gManagerHost');if(!host||host.nodeType!==1||!host.appendChild)return false;
 gManagerReady=true;
 for(const id of ['gTasksTab','gTasksTab2','gTasksTab3'])ge(id).onclick=()=>{gManagerSync();gSetSidebar('tasks')};
 ge('gObjectsTab3').onclick=gManagerShowTree;ge('gPropertiesTab3').onclick=()=>gSetSidebar('properties');
 ge('gCollapseSide3').onclick=()=>{gSetSidebar('tasks',true);gDraw()};
 ge('gManagerTask').onchange=e=>gManagerActivate(e.target.value);
 ge('gManagerFloat').onclick=()=>gManagerFloatPopup(gManagerTasks.get(gManagerActive)?.popup);
 ge('gManagerBack').onclick=gManagerShowTree;ge('gManagerEmptyTree').onclick=gManagerShowTree;
 const h=ge('gManagerDivider'),layout=ge('gObjectsDock').parentElement;
 const width=()=>[ge('gObjectsDock'),ge('gPropertiesDock'),ge('gTasksDock')].find(e=>!e.classList.contains('hidden'))?.getBoundingClientRect().width||340;
 const end=(e,cancel=false)=>{if(!gManagerResize||e&&e.pointerId!==gManagerResize.id)return;const g=gManagerResize;gManagerResize=null;if(cancel)gManagerWidth(g.width);try{if(h.hasPointerCapture(g.id))h.releasePointerCapture(g.id)}catch{}layout.classList.remove('mw-manager-resizing')};
 h.addEventListener('pointerdown',e=>{if(e.button!==0||gManagerResize)return;e.preventDefault();gManagerResize={id:e.pointerId,x:e.clientX,width:width()};layout.classList.add('mw-manager-resizing');try{h.setPointerCapture(e.pointerId)}catch{}});
 h.addEventListener('pointermove',e=>{if(gManagerResize?.id===e.pointerId){e.preventDefault();gManagerWidth(gManagerResize.width+e.clientX-gManagerResize.x)}});
 h.addEventListener('pointerup',e=>end(e));h.addEventListener('pointercancel',e=>end(e,true));h.addEventListener('lostpointercapture',e=>end(e,true));
 h.addEventListener('dblclick',()=>{layout.style.removeProperty('--manager-width');h.setAttribute('aria-valuenow',String(Math.round(width())))});
 h.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();gManagerWidth(width()+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?32:12))}else if(e.key==='Escape'&&gManagerResize)end(null,true)});
 globalThis.addEventListener?.('blur',()=>end(null,true));gManagerSync();return true;
}
