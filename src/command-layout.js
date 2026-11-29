"use strict";
/* V19: route secondary commands to existing editors. The toolbar is a single
   command surface: no extra model panels and no additional solver modes. */
const gWorkspaceCommandRoutes={
 gMotionSetup:'motion',gServoSetup:'servo',gJointSpringSetup:'spring',
 gConnectorSetup:'connector',gStopSetup:'stop',gGearSetup:'gear',
 gInitialSetup:'initial',gLoadProfileSetup:'profile',gVectorSetup:'vectors',gControlSetup:'control'
};
function gBindCommandLayout(){
 for(const [id,tab] of Object.entries(gWorkspaceCommandRoutes)){
  const b=ge(id);if(b)b.onclick=()=>tab==='gear'&&typeof gSpecialOpen==='function'?gSpecialOpen('gear'):gEngOpen(tab);
 }
 const appearance=ge('gBodyAppearance');
 if(appearance)appearance.onclick=()=>gBodyAssetOpen(gSelected);
 // Synchronize selected-body availability at menu opening without rebuilding
 // the menu or changing a tool/selection. Command search may still explain
 // how to select a body when no moving object is selected.
 const menu=ge('gBodyTools');
 if(menu&&appearance)menu.addEventListener('beforetoggle',e=>{
  if(e.newState==='open'){
   const selected=gSelectionRefs();
   appearance.disabled=selected.length!==1||!selected[0]?.startsWith('body:')||selected[0]==='body:G';
   appearance.title=appearance.disabled?'Select one moving body or link first':'Edit display color and local outline';
  }
 });
}
