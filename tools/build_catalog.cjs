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
