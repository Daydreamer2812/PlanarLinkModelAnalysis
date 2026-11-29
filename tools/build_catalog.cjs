#!/usr/bin/env node
'use strict';
/* Rebuild the catalog and robot gallery illustrations using runtime factories
   and the same SVG renderer as the browser. No external dependencies. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),root=path.resolve(__dirname,'..');
const {loadEngine}=require('./run-model.cjs');
const {context,invoke}=loadEngine();
for(const name of ['scene','engineering-tools']){
 const filename=path.join(root,'src',name+'.js');vm.runInContext(fs.readFileSync(filename,'utf8'),context,{filename});
}
context.gEsc=v=>String(v).replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
const rows=invoke('gExampleCatalog.map(([group,desc,rows,key])=>({group,desc,key,rows:rows.map(([id,name,summary])=>({id,name,summary,source:gExampleSource(id)}))}))');
const count=rows.reduce((n,g)=>n+g.rows.length,0);
const escape=v=>String(v).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[x]));
const md=v=>v.replace(/\|/g,'\\|');
const all=rows.flatMap(g=>g.rows),robots=all.filter(r=>r.source==='robotics');
const text=['# Example library','',
 '[Documentation home](../README.md) · [Quick start](../guide/quickstart.md) · [Robot tutorial](../guide/robotics.md) · [Solver methods](solvers.md)','',
 `Open **Examples**. The library contains **${count} curated entries** (${count-1} runnable assemblies and one blank template), including ${robots.length} new robot models. Find a mechanism by name, ID, joint sequence or feature. **Family** describes the mechanism type; **Collection** filters provenance independently (New robotics, 507 Movements, Other built-ins). Every ID occurs once. Dynamics experiments can intentionally share hardware but change the physical experiment. All dimensions and loads are illustrative.`,'',
 '## Category index','','| Family | Entries | Focus |','| --- | ---: | --- |',...rows.map(g=>`| ${g.group} | ${g.rows.length} | ${g.desc} |`),'',
 '## Complete catalog','','IDs are stable CLI preset identifiers. Load a model and use Save assembly for editable JSON. Historical parameter cases remain in the [507 archive](brown-catalog.md).',''];
for(const g of rows){
 text.push('### '+g.group,'',g.desc,'','| Preset ID | Example | Purpose | Collection |','| --- | --- | --- | --- |',...g.rows.map(r=>`| \`${r.id}\` | ${md(r.name)} | ${md(r.summary)} | ${({robotics:'New robotics',brown:'507-inspired',library:'Built-in'})[r.source]} |`),'');
}
text.push('## Robotics gallery','','![Robot gallery generated from the actual model geometry](../assets/gallery-robotics.svg)','','Delta-type and Orthoglide-type examples are planar mechanisms. SCARA is the RRR planar positioning/yaw abstraction, not a spatial SCARA with a vertical axis. The 3-leg platforms move in X/Y/yaw. The geometry is not validated for physical collisions or industrial packaging.','',
 '## Extend the catalog','','The authoritative category and ID registry lives in [src/examples/catalog.js](../../src/examples/catalog.js). Factories are grouped in [robots.js](../../src/examples/robots.js), [machines.js](../../src/examples/machines.js), and [dynamics.js](../../src/examples/dynamics.js). Rebuild this document and the gallery figure with `node tools/build_catalog.cjs`, then rebuild the portal using `python tools/build_docs.py`.','');
fs.writeFileSync(path.join(root,'docs/reference/examples.md'),text.join('\n'));
function sheet(file,list,title,cols=3){
 const w=334,h=218,head=42,W=cols*w,H=head+Math.ceil(list.length/cols)*h;
 let svg=`<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escape(title)}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><title>${escape(title)}</title><rect width="100%" height="100%" fill="#fff"/><text x="13" y="26" font-family="Arial,sans-serif" font-size="18" font-weight="bold" fill="#27444b">${escape(title)}</text>`;
 list.forEach((r,i)=>{
  context.previewId=r.id;const image=invoke('gTemplatePreview(previewId)');
  if(/NaN|Infinity/.test(image))throw Error('Invalid preview '+r.id);
  const x=i%cols*w,y=head+Math.floor(i/cols)*h;
  svg+=`<rect x="${x+6}" y="${y+5}" width="322" height="209" rx="4" fill="#fafbfc" stroke="#c6d5d8"/>`+
   image.replace('<svg ',`<svg x="${x+12}" y="${y+10}" width="310" height="168" `)+
   `<text x="${x+14}" y="${y+193}" font-family="Arial,sans-serif" font-size="12" font-weight="bold" fill="#243b43">${escape(r.name)}</text><text x="${x+14}" y="${y+207}" font-family="Arial,sans-serif" font-size="10" fill="#637981">${escape(r.id)}</text>`;
 });
 fs.writeFileSync(path.join(root,'docs/assets',file),svg+'</svg>\n');
}
const key=['robot-scara','robot-rrp','robot-ppr','robot-4r','robot-delta2d','robot-orthoglide2d','robot-3prr','robot-3rrp','robot-3ppr','robot-rrr-prr-rpr','robot-slider-jaws','robot-fourbar-finger'];
sheet('gallery-robotics.svg',key.map(id=>all.find(r=>r.id===id)),'Robotics library · selected model geometry',3);
console.log(`Built catalog: ${count} entries, ${robots.length} new robots, ${rows.length} families.`);

// The legend uses the actual scene primitives; regenerate it with the catalog.
const symbols=invoke(`(()=>{
 const a=[37,65],b=[234,65],r=1,ref='legend',rows=[];
 const axial=kind=>gAxialSymbol(ref,kind,a,b,r,null)+gMechanicalCircle(ref,a,3,r,gPassiveInk,null,'#fff')+gMechanicalCircle(ref,b,3,r,gPassiveInk,null,'#fff');
 rows.push(['Spring','Axial elastic element',axial('spring')],['Damper','Viscous piston / cylinder',axial('damper')],['Spring + damper','Parallel elastic and viscous paths',axial('spring-damper')]);
 rows.push(['Cable','Solid: tension / dashed: slack',gMechanicalLine(ref,[[37,53],[234,53]],1,gCableInk,null,2.4)+gMechanicalLine(ref,[[37,78],[234,78]],1,gCableInk,null,2.4,'5 4')]);
 for(const crossed of [false,true]){
  const a=[66,65],b=[203,65],ra=24,rb=17;
  rows.push([crossed?'Crossed belt':'Open belt',crossed?'Opposite rotation · closed path':'Same rotation · closed path',gBeltSymbol(ref,a,b,ra,rb,gBeltTangentSegments(a,b,ra,rb,crossed),1,null,{angleA:-.5,angleB:crossed?.7:-.7,shaftDelta:.5,compact:true})]);
 }
 rows.push(['Ideal gear','Shaft relation · illustrative teeth',gGearPairSymbol(ref,[135,66],[1,0],2.4,null)],['Cam law','Illustrative lobe, roller and guide',gCamSymbol(ref,[122,65],[1,0],2.4,null)],['Torsion spring','Rotary elastic coordinate',gTorsionSpringSymbol(ref,[135,68],[1,0],2.3,null)]);
 return rows;
})()`);
const sw=280,sh=126,head=48,cols=3,W=sw*cols,H=head+Math.ceil(symbols.length/cols)*sh+14;
let legend=`<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Mechanical symbol legend" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><title>Mechanical symbol legend</title><rect width="100%" height="100%" fill="#fff"/><text x="15" y="27" font-family="Arial,sans-serif" font-size="19" font-weight="bold" fill="#27444b">Mechanical symbols · PLMA</text><text x="15" y="42" font-size="10.5" font-family="Arial,sans-serif" fill="#52616a">Conventional schematic glyphs generated by the workspace renderer · not manufacturing drawings</text>`;
symbols.forEach(([title,desc,shape],i)=>{
 const x=i%cols*sw,y=head+Math.floor(i/cols)*sh;
 legend+=`<g transform="translate(${x} ${y})"><rect x="6" y="5" width="268" height="119" rx="5" fill="#fafbfc" stroke="#c6d5d8"/><text x="15" y="23" font-family="Arial,sans-serif" font-size="13" font-weight="bold" fill="#243b43">${escape(title)}</text>${shape}<text x="15" y="113" font-family="Arial,sans-serif" font-size="10.5" fill="#52616a">${escape(desc)}</text></g>`;
});
fs.writeFileSync(path.join(root,'docs/assets/mechanical-symbols.svg'),legend+'</svg>\n');

// A storyboard uses solved poses and one fixed camera per mechanism. It is
// deliberately a sequence of actual sampled frames, not a second animation.
const story=invoke(`(()=>{
 const cases=[['machine-belt-drive','Crossed belt',[0,.17,.39]],['dyn-msd-damped','Spring–damper',[0,.11,.32]],['machine-cam-valve','Cam follower',[0,.16,.41]]];
 return cases.map(([id,title,fractions])=>{
  const m=gNormalize(gPreset(id)),run=gConsumeSteps(gRunCalculation(m)),l=run.result.l,frames=run.result.frames,selected=fractions.map(x=>Math.round(x*(frames.length-1))),pts=[];
  for(const i of selected){const q=frames[i].q;
   for(const b of m.bodies){
    const a=gPose(l,q,b.id);pts.push([a[0]*GL,a[1]*GL]);for(const p of b.markers||[])pts.push(gWorld(a,p.x,p.y).map(x=>x*GL));
    for(const p of (gAssetOutline(b)||b.outline||[]))pts.push(gWorld(a,...p).map(x=>x*GL));
   }
   for(const j of m.joints)for(const [body,x,y] of [[j.A,j.ax,j.ay],[j.B,j.bx,j.by]])pts.push(gWorld(gPose(l,q,body),x,y).map(v=>v*GL));
   pts.push(...gConnectorBounds(m,l,q),...gTransmissionBounds(m,l,q));
  }
  const W=310,H=178,x0=Math.min(...pts.map(p=>p[0])),x1=Math.max(...pts.map(p=>p[0])),y0=Math.min(...pts.map(p=>p[1])),y1=Math.max(...pts.map(p=>p[1])),scale=Math.min((W-58)/Math.max(40,x1-x0),(H-65)/Math.max(40,y1-y0)),ox=W/2-(x0+x1)*scale/2,oy=H/2+(y0+y1)*scale/2,project=v=>[ox+v[0]*GL*scale,oy-v[1]*GL*scale];
  return [title,selected.map(i=>{
   const f=frames[i],q=f.q,p=run.physics.frames[i],svg=gSceneGeometry(m,l,q,project,{preview:true,labels:false,W,H,scale}).html+gConnectorOverlay(m,l,q,project,1/.76,false,p,false)+gTransmissionOverlay(m,l,q,project,1/.76,false,false);
   const degrees=j=>((gPose(l,q,j.B)[2]-gPose(l,q,j.A)[2])/GDEG).toFixed(1);
   let state='';
   if(id==='machine-belt-drive')state='θ₁ = '+degrees(m.joints[0])+'° · θ₂ = '+degrees(m.joints[1])+'°';
   if(id==='dyn-msd-damped'){const c=m.physics.connectors[0],a=gWorld(gPose(l,q,c.A),c.ax,c.ay),b=gWorld(gPose(l,q,c.B),c.bx,c.by);state='ΔL = '+(gDistance(a,b)*GL-c.rest).toFixed(1)+' mm'}
   if(id==='machine-cam-valve')state='Lift = '+gCamProfile(m.physics.gears[0],gPose(l,q,m.joints[0].B)[2]-gPose(l,q,m.joints[0].A)[2]).liftMm.toFixed(1)+' mm';
   return {svg,state,time:(i/(frames.length-1)*m.physics.duration).toFixed(2)};
  })];
 });
})()`);
const storyW=1002,storyH=730;
let storyboard=`<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Three mechanisms at different solved times" width="${storyW}" height="${storyH}" viewBox="0 0 ${storyW} ${storyH}"><title>Frame-synchronized mechanism symbols</title><rect width="100%" height="100%" fill="#fff"/><text x="13" y="26" font-family="Arial,sans-serif" font-size="19" font-weight="bold" fill="#27444b">Motion glyphs · actual solved frames</text><text x="13" y="43" font-family="Arial,sans-serif" font-size="11" fill="#62747b">One camera per row; belt dots, spokes, spring pitch and follower gauge track the sampled pose.</text>`;
story.forEach(([title,states],r)=>{
 const y=55+r*224;
 storyboard+=`<text x="13" y="${y+15}" font-size="13" font-weight="bold" font-family="Arial,sans-serif" fill="#243b43">${escape(title)}</text>`;
 states.forEach(({svg,state,time},i)=>{
  const x=i*334+6;storyboard+=`<rect x="${x}" y="${y+22}" width="322" height="194" rx="5" fill="#fafbfc" stroke="#c6d5d8"/><g transform="translate(${x+6} ${y+24})">${svg}</g><text x="${x+12}" y="${y+207}" font-family="Arial,sans-serif" font-size="11" fill="#304952">t = ${time} s · ${escape(state)}</text>`;
 });
});
fs.writeFileSync(path.join(root,'docs/assets/motion-symbols.svg'),storyboard+'</svg>\n');
