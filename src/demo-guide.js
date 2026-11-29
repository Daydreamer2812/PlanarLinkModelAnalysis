"use strict";
/* Guided machine examples: metadata describes existing assemblies and plot
   specifications. It never alters the solver model or invents results. */
let gMachineDemoKey='';
const gDemoWindowId='machine-demo-guide';
function gMachineDemoInfoFor(key){return (typeof gRobotGuide==='function'&&gRobotGuide(key))||(typeof gMachineDemoInfo!=='undefined'?gMachineDemoInfo[key]:null)||(typeof gDynamicsDemoInfo!=='undefined'?gDynamicsDemoInfo[key]:null)||null}
function gMachineDemoLoaded(key){
 gMachineDemoKey=gMachineDemoInfoFor(key)?key:'';
 const b=ge('gDemoGuide');if(b)b.hidden=!gMachineDemoKey;
 if(typeof gPopupRegistered==='function'&&gPopupRegistered(gDemoWindowId)&&gPopupIsOpen(gDemoWindowId))gPopupClose(gDemoWindowId);
}
function gDemoPlotSpecs(info,m=gm){
 return (info?.plots||[]).map(p=>gAdvBoundSpec(m,p.quantity,p.id,p.local||null)).filter(Boolean);
}
function gDemoOpenSpecial(info){
 const panel=info?.panel;
 if(panel==='force'){gOpenForceWorkspace();return}
 if(panel&&typeof gSpecialOpen==='function')gSpecialOpen(panel);
}
function gDemoRefresh(){
 const info=gMachineDemoInfoFor(gMachineDemoKey),body=ge('gDemoContent');if(!info||!body)return;
 const spec=gDemoPlotSpecs(info),groupList=(info.features||[]).map(v=>'<span>'+gEsc(v)+'</span>').join(''),
  tasks=(info.steps||[]).map(v=>'<li>'+gEsc(v)+'</li>').join('');
 const title=gm.name,guideLabel=info.panel==='force'?'Force analysis':info.panel==='gear'?'Gear panel':info.panel==='belt'?'Belt panel':info.panel==='cam'?'Cam panel':info.panel==='contact'?'Contact panel':info.panel==='cable'?'Cable panel':'Element panel';
 body.innerHTML='<h3>'+gEsc(title)+'</h3><p class="g-demo-muted">Illustrative planar model · dimensions and material properties are examples.</p><div class="g-demo-tags">'+groupList+'</div><h4>Try this workflow</h4><ol>'+tasks+'</ol><div class="g-demo-actions"><button type="button" class="primary" data-demo-act="run">Run simulation</button>'+(info.panel?'<button type="button" data-demo-act="panel">'+gEsc(guideLabel)+'</button>':'')+'</div><h4>Recommended plots</h4><div class="g-demo-plots">'+spec.map((s,i)=>'<button type="button" data-demo-plot="'+i+'"><span>'+gEsc(s.label)+'</span><small>'+gEsc(s.unit)+' · New plot</small></button>').join('')+'</div><div class="g-demo-actions"><button type="button" data-demo-act="study">Design study</button><button type="button" data-demo-act="compare">Compare runs</button></div><p class="g-demo-muted">Plot instruments use solved frames only. Edit parameters and rerun to explore variants.</p>';
 body.querySelectorAll('[data-demo-plot]').forEach(b=>b.onclick=()=>{const s=spec[Number(b.dataset.demoPlot)];if(!s)return;if(!gAdvResolvedSpec(gm,s)){gTell('Failed','The recommended measurement is no longer available. Restore its target.');return}gPinCanvasPlot({specs:[s],title:s.label,xmode:'time',style:'line'});});
 body.querySelectorAll('[data-demo-act]').forEach(b=>b.onclick=()=>{
  switch(b.dataset.demoAct){case 'run':if(!gRunJob)gStartRun(true);break;case 'panel':gDemoOpenSpecial(info);break;case 'study':ge('gStudy')?.click();break;case 'compare':if(typeof gOpenComparison==='function')gOpenComparison();break;}
 });
}
function gOpenMachineDemo(){
 if(!gMachineDemoKey||!gPopupRegistered(gDemoWindowId))return;
 gDemoRefresh();gPopupOpen(gDemoWindowId);
}
function gBindMachineDemos(){
 const e=ge('gDemoWindow'),b=ge('gDemoGuide');if(!e||!b||typeof gPopupRegister!=='function')return;
 b.onclick=gOpenMachineDemo;
 gPopupRegister({id:gDemoWindowId,element:e,header:ge('gDemoHeader'),handle:ge('gDemoHandle'),close:ge('gDemoClose'),resize:ge('gDemoResize'),width:390,height:465,minWidth:300,minHeight:225,placement:'top-right'});
}
