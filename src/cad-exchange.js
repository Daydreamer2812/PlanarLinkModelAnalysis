"use strict";
/* Local ASCII DXF exchange. The DXF is geometry only: it contains no joints,
   mass properties, motion laws, contact or solver state. Every imported entity
   becomes an independent body, in millimetres and world XY. Curves are NEVER
   flattened implicitly. The optional circle approximation is explicitly opted in. */
const gCadUnits = {
  1:['inches',25.4],2:['feet',304.8],3:['miles',1609344],4:['millimetres',1],
  5:['centimetres',10],6:['metres',1000],7:['kilometres',1e6],
  8:['microinches',.0000254],9:['mils',.0254],10:['yards',914.4],
  11:['ångströms',1e-7],12:['nanometres',1e-6],13:['micrometres',.001],
  14:['decimetres',100],15:['decametres',10000],16:['hectometres',100000],
  17:['gigametres',1e12],18:['astronomical units',149597870700000],
  19:['light years',9460730472580800000],20:['parsecs',3.08567758149e19],
  21:['US survey feet',1200000/3937],22:['US survey inches',100000/3937],
  23:['US survey yards',3600000/3937],24:['US survey miles',6336000000/3937]
};
function gCadPairs(source){
  if(typeof source!=='string'||!source.length||source.length>5e6)throw Error('Choose an ASCII DXF file smaller than 5 MB.');
  if(source.includes('\0')||source.startsWith('AutoCAD Binary DXF'))throw Error('Binary DXF is not supported. Export an ASCII DXF.');
  const lines=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n');
  while(lines.length%2&&lines.at(-1).trim()==='')lines.pop();
  if(lines.length%2)throw Error('Incomplete DXF group code/value pair.');
  const pairs=[];
  for(let i=0;i<lines.length;i+=2){
    const raw=lines[i].trim();
    if(!/^\d{1,4}$/.test(raw)||Number(raw)>1071)throw Error('Invalid DXF group code near line '+(i+1)+'.');
    pairs.push([Number(raw),lines[i+1].trim()]);
  }
  return pairs;
}
function gCadRaw(pairs,code,fallback=null){
  const row=pairs.find(p=>p[0]===code);return row?row[1]:fallback;
}
function gCadNumber(pairs,code,fallback=null){
  const raw=gCadRaw(pairs,code,fallback);if(raw===null||raw===''||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(String(raw))||!Number.isFinite(Number(raw)))throw Error('Missing/invalid numeric group '+code+'.');
  return Number(raw);
}
function gCadRead(source){
  const pairs=gCadPairs(source);let section=null,unitCode=0,sectionFound=false,ended=false,current=null;const records=[];
  for(let i=0;i<pairs.length;i++){
    const [c,v]=pairs[i];
    if(c===0&&v.toUpperCase()==='SECTION'){
      if(section||pairs[i+1]?.[0]!==2)throw Error('Malformed DXF SECTION.');
      section=pairs[++i][1].toUpperCase();if(section==='ENTITIES')sectionFound=true;continue;
    }
    if(c===0&&v.toUpperCase()==='ENDSEC'){
      if(!section)throw Error('Unexpected DXF ENDSEC.');
      if(current){records.push(current);current=null}section=null;continue;
    }
    if(c===0&&v.toUpperCase()==='EOF'){
      if(section)throw Error('Unclosed DXF section.');ended=true;break;
    }
    if(section==='HEADER'&&c===9&&v==='$INSUNITS'){
      if(pairs[i+1]?.[0]!==70)throw Error('Malformed $INSUNITS.');
      unitCode=gCadNumber([pairs[i+1]],70);if(!Number.isInteger(unitCode)||unitCode<0)throw Error('Invalid $INSUNITS.');
    }
    if(section==='ENTITIES'){
      if(c===0){if(current)records.push(current);current={type:v.toUpperCase(),pairs:[]};}
      else if(current)current.pairs.push([c,v]);
    }
  }
  if(!sectionFound||!ended)throw Error('DXF needs a complete ENTITIES section and EOF marker.');
  return {unitCode,records};
}
function gCadPlanar(pairs,zcodes=[30,38,39]){
  if(gCadNumber(pairs,67,0)!==0||gCadRaw(pairs,410,'Model').toLowerCase()!=='model')throw Error('Paper-space geometry.');
  if(gCadNumber(pairs,210,0)!==0||gCadNumber(pairs,220,0)!==0||gCadNumber(pairs,230,1)!==1)throw Error('Non-XY extrusion/OCS.');
  if(zcodes.some(c=>pairs.some(p=>p[0]===c&&(p[1]===''||!Number.isFinite(Number(p[1]))||Number(p[1])!==0))))throw Error('Nonzero/invalid Z elevation or thickness.');
}
function gCadWidthArc(pairs){
 if(pairs.some(p=>[40,41,42,43].includes(p[0])&&(p[1]===''||!Number.isFinite(Number(p[1]))||Number(p[1])!==0)))throw Error('Curved bulge or nonzero polyline widths; export a straight zero-width outline.');
}
function gCadLayer(p){return (gCadRaw(p,8,'0').replace(/[\x00-\x1f\x7f]/g,'').slice(0,50)||'0')}
function gCadPreview(source,opts={}){
  const {records,unitCode}=gCadRead(source);
  const chosen=opts.unit===undefined||opts.unit==='auto'?unitCode:Number(opts.unit);
  const units=gCadUnits[chosen];if(!units)throw Error('DXF has no recognised length unit. Select the source units explicitly, then preview again.');
  const [unit,scale]=units;
  const shapes=[],skipped=[],warnings=[];let i=0,entityNo=0;
  const issue=(type,pairs,message)=>skipped.push({type,layer:gCadLayer(pairs),message});
  const coord=p=>p.map(x=>x*scale);
  const validPoint=p=>p.length===2&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e7);
  const add=(shape,pairs,type)=>{
    if(!shape.points.every(validPoint))throw Error('Coordinates exceed ±10⁷ mm or are not finite.');
    if(shape.kind==='profile'){
      // DXF often repeats its first vertex despite the closed flag.
      const p=shape.points;if(p.length>3&&Math.hypot(p[0][0]-p.at(-1)[0],p[0][1]-p.at(-1)[1])<1e-9)p.pop();
      const g=gProfileGeometry(p);gProfileGeometry(p.map(v=>v.map((x,k)=>x-g.centroid[k])));
    }else{const length=Math.hypot(shape.points[1][0]-shape.points[0][0],shape.points[1][1]-shape.points[0][1]);if(length<.01||length>1e7)throw Error('Link length must be 0.01–10⁷ mm.');}
    shapes.push({...shape,layer:gCadLayer(pairs),type,number:entityNo});
  };
  for(;i<records.length;i++){
    const r=records[i],p=r.pairs,type=r.type;let pts=[];entityNo++;
    try{
      if(type==='LWPOLYLINE'){
        gCadPlanar(p);gCadWidthArc(p);
        const flags=gCadNumber(p,70,0);if(!Number.isInteger(flags)||flags<0||(flags&~129))throw Error('Unsupported polyline flags.');
        let vertex=null;
        for(const [c,v] of p){
          if(c===10){if(vertex){if(vertex.length!==2)throw Error('Incomplete polyline vertex.');pts.push(coord(vertex))}vertex=[gCadNumber([[c,v]],10)]}
          if(c===20){if(!vertex||vertex.length!==1)throw Error('Unexpected Y in polyline vertex.');vertex.push(gCadNumber([[c,v]],20))}
        }
        if(vertex){if(vertex.length!==2)throw Error('Incomplete polyline vertex.');pts.push(coord(vertex))}
        if(gCadNumber(p,90,-1)!==pts.length)throw Error('DXF polyline vertex count mismatch.');
        if(flags&1)add({kind:'profile',points:pts},p,type);
        else if(opts.lines!==false&&pts.length===2)add({kind:'link',points:pts},p,type);
        else throw Error('Open polyline: use a closed outline or a two-point line.');
      }else if(type==='POLYLINE'){
        // Consume all VERTEXs even when the header is unsupported. Never treat
        // a 3D mesh or a polyface as a sequence of independent 2D bodies.
        const vs=[];while(i+1<records.length&&records[i+1].type==='VERTEX')vs.push(records[++i].pairs);
        if(records[i+1]?.type!=='SEQEND')throw Error('POLYLINE has no SEQEND.');
        i++;gCadPlanar(p,[30,38,39]);gCadWidthArc(p);
        const flags=gCadNumber(p,70,0);if(!Number.isInteger(flags)||flags<0||(flags&~129))throw Error('3D, mesh, fit/spline or invalid polyline flags.');
        for(const v of vs){gCadPlanar(v);gCadWidthArc(v);if(gCadNumber(v,70,0)!==0)throw Error('Unsupported VERTEX flags.');pts.push(coord([gCadNumber(v,10),gCadNumber(v,20)]))}
        if(flags&1)add({kind:'profile',points:pts},p,type);
        else if(opts.lines!==false&&pts.length===2)add({kind:'link',points:pts},p,type);
        else throw Error('Open polyline: use a closed outline or a two-point line.');
      }else if(type==='LINE'){
        if(opts.lines===false)throw Error('Line-to-link import is disabled.');
        gCadPlanar(p,[30,31,38,39]);
        add({kind:'link',points:[coord([gCadNumber(p,10),gCadNumber(p,20)]),coord([gCadNumber(p,11),gCadNumber(p,21)])]},p,type);
      }else if(type==='CIRCLE'){
        if(!opts.circles)throw Error('Circle approximation is disabled. Enable explicit 60-gon conversion if suitable.');
        gCadPlanar(p);
        const radius=gCadNumber(p,40)*scale,center=coord([gCadNumber(p,10),gCadNumber(p,20)]);
        if(radius<=0)throw Error('Circle radius must be positive.');
        const n=60,err=radius*(1-Math.cos(Math.PI/n));
        pts=Array.from({length:n},(_,k)=>[center[0]+radius*Math.cos(2*Math.PI*k/n),center[1]+radius*Math.sin(2*Math.PI*k/n)]);
        add({kind:'profile',points:pts,approximation:{kind:'circle',segments:n,radius,center,maxDeviation:err}},p,type);
      }else throw Error('Unsupported entity '+type+'.');
    }catch(e){issue(type,p,e.message)}
  }
  if(shapes.some(s=>s.kind==='link'))warnings.push('Lines create schematic pin-to-pin links; cross sections and mass are not inferred.');
  const circles=shapes.filter(s=>s.approximation);if(circles.length)warnings.push(circles.length+' circle(s) will use 60-gon boundaries; maximum radial chord error '+Math.max(...circles.map(s=>s.approximation.maxDeviation)).toPrecision(4)+' mm.');
  if(opts.unit!==undefined&&opts.unit!=='auto'&&chosen!==unitCode)warnings.push('Manual unit override: source geometry scaled by '+scale+' mm per drawing unit.');
  // A nested loop may represent a CAD cutout rather than an independent part.
  // No holes are inferred, and every accepted outline becomes a separate body.
  const inside=(p,poly)=>{let on=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])on=!on}return on};
  const profiles=shapes.filter(s=>s.kind==='profile');
  if(profiles.length<=100&&profiles.some((a,i)=>profiles.some((b,j)=>i!==j&&a.points.every(p=>inside(p,b.points)))))warnings.push('Nested closed contours found. These may be holes: each contour will instead become its own independent solid profile.');
  return {unitCode,unit,scale,shapes,skipped,warnings,entities:entityNo};
}
function gCadCreateAssembly(base,preview){
  if(!preview?.shapes?.length)throw Error('No supported entities to import.');
  if(base.bodies.length+preview.shapes.length>21)throw Error('This import would exceed the 20-moving-body limit. Trim the DXF or remove other bodies first.');
  const model=JSON.parse(JSON.stringify(base)),newIds=[];
  for(const shape of preview.shapes){
    let n=1;while(model.bodies.some(b=>b.id==='B'+n))n++;const id='B'+n;newIds.push(id);
    const name='DXF '+shape.layer+' · '+id,pts=shape.points;
    if(shape.kind==='profile'){
      const g=gProfileGeometry(pts),outline=pts.map(v=>[v[0]-g.centroid[0],v[1]-g.centroid[1]]);
      gProfileGeometry(outline);
      model.bodies.push({id,name,x:g.centroid[0],y:g.centroid[1],a:0,kind:'profile',outline,markers:[{id:'M1',x:0,y:0}],mass:1,comX:0,comY:0,inertia:g.inertiaPerKg});
    }else{
      const [a,b]=pts,d=Math.hypot(b[0]-a[0],b[1]-a[1]);
      model.bodies.push({id,name,x:a[0],y:a[1],a:Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI,kind:'link',markers:[{id:'M1',x:0,y:0},{id:'M2',x:d,y:0}]});
    }
  }
  gCheck(model);if(typeof gPhysicsCheck==='function')gPhysicsCheck(model);return {model,newIds};
}
function gCadExport(model,pose=null,includeDatums=true){
  // A pose callback accepts a body and returns [world x_mm, y_mm, theta_deg].
  // Export physical outlines or unambiguous zero-width schematic link axes only,
  // never pixel-styled link envelopes, which have no physical width.
  const shapes=[],warnings=[],layers=new Set(['0']);
  const active=typeof gActiveBodies==='function'?gActiveBodies(model):model.bodies.filter(b=>!b.suppressed);
  const activeJoints=typeof gActiveJoints==='function'?gActiveJoints(model):model.joints.filter(j=>!j.suppressed);
  for(const b of active){
    const q=pose?pose(b):[b.x,b.y,b.a],a=q[2]*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const at=p=>[q[0]+c*p[0]-s*p[1],q[1]+s*p[0]+c*p[1]],layer='MW_'+b.id;
    if(!q.every(Number.isFinite))throw Error('Cannot export a nonfinite body pose.');
    const anchors=(b.markers||[]).map(p=>[p.x,p.y]);
    for(const j of activeJoints)for(const k of ['A','B'])if(j[k]===b.id)anchors.push([j[k.toLowerCase()+'x'],j[k.toLowerCase()+'y']]);
    const unique=anchors.filter((p,i)=>!anchors.slice(0,i).some(a=>Math.hypot(a[0]-p[0],a[1]-p[1])<1e-9));
    const add=(type,points,l=layer)=>{layers.add(l);shapes.push({type,points,layer:l})};
    if(b.id!=='G'&&b.kind==='profile'&&Array.isArray(b.outline))add('LWPOLYLINE',b.outline.map(at));
    else if(b.id!=='G'&&unique.length>=2){
      let far=[unique[0],unique[1]],dist=0;
      for(const p of unique)for(const r of unique){const d=Math.hypot(p[0]-r[0],p[1]-r[1]);if(d>dist){dist=d;far=[p,r]}}
      const [p,r]=far,axis=dist>0&&unique.every(v=>Math.abs((r[0]-p[0])*(v[1]-p[1])-(r[1]-p[1])*(v[0]-p[0]))/dist<1e-7);
      if(axis){add('LINE',far.map(at));warnings.push(b.id+': exported only its schematic axis, not a physical silhouette.')}
      else warnings.push(b.id+': body has no physical outline or unique straight axis; only optional datum points exported.');
    }else if(b.id!=='G')warnings.push(b.id+': body has no physical outline; only optional datum points exported.');
    if(includeDatums){if(b.id!=='G'&&!unique.some(p=>Math.hypot(...p)<1e-9))unique.unshift([0,0]);for(const p of unique)add('POINT',[at(p)],'MW_'+b.id+'_DATUM');}
  }
  if(!shapes.length)throw Error('No exportable geometry. Draw a profile or link, or enable datum points.');
  const pairs=[],emit=(...items)=>pairs.push(...items),section=n=>emit(0,'SECTION',2,n),end=()=>emit(0,'ENDSEC');
  // R2000 DXF model-space entities; layer names and body IDs are identifier-safe.
  section('HEADER');emit(9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,9,'$MEASUREMENT',70,1);end();
  section('TABLES');emit(0,'TABLE',2,'LAYER',5,'20',330,'0',100,'AcDbSymbolTable',70,layers.size);
  let layerHandle=0x21;for(const l of layers)emit(0,'LAYER',5,(layerHandle++).toString(16).toUpperCase(),330,'20',100,'AcDbSymbolTableRecord',100,'AcDbLayerTableRecord',2,l,70,0,62,7,6,'CONTINUOUS');emit(0,'ENDTAB');end();
  let handle=0x100;section('ENTITIES');
  for(const e of shapes){
    if(e.points.some(p=>p.some(x=>!Number.isFinite(x))))throw Error('Nonfinite exported geometry.');
    emit(0,e.type,5,(handle++).toString(16).toUpperCase(),100,'AcDbEntity',8,e.layer);
    if(e.type==='LWPOLYLINE'){emit(100,'AcDbPolyline',90,e.points.length,70,1,38,0);for(const [x,y] of e.points)emit(10,x,20,y)}
    else if(e.type==='LINE'){emit(100,'AcDbLine',10,e.points[0][0],20,e.points[0][1],30,0,11,e.points[1][0],21,e.points[1][1],31,0)}
    else{emit(100,'AcDbPoint',10,e.points[0][0],20,e.points[0][1],30,0)}
  }end();emit(0,'EOF');
  return {text:pairs.join('\r\n')+'\r\n',warnings,entities:shapes.length,shapes};
}

