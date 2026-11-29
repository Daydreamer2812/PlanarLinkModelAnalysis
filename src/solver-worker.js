"use strict";
/* Classic same-origin worker; no dependencies outside the static source tree. */
importScripts('compat.js?v=plma-20261129-2','kinematics.js?v=plma-20261129-2','contact.js?v=plma-20261129-2','dynamics.js?v=plma-20261129-2','forward.js?v=plma-20261129-2','trace.js?v=plma-20261129-2','measurements.js?v=plma-20261129-2','solver-run.js?v=plma-20261129-2');
self.onmessage=({data})=>{
 if(data?.type!=='run')return;
 let lastTime=-Infinity,lastStage='';
 try{
  const result=gConsumeSteps(gRunCalculation(data.model),progress=>{
   const now=performance.now();
   if(progress.stage!==lastStage||now-lastTime>=50||progress.done===progress.total){
    self.postMessage({type:'progress',progress});lastTime=now;lastStage=progress.stage;
   }
  });
  self.postMessage({type:'result',result});
 }catch(error){self.postMessage({type:'error',message:error?.message||String(error)})}
};
