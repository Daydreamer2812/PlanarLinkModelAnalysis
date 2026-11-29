"use strict";
/* Frozen, session-local scientific curve captures. Unlike live instruments,
   these survive model edits/reruns. No resampling, extrapolation or hidden
   time alignment; different runs retain their own sampled abscissae. */
const gComparisonLimit=8;
let gComparisonSeries=[],gComparisonSerial=0;
function gComparisonSignature(s){
 const spec=s.spec||{},axis=s.axis||{},signature=v=>v?.kind==='derived'?['derived',v.op,signature(v.lhs),signature(v.rhs)]:[v?.kind,v?.quantity,v?.unit];
 return JSON.stringify([signature(spec),s.unit,s.xy?'xy':axis.label,s.xy?'mm':axis.unit,s.xy?null:signature(axis.spec)]);
}
function gComparisonCapture(m,r,p,spec,xmode='time',xspec=null,label=''){
 if(!r?.frames?.length)throw Error('Run the current assembly first.');
 if(!spec||!gAdvResolvedSpec(m,spec))throw Error('The original plot target is unavailable.');
 const resolved=gAdvResolvedSpec(m,spec),d=gAdvData(m,r,p,[resolved],xmode,xspec),v=d.records[0],xy=!!v.trajectory;
 const x=xy?v.trajectory.map(a=>a[0]):d.axis.values.slice(),y=xy?v.trajectory.map(a=>a[1]):v.values.slice(),
  finite=x.reduce((n,a,i)=>n+(Number.isFinite(a)&&Number.isFinite(y[i])?1:0),0);
 if(!finite)throw Error('No finite samples for this channel and axis. Run the required analysis first.');
 const axis={label:xy?'X position':d.axis.label,unit:xy?'mm':d.axis.unit,spec:xy?null:gCopy(xspec??null),mode:xy?'xy':xmode};
 return {id:'',label:String(label||m.name).slice(0,100),modelName:m.name,model:gCopy(m),mode:gResolvedPhysicsMode(m),complete:r.complete===true&&(!p||p.complete!==false),requested:m.drive.steps,frame:d.frame.slice(),time:d.time.slice(),input:d.input.slice(),inputUnit:d.inpUnit,x,y,xy,finite,axis,unit:xy?'mm':v.unit,spec:gCopy(resolved),channel:v.label,note:v.note||'',capturedAt:new Date().toISOString()};
}
function gComparisonCompatible(a,b){return gComparisonSignature(a)===gComparisonSignature(b)}
function gComparisonAdd(s){
 if(gComparisonSeries.length>=gComparisonLimit)throw Error('Maximum eight captured curves. Remove one before capturing another.');
 if(gComparisonSeries.length&&!gComparisonCompatible(gComparisonSeries[0],s))throw Error('Compare the same channel quantity, units and horizontal axis. Use Clear to start another comparison.');
 s.id='CMP'+(++gComparisonSerial);gComparisonSeries.push(s);return s;
}
function gComparisonData(series){
 // Renderer uses one array for the horizontal axis: concatenate original
 // abscissae and fill each other record with NaN. The path builder breaks at
 // every NaN; unequal time grids and missing samples remain unaltered.
 if(!series.length)return {records:[],axis:{label:'Time',unit:'s',values:[]},n:0,xmode:'time'};
 const axis=series.flatMap(s=>s.x),n=axis.length,first=series[0];let offset=0;
 const records=series.map(s=>{
  const values=Array(n).fill(NaN),trajectory=s.xy?[]:null;
  s.y.forEach((v,i)=>{values[offset+i]=v;if(trajectory)trajectory.push([s.x[i],v])});
  offset+=s.y.length;
  return {quantity:s.spec.quantity,unit:s.unit,label:s.id+' · '+s.label,values,trajectory,note:s.channel+' · '+s.modelName+' · '+(s.complete?'Complete':'Partial')+' run'};
 });
 return {records,axis:{label:first.axis.label,unit:first.axis.unit,values:axis},n,xmode:first.xy?'channel':'comparison'};
}
function gComparisonCsv(series){
 const quote=v=>{if(typeof v==='number')return Number.isFinite(v)?String(v):'';let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
 const rows=[['Capture','Label','Model','Analysis','Complete','Frame','Time [s]','Input','Input unit','Channel','X axis','X unit','X','Y unit','Y']];
 for(const s of series)for(let i=0;i<s.frame.length;i++)rows.push([s.id,s.label,s.modelName,s.mode,s.complete?'yes':'no',s.frame[i],s.time[i],s.input[i],s.inputUnit,s.channel,s.axis.label,s.axis.unit,s.x[i],s.unit,s.y[i]]);
 return rows.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
}
function gComparisonStats(s){
 const v=s.y.filter((y,i)=>Number.isFinite(y)&&Number.isFinite(s.x[i]));
 if(!v.length)return {min:null,max:null,maxAbs:null,rms:null};
 const peak=Math.max(...v.map(Math.abs)),rms=peak?peak*Math.sqrt(v.reduce((a,y)=>a+(y/peak)**2,0)/v.length):0;
 return {min:Math.min(...v),max:Math.max(...v),maxAbs:peak,rms};
}
function gComparisonSources(){
 const sources=[{id:'current',label:'Motion plot setup',specs:gAdvSpecList(),xmode:gAdvXMode(),xspec:gAdvXAxisSpec}];
 if(typeof gCanvasPlotPins!=='undefined')for(const p of gCanvasPlotPins.values())sources.push({id:p.id,label:p.title,specs:p.specs,xmode:p.xmode,xspec:p.xspec});
 return sources;
}
function gComparisonPopulate(sourceId=null,channel=null){
 const source=ge('gCompareSource'),select=ge('gCompareChannel');if(!source||!select)return;
 gAdvSyncModel();gAdvSyncControls();const sources=gComparisonSources(),id=sourceId||source.value;
 source.innerHTML=sources.map(s=>'<option value="'+gEsc(s.id)+'">'+gEsc(s.label)+'</option>').join('');
 source.value=sources.some(s=>s.id===id)?id:sources[0].id;
 const s=sources.find(s=>s.id===source.value)||sources[0],key=channel??select.value;
 select.innerHTML=s.specs.map((v,i)=>'<option value="'+i+'">'+gEsc(v.label)+'</option>').join('');
 select.value=s.specs[Number(key)]?String(key):'0';
 const axis=ge('gCompareAxis');axis.innerHTML='<option value="time">Time (s)</option><option value="input">Input coordinate</option><option value="frame">Frame</option>'+(s.xspec?'<option value="channel">Custom channel</option>':'');const preferred=gComparisonSeries[0]?.axis?.mode;axis.value=preferred&&['time','input','frame'].includes(preferred)?preferred:(s.xmode||'time');
 if(ge('gCompareAdd'))ge('gCompareAdd').disabled=false;
}
function gComparisonRender(){
 const list=ge('gCompareList'),chart=ge('gCompareChart');if(!list||!chart)return;
 list.replaceChildren();
 for(const s of gComparisonSeries){
  const stats=gComparisonStats(s),row=document.createElement('div');row.className='g-compare-row';
  const label=document.createElement('input');label.type='text';label.maxLength=100;label.value=s.label;label.setAttribute('aria-label','Label for '+s.id);label.onchange=()=>{s.label=label.value.trim().slice(0,100)||s.modelName;gComparisonRender()};
  const detail=document.createElement('small');detail.textContent=s.id+' · '+s.channel+' · '+s.mode+' · '+s.finite+'/'+s.requested+' finite · '+(s.complete?'Complete':'Partial')+' · min / max / sample RMS '+[stats.min,stats.max,stats.rms].map(v=>v==null?'—':gAdvFormat(v)).join(' / ')+' '+s.unit;
  const del=document.createElement('button');del.type='button';del.textContent='×';del.title='Remove captured curve '+s.id;del.setAttribute('aria-label',del.title);del.onclick=()=>{gComparisonSeries=gComparisonSeries.filter(v=>v!==s);gComparisonRender()};
  row.append(label,detail,del);list.appendChild(row);
 }
 const d=gComparisonData(gComparisonSeries),r=gAdvPlotRender(d,'Run comparison','line',{width:760,plotHeight:205});
 chart.setAttribute('viewBox','0 0 '+r.W+' '+r.H);chart.innerHTML=gComparisonSeries.length?r.body:'<text x="380" y="105" fill="#667680" text-anchor="middle" font-size="13">Capture a solved plot channel, change parameters, then capture the next run.</text>';
 ge('gCompareCSV').disabled=ge('gCompareSVG').disabled=ge('gCompareJSON').disabled=ge('gCompareClear').disabled=!gComparisonSeries.length;
 ge('gCompareCount').textContent=gComparisonSeries.length+' / '+gComparisonLimit+' captures · session only';
}
function gOpenComparison(pinId=null){
 if(!gPopupRegistered('comparison'))return false;
 gStop();gResultsMenu(false);gPopupOpen('comparison');gComparisonPopulate(pinId);gComparisonRender();gResultWindowVisibility();return true;
}
function gComparisonStatus(message,state=''){const el=ge('gCompareNotice');if(typeof gNoticeInline==='function')gNoticeInline(el,message,state,'results');else el.textContent=message}
function gComparisonTake(){
 const sources=gComparisonSources(),s=sources.find(v=>v.id===ge('gCompareSource').value),spec=s?.specs[Number(ge('gCompareChannel').value)],axis=ge('gCompareAxis').value;
 try{
  const c=gComparisonCapture(gm,gr,gAdvPhysics(),spec,axis,axis==='channel'?s.xspec:null,ge('gCompareLabel').value.trim()||'Run '+(gComparisonSerial+1)+' · '+gm.name);
  gComparisonAdd(c);ge('gCompareLabel').value='';gComparisonRender();gComparisonStatus('Captured '+c.id+'. Change model parameters and run again; this curve stays frozen.','ok');
 }catch(e){gComparisonStatus(e.message,'error')}
}
function gBindRunComparison(){
 const root=ge('gCompareWindow');if(!root||gPopupRegistered('comparison'))return;
 gPopupRegister({id:'comparison',element:root,header:ge('gCompareHeader'),handle:ge('gCompareHandle'),resize:ge('gCompareResize'),minimize:ge('gCompareMinimize'),expand:ge('gCompareExpand'),close:ge('gCompareClose'),width:710,height:510,minWidth:420,minHeight:270,placement:'bottom-right',onVisibility:gResultWindowVisibility});
 ge('gCompareSource').onchange=()=>gComparisonPopulate();ge('gCompareRefresh').onclick=()=>{gComparisonPopulate();gComparisonStatus('Sources refreshed from the current model.')};
 ge('gCompareAdd').onclick=gComparisonTake;ge('gCompareClear').onclick=()=>{gComparisonSeries=[];gComparisonRender();gComparisonStatus('All session captures cleared.')};
 ge('gCompareCSV').onclick=()=>gDownload('comparison.csv',gComparisonCsv(gComparisonSeries),'text/csv;charset=utf-8');
 ge('gCompareJSON').onclick=()=>gDownload('comparison.json',JSON.stringify({version:1,curves:gComparisonSeries},null,2),'application/json');
 ge('gCompareSVG').onclick=()=>{const r=gAdvPlotRender(gComparisonData(gComparisonSeries),'Run comparison','line',{width:960,plotHeight:320});gDownload('comparison.svg','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+r.W+' '+r.H+'" width="'+r.W+'" height="'+r.H+'">'+r.body+'</svg>','image/svg+xml;charset=utf-8')};
}

/* Initial-configuration audit of a clone; no solve, geometry or history
   mutation. Initial rank is not a continuous-movement certificate. */
function gModelAudit(raw){
 gCheck(raw);gPhysicsCheck(raw);
 const m=gNormalize(gCopy(raw)),l=gLayout(m),q=l.q0,c=gConstraints(m,l,q),pre=gJsonPreflight(m),drivers=gDriveList(m),start=gMotionTargets(m,0).inputs,
  full=gConstraints(m,l,q,start),a=gRankInfo(c.J,q.length),b=gRankInfo(full.J,q.length),mode=gResolvedPhysicsMode(m),warnings=pre.warnings.slice(),
  active=gActiveBodies(m),joints=gActiveJoints(m),p=m.physics;
 if(c.J.length>a.rank)warnings.push('Physical constraint rows are redundant at this pose. Some constraint reactions may be non-identifiable.');
 if(full.J.length>b.rank)warnings.push('Augmented constraint rows are redundant at this pose. Verify independent motion assignments and topology.');
 if(mode!=='kinematics'&&l.moving.some(x=>x.mass===0||x.inertia===0))warnings.push('One or more active bodies have zero mass/inertia. Verify that mass properties represent the intended physical model.');
 if(mode==='kinematics'&&p.mode==='kinematics'&&(p.gravity.some(x=>x!==0)||[...(p.loads||[]),...(p.efforts||[]),...(p.contacts||[]),...(p.connectors||[]),...(p.springs||[]),...(p.resistances||[]),...(p.stops||[])].some(x=>!x.suppressed)))warnings.push('Explicit Kinematics ignores defined forces and elastic/contact elements; choose Auto or a load analysis when needed.');
 const drv=drivers.map(d=>{const j=m.joints.find(j=>j.id===d.joint),v=gDriveAt(q,l,j);return {id:d.joint,name:j.name,unit:j.type==='R'?'deg':'mm',initial:v,start:start[d.joint],mismatch:start[d.joint]-v}});
 const refs=m.joints.map(j=>'joint:'+j.id).concat(m.bodies.filter(x=>x.id!=='G').map(x=>'body:'+x.id));
 return {name:m.name,mode,configured:p.mode,coordinates:q.length,rank:a.rank,augRank:b.rank,free:q.length-a.rank,remaining:q.length-b.rank,rows:c.J.length,augRows:full.J.length,
  closure:pre.closure,startResidual:pre.startResidual,moving:l.moving.length,activeJoints:joints.length,suppressed:refs.filter(ref=>gIsSuppressed(m,ref)).length,duration:p.duration,samples:m.drive.steps,
  gravity:p.gravity.slice(),drivers:drv,bodies:active.filter(x=>x.id!=='G').map(b=>({id:b.id,name:b.name,mass:b.mass,inertia:b.inertia,comX:b.comX,comY:b.comY})),warnings:[...new Set(warnings)]};
}
function gOpenModelAudit(){
 const dlg=ge('gModelAudit');if(!dlg)return;
 try{
  const a=gModelAudit(gm),r=(k,v)=>'<dt>'+gEsc(k)+'</dt><dd>'+gEsc(String(v))+'</dd>',num=x=>gFmt(x,5);
  if(typeof gNoticeInline==='function')gNoticeInline(ge('gAuditBody'),'','','assembly');
  ge('gAuditBody').innerHTML='<h3>'+gEsc(a.name)+'</h3><dl class="mw-audit-grid">'+r('Analysis',gPhysicsLabel(a.mode)+(a.configured==='auto'?' (Auto)':''))+r('Physical / remaining DOF',a.free+' / '+a.remaining)+r('Active moving bodies / joints',a.moving+' / '+a.activeJoints)+r('Physical rank / rows',a.rank+' / '+a.rows)+r('Driven rank / rows',a.augRank+' / '+a.augRows)+r('Initial closure (scaled)',a.closure.toExponential(3))+r('Driver start residual',a.startResidual.toExponential(3))+r('Suppressed bodies / joints',a.suppressed)+r('Duration / samples',a.duration+' s / '+a.samples)+r('Gravity (m/s²)',a.gravity.join(', '))+'</dl>'+
   '<h4>Initial configuration checks</h4>'+(a.warnings.length?'<ul class="mw-audit-warnings">'+a.warnings.map(w=>'<li>'+gEsc(w)+'</li>').join('')+'</ul>':'<p class="mw-audit-ok">No initial-model warnings. Run to check the complete motion path and force balance.</p>')+
   '<h4>Prescribed motions</h4>'+(a.drivers.length?'<div class="mw-audit-tables"><table><thead><tr><th>Joint</th><th>Initial</th><th>Target at t=0</th><th>Difference</th></tr></thead><tbody>'+a.drivers.map(d=>'<tr><td><button data-audit-ref="joint:'+gEsc(d.id)+'">'+gEsc(d.name)+'</button></td><td>'+num(d.initial)+' '+d.unit+'</td><td>'+num(d.start)+' '+d.unit+'</td><td>'+num(d.mismatch)+' '+d.unit+'</td></tr>').join('')+'</tbody></table></div>':'<p>No prescribed motion.</p>')+
   '<h4>Moving-body mass properties</h4><div class="mw-audit-tables"><table><thead><tr><th>Body</th><th>Mass (kg)</th><th>Inertia (kg·m²)</th><th>COM local (mm)</th></tr></thead><tbody>'+a.bodies.map(b=>'<tr><td><button data-audit-ref="body:'+gEsc(b.id)+'">'+gEsc(b.name)+'</button></td><td>'+num(b.mass)+'</td><td>'+num(b.inertia)+'</td><td>'+num(b.comX)+', '+num(b.comY)+'</td></tr>').join('')+'</tbody></table></div><p class="mw-eng-note">Mass/inertia defaults are illustrative until verified. This audit checks the initial pose only; it is not a certification of mobility, singularity avoidance, collision or physical safety across the run.</p>';
  ge('gAuditBody').querySelectorAll('[data-audit-ref]').forEach(b=>b.onclick=()=>{dlg.close();gOpenSettings(b.dataset.auditRef)});
 }catch(e){const body=ge('gAuditBody');if(typeof gNoticeInline==='function')gNoticeInline(body,e.message,'error','assembly');else body.textContent=e.message}
 gStop();if(!dlg.open)dlg.showModal();
}
function gBindModelAudit(){
 const b=ge('gModelCheck');if(!b)return;
 b.onclick=gOpenModelAudit;ge('gAuditClose').onclick=()=>ge('gModelAudit').close();
 ge('gAuditAssemble').onclick=()=>{ge('gModelAudit').close();ge('gSolve').click()};
 ge('gAuditPhysics').onclick=()=>{ge('gModelAudit').close();ge('gAnalysisModeBadge').click()};
}
