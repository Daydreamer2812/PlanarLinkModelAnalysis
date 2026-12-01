"use strict";
/* Common calculation pipeline for worker, cooperative local-file fallback,
   and synchronous verification. Each checkpoint reflects actual solver work. */
function* gRunCalculation(model,choices=[]){
 yield {stage:'prepare'};
 gCheck(model);gPhysicsCheck(model);
 const mode=gResolvedPhysicsMode(model);
 let result,physics=null;
 if(mode==='forward'){
  result=yield* gForwardSweepSteps(model);physics=result.physics;result.kind='forward';
 }else{
  result=yield* gSweepSteps(model,choices);
  if(result.frames.length)physics=yield* gPhysicsSweepSteps(model,result);
 }
 if(model.physics?.singularityPolicy==='branch'&&mode!=='kinematics')result.message+=' Branch policy is restricted to kinematics; strict rank checks retained for '+mode+'.';
 return {mode,result,physics};
}
