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
  rows.push([crossed?'Crossed belt':'Open belt',crossed?'Opposite rotation · closed path':'Same rotation · closed path',gBeltSymbol(ref,a,b,ra,rb,gBeltTangentSegments(a,b,ra,rb,crossed),1,null)]);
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
