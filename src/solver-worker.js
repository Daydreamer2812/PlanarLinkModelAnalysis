"use strict";
/* Classic same-origin worker; no dependencies outside the static source tree. */
importScripts('compat.js?v=15.2','kinematics.js?v=15.2','dynamics.js?v=15.2','forward.js?v=15.2','trace.js?v=15.2','measurements.js?v=15.2','solver-run.js?v=15.2');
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
