"use strict";
/* Classic same-origin worker; no dependencies outside the static source tree. */
importScripts('compat.js?v=plma-20261130-10','kinematics.js?v=plma-20261130-10','contact.js?v=plma-20261130-10','dynamics.js?v=plma-20261130-10','forward.js?v=plma-20261130-10','trace.js?v=plma-20261130-10','measurements.js?v=plma-20261130-10','solver-run.js?v=plma-20261130-10');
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