let gCadFileEpoch=0;
function gOpenCadExchange(){
  // A native modal keeps file and geometry operations separate from viewport
  // command modes. No file content ever leaves the browser.
  let d=document.getElementById('gCadDialog');
  if(!d){
    d=document.createElement('dialog');d.id='gCadDialog';d.className='g-json-dialog';d.setAttribute('aria-labelledby','gCadHeading');
    d.innerHTML=`<div class="g-json-header"><div><h2 id="gCadHeading">CAD exchange</h2><p>ASCII DXF · world XY · local file</p></div><button type="button" id="gCadClose" aria-label="Close DXF exchange">×</button></div>
      <div class="g-json-body" style="gap:10px">
      <h3 style="margin:0;font-size:13px">Import geometry</h3><p class="g-json-note">Closed straight polylines become separate rigid profiles, not joints or holes. LINE and two-point open polylines can become schematic links. Blocks, curves, widths, and nonplanar geometry are not inferred.</p>
      <label for="gCadFile">DXF drawing (.dxf)</label><input type="file" id="gCadFile" accept=".dxf,application/dxf,image/vnd.dxf,text/plain">
      <label for="gCadUnit">Source length unit</label><select id="gCadUnit"><option value="auto">From DXF ($INSUNITS)</option><option value="4">Millimetres (mm)</option><option value="5">Centimetres (cm)</option><option value="6">Metres (m)</option><option value="1">Inches (in)</option><option value="2">Feet (ft)</option><option value="10">Yards (yd)</option><option value="13">Micrometres (μm)</option></select>
      <label><input type="checkbox" id="gCadLines" checked> Convert straight lines to schematic links</label><label><input type="checkbox" id="gCadCircles"> Approximate circles with 60-sided profiles (not exact circles)</label>
      <div id="gCadPreviewStatus" class="g-json-status" aria-live="polite" style="max-height:180px;overflow:auto">Choose a DXF file to preview.</div>
      <label id="gCadConfirmRow" hidden><input type="checkbox" id="gCadConfirm"> Import supported geometry and accept the listed omissions/approximations.</label>
      <div><button id="gCadImport" type="button" class="primary" disabled>Import as bodies</button></div>
      <p class="g-json-note">An import is one undoable edit. Mass is illustrative; set physical properties and joints after import. Maximum 20 moving bodies.</p>
      <hr style="width:100%;border:0;border-top:1px solid var(--line)">
      <h3 style="margin:0;font-size:13px">Export geometry</h3>
      <label for="gCadExportPose">Configuration</label><select id="gCadExportPose"><option value="initial">Initial model</option><option value="displayed">Displayed solved pose</option></select>
      <label><input type="checkbox" id="gCadDatums" checked> Include marker and joint-anchor datum points</label>
      <p class="g-json-note">Exports physical profile outlines, unambiguous schematic link axes, and optional datum points in mm. No guessed cross sections, loads, joints, or solver state.</p>
      <div id="gCadExportStatus" class="g-json-status" aria-live="polite">DXF export preserves geometry only. Save JSON to preserve the model.</div>
      </div><div class="g-json-footer"><button type="button" id="gCadExport">Export DXF</button><span></span><button type="button" id="gCadDone">Done</button></div>`;
    document.body.appendChild(d);
    const get=id=>document.getElementById(id);let source=null,preview=null;
    const showStatus=(el,message,state='')=>{if(typeof gNoticeInline==='function')gNoticeInline(el,message,state,'cad');else{el.textContent=message;el.dataset.state=state}};
    const show=(message,state='')=>showStatus(get('gCadPreviewStatus'),message,state);
    function refresh(){
      preview=null;get('gCadImport').disabled=true;get('gCadConfirm').checked=false;get('gCadConfirmRow').hidden=true;
      if(!source)return;
      try{
        preview=gCadPreview(source,{unit:get('gCadUnit').value,lines:get('gCadLines').checked,circles:get('gCadCircles').checked});
        const p=preview,issues=p.skipped.length||p.warnings.length;
        const lines=[p.shapes.length+' supported / '+p.entities+' entities • '+p.unit+' → mm', 'Profiles: '+p.shapes.filter(s=>s.kind==='profile').length+' · Links: '+p.shapes.filter(s=>s.kind==='link').length];
        if(p.warnings.length)lines.push(...p.warnings);
        if(p.skipped.length){const groups=new Map();for(const s of p.skipped){const k=s.type+' — '+s.message;groups.set(k,(groups.get(k)||0)+1)}lines.push(p.skipped.length+' omitted:');for(const [k,n] of Array.from(groups).slice(0,24))lines.push(' • '+n+' × '+k);if(groups.size>24)lines.push(' • '+(groups.size-24)+' additional omission categories.')}
        const room=gm.bodies.length+p.shapes.length<=21;
        if(!room)lines.push('Import exceeds the 20-moving-body limit.');
        show(lines.join('\n'),issues||!room?'warning':'ok');get('gCadConfirmRow').hidden=!issues;get('gCadImport').disabled=!room||!p.shapes.length||!!issues;
      }catch(e){show(e.message,'error')}
    }
    get('gCadFile').onchange=async()=>{
      const f=get('gCadFile').files?.[0],epoch=++gCadFileEpoch;source=null;preview=null;get('gCadImport').disabled=true;get('gCadConfirmRow').hidden=true;
      if(!f){show('Choose a DXF file to preview.');return}
      if(f.size>5e6){show('DXF exceeds the 5 MB limit.','error');return}
      show('Reading local drawing…');
      try{const data=await f.text();if(epoch!==gCadFileEpoch)return;source=data;refresh()}catch(e){if(epoch===gCadFileEpoch)show('Could not read file: '+e.message,'error')}
    };
    for(const id of ['gCadUnit','gCadLines','gCadCircles'])get(id).onchange=refresh;
    get('gCadConfirm').onchange=()=>{get('gCadImport').disabled=!preview?.shapes?.length||gm.bodies.length+preview.shapes.length>21||!get('gCadConfirm').checked};
    get('gCadImport').onclick=()=>{
      try{
        if(!preview||((preview.warnings.length||preview.skipped.length)&&!get('gCadConfirm').checked))throw Error('Review and accept the import notices first.');
        const {model,newIds}=gCadCreateAssembly(gm,preview);
        gEditorMode('select',false);gm=model;gSelected='body:'+newIds.at(-1);
        gInvalidate('Imported '+newIds.length+' independent DXF bodies. Connect them and set physical properties.');
        gSelect(gSelected);gFit();source=null;preview=null;get('gCadFile').value='';show('Imported '+newIds.length+' bodies.');get('gCadImport').disabled=true;get('gCadConfirmRow').hidden=true;d.close();
      }catch(e){show(e.message,'error')}
    };
    get('gCadExport').onclick=()=>{
      const status=get('gCadExportStatus');
      try{
        const usePose=get('gCadExportPose').value==='displayed';let pose=null;
        if(usePose){
          const f=gCurrent(),l=gr?.l||gLayout(gm);if(!f?.ok||!Array.isArray(f.q))throw Error('No displayed solved configuration. Select Initial model or run/assemble first.');
          pose=b=>{const p=gPose(l,f.q,b.id);return [p[0]*GL,p[1]*GL,p[2]/GDEG]};
        }
        const exp=gCadExport(gm,pose,get('gCadDatums').checked),name=(gm.name.replace(/[^a-z0-9_-]+/gi,'_')||'Assembly')+'.dxf';
        gDownload(name,exp.text,'application/dxf');showStatus(status,'Exported '+exp.entities+' DXF entities (mm).'+(exp.warnings.length?'\n'+exp.warnings.join('\n'):''),exp.warnings.length?'warning':'ok');
      }catch(e){showStatus(status,e.message,'error')}
    };
    get('gCadClose').onclick=get('gCadDone').onclick=()=>d.close();
    d.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();d.close()}});
    d.addEventListener('keyup',e=>e.stopPropagation());
    d.addEventListener('close',()=>{gCadFileEpoch++;source=null;preview=null;get('gCadFile').value='';get('gCadImport').disabled=true;get('gCadConfirmRow').hidden=true;show('Choose a DXF file to preview.');});
  }
  gStop();document.getElementById('gCadExportPose').querySelector('option[value="displayed"]').disabled=!gCurrent()?.ok;
  document.getElementById('gCadExportPose').value='initial';{const status=document.getElementById('gCadExportStatus'),msg='DXF export preserves geometry only. Save JSON to preserve the model.';if(typeof gNoticeInline==='function')gNoticeInline(status,msg,'','cad');else{status.textContent=msg;status.dataset.state=''}};
  if(!d.open)d.showModal();
}
// Safe for the regression DOM shims: the dialog is created only on demand.
if(typeof document!=='undefined'){const button=document.getElementById('gCadExchange');if(button)button.onclick=gOpenCadExchange}
