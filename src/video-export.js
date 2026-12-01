"use strict";
/* Motion video export uses the same SVG renderer and accepted solver timestamps
   as playback. No screen capture, input edits, resimulation or pose interpolation. */
const gVideoFieldIds=['gVideoResolution','gVideoFPS','gVideoSpeed','gVideoFormat','gVideoCamera','gVideoGrid','gVideoLabels','gVideoTime'];
const gVideoMaxSeconds=180,gVideoMaxBytes=256*1024*1024;
let gVideoJob=null,gVideoLast=null;
const gVideoMimes=[
 {label:'MP4 · browser encoder',ext:'mp4',types:['video/mp4;codecs=avc1.42E01E','video/mp4']},
 {label:'WebM · VP9',ext:'webm',types:['video/webm;codecs=vp9']},
 {label:'WebM · VP8 / browser default',ext:'webm',types:['video/webm;codecs=vp8','video/webm']}
];
function gVideoFormats(){
 if(typeof MediaRecorder!=='function'||typeof HTMLCanvasElement==='undefined'||typeof HTMLCanvasElement.prototype.captureStream!=='function')return [];
 return gVideoMimes.flatMap(f=>{
  const mime=f.types.find(t=>typeof MediaRecorder.isTypeSupported!=='function'||MediaRecorder.isTypeSupported(t));
  return mime?[{label:f.label,ext:f.ext,mime}]:[];
 });
}
function gVideoMotion(){
 const frames=gr?.frames||[],times=[];
 for(let i=0;i<frames.length;i++){
  const f=frames[i],t=gPlaybackTimeAt(i);
  if(!f?.ok||!f.q?.every(Number.isFinite)||!Number.isFinite(t)||(i&&t<times[i-1]))break;
  times.push(t);
 }
 return {frames:frames.slice(0,times.length),times,partial:!gr?.complete||gp?.complete===false||times.length!==frames.length,
  start:times[0],end:times.at(-1),span:times.length>1?times.at(-1)-times[0]:0};
}
function gVideoEnableUI(){
 const possible=!!gr?.frames?.length&&gr.frames.length>1;
 for(const id of ['gExportVideo','gExportVideoMenu'])if(ge(id))ge(id).disabled=!possible;
}
// Nearest solved frame on the physical time axis, also for variable-step runs.
function gVideoFrameAt(times,t){
 let lo=0,hi=times.length-1;
 while(lo<hi){const mid=(lo+hi)>>1;if(times[mid]<t)lo=mid+1;else hi=mid}
 return lo>0&&Math.abs(times[lo-1]-t)<Math.abs(times[lo]-t)?lo-1:lo;
}
function gVideoSettings(){
 const [width,height]=ge('gVideoResolution').value.split('x').map(Number),fps=Number(ge('gVideoFPS').value),speed=Number(ge('gVideoSpeed').value),
  format=gVideoFormats().find(x=>x.mime===ge('gVideoFormat').value);
 if(![1280,1920,2560].includes(width)||height!==width*9/16||![24,30,60].includes(fps)||![.25,.5,1,2,4].includes(speed))throw Error('Invalid video settings.');
 return {width,height,fps,speed,format,fit:ge('gVideoCamera').value==='fit',grid:ge('gVideoGrid').checked,labels:ge('gVideoLabels').checked,caption:ge('gVideoTime').checked};
}
function gVideoUpdate(){
 const info=gVideoMotion(),settings=gVideoSettings(),duration=info.span/settings.speed;
 ge('gVideoSummary').textContent=gm.name+' · '+info.frames.length+' solved frames'+(info.partial?' · Partial result (valid prefix only).':'');
 ge('gVideoDuration').textContent=info.span>0?'Simulation: '+gFmt(info.start,3)+'–'+gFmt(info.end,3)+' s · Video: about '+gFmt(duration,2)+' s'+(duration>gVideoMaxSeconds?' · Maximum '+gVideoMaxSeconds+' s; increase playback speed.':''):'Run a motion with at least two valid time samples first.';
 ge('gVideoStart').disabled=!!gVideoJob||!settings.format||!(info.span>0)||duration>gVideoMaxSeconds;
 if(!settings.format)ge('gVideoStatus').textContent='This browser does not support local video recording.';
}
function gVideoOpen(){
 if(gRunJob||gVideoJob||gDrag||gDraggingPose)return;
 gStop();gVideoLast=null;
 const options=gVideoFormats(),select=ge('gVideoFormat');
 select.innerHTML=options.map(o=>'<option value="'+gEsc(o.mime)+'">'+gEsc(o.label)+'</option>').join('')||'<option value="">Not supported</option>';
 // Prefer MP4 if the browser advertises support, otherwise the best WebM codec.
 ge('gVideoGrid').checked=gShowGrid;ge('gVideoLabels').checked=gShowLabels;
 ge('gVideoSpeed').value=ge('gSpeed').value||'1';
 ge('gVideoProgress').value=0;ge('gVideoStatus').textContent='Choose settings, then export.';
 ge('gVideoDownload').hidden=true;gVideoUpdate();ge('gVideoDialog').showModal();
}
function gVideoCamera(info,settings){
 const W=960,H=540,css=1;
 if(!settings.fit&&gViewTransform&&gCanvasW>0&&gCanvasH>0){
  const k=Math.min(W/gCanvasW,H/gCanvasH),{scale,ox,oy}=gViewTransform;
  return {W,H,css:gViewCssScale()/k,scale:scale*k,ox:(W-gCanvasW*k)/2+ox*k,oy:(H-gCanvasH*k)/2+oy*k};
 }
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
 const add=p=>{if(!p?.every(Number.isFinite))return;x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1])};
 for(const f of info.frames){
  for(const p of gPoints(gr.l,f.q))add(p);
  // Include rail endpoints even for joints imported without visualGuide.
  for(const j of gActiveJoints(gm))if(j.type==='P'){
   const pose=gPose(gr.l,f.q,j.A),p=gWorld(pose,j.ax,j.ay),a=pose[2]+j.axis*GDEG;
   for(const d of gTravelSpan(gm,j))add([p[0]*GL+d*Math.cos(a),p[1]*GL+d*Math.sin(a)]);
  }
 }
 for(const p of gTraceBounds(gm,gr)||[])add(p);
 if(![x0,x1,y0,y1].every(Number.isFinite))throw Error('No finite geometry to record.');
 const xs=x1-x0,ys=y1-y0,span=Math.max(xs,ys,40),scale=Math.min((W-170)/(Math.max(40,xs)+span*.12),(H-170)/(Math.max(40,ys)+span*.12),8);
 if(!(scale>0)||!Number.isFinite(scale))throw Error('Invalid video camera bounds.');
 return {W,H,css,scale,ox:W/2-(x0+x1)/2*scale,oy:H/2+(y0+y1)/2*scale};
}
function gVideoSVG(job,index){
 const {camera:c,settings:s,info}=job;
 if(gm!==job.model||gr!==job.result||gp!==job.physics)throw Error('Simulation changed. Run again before exporting.');
 // Existing dynamic overlays read the current solved frame. Change only the
 // renderer context synchronously and restore even if a rendering error occurs.
 const saved=[gi,gHitIndex,gCanvasW,gCanvasH,gShowGrid,gShowLabels,gJointLabels];
 let markup;
 try{
  gi=index;gCanvasW=c.W;gCanvasH=c.H;gShowGrid=s.grid;gShowLabels=s.labels;gJointLabels=s.labels&&saved[6];
  markup=gDrawMarkup(gr.l,info.frames[index].q,{...c,exportScene:true});
 }finally{[gi,gHitIndex,gCanvasW,gCanvasH,gShowGrid,gShowLabels,gJointLabels]=saved}
 const style='<style>.g-selection-ring,.g-trace-select-ring{display:none}.g-measure-object{color:#986b31}.g-measure-line,.g-measure-tick,.g-measure-extension{fill:none;stroke:currentColor;stroke-width:1.4;stroke-linecap:round}.g-measure-extension{stroke-dasharray:3 3;stroke-width:1;opacity:.8}.g-measure-point{fill:white;stroke:currentColor;stroke-width:1.2}.g-measure-text{fill:currentColor;stroke:white;stroke-width:3;paint-order:stroke;stroke-linejoin:round;font-weight:600;font-family:Segoe UI,Arial,sans-serif}</style>';
 if(s.caption){
  const label=(gm.name.length>72?gm.name.slice(0,71)+'…':gm.name)+(info.partial?' · Partial result':'');
  const frame='t = '+gFmt(info.times[index],3)+' s  |  '+(index+1)+' / '+info.frames.length;
  markup+='<rect x="8" y="8" width="'+Math.min(c.W-16,Math.max(220,label.length*7.1+24))+'" height="42" rx="3" fill="white" fill-opacity=".95" stroke="#dce2e4"/>'+gSvgText([18,25],label,'#34474b',13,'font-weight="600"')+gSvgText([18,41],frame,'#52616a',11.5);
 }
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+s.width+'" height="'+s.height+'" viewBox="0 0 '+c.W+' '+c.H+'">'+style+markup+'</svg>';
}
function gVideoWait(job,ms){
 return new Promise((resolve,reject)=>{
  const signal=job.abort.signal;
  if(signal.aborted){reject(signal.reason);return}
  const onAbort=()=>{clearTimeout(timer);reject(signal.reason)};
  const timer=setTimeout(()=>{signal.removeEventListener('abort',onAbort);resolve()},Math.max(0,ms));
  signal.addEventListener('abort',onAbort,{once:true});
 });
}
async function gVideoPaint(job,ctx,index){
 if(job.abort.signal.aborted)throw job.abort.signal.reason;
 const svg=gVideoSVG(job,index),url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
 try{
  const img=new Image();img.src=url;await img.decode();
  if(job.abort.signal.aborted)throw job.abort.signal.reason;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,job.settings.width,job.settings.height);ctx.drawImage(img,0,0);
 }finally{URL.revokeObjectURL(url)}
}
function gVideoBusy(busy){
 for(const id of gVideoFieldIds)ge(id).disabled=busy;
 ge('gVideoStart').disabled=busy;ge('gVideoCancel').textContent=busy?'Cancel export':'Close';
 ge('gVideoClose').disabled=busy;ge('gVideoDownload').hidden=busy||!gVideoLast;
}
function gVideoCancel(){
 if(gVideoJob){gVideoJob.abort.abort(Error('Export canceled. No partial video was saved.'));ge('gVideoCancel').disabled=true}
 else ge('gVideoDialog').close();
}
function gVideoDownloadLast(){
 if(!gVideoLast)return;
 const {blob,name}=gVideoLast;gDownload(name,blob,blob.type);
}
async function gVideoStart(){
 if(gVideoJob)return;
 const info=gVideoMotion(),settings=gVideoSettings(),duration=info.span/settings.speed;
 if(!settings.format||!(duration>0)||duration>gVideoMaxSeconds)return;
 const job={info,settings,model:gm,result:gr,physics:gp,abort:new AbortController(),stream:null,recorder:null};
 gVideoJob=job;gVideoLast=null;gVideoBusy(true);
 ge('gVideoProgress').value=0;ge('gVideoStatus').textContent='Preparing solved motion…';
 const visible=()=>{if(document.hidden)job.abort.abort(Error('Export stopped because the tab became hidden. Keep this tab visible and try again.'))};
 document.addEventListener('visibilitychange',visible);
 try{
  visible();job.camera=gVideoCamera(info,settings);
  const canvas=document.createElement('canvas');canvas.width=settings.width;canvas.height=settings.height;
  const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas recording is unavailable.');
  await gVideoPaint(job,ctx,0);
  job.stream=canvas.captureStream(settings.fps);
  const bitrate=Math.min(24000000,Math.max(2500000,Math.round(settings.width*settings.height*settings.fps*.115)));
  const recorder=job.recorder=new MediaRecorder(job.stream,{mimeType:settings.format.mime,videoBitsPerSecond:bitrate}),chunks=[];
  let bytes=0,finishing=false;
  const stopped=new Promise(resolve=>{recorder.onstop=()=>{if(!finishing&&!job.abort.signal.aborted)job.abort.abort(Error('Video encoder stopped unexpectedly. Try another format or resolution.'));resolve()};recorder.onerror=e=>{job.abort.abort(Error(e.error?.message||'Video encoder failed. Try another format or resolution.'));resolve()}});
  recorder.ondataavailable=e=>{if(!e.data.size)return;bytes+=e.data.size;if(bytes>gVideoMaxBytes)job.abort.abort(Error('Video exceeded the 256 MB memory limit. Use a lower resolution or faster playback.'));else chunks.push(e.data)};
  recorder.start(500);
  const track=job.stream.getVideoTracks()[0],step=1000/settings.fps,start=performance.now(),count=Math.ceil(duration*settings.fps);
  let previous=0,slot=0,missed=0;
  track?.requestFrame?.();
  while(slot<count){
   let next=slot+1;
   await gVideoWait(job,start+next*step-performance.now());
   const elapsed=performance.now()-start;
   next=Math.min(count,Math.max(next,Math.floor(elapsed/step)));
   missed+=next-slot-1;slot=next;
   const index=slot===count?info.frames.length-1:gVideoFrameAt(info.times,info.start+slot*step/1000*settings.speed);
   if(index!==previous){await gVideoPaint(job,ctx,index);previous=index;track?.requestFrame?.()}
   ge('gVideoProgress').value=slot/count;ge('gVideoStatus').textContent='Recording '+Math.round(slot/count*100)+'% · '+(index+1)+' / '+info.frames.length+' solved frames';
  }
  // The terminal accepted pose must be present, including a stopped run.
  await gVideoWait(job,Math.max(step,80));
  finishing=true;if(recorder.state!=='inactive')recorder.stop();await stopped;
  if(job.abort.signal.aborted)throw job.abort.signal.reason;
  const mime=recorder.mimeType||chunks[0]?.type||settings.format.mime,
   ext=mime.toLowerCase().includes('mp4')?'mp4':'webm',blob=new Blob(chunks,{type:mime});
  if(!blob.size)throw Error('The encoder produced an empty video. Try WebM or a lower resolution.');
  const base=String(gm.name||'mechanism').replace(/[^\p{L}\p{N}_-]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,90)||'mechanism';
  gVideoLast={blob,name:base+'-motion'+(info.partial?'-partial':'')+'.'+ext};
  ge('gVideoStatus').textContent='Video ready · '+(blob.size/1048576).toFixed(2)+' MB'+(missed?' · '+missed+' scheduling slots skipped by the browser; try lower FPS/resolution for smoother motion.':'');
  gVideoDownloadLast();
 }catch(e){
  ge('gVideoStatus').textContent=e?.message||String(e);ge('gVideoProgress').value=0;
 }finally{
  document.removeEventListener('visibilitychange',visible);
  if(job.recorder&&job.recorder.state!=='inactive'){job.recorder.ondataavailable=null;try{job.recorder.stop()}catch{}}
  job.stream?.getTracks().forEach(t=>t.stop());gVideoJob=null;ge('gVideoCancel').disabled=false;gVideoBusy(false);gVideoUpdate();
 }
}
function gBindVideoExport(){
 const dlg=ge('gVideoDialog');if(!dlg)return;
 ge('gExportVideo').onclick=gVideoOpen;ge('gExportVideoMenu').onclick=gVideoOpen;ge('gVideoStart').onclick=gVideoStart;
 ge('gVideoClose').onclick=gVideoCancel;ge('gVideoCancel').onclick=gVideoCancel;ge('gVideoDownload').onclick=gVideoDownloadLast;
 for(const id of gVideoFieldIds)ge(id).onchange=gVideoUpdate;
 dlg.addEventListener('cancel',e=>{if(gVideoJob){e.preventDefault();gVideoCancel()}});
 dlg.addEventListener('close',()=>{if(gVideoJob)gVideoJob.abort.abort(Error('Export dialog closed.'));gVideoLast=null});
 gVideoEnableUI();
}
