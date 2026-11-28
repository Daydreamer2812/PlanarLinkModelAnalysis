"use strict";
/* Common calculation pipeline for worker, cooperative local-file fallback,
   and synchronous verification. Each checkpoint reflects actual solver work. */
function* gRunCalculation(model){
 yield {stage:'prepare'};
 gCheck(model);gPhysicsCheck(model);
 const mode=gResolvedPhysicsMode(model);
 let result,physics=null;
 if(mode==='forward'){
  result=yield* gForwardSweepSteps(model);physics=result.physics;result.kind='forward';
 }else{
  result=yield* gSweepSteps(model);
  if(result.frames.length)physics=yield* gPhysicsSweepSteps(model,result);
 }
 return {mode,result,physics};
}
