const fs=require('fs'),path=require('path'),assert=require('assert/strict'),os=require('os');
const {replay,evaluate}=require('./training-evaluate.cjs');
const meta=JSON.parse(fs.readFileSync(JSON.parse(fs.readFileSync('training/default.json')).metadata));
const frames=fs.readFileSync(meta.frames,'utf8').trim().split('\n').map(JSON.parse);
const settings={continuousRearm:1,shapeGestures:1,rearmMs:450,rotationThreshold:400};
const a=replay(frames,settings),b=replay(frames,settings);
assert.deepEqual(a.predictions,b.predictions,'same video landmarks must replay deterministically');
assert.equal(a.trace.length,398);assert.ok(a.trace.every(r=>Number.isFinite(r.at)));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'selah-training-test-'));
try{
 fs.copyFileSync(meta.frames,path.join(dir,'frames.jsonl'));
 const session=path.join(dir,'session.json');fs.writeFileSync(session,JSON.stringify({video:meta.video,settings,labels:[]}));
 const empty=evaluate(session);assert.equal(empty.kind,'unlabeled-diagnostics');assert.equal(empty.score.labels,0);
 assert.throws(()=>evaluate(session,true),/6개/);
 // Synthetic truth tests the evaluation plumbing, never the user's intended movements.
 const labels=a.predictions.slice(0,8).map(p=>({...p}));
 while(labels.length<6)labels.push({at:5000+labels.length*1500,action:'scrollUp'});
 {fs.writeFileSync(session,JSON.stringify({video:meta.video,settings,labels}));const r=evaluate(session,true);assert.ok(r.score.tp>=a.predictions.length);assert.ok(r.calibration.holdoutLabels>=2);}
 fs.writeFileSync(session,JSON.stringify({video:meta.video,settings,labels:[],coverageEndMs:1000}));assert.ok(evaluate(session).frameCount<20,'unwatched future video is not scored');
 fs.writeFileSync(session,JSON.stringify({video:meta.video,settings,labels:Array.from({length:6},(_,i)=>({at:1000+i*1000,action:'scrollUp'}))}));
 const noMatch=evaluate(session,true);if(noMatch.calibration.candidateHoldout.tp===0)assert.equal(noMatch.calibration.mayApply,false,'zero matches cannot certify a calibration');
 console.log(JSON.stringify({check:'PASS deterministic actual-video replay, unlabeled safety, calibration split',frames:frames.length,predictions:a.predictions},null,2));
}finally{fs.rmSync(dir,{recursive:true,force:true});}
