"use strict";
/* Presentation-only notification service. Solver messages remain unmodified in
   the result objects; the UI adds a stable issue family and suggested action.
   Session history is separate from model JSON and the per-model solver log. */
const gNoticeLimits={entries:100};
let gNoticeHistory=[],gNoticeSequence=0,gNoticeCurrent=null,gNoticeDialog=null,gNoticeFocus=null;
const gNoticeFamilies={
 'MW-INPUT-00':['Input','Review the selected object and the units or allowed range in its properties.'],
 'MW-INPUT-01':['Input','Check the entered coordinates, dimensions and numeric bounds.'],
 'MW-LIMIT-01':['Model limit','Reduce the number of objects or samples before retrying.'],
 'MW-GEOM-01':['Geometry','Review vertices or anchors; remove duplicates and intersecting edges.'],
 'MW-SOL-00':['Solver','Open Check model and review the solver log before retrying.'],
 'MW-SOL-01':['Solver · singularity','Avoid the rank-deficient configuration or reduce the motion range; use Check model and inspect the last returned frame.'],
 'MW-SOL-07':['Solver · branch event','Inspect branch-event positions in Diagnostics. Use Strict for force analysis; missing derivatives are intentional.'],
 'MW-SOL-02':['Solver · assembly','Inspect joint anchors and initial positions; Assemble before rerunning.'],
 'MW-SOL-03':['Solver · motion','Check assembly DOF and independent motion drivers in Analysis setup.'],
 'MW-SOL-04':['Solver · integration','Review duration, loads, stiffness and controller gains; adjust the setup and rerun.'],
 'MW-SOL-05':['Solver · continuation','Reduce the motion excursion or step size; inspect the last returned configuration.'],
 'MW-SOL-06':['Solver · mass','Set positive mass and centroidal inertia for each active moving body.'],
 'MW-JSON-00':['JSON import','Validate the assembly JSON, correct the specific issue, then import again.'],
 'MW-CAD-00':['DXF exchange','Review the file, units and preview; confirm only supported entities before importing.'],
 'MW-CONTACT-00':['Contact','Check active bodies, proxy dimensions and contact parameters.'],
 'MW-CLEAR-00':['Clearance','Review the selected bodies and available configurations, then scan again.'],
 'MW-STUDY-00':['Design study','Review the parameter bounds and inspect the returned cases before applying a value.'],
 'MW-RESULT-00':['Results','Check that the required result channel and a valid solution are available.'],
 'MW-TRN-00':['Transmission','Check the two distinct joint targets, signed ratio/phase or cam profile. Assemble and verify independent motion drivers before Run.'],
 'MW-FORCE-00':['Force analysis','Review the model inputs and valid calculated frames before measuring forces.'],
 'MW-ENG-00':['Engineering setup','Check the affected joint, body or load settings and the allowed input range.'],
 'MW-ASSET-00':['Appearance','Review the local outline and color values; apply only a valid asset.'],
 'MW-WORKSPACE-00':['Workspace','Review the selected command and its requirements.'],
 'MW-CANCEL-00':['Operation','No further action is needed unless you want to retry.'],
 'MW-STATUS-00':['Workspace','']
};
function gNoticeNormalize(state,message,source='workspace'){
 const detail=String(message?.message??message??'').trim()||'No additional detail available.';
 const s=String(state||'Ready').toLowerCase(),src=String(source||'workspace').toLowerCase();
 let severity=s==='failed'||s==='error'?'error':s==='stopped'||s==='warning'?'warning':s==='complete'||s==='ok'||s==='success'?'success':s==='calculating'||s==='working'||s==='busy'?'busy':s==='canceled'||s==='cancelled'?'canceled':'info';
 // Cancellation is not a failed solve; only recognize the explicit state/wording.
 if(severity==='info'&&(/^(?:calculation |workspace mapping |scan |active gesture |operation |run )?cancel(?:ed|led)\b/i.test(detail)||/\bcancel(?:ed|led)\.$/i.test(detail)))severity='canceled';
 let code='MW-STATUS-00';
 if(severity==='canceled')code='MW-CANCEL-00';
 else if(severity==='error'||severity==='warning'){
  const specific={json:'MW-JSON-00',cad:'MW-CAD-00',contact:'MW-CONTACT-00',clearance:'MW-CLEAR-00',study:'MW-STUDY-00',engineering:'MW-ENG-00',transmission:'MW-TRN-00',force:'MW-FORCE-00',asset:'MW-ASSET-00',results:'MW-RESULT-00',solver:'MW-SOL-00',assembly:'MW-SOL-00',input:'MW-INPUT-00'};
  code=specific[src]||'MW-WORKSPACE-00';
  // Solver issue families use the actual observed message, never infer a
  // specific numerical failure merely from a generic validation exception.
  if(src==='solver'||src==='assembly'){
   if(/positive mass and centroidal inertia/i.test(detail))code='MW-SOL-06';
   else if(/Completed .*verified simple branch intersection/i.test(detail))code='MW-SOL-07';
   else if(/near[- ]singular|rank (?:changed|lost|loss)|lost rank|singular constraint/i.test(detail))code='MW-SOL-01';
   else if(/unclosed|cannot be assembled|start targets cannot|position projection failed/i.test(detail))code='MW-SOL-02';
   else if(/driver|fully prescribed|motion not uniquely constrained|assign.*motion/i.test(detail))code='MW-SOL-03';
   else if(/integration|time[- ]step|time interval|nonfinite state|velocity projection|acceleration constraints/i.test(detail))code='MW-SOL-04';
   else if(/no converged solution|configuration step|continuation|large step/i.test(detail))code='MW-SOL-05';
  }else if(src==='workspace'||src==='input'){
   if(/limit(?: reached|:)|exceeds? (?:the |maximum )?\d/i.test(detail))code='MW-LIMIT-01';
   else if(/profile (?:vertices|edges|area)|vertices must|anchor.*different|link length is too small/i.test(detail))code='MW-GEOM-01';
   else if(/enter |invalid coordinates|invalid property|finite value|choose a distinct/i.test(detail))code='MW-INPUT-01';
   else if(/(^|\b)(?:unclosed constraints|cannot drag an unclosed assembly)\b/i.test(detail))code='MW-SOL-02';
  }
 }
 const [category,action]=gNoticeFamilies[code];
 const label={error:'Error',warning:'Warning',success:'Complete',busy:'Working',canceled:'Canceled',info:state==='Edited'?'Edited':'Ready'}[severity];
 const summary=detail.split(/\r?\n/).find(x=>x.trim()).trim();
 return {severity,label,category,code,summary,detail,action,source:src,state:String(state||'Ready')};
}
function gNoticeRecord(record){
 const last=gNoticeHistory.at(-1),now=new Date().toISOString();
 if(last&&['severity','code','detail','source','state'].every(k=>last[k]===record[k])){
  last.count++;last.time=now;gNoticeUpdateTrigger();if(gNoticeDialog?.open)gNoticeRenderHistory();return last;
 }
 const entry={...record,id:++gNoticeSequence,count:1,time:now};
 gNoticeHistory.push(entry);if(gNoticeHistory.length>gNoticeLimits.entries)gNoticeHistory.shift();
 gNoticeUpdateTrigger();
 if(gNoticeDialog?.open)gNoticeRenderHistory();
 return entry;
}
function gNoticeProblems(){return gNoticeHistory.filter(x=>x.severity==='error'||x.severity==='warning').length}
function gNoticeUpdateTrigger(){
 if(typeof document==='undefined')return;
 const button=document.getElementById('gMessages');if(!button)return;
 const count=gNoticeProblems(),label='Messages'+(count?' · '+count:'');
 if(button.textContent!==label)button.textContent=label;
 button.dataset.problems=String(count);button.setAttribute('aria-label','Review messages'+(count?', '+count+' problem entries':''));
}
function gNoticePublish(state,message,source='workspace'){
 const n=gNoticeNormalize(state,message,source);gNoticeCurrent=gNoticeRecord(n);
 const status=document.getElementById('gStatus'),notice=document.getElementById('gNotice');if(!status||!notice)return n;
 if(status.textContent!==n.label)status.textContent=n.label;
 status.dataset.severity=n.severity;status.dataset.code=n.code;
 status.title=n.category+' · '+n.code;
 if(notice.textContent!==n.summary)notice.textContent=n.summary;
 notice.title=n.detail+(n.action?'\nNext: '+n.action:'');
 notice.setAttribute('aria-live','polite');notice.setAttribute('aria-atomic','true');
 const bar=status.parentElement;
 if(bar){
  bar.className='g-status '+(n.severity==='success'?'ok':n.severity==='error'?'error':n.severity==='warning'?'warning':'');
  if(bar.dataset)bar.dataset.severity=n.severity;
 }
 return n;
}
// Dialog-local status retains its existing data-state API; only actionable
// warnings/errors/cancellations enter shared history, never keystroke updates.
function gNoticeInline(el,message,state='',source='workspace'){
 if(!el)return null;
 if(!message){el.textContent='';el.dataset.state='';el.dataset.severity='';delete el.dataset.code;el.title='';return null}
 const n=gNoticeNormalize(state||'Ready',message,source),problem=['error','warning','canceled'].includes(n.severity);
 el.dataset.state=state;el.dataset.severity=n.severity;el.dataset.code=n.code;
 const caption=problem&&n.severity!=='canceled'?n.label+' · '+n.code+'\n'+n.detail:n.detail;
 if(el.textContent!==caption)el.textContent=caption;
 el.title=n.action?n.action:'';
 el.setAttribute('aria-live','polite');el.setAttribute('aria-atomic','true');
 if(problem)gNoticeRecord(n);
 return n;
}
function gNoticeHistoryText(entries=gNoticeHistory){
 return entries.map(e=>e.time+' ['+e.label+' · '+e.code+' · '+e.category+']'+(e.count>1?' ×'+e.count:'')+'\n'+e.detail+(e.action?'\nNext: '+e.action:'')).join('\n\n');
}
function gNoticeRenderedEntries(){
 const filter=document.getElementById('gMessageFilter')?.value||'all';
 return gNoticeHistory.filter(e=>filter==='all'||filter==='problems'&&['error','warning'].includes(e.severity)||filter===e.severity);
}
function gNoticeRenderHistory(){
 const list=document.getElementById('gMessageHistory');if(!list)return;
 const entries=gNoticeRenderedEntries(),summary=document.getElementById('gMessageCount');
 summary.textContent=entries.length+' of '+gNoticeHistory.length+' entries · '+gNoticeProblems()+' problems';
 const openIds=new Set([...list.querySelectorAll('details[open]')].map(e=>Number(e.dataset.id)));
 list.replaceChildren();
 if(!entries.length){const p=document.createElement('p');p.className='g-message-empty';p.textContent='No messages match this filter.';list.append(p);return}
 const newest=entries.at(-1).id;
 for(const e of entries.slice().reverse()){
  const item=document.createElement('details');item.className='g-message-entry';item.dataset.id=String(e.id);item.dataset.severity=e.severity;
  item.open=openIds.has(e.id)||e.id===newest&&['warning','error'].includes(e.severity);
  const row=document.createElement('summary'),badge=document.createElement('span'),caption=document.createElement('span'),time=document.createElement('time');
  badge.className='g-message-level';badge.textContent=e.label;
  caption.className='g-message-caption';caption.textContent=e.summary+(e.count>1?'  ×'+e.count:'');
  time.dateTime=e.time;time.textContent=new Date(e.time).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'});
  row.append(badge,caption,time);item.append(row);
  const detail=document.createElement('div');detail.className='g-message-detail';
  const tag=document.createElement('div');tag.className='g-message-code';tag.textContent=e.code+' · '+e.category;
  const raw=document.createElement('pre');raw.textContent=e.detail;detail.append(tag,raw);
  if(e.action){const next=document.createElement('p');next.textContent='Next: '+e.action;detail.append(next)}
  item.append(detail);list.append(item);
 }
}
async function gNoticeCopyHistory(){
 const content=gNoticeHistoryText(gNoticeRenderedEntries()),status=document.getElementById('gMessageFeedback'),manual=document.getElementById('gMessageManual');
 if(!content){status.textContent='No messages to copy.';return}
 try{await navigator.clipboard.writeText(content);manual.hidden=true;status.textContent='Copied filtered message history.'}
 catch{manual.hidden=false;manual.value=content;manual.focus();manual.select();status.textContent='Text selected. Press Ctrl+C to copy.'}
}
function gNoticeOpen(){
 if(gNoticeDialog?.open)return;
 gNoticeFocus=document.activeElement;
 if(!gNoticeDialog){
  const d=document.createElement('dialog');d.id='gMessageDialog';d.className='g-message-dialog';d.setAttribute('aria-labelledby','gMessageTitle');
  d.innerHTML='<header><div><h2 id="gMessageTitle">Messages</h2><p>Session diagnostics · original details and suggested actions</p></div><button type="button" id="gMessageClose" aria-label="Close messages">×</button></header><div class="g-message-tools"><label for="gMessageFilter">Show</label><select id="gMessageFilter"><option value="all">All messages</option><option value="problems">Errors and warnings</option><option value="error">Errors</option><option value="warning">Warnings</option></select><span id="gMessageCount"></span></div><div id="gMessageHistory" class="g-message-history"></div><textarea id="gMessageManual" hidden readonly aria-label="Selected message history"></textarea><footer><span id="gMessageFeedback" role="status" aria-live="polite">Newest first · session only</span><button type="button" id="gMessageCopy">Copy</button><button type="button" id="gMessageDownload">Download log</button></footer>';
  document.body.appendChild(d);gNoticeDialog=d;
  document.getElementById('gMessageClose').onclick=()=>d.close();
  document.getElementById('gMessageFilter').onchange=()=>{document.getElementById('gMessageManual').hidden=true;gNoticeRenderHistory()};
  document.getElementById('gMessageCopy').onclick=gNoticeCopyHistory;
  document.getElementById('gMessageDownload').onclick=()=>{const txt=gNoticeHistoryText(gNoticeRenderedEntries());if(txt)gDownload('mechanism-messages.txt',txt,'text/plain;charset=utf-8')};
  d.addEventListener('keydown',e=>e.stopPropagation());d.addEventListener('keyup',e=>e.stopPropagation());d.addEventListener('close',()=>{if(gNoticeFocus?.isConnected)gNoticeFocus.focus?.({preventScroll:true})});
 }
 document.getElementById('gMessageFilter').value='all';document.getElementById('gMessageManual').hidden=true;document.getElementById('gMessageFeedback').textContent='Newest first · session only';
 gNoticeRenderHistory();gNoticeDialog.showModal();
}
function gBindNotices(){
 if(typeof document==='undefined')return;
 const button=document.getElementById('gMessages');if(button){button.onclick=gNoticeOpen;gNoticeUpdateTrigger()}
}
gBindNotices();
