const fs=require('fs'),vm=require('vm'),path=require('path');
const {trainingScore}=require('./training-score.js');
const root=__dirname;
function replay(frames,settings,engineRoot=root,aspect=.5625){
 const c=vm.createContext({console});
 for(const name of ['baseline.js','one-euro.js','modules/gesture-detector.js','engine.js'])vm.runInContext(fs.readFileSync(path.join(engineRoot,name),'utf8'),c);
 c.labConfigure(settings);c.labReset(); const predictions=[],trace=[];
 for(const f of frames){
  const pose=f.poseOverride||((f.score??0)>=.6?({Open_Palm:'open',Closed_Fist:'fist'}[f.gesture]||'unknown'):'unknown');
  const r=c.labConsume(f.points,f.at,pose,aspect); trace.push({at:f.at,...r});
  if(r.action)predictions.push({at:f.at,action:r.action});
 }
 return {predictions,trace};
}
function evaluate(session,calibrate=false,currentEngine=false){
 const folder=path.dirname(session),data=JSON.parse(fs.readFileSync(session));
 const frames=fs.readFileSync(data.frames||path.join(folder,'frames.jsonl'),'utf8').split('\n').filter(Boolean).map(JSON.parse).filter(r=>r.type==='frame' && r.at<=(data.coverageEndMs??Infinity));
 const labels=data.labels||[],settings=data.settings||{}, tolerance=data.toleranceMs??450,offset=data.labelOffsetMs??0;
 const engineRoot=currentEngine?root:(data.engineSnapshot||root);
 const aspect=(data.width||720)/(data.height||1280);
 const base=replay(frames,settings,engineRoot,aspect),score=trainingScore(labels,base.predictions,tolerance,Infinity,offset);
 const failures=[...score.missed.map(l=>({...l,kind:'missed'})),...score.wrong.map(w=>({...labels[w.labelIndex],labelIndex:w.labelIndex,kind:'wrong-direction',predicted:base.predictions[w.predictionIndex]?.action}))].map(l=>{
  const context=base.trace.filter(f=>Math.abs(f.at-(l.at+offset))<=tolerance+300);
  const nearest=context.reduce((a,b)=>!a||Math.abs(b.at-l.at-offset)<Math.abs(a.at-l.at-offset)?b:a,null);
  return {...l,context:nearest||null,nearbyDecisions:base.predictions.filter(p=>Math.abs(p.at-l.at-offset)<1500)};
 });
 const report={schemaVersion:1,engineRoot,recordedScore:trainingScore(labels,data.predictions||[],tolerance,Infinity,offset),settingsHistory:data.settingsHistory||[],kind:labels.length?'labeled-evaluation':'unlabeled-diagnostics',video:data.video,score,predictions:base.predictions,failures,extra:score.extra,settings,toleranceMs:tolerance,labelOffsetMs:offset,frameCount:frames.length,coverageEndMs:data.coverageEndMs??data.durationMs,accuracyClaim:labels.length?'Only this labeled recording':'No accuracy can be calculated before human labels'};
 if(calibrate){
  if(labels.length<6)throw Error('정답6개 이상이 있어야 학습/검증 구간을 나눌 수 있습니다.');
  const sorted=[...labels].sort((a,b)=>a.at-b.at),split=Math.max(4,Math.floor(sorted.length*.7)),cut=(sorted[split-1].at+sorted[split].at)/2;
  const training=sorted.slice(0,split),holdout=sorted.slice(split);
  const baselineTraining=trainingScore(training,base.predictions.filter(p=>p.at<cut),tolerance,Infinity,offset);
  let best={settings,training:baselineTraining};
  for(const threshold of [200,300,400,550])for(const gain of [.7,1,1.3])for(const rearm of [250,450,650]){
   const candidate={...settings,rotationThreshold:threshold,verticalGain:gain,rearmMs:rearm};
   const r=replay(frames,candidate,engineRoot,aspect),s=trainingScore(training,r.predictions.filter(p=>p.at<cut),tolerance,Infinity,offset);
   if(s.f1>best.training.f1||(s.f1===best.training.f1&&s.fp<best.training.fp))best={settings:candidate,training:s};
  }
  const candidateReplay=replay(frames,best.settings,engineRoot,aspect);
  const baselineHoldout=trainingScore(holdout,base.predictions.filter(p=>p.at>=cut),tolerance,Infinity,offset);
  const candidateHoldout=trainingScore(holdout,candidateReplay.predictions.filter(p=>p.at>=cut),tolerance,Infinity,offset);
  report.calibration={...best,splitAtMs:cut,trainingLabels:training.length,holdoutLabels:holdout.length,baselineHoldout,candidateHoldout,mayApply:candidateHoldout.tp>0&&best.training.f1>baselineTraining.f1&&candidateHoldout.f1>=baselineHoldout.f1&&candidateHoldout.fp<=baselineHoldout.fp,note:'Parameter calibration on one recording, not a newly trained recognition model or a guarantee on new people/videos'};
 }
 const output=path.join(folder,calibrate?'calibration.json':'evaluation.json');fs.writeFileSync(output,JSON.stringify(report,null,2));return {output,...report};
}
if(require.main===module){try{const r=evaluate(process.argv[2],process.argv.includes('--calibrate'),process.argv.includes('--current-engine'));console.log(JSON.stringify(r));}catch(e){console.error(e.message);process.exitCode=1;}}
module.exports={replay,evaluate};
