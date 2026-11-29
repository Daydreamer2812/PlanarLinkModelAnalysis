"use strict";
/* Classic same-origin worker; no dependencies outside the static source tree. */
importScripts('compat.js?v=20','kinematics.js?v=20','contact.js?v=20','dynamics.js?v=20','forward.js?v=20','trace.js?v=20','measurements.js?v=20','solver-run.js?v=20');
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
