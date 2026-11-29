"use strict";
/* Classic same-origin worker; no dependencies outside the static source tree. */
importScripts('compat.js?v=plma-20261129-9a','kinematics.js?v=plma-20261129-9a','contact.js?v=plma-20261129-9a','dynamics.js?v=plma-20261129-9a','forward.js?v=plma-20261129-9a','trace.js?v=plma-20261129-9a','measurements.js?v=plma-20261129-9a','solver-run.js?v=plma-20261129-9a');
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
