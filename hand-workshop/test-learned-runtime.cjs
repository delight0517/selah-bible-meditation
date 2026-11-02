const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const c=vm.createContext({});for(const n of ['baseline.js','one-euro.js','modules/gesture-detector.js','engine.js'])vm.runInContext(fs.readFileSync(n,'utf8'),c);
const session=JSON.parse(fs.readFileSync('training/sessions/2026-10-25T12-23-21Z-06E093/session.json'));
const frames=fs.readFileSync(session.frames,'utf8').trim().split('\n').map(JSON.parse);
const expected=JSON.parse(fs.readFileSync('training/research/20261025-supervised/movie-only/predictions.json')).predictions;
c.labConfigure({learnedMode:1});c.labReset();let events=[];
for(const f of frames){const r=c.labConsume(f.points,f.at,null,.5625);if(r.action)events.push({at:f.at,action:r.action});}
assert.deepEqual(events,expected.map(({at,action})=>({at,action})),'App JS and Python learned model must emit exactly the same events');
assert.equal(events.length,22);assert.ok(events.every((e,i)=>!i||e.at-events[i-1].at>=850));
c.labReset();let repeated=[];for(let i=0;i<60;i++){const r=c.labConsume(frames[100].points,i*66.667,null,.5625);if(r.action)repeated.push(r.action);}assert.equal(repeated.length,0,'static hand is not a gesture');
c.labConfigure({learnedMode:0});c.labReset();const r=c.labConsume(null,1);assert.equal(r.learnedMetrics,null,'experimental model is opt-in');
console.log('PASS: Python/JS parity22 events, no double emissions, static-hand rejection, default legacy mode preserved');
