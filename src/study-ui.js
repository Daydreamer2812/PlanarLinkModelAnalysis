"use strict";
/* Desktop-style study dialog. Run one independent case per event-loop turn so
   the UI can paint progress and cancel between cases; solver calls are sync. */
let gStudyBound=null;
function gBindStudy(){
 const opener=document.getElementById('gStudy');
 if(!opener||gStudyBound===opener)return;
 gStudyBound=opener;let open=null;
 opener.addEventListener('click',()=>{if(!open)open=gInitStudy(opener);open()});
}
function gInitStudy(opener){
 const dlg=document.createElement('dialog');dlg.id='gStudyDialog';dlg.className='g-study-dialog';dlg.setAttribute('aria-labelledby','gStudyTitle');
 dlg.innerHTML=`
  <header class="g-study-header"><div><h2 id="gStudyTitle">Design study</h2><p>Evaluate one parameter across independent copies of the assembly.</p></div><button type="button" id="gStudyClose" aria-label="Close design study" title="Close (Esc)">×</button></header>
  <div class="g-study-body">
   <form class="g-study-controls" id="gStudyForm">
    <div class="g-study-parameter"><label for="gStudyParam">Parameter</label><select id="gStudyParam"></select></div>
    <div><label for="gStudyStart">From</label><input type="number" id="gStudyStart" step="any" required></div>
    <div><label for="gStudyEnd">To</label><input type="number" id="gStudyEnd" step="any" required></div>
    <div><label for="gStudyCount">Cases</label><input type="number" id="gStudyCount" min="2" max="${gStudyLimits.cases}" step="1" value="7" required></div>
    <div><label for="gStudySamples">Samples per case</label><input type="number" id="gStudySamples" min="2" max="${gStudyLimits.frames}" step="1" required></div>
    <div><label for="gStudyMode">Analysis mode</label><select id="gStudyMode"><option value="model">Model setting</option><option value="kinematics">Kinematics</option><option value="quasistatic">Quasi-static</option><option value="inverse">Inverse dynamics</option><option value="forward">Forward dynamics</option><option value="auto">Automatic</option></select></div>
    <div class="g-study-note" id="gStudyParamNote"></div>
    <div class="g-study-actions"><label class="g-study-check"><input type="checkbox" id="gStudySVD" checked> Jacobian SVD</label><button type="submit" class="primary" id="gStudyRun">Run study</button><button type="button" id="gStudyCancel" disabled>Cancel run</button></div>
   </form>
   <div class="g-study-progress"><progress id="gStudyProgress" value="0" max="1" aria-label="Study completion"></progress><span id="gStudyStatus" role="status" aria-live="polite">Ready</span></div>
   <section class="g-study-results" aria-labelledby="gStudyTableTitle">
    <div class="g-study-result-header"><h3 id="gStudyTableTitle">Case results</h3><span id="gStudyResultSummary">No study yet</span><label class="g-study-view" for="gStudyView">Columns <select id="gStudyView"><option value="overview">Overview</option><option value="motion">Motion</option><option value="loads">Loads</option><option value="servo">PD servos</option><option value="numeric">Numerical</option><option value="all">All metrics</option></select></label></div>
    <div class="g-study-trend"><div class="g-study-trend-header"><label for="gStudyMetric">Compare metric</label><select id="gStudyMetric"><option value="probeStrokeX">Probe X stroke</option><option value="probeStrokeY">Probe Y stroke</option><option value="probeTravel">Probe path length</option><option value="minDrivenRatio">Min augmented SVD ratio</option><option value="minPhysicalRatio">Min physical SVD ratio</option><option value="minPivot">Min scaled pivot</option><option value="peakRotaryEffort">Peak total rotary effort</option><option value="peakLinearEffort">Peak total linear effort</option><option value="peakReaction">Peak ideal reaction</option><option value="peakJointLoad">Peak transmitted joint force</option><option value="peakPinPressure">Peak nominal pin pressure</option><option value="peakServoLinearEffort">Peak delivered servo force</option><option value="peakServoRotaryEffort">Peak delivered servo torque</option><option value="peakServoLinearError">Peak servo linear error</option><option value="peakServoRotaryError">Peak servo angular error</option><option value="servoClippedSampleFraction">Fraction of clipped servo samples</option><option value="runtimeMs">Runtime</option></select><span>● Complete &nbsp; ○ Partial</span></div><svg class="g-study-chart" id="gStudyTrend" viewBox="0 0 920 166" role="group" aria-label="Study metric trend"></svg></div>
    <div class="g-study-table-wrap" tabindex="0" aria-label="Sortable study results"><table class="g-study-table"><thead id="gStudyHead"></thead><tbody id="gStudyRows"></tbody></table><p class="g-study-empty" id="gStudyEmpty">Run a parameter range to compare independent cases. Click column headings to sort.</p></div>
    <div class="g-study-detail" id="gStudyDetail" aria-live="polite">Select a case to inspect solver messages.</div>
    <p class="g-study-note">Metrics use returned samples, not continuous extrema. Partial cases describe only the successfully computed region; gaps are not interpolated. Effort and reaction peaks are blank unless all relevant target values are identifiable. Force and moment are never combined.</p>
   </section>
  </div>
  <footer class="g-study-footer"><span id="gStudyModelLabel"></span><div><button type="button" id="gStudyApply" disabled title="Apply only this case's parameter to the model; undo is available">Apply selected value</button><button type="button" id="gStudyExport" disabled>Export CSV…</button></div></footer>`;
 document.body.append(dlg);
 const el=id=>dlg.querySelector('#'+id),form=el('gStudyForm'),param=el('gStudyParam'),from=el('gStudyStart'),to=el('gStudyEnd'),count=el('gStudyCount'),samples=el('gStudySamples'),mode=el('gStudyMode'),svd=el('gStudySVD'),run=el('gStudyRun'),cancel=el('gStudyCancel'),progress=el('gStudyProgress'),status=el('gStudyStatus'),head=el('gStudyHead'),rows=el('gStudyRows'),empty=el('gStudyEmpty'),detail=el('gStudyDetail'),summary=el('gStudyResultSummary'),apply=el('gStudyApply'),exp=el('gStudyExport'),metric=el('gStudyMetric'),chart=el('gStudyTrend'),tableView=el('gStudyView');
 const setStatus=(message,state='')=>{if(typeof gNoticeInline==='function')gNoticeInline(status,message,state,'study');else status.textContent=message};
 let snapshot=null,baseline='',parameters=[],cases=[],selected=null,job=0,running=false,sortKey='value',sortDirection=1,runDefinition=null,runValues=[];
 const tableViews={overview:['value','status','valid','minDrivenRatio','probeStrokeX','peakRotaryEffort','peakLinearEffort'],motion:['value','status','valid','probeStrokeX','probeStrokeY','probeTravel'],loads:['value','status','mode','valid','peakRotaryEffort','peakLinearEffort','peakReaction','peakJointLoad','peakPinPressure'],servo:['value','status','valid','peakServoLinearEffort','peakServoRotaryEffort','peakServoLinearError','peakServoRotaryError','servoClippedSampleFraction'],numeric:['value','status','mode','valid','maxResidual','minDrivenRatio','minPhysicalRatio','minPivot','runtimeMs'],all:['value','status','mode','valid','maxResidual','minDrivenRatio','minPhysicalRatio','minPivot','probeStrokeX','probeStrokeY','probeTravel','peakRotaryEffort','peakLinearEffort','peakReaction','peakJointLoad','peakPinPressure','peakServoLinearEffort','peakServoRotaryEffort','peakServoLinearError','peakServoRotaryError','servoClippedSampleFraction','runtimeMs']};
 const visibleCols=()=>tableViews[tableView.value]||tableViews.overview;
 const shortNames={value:'Value',status:'Status',mode:'Analysis',valid:'Valid / req.',maxResidual:'Max closure',minDrivenRatio:'Min aug. σ ratio',minPhysicalRatio:'Min phys. σ ratio',minPivot:'Min pivot',probeStrokeX:'X stroke',probeStrokeY:'Y stroke',probeTravel:'Path length',peakRotaryEffort:'Peak rotary',peakLinearEffort:'Peak linear',peakReaction:'Peak reaction',peakJointLoad:'Peak joint load',peakPinPressure:'Peak pin pressure',peakServoLinearEffort:'Servo force',peakServoRotaryEffort:'Servo torque',peakServoLinearError:'Linear error',peakServoRotaryError:'Angular error',servoClippedSampleFraction:'Clipped sample fraction',runtimeMs:'Runtime'};
 const labels={kinematics:'Kinematic',inverse:'Inverse',quasistatic:'Quasi-static',forward:'Forward',auto:'Auto'};
 function getParam(){return parameters.find(p=>p.id===param.value)}
 function displayValue(n,key){
  if(!gStudyFinite(n))return '—';if(n===0)return '0';
  if(key==='runtimeMs')return n.toFixed(1);
  if(['maxResidual','minDrivenRatio','minPhysicalRatio','minPivot'].includes(key)||Math.abs(n)<1e-4||Math.abs(n)>=1e6)return n.toExponential(3);
  return Number(n.toPrecision(7)).toString();
 }
 function currentUnit(){return runDefinition?.unit||getParam()?.unit||''}
 function renderHead(){
  head.replaceChildren();const tr=document.createElement('tr');
  for(const key of visibleCols()){
   const [,longName,unit]=gStudyColumns.find(c=>c[0]===key),u=key==='value'?currentUnit():unit;
   const th=document.createElement('th'),b=document.createElement('button');b.type='button';b.title=longName+(u?' ('+u+')':'')+' — sort';
   b.textContent=shortNames[key]+(u&&u!=='1'?' ('+u+')':'')+(sortKey===key?(sortDirection>0?' ↑':' ↓'):'');th.setAttribute('scope','col');
   if(key===sortKey)th.setAttribute('aria-sort',sortDirection>0?'ascending':'descending');
   b.onclick=()=>{if(sortKey===key)sortDirection*=-1;else{sortKey=key;sortDirection=1}renderHead();renderRows();head.querySelectorAll('button')[visibleCols().indexOf(key)]?.focus({preventScroll:true})};th.append(b);tr.append(th);
  }head.append(tr);
 }
 function compare(a,b){const x=a[sortKey],y=b[sortKey];if(x==null||x==='')return y==null||y===''?a.index-b.index:1;if(y==null||y==='')return -1;return (typeof x==='number'&&typeof y==='number'?(x-y):String(x).localeCompare(String(y)))*sortDirection||a.index-b.index}
 function renderChart(){
  const focused=document.activeElement?.dataset?.studyPoint;
  chart.replaceChildren();
  const key=metric.value,[,label,unit]=gStudyColumns.find(c=>c[0]===key),W=920,H=166,L=76,R=18,T=18,B=38;
  const add=(tag,attrs={},content)=>{const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));if(content!==undefined)node.textContent=content;chart.append(node);return node};
  const pointCases=cases.filter(c=>(c.complete||c.status==='partial')&&gStudyFinite(c[key]));
  const nice=(lo,hi,n=4,nonnegative=false)=>{
   if(lo===hi){const d=lo===0?(key.includes('Ratio')||key==='minPivot'?1e-9:1):Math.max(Math.abs(lo)*.05,1e-300);lo-=d;hi+=d;if(nonnegative)lo=Math.max(0,lo)}
   const raw=(hi-lo)/n,base=10**Math.floor(Math.log10(raw)),step=base*[1,2,2.5,5,10].find(x=>x>=raw/base),a=Math.floor(lo/step)*step,b=Math.ceil(hi/step)*step;
   return {min:a,max:b,ticks:Array.from({length:Math.min(12,Math.round((b-a)/step)+1)},(_,i)=>a+i*step)};
  };
  if(!pointCases.length){add('text',{x:W/2,y:H/2,'text-anchor':'middle',class:'g-study-chart-empty'},cases.length?'Metric unavailable for the returned cases.':'Run a study to display the selected metric.');return}
  const xv=runValues.length?runValues:pointCases.map(c=>c.value),yv=pointCases.map(c=>c[key]);
  const inputRange=nice(Math.min(...xv),Math.max(...xv)),valueRange=nice(Math.min(...yv),Math.max(...yv),4,true);
  const x=v=>L+(W-L-R)*(v-inputRange.min)/(inputRange.max-inputRange.min),y=v=>H-B-(H-B-T)*(v-valueRange.min)/(valueRange.max-valueRange.min);
  const tick=v=>{if(v===0)return '0';return Math.abs(v)<1e-3||Math.abs(v)>=1e5?v.toExponential(1):String(Number(v.toPrecision(5)))};
  for(const v of valueRange.ticks){add('line',{x1:L,y1:y(v),x2:W-R,y2:y(v),class:'g-study-chart-grid'});add('text',{x:L-7,y:y(v)+3.7,'text-anchor':'end',class:'g-study-chart-tick'},tick(v))}
  for(const v of inputRange.ticks){add('line',{x1:x(v),y1:T,x2:x(v),y2:H-B,class:'g-study-chart-grid'});add('text',{x:x(v),y:H-B+15,'text-anchor':'middle',class:'g-study-chart-tick'},tick(v))}
  add('line',{x1:L,y1:T,x2:L,y2:H-B,class:'g-study-chart-axis'});add('line',{x1:L,y1:H-B,x2:W-R,y2:H-B,class:'g-study-chart-axis'});
  add('text',{x:L,y:11,class:'g-study-chart-label'},label+(unit?' ('+unit+')':''));add('text',{x:(L+W-R)/2,y:H-3,'text-anchor':'middle',class:'g-study-chart-label'},'Parameter value'+(currentUnit()?' ('+currentUnit()+')':''));
  const ordered=[...cases].sort((a,b)=>a.value-b.value||a.index-b.index);
  let previous=null;
  // A line joins only adjacent, COMPLETE samples. Partial and unavailable
  // cases break the line so no interpolation is implied through failed regions.
  for(const c of ordered){
   if(c.complete&&gStudyFinite(c[key])){if(previous&&Math.abs(c.index-previous.index)===1)add('line',{x1:x(previous.value),y1:y(previous[key]),x2:x(c.value),y2:y(c[key]),class:'g-study-chart-line'});previous=c}else previous=null;
  }
  for(const c of pointCases){
   const p=add('circle',{cx:x(c.value),cy:y(c[key]),r:selected===c?5:4.2,tabindex:0,role:'button','aria-pressed':selected===c?'true':'false','aria-label':'Case '+(c.index+1)+', '+displayValue(c.value,'value')+' '+c.unit+', '+label+' '+displayValue(c[key],key)+' '+unit+', '+c.status,'data-study-point':c.index,class:'g-study-point'+(c.complete?'':' partial')+(selected===c?' selected':'')});
   const tip=document.createElementNS('http://www.w3.org/2000/svg','title');tip.textContent=p.getAttribute('aria-label');p.append(tip);
   p.addEventListener('click',()=>choose(c));p.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(c)}});
  }
  if(focused!==undefined)chart.querySelector('[data-study-point="'+focused+'"]')?.focus({preventScroll:true});
 }
 function renderRows(){
  const focused=document.activeElement?.dataset?.caseIndex;
  rows.replaceChildren();empty.hidden=cases.length!==0;
  [...cases].sort(compare).forEach(c=>{
   const tr=document.createElement('tr');tr.classList.toggle('selected',selected===c);tr.onclick=()=>choose(c);
   for(const key of visibleCols()){
    const td=document.createElement('td');let value=c[key];
    if(key==='value'){const b=document.createElement('button');b.type='button';b.className='g-study-case';b.textContent=displayValue(value,key);b.dataset.caseIndex=String(c.index);b.setAttribute('aria-pressed',String(selected===c));b.setAttribute('aria-label','Inspect case '+(c.index+1)+': '+b.textContent+' '+c.unit);b.onclick=e=>{e.stopPropagation();choose(c,true)};td.append(b)}
    else if(key==='status'){td.textContent=value;td.classList.add('g-study-status','g-study-status-'+value)}
    else if(key==='mode')td.textContent=labels[value]||'—';
    else if(key==='valid')td.textContent=c.valid+'/'+(c.expected||'—');
    else td.textContent=displayValue(value,key);
    tr.append(td);
   }rows.append(tr);
  });
  if(focused!==undefined)rows.querySelector('[data-case-index="'+focused+'"]')?.focus({preventScroll:true});
  const complete=cases.filter(c=>c.complete).length;summary.textContent=cases.length?complete+' complete / '+cases.length+' evaluated':'No study yet';
  exp.disabled=!cases.length||running;apply.disabled=!selected?.complete||running;renderChart();
 }
 function choose(c,focus=false){
  selected=c;renderRows();detail.textContent='Case '+(c.index+1)+' · '+displayValue(c.value,'value')+' '+c.unit+' · '+(c.mode?labels[c.mode]+' · ':'')+c.message;
  if(focus)rows.querySelector('[data-case-index="'+c.index+'"]')?.focus({preventScroll:true});
 }
 function updateParam(){
  const p=getParam();if(!p)return;
  const v=p.value,delta=Math.abs(v)*.2||1;
  let a=Math.max(p.min,v-delta),b=Math.min(p.max,v+delta);
  if(a===b){a=p.min;b=p.max}
  from.min=to.min=String(p.min);from.max=to.max=String(p.max);
  from.value=String(Number(a.toPrecision(10)));to.value=String(Number(b.toPrecision(10)));
  el('gStudyParamNote').textContent='Current '+displayValue(v,'value')+' '+p.unit+'. '+p.note;
  if(!cases.length)renderHead();
 }
 function fillParameters(){
  param.replaceChildren();const groups=new Map();
  for(const p of parameters){
   if(!groups.has(p.group)){const g=document.createElement('optgroup');g.label=p.group;param.append(g);groups.set(p.group,g)}
   const opt=document.createElement('option');opt.value=p.id;opt.textContent=p.label+' ('+p.unit+')';groups.get(p.group).append(opt);
  }
  const preferred=parameters.find(p=>p.id.endsWith(':end'))||parameters.find(p=>p.id==='physics:duration');if(preferred)param.value=preferred.id;
  updateParam();
 }
 function setRunning(on){running=on;for(const x of [param,from,to,count,samples,mode,svd,run])x.disabled=on||(!parameters.length&&x===run);svd.disabled=on||typeof gRunDiagnostics!=='function';cancel.disabled=!on;renderRows()}
 function stopRun(msg){job++;setRunning(false);if(msg)setStatus(msg,'canceled')}
 function closeDialog(){if(running)stopRun('Canceled. Completed cases retained until close.');dlg.close()}
 function openDialog(){
  if(dlg.open)return;
  try{gStop();if(typeof gSpaceHeld!=='undefined'){gSpaceHeld=false;gSpaceUsed=false};snapshot=gStudyClone(gm);baseline=JSON.stringify(gm);parameters=gStudyParameters(snapshot)}
  catch(e){gTell('Failed','Cannot create design study: '+e.message,'study');return}
  cases=[];selected=null;runDefinition=null;runValues=[];sortKey='value';sortDirection=1;setRunning(false);
  progress.max=1;progress.value=0;setStatus('Ready · maximum '+gStudyLimits.cases+' cases');detail.textContent='Select a case to inspect solver messages.';
  samples.value=String(Math.min(snapshot.drive.steps,gStudyLimits.frames));count.value='7';mode.value='model';svd.checked=typeof gRunDiagnostics==='function';svd.disabled=typeof gRunDiagnostics!=='function';
  const b=snapshot.bodies.find(b=>b.id===snapshot.probe),p=snapshot.probeLocal;el('gStudyModelLabel').textContent=snapshot.name+' · '+(b?'Probe: '+b.name+(Array.isArray(p)?' ('+displayValue(p[0],'value')+', '+displayValue(p[1],'value')+' mm)':snapshot.probeMarker?' / '+snapshot.probeMarker:'/ origin'):'No active probe');
  fillParameters();renderHead();renderRows();dlg.showModal();param.focus();
 }
 param.onchange=updateParam;metric.onchange=renderChart;tableView.onchange=()=>{if(!visibleCols().includes(sortKey)){sortKey='value';sortDirection=1}renderHead();renderRows()};
 el('gStudyClose').onclick=closeDialog;
 dlg.addEventListener('cancel',e=>{e.preventDefault();closeDialog()});
 dlg.addEventListener('close',()=>{if(running)stopRun();opener.focus({preventScroll:true})});
 // Native modal traps focus. Keep workspace document shortcuts out even when
 // focus sits on table headings, case rows, or the dialog itself.
 dlg.addEventListener('keydown',e=>e.stopPropagation());dlg.addEventListener('keyup',e=>e.stopPropagation());
 cancel.onclick=()=>stopRun('Canceled · '+cases.length+' cases returned.');
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(running||!snapshot)return;
  let values,p,opts;
  try{p=getParam();if(!p)throw Error('Select a parameter.');if([from,to,count,samples].some(x=>x.value===''))throw Error('Enter all study settings.');
   values=gStudyRange(Number(from.value),Number(to.value),Number(count.value));opts={samples:Number(samples.value),mode:mode.value,diagnostics:svd.checked};
   if(values.some(v=>v<p.min||v>p.max))throw Error('Range outside the available parameter limits.');if(!Number.isInteger(opts.samples)||opts.samples<2||opts.samples>gStudyLimits.frames)throw Error('Invalid samples per case.');
  }catch(err){setStatus(err.message,'error');return}
  const token=++job,base=snapshot;cases=[];selected=null;runDefinition=p;runValues=values;sortKey='value';sortDirection=1;progress.max=values.length;progress.value=0;
  detail.textContent='Select a case to inspect solver messages.';renderHead();setRunning(true);
  for(let i=0;i<values.length;i++){
   setStatus('Evaluating case '+(i+1)+' / '+values.length+'…','busy');
   await new Promise(resolve=>setTimeout(resolve,20));if(token!==job||!dlg.open)return;
   const c=gStudyCase(base,p.id,values[i],opts);c.index=i;cases.push(c);progress.value=cases.length;renderRows();
  }
  if(token!==job||!dlg.open)return;
  setRunning(false);const complete=cases.filter(c=>c.complete).length;setStatus(complete+' / '+cases.length+' cases complete.',complete===cases.length?'ok':'warning');if(cases.length)choose(cases.find(c=>c.complete)||cases[0]);
 });
 exp.onclick=()=>{if(cases.length)gDownload('mechanism-design-study.csv',gStudyCSV(cases),'text/csv;charset=utf-8')};
 apply.onclick=()=>{
  if(running||!selected?.complete||!snapshot)return;
  if(JSON.stringify(gm)!==baseline){setStatus('Assembly changed. Reopen the study before applying a value.','warning');return}
  try{
   // Apply exactly the selected input parameter, not overridden mode/sample
   // count or simulated poses. Existing editor history records this as one edit.
   const m=gStudyCaseModel(gm,selected.parameter,selected.value,{preserveSamples:true});
   gm=m;gInvalidate('Applied design study value '+displayValue(selected.value,'value')+' '+selected.unit+'. Assemble or run analysis to validate the updated model.');
   closeDialog();
  }catch(e){setStatus('Unable to apply value: '+e.message,'error')}
 };
 return openDialog;
}
