"use strict";
/* Sampled XY solid-profile interference and clearance. This is a geometric
   inspection only, not a contact law, collision response, or certification of
   continuous motion. Schematic pin-to-pin links and blocks are excluded. */
const gClearanceTolerance=1e-7; // mm, reported to the user
const gClrCross=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
const gClrLength=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
function gClrBounds(p){return [Math.min(...p.map(v=>v[0])),Math.min(...p.map(v=>v[1])),Math.max(...p.map(v=>v[0])),Math.max(...p.map(v=>v[1]))]}
function gClrBoxDistance(a,b){return Math.hypot(Math.max(0,b[0]-a[2],a[0]-b[2]),Math.max(0,b[1]-a[3],a[1]-b[3]))}
function gClrTriangulate(poly,tol=gClearanceTolerance){
  // Winding-independent ear clipping. Remove only truly collinear between
  // vertices; this does not alter the physical boundary within the stated tolerance.
  gProfileGeometry(poly);
  const p=poly.map((v,i)=>({v,i}));let change=true;
  while(change&&p.length>3){
    change=false;
    for(let i=0;i<p.length;i++){
      const a=p[(i+p.length-1)%p.length].v,b=p[i].v,c=p[(i+1)%p.length].v,span=gClrLength(a,c);
      if(span>0&&Math.abs(gClrCross(a,c,b))<=tol*span&&((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))>=0){p.splice(i,1);change=true;break}
    }
  }
  const a=p[0].v;let area=0;
  for(let i=1;i<p.length-1;i++)area+=gClrCross(a,p[i].v,p[i+1].v);
  if(area<0)p.reverse();
  const inside=(a,b,c,v)=>gClrCross(a,b,v)>=-tol*gClrLength(a,b)&&gClrCross(b,c,v)>=-tol*gClrLength(b,c)&&gClrCross(c,a,v)>=-tol*gClrLength(c,a);
  const triangles=[];
  while(p.length>3){
    let ear=-1;
    for(let i=0;i<p.length;i++){
      const j=(i+p.length-1)%p.length,k=(i+1)%p.length,a=p[j].v,b=p[i].v,c=p[k].v;
      if(gClrCross(a,b,c)<=tol*Math.max(gClrLength(a,b),gClrLength(b,c),gClrLength(c,a)))continue;
      if(p.some((v,n)=>n!==i&&n!==j&&n!==k&&inside(a,b,c,v.v)))continue;
      triangles.push([p[j].i,p[i].i,p[k].i]);ear=i;break;
    }
    if(ear<0)throw Error('Profile cannot be reliably triangulated at the clearance tolerance.');
    p.splice(ear,1);
  }
  if(gClrCross(p[0].v,p[1].v,p[2].v)<=0)throw Error('Degenerate triangle in profile.');
  triangles.push(p.map(x=>x.i));return triangles;
}
function gClrConvexRelation(a,b,tol){
  // Positive interior intersection of closed convex triangles. For touching
  // triangles some separating projection has overlap <= tolerance.
  let near=false;
  for(const p of [a,b])for(let i=0;i<3;i++){
    const u=p[i],v=p[(i+1)%3],dx=v[0]-u[0],dy=v[1]-u[1],d=Math.hypot(dx,dy);
    if(d<=0)throw Error('Degenerate triangle edge.');
    const project=p=>((p[0]-u[0])*(-dy)+(p[1]-u[1])*dx)/d;
    const ap=a.map(project),bp=b.map(project),ov=Math.min(Math.max(...ap),Math.max(...bp))-Math.max(Math.min(...ap),Math.min(...bp));
    if(ov<0)return 'clear';
    if(ov<=tol)near=true;
  }
  return near?'touch':'overlap';
}
function gClrPointSegment(p,a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1],n=dx*dx+dy*dy;
  const t=n>0?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/n)):0;
  return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);
}
function gClrSegmentDistance(a,b,c,d,tol){
  // Interior edge crossing must give zero even if no endpoint touches.
  const ab=gClrLength(a,b),cd=gClrLength(c,d);
  if(ab>0&&cd>0){
    const o1=gClrCross(a,b,c)/ab,o2=gClrCross(a,b,d)/ab,o3=gClrCross(c,d,a)/cd,o4=gClrCross(c,d,b)/cd;
    if(o1*o2<0&&o3*o4<0)return 0;
  }
  return Math.min(gClrPointSegment(a,c,d),gClrPointSegment(b,c,d),gClrPointSegment(c,a,b),gClrPointSegment(d,a,b));
}
function gClrPrepare(poly,indices){
  if(!poly.every(p=>p.length===2&&p.every(Number.isFinite)))throw Error('Nonfinite projected outline.');
  const triangles=indices.map(ids=>{const p=ids.map(i=>poly[i]);return {p,b:gClrBounds(p)}});
  const edges=poly.map((p,i)=>{const q=poly[(i+1)%poly.length];return {p,q,b:gClrBounds([p,q])}});
  return {poly,triangles,edges,bounds:gClrBounds(poly)};
}
function gClearanceRelation(A,B,tol=gClearanceTolerance,knownMinimum=Infinity){
  const lower=gClrBoxDistance(A.bounds,B.bounds);
  if(lower<=tol){
    let near=false;
    for(const a of A.triangles)for(const b of B.triangles){
      if(gClrBoxDistance(a.b,b.b)>tol)continue;
      const state=gClrConvexRelation(a.p,b.p,tol);
      if(state==='overlap')return {state:'overlap',clearance:0};
      if(state==='touch')near=true;
    }
    if(near)return {state:'touch',clearance:0};
  }
  // Whole-poly AABB is a rigorous lower bound. A farther sample cannot
  // improve the previously established minimum, but still counts as clear.
  if(lower>tol&&lower>=knownMinimum)return {state:'clear',clearance:null,pruned:true};
  let distance=Infinity;
  for(const a of A.edges)for(const b of B.edges){
    if(gClrBoxDistance(a.b,b.b)>=distance)continue;
    distance=Math.min(distance,gClrSegmentDistance(a.p,a.q,b.p,b.q,tol));
    if(distance<=tol)return {state:'touch',clearance:0};
  }
  return {state:'clear',clearance:distance};
}
function gClearancePair(polyA,polyB,tol=gClearanceTolerance){
  return gClearanceRelation(gClrPrepare(polyA,gClrTriangulate(polyA,tol)),gClrPrepare(polyB,gClrTriangulate(polyB,tol)),tol);
}
function gClearancePairs(model,excludeConnected=true){
  const bodies=gActiveBodies(model).filter(b=>b.id!=='G'&&b.kind==='profile'&&Array.isArray(b.outline));
  const direct=new Set(gActiveJoints(model).map(j=>[j.A,j.B].sort().join('|'))),pairs=[];
  let excludedConnected=0;
  for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
    const A=bodies[i],B=bodies[j],key=[A.id,B.id].sort().join('|'),connected=direct.has(key);
    if(connected&&excludeConnected){excludedConnected++;continue}
    pairs.push({key,A:A.id,B:B.id,nameA:A.name,nameB:B.name,connected});
  }
  const excludedSchematic=gActiveBodies(model).filter(b=>b.id!=='G'&&!(b.kind==='profile'&&Array.isArray(b.outline))).length;
  return {bodies,pairs,excludedConnected,excludedSchematic};
}
function* gClearanceScan(model,layout,frames,options={}){
  const {excludeConnected=true,pairKey=null,stride=1,expected=frames.length,tol=gClearanceTolerance,source='trajectory'}=options;
  if(!Number.isInteger(stride)||stride<1||!Number.isFinite(tol)||tol<1e-9)throw Error('Invalid clearance scan resolution.');
  const eligibility=gClearancePairs(model,excludeConnected),pairs=eligibility.pairs.filter(p=>!pairKey||p.key===pairKey);
  if(!pairs.length)throw Error('No eligible profile pair. Draw real profiles or adjust the connected-pair filter.');
  const prepared=new Map(),failed=[];
  for(const b of eligibility.bodies.filter(b=>pairs.some(p=>p.A===b.id||p.B===b.id))){
    try{prepared.set(b.id,{body:b,tri:gClrTriangulate(b.outline,tol)})}catch(e){failed.push({body:b.id,message:e.message})}
  }
  const records=pairs.map(p=>({...p,minClearance:null,minFrame:null,firstTouch:null,firstOverlap:null,clear:0,touch:0,overlap:0,invalid:0}));
  const indices=[];for(let i=0;i<frames.length;i+=stride)indices.push(i);
  if(frames.length&&indices.at(-1)!==frames.length-1)indices.push(frames.length-1);
  let completed=0,validFrames=0,invalidFrames=0;
  const total=indices.length*records.length;
  for(const i of indices){
    const f=frames[i],frame=f?.sourceFrame!==undefined?f.sourceFrame:i;
    const valid=!!f?.ok&&Array.isArray(f.q)&&f.q.length===layout.q0.length&&f.q.every(Number.isFinite);
    if(valid)validFrames++;else invalidFrames++;
    const world=new Map();
    if(valid)for(const [id,p] of prepared){
      try{const q=gPose(layout,f.q,id);if(!q.every(Number.isFinite))continue;
        const c=Math.cos(q[2]),s=Math.sin(q[2]),poly=p.body.outline.map(v=>[q[0]*GL+c*v[0]-s*v[1],q[1]*GL+s*v[0]+c*v[1]]);
        world.set(id,gClrPrepare(poly,p.tri));
      }catch{}
    }
    for(const p of records){
      let outcome=null;
      try{if(valid&&world.has(p.A)&&world.has(p.B))outcome=gClearanceRelation(world.get(p.A),world.get(p.B),tol,p.minClearance??Infinity)}catch{}
      if(!outcome)p.invalid++;
      else{
        p[outcome.state]++;
        if(outcome.clearance!==null&&(p.minClearance===null||outcome.clearance<p.minClearance)){
          p.minClearance=outcome.clearance;p.minFrame=frame;
        }
        if(outcome.state==='touch'&&p.firstTouch===null)p.firstTouch=frame;
        if(outcome.state==='overlap'&&p.firstOverlap===null)p.firstOverlap=frame;
      }
      completed++;yield {completed,total};
    }
  }
  return {source,tol,stride,expected,emitted:frames.length,sampled:indices.length,validFrames,invalidFrames,
    missing:Math.max(0,expected-frames.length),omitted:frames.length-indices.length,excludedConnected:eligibility.excludedConnected,
    excludedSchematic:eligibility.excludedSchematic,failed,records};
}
function gClearanceSummaryCSV(result){
  const quote=v=>v===null||v===undefined?'':typeof v==='number'?String(v):'"'+String(v).replaceAll('"','""')+'"';
  const rows=[['body_A','name_A','body_B','name_B','directly_connected','source','minimum_clearance_mm','minimum_sample_frame_zero_based','first_touch_frame_zero_based','first_overlap_frame_zero_based','clear_samples','touch_samples','overlap_samples','invalid_pair_samples','sampled_frames','emitted_frames','expected_frames','missing_frames','omitted_frames','tolerance_mm']];
  for(const p of result.records)rows.push([p.A,p.nameA,p.B,p.nameB,p.connected,result.source,p.minClearance,p.minFrame,p.firstTouch,p.firstOverlap,p.clear,p.touch,p.overlap,p.invalid,result.sampled,result.emitted,result.expected,result.missing,result.omitted,result.tol]);
  return rows.map(r=>r.map(quote).join(',')).join('\r\n');
}
let gClearanceDialogRun=null;
function gClearanceOpen(){
  let d=document.getElementById('gClearanceDialog');
  if(!d){
    d=document.createElement('dialog');d.id='gClearanceDialog';d.className='g-json-dialog';d.setAttribute('aria-labelledby','gClearanceHeading');
    d.innerHTML=`<div class="g-json-header"><div><h2 id="gClearanceHeading">Profile clearance</h2><p>Sampled 2D solid interference · geometric inspection only</p></div><button type="button" id="gClearanceClose" aria-label="Close clearance inspection">×</button></div>
    <div class="g-json-body" style="gap:9px">
      <p class="g-json-note">Only explicitly drawn/imported solid profile outlines participate. Schematic links, blocks and ground symbols have no physical boundary. This scan detects touching and overlap at sampled configurations only; it neither certifies continuous motion nor computes contact forces.</p>
      <label for="gClearanceSource">Configurations</label><select id="gClearanceSource"><option value="trajectory">Computed trajectory</option><option value="current">Displayed / initial configuration</option></select>
      <label><input type="checkbox" id="gClearanceExclude" checked> Exclude pairs joined directly by an active joint</label>
      <label for="gClearancePairSelect">Profile pair</label><select id="gClearancePairSelect"><option value="">All eligible pairs</option></select>
      <label for="gClearanceStride">Sample every</label><select id="gClearanceStride"><option value="1">Frame (all emitted frames)</option><option value="2">2nd frame</option><option value="5">5th frame</option><option value="10">10th frame</option></select>
      <div style="display:flex;align-items:center;gap:8px"><button type="button" id="gClearanceScanButton" class="primary">Scan clearance</button><button type="button" id="gClearanceCancel" disabled>Cancel scan</button><progress id="gClearanceProgress" max="1" value="0" style="flex:1"></progress></div>
      <div id="gClearanceStatus" class="g-json-status" aria-live="polite">Choose configurations and scan.</div>
      <div id="gClearanceTableScroll" style="overflow:auto;max-height:330px"><table id="gClearanceTable" style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr><th scope="col" style="text-align:left">Pair</th><th scope="col">Min (mm)</th><th scope="col">Overlap</th><th scope="col">Touch</th><th scope="col">Invalid</th><th scope="col">Frame</th></tr></thead><tbody></tbody></table></div>
      <p class="g-json-note">Clearance is minimum Euclidean solid separation: 0 means touching or overlap. Numerical contact tolerance: 0.0000001 mm. Counts are sampled frames, not duration. The final emitted frame is included at any stride.</p>
    </div><div class="g-json-footer"><button type="button" id="gClearanceCSV" disabled>Export summary CSV</button><span></span><button type="button" id="gClearanceDone">Done</button></div>`;
    document.body.appendChild(d);
    const get=id=>document.getElementById(id),tbody=get('gClearanceTable').querySelector('tbody');
    let result=null,resultSource=null,snapshot=null;
    const status=(message,state='')=>{const e=get('gClearanceStatus');if(typeof gNoticeInline==='function')gNoticeInline(e,message,state,'clearance');else{e.textContent=message;e.dataset.state=state}};
    function cancel(){if(gClearanceDialogRun){gClearanceDialogRun.canceled=true;gClearanceDialogRun=null;status('Scan canceled. No partial result published.','canceled')}get('gClearanceScanButton').disabled=false;get('gClearanceCancel').disabled=true}
    function clear(){cancel();result=null;resultSource=null;snapshot=null;tbody.replaceChildren();get('gClearanceCSV').disabled=true;get('gClearanceProgress').value=0}
    function updatePairs(){
      clear();const old=get('gClearancePairSelect').value,eligible=gClearancePairs(gm,get('gClearanceExclude').checked);
      const select=get('gClearancePairSelect');select.replaceChildren();
      const add=(value,label)=>{const o=document.createElement('option');o.value=value;o.textContent=label;select.append(o)};
      add('','All '+eligible.pairs.length+' eligible pairs');
      for(const p of eligible.pairs)add(p.key,p.nameA+' ['+p.A+'] — '+p.nameB+' ['+p.B+']'+(p.connected?' (joined)':''));
      if(eligible.pairs.some(p=>p.key===old))select.value=old;
      get('gClearanceScanButton').disabled=!eligible.pairs.length;
      status(eligible.bodies.length+' physical profiles · '+eligible.pairs.length+' eligible pairs · '+eligible.excludedConnected+' direct-joint pairs excluded · '+eligible.excludedSchematic+' schematic bodies omitted.'+(eligible.pairs.length?'':' Create at least two solid profiles to inspect.'),eligible.pairs.length?'':'warning');
    }
    function show(r){
      result=r;get('gClearanceCSV').disabled=false;tbody.replaceChildren();const count=r.records.reduce((v,p)=>v+p.overlap,0),touch=r.records.reduce((v,p)=>v+p.touch,0);
      status(r.sampled+' sampled / '+r.emitted+' emitted frames; '+r.missing+' missing, '+r.omitted+' skipped by stride; '+r.invalidFrames+' invalid frame(s).\n'+r.records.length+' pairs; '+count+' overlap and '+touch+' touch pair-samples.'+(r.failed.length?'\n'+r.failed.map(x=>x.body+': '+x.message).join('\n'):'')+(r.source==='initial'?'\nInitial layout only; assembly closure is not verified.':'')+(r.missing||r.omitted||r.invalidFrames?'\nIncomplete coverage: do not infer absence of interference.':'\nBetween-sample interference is not tested.'),count||touch||r.failed.length||r.missing||r.omitted||r.invalidFrames?'warning':'ok');
      for(const p of r.records.slice().sort((a,b)=>b.overlap-a.overlap||b.touch-a.touch||(a.minClearance??Infinity)-(b.minClearance??Infinity))){
        const tr=document.createElement('tr');if(p.overlap)tr.style.color='var(--danger)';
        const cell=(text,align='center')=>{const td=document.createElement('td');td.textContent=text;td.style.cssText='padding:5px 4px;border-top:1px solid var(--line);text-align:'+align;tr.append(td);return td};
        cell(p.nameA+' ['+p.A+'] / '+p.nameB+' ['+p.B+']','left');cell(p.minClearance===null?'—':gFmt(p.minClearance,5));cell(p.overlap);cell(p.touch);cell(p.invalid);
        const frame=p.firstOverlap??p.firstTouch??p.minFrame,td=cell('—');
        if(frame!==null&&Number.isInteger(frame)&&r.source==='trajectory'){
          const btn=document.createElement('button');btn.type='button';btn.textContent='View '+(frame+1);btn.title='Seek to first overlap, first touch, or minimum clearance sample';
          btn.onclick=()=>{if(gr!==resultSource||gModelSnapshot()!==snapshot){status('Model/results changed; scan again.','error');return}gStop();d.close();gSeek(frame)};
          td.replaceChildren(btn);
        }else if(frame!==null)td.textContent=String(frame+1);
        tbody.append(tr);
      }
    }
    get('gClearanceExclude').onchange=updatePairs;
    get('gClearanceSource').onchange=()=>{get('gClearanceStride').disabled=get('gClearanceSource').value!=='trajectory';updatePairs()};
    get('gClearancePairSelect').onchange=updatePairs;get('gClearanceStride').onchange=updatePairs;
    get('gClearanceScanButton').onclick=()=>{
      try{
        clear();gStop();const source=get('gClearanceSource').value,model=JSON.parse(gModelSnapshot());let frames,l,expected,kind;
        if(source==='trajectory'){
          if(!gr?.frames?.length)throw Error('Run a motion calculation first, or choose Displayed / initial configuration.');
          l=gr.l;frames=gr.frames;expected=Number.isInteger(model.drive?.steps)?model.drive.steps:frames.length;kind='trajectory';resultSource=gr;
        }else{
          const c=gCurrent();l=gr?.l||gLayout(model);frames=c?[{...c,sourceFrame:gr?.frames?.length?gi:0}]:[{q:l.q0,ok:true,sourceFrame:0}];expected=1;kind=c?(c.ok?'displayed':'invalid'):'initial';
        }
        const iterator=gClearanceScan(model,l,frames,{expected,source:kind,stride:source==='trajectory'?Number(get('gClearanceStride').value):1,excludeConnected:get('gClearanceExclude').checked,pairKey:get('gClearancePairSelect').value||null});
        snapshot=gModelSnapshot();const job={canceled:false};gClearanceDialogRun=job;get('gClearanceScanButton').disabled=true;get('gClearanceCancel').disabled=false;get('gClearanceCSV').disabled=true;status('Scanning profile pairs…');
        const step=()=>{
          if(job.canceled||gClearanceDialogRun!==job)return;
          try{
            const until=performance.now()+12;let n,iterations=0;
            do{n=iterator.next();if(n.done){gClearanceDialogRun=null;get('gClearanceScanButton').disabled=false;get('gClearanceCancel').disabled=true;get('gClearanceProgress').value=get('gClearanceProgress').max;show(n.value);return}iterations++}while(iterations<120&&performance.now()<until);
            const progress=get('gClearanceProgress');progress.max=Math.max(1,n.value.total);progress.value=n.value.completed;
            status('Scanning profile pairs… '+n.value.completed+' / '+n.value.total+' pair-samples.');
            setTimeout(step,0);
          }catch(e){gClearanceDialogRun=null;get('gClearanceScanButton').disabled=false;get('gClearanceCancel').disabled=true;status(e.message,'error')}
        };
        setTimeout(step,0);
      }catch(e){status(e.message,'error')}
    };
    get('gClearanceCancel').onclick=cancel;
    get('gClearanceCSV').onclick=()=>{if(result)gDownload('Profile_clearance_summary.csv',gClearanceSummaryCSV(result),'text/csv')};
    get('gClearanceClose').onclick=get('gClearanceDone').onclick=()=>d.close();
    d.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();d.close()}});
    d.addEventListener('keyup',e=>e.stopPropagation());
    d.addEventListener('close',cancel);
    d._gClearanceUpdate=updatePairs;
  }
  gStop();const source=document.getElementById('gClearanceSource');source.querySelector('option[value="trajectory"]').disabled=!gr?.frames?.length;source.value=gr?.frames?.length?'trajectory':'current';
  document.getElementById('gClearanceStride').disabled=source.value!=='trajectory';
  d._gClearanceUpdate();if(!d.open)d.showModal();
}
if(typeof document!=='undefined'){const b=document.getElementById('gClearanceTool');if(b)b.onclick=gClearanceOpen}
