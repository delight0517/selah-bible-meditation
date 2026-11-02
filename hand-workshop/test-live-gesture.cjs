const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const c=vm.createContext({});
vm.runInContext(['baseline.js','one-euro.js','modules/gesture-detector.js','engine.js'].map(n=>fs.readFileSync(__dirname+'/'+n,'utf8')).join('\n'),c);

function hand(){const p=Array.from({length:21},()=>({x:.5,y:.42}));p[0]={x:.5,y:.7};p[5]={x:.43,y:.52};p[9]={x:.5,y:.5};p[17]={x:.57,y:.52};for(const [tip,joint] of [[8,6],[12,10],[16,14],[20,18]]){p[tip]={x:.5,y:.25};p[joint]={x:.5,y:.44};}return p;}
function rotate(points,angle){const wrist={x:1-points[0].x,y:points[0].y},c=Math.cos(angle),s=Math.sin(angle);return points.map(p=>{const x=1-p.x-wrist.x,y=p.y-wrist.y;return{x:1-(wrist.x+x*c-y*s),y:wrist.y+x*s+y*c};});}

for(const [action,vector] of Object.entries({next:{dx:-1,dy:0},previous:{dx:1,dy:0},scrollUp:{dx:0,dy:-1},scrollDown:{dx:0,dy:1}})){
  c.resetFingerSwipeDetector();
  const pairs=[[5,8],[9,12],[13,16],[17,20]].map(([base,tip])=>({base,tip,deltaX:vector.dx,deltaY:vector.dy,velocity:600}));
  assert.equal(c.detectFingerSwipe({pairs,at:0,palmSpeed:300},{rotationThreshold:400},true).phase,'confirming');
  assert.equal(c.detectFingerSwipe({pairs,at:50,palmSpeed:300},{rotationThreshold:400},true).action,action);
}

c.resetFingerSwipeDetector();
const axisPairs=(dx,velocity)=>[[5,8],[9,12],[13,16],[17,20]].map(([base,tip])=>({base,tip,deltaX:dx,deltaY:0,velocity}));
assert.equal(c.detectFingerSwipe({pairs:axisPairs(-1,450),at:0,palmSpeed:300},{rotationThreshold:400},true).phase,'confirming');
assert.equal(c.detectFingerSwipe({pairs:axisPairs(-1,325),at:250,palmSpeed:200},{rotationThreshold:400},true).action,'next','a slightly slower second sample confirms the same fast swipe');
c.resetFingerSwipeDetector();
c.detectFingerSwipe({pairs:axisPairs(-1,450),at:0,palmSpeed:300},{rotationThreshold:400},true);
assert.equal(c.detectFingerSwipe({pairs:axisPairs(-1,60),at:100,palmSpeed:100},{rotationThreshold:400},true).action,'next','one fast centered swipe impulse survives its slow follow-through');
c.resetFingerSwipeDetector();
c.detectFingerSwipe({pairs:axisPairs(-1,450),at:0,palmSpeed:300},{rotationThreshold:400},true);
assert.equal(c.detectFingerSwipe({pairs:axisPairs(-1,60),at:100,palmSpeed:100},{rotationThreshold:400},false).action,'','a candidate cannot confirm after the hand leaves the armed center');
c.resetFingerSwipeDetector();
c.detectFingerSwipe({pairs:axisPairs(-1,450),at:0,palmSpeed:300},{rotationThreshold:400},true);
assert.equal(c.detectFingerSwipe({pairs:axisPairs(1,325),at:100,palmSpeed:300},{rotationThreshold:400},true).phase,'confirming','a reversed direction cannot confirm a stale candidate');

c.resetFingerSwipeDetector();
const flex=[[5,8],[9,12],[13,16],[17,20]].map(([base,tip])=>({base,tip,deltaX:0,deltaY:1,velocity:1500}));
assert.equal(c.detectFingerSwipe({pairs:flex,at:0,palmSpeed:220},{rotationThreshold:400},true).phase,'palm-stable','fast finger flex without palm rotation is not a swipe');

c.labReset();
assert.equal(c.labConfigure({rotationThreshold:9999}).rotationThreshold,1200,'the live speed setting is applied and bounded');
c.labConfigure({rotationThreshold:400,smoothing:0});
let r=c.labConsume(hand(),0,'unknown');
assert.equal(r.pose,'open','MediaPipe None falls back to the landmark pose estimate');
assert.equal(r.fingerGesture.phase,'palm-stable');

function oriented(angle){
  const p=hand(),w={x:1-p[0].x,y:p[0].y},cos=Math.cos(angle),sin=Math.sin(angle);
  return p.map(q=>{const x=1-q.x-w.x,y=q.y-w.y;return{x:1-(w.x+x*cos-y*sin),y:w.y+x*sin+y*cos};});
}
c.labReset();c.labConfigure({rotationThreshold:400,smoothing:0});
c.labConsume(oriented(0),0,'open');c.labConsume(oriented(0),100,'open');
assert.equal(c.labConsume(oriented(.4),150,'open').fingerGesture.phase,'confirming');
r=c.labConsume(oriented(.6),175,'open');
assert.equal(r.action,'scrollUp','two in-center palm/finger rotations become a direction decision');
assert.equal(r.spent,true,'the action requires a full hide before another decision');
assert.equal(c.labConsume(oriented(.8),200,'open').action,'');

c.labReset();c.labConfigure({rotationThreshold:400,smoothing:0,centerSize:0.2});
const offCenter=angle=>oriented(angle).map(p=>({x:p.x+.08,y:p.y}));
c.labConsume(offCenter(0),0,'open');c.labConsume(offCenter(0),100,'open');c.labConsume(offCenter(0),200,'open');
c.labConsume(offCenter(-.42),300,'open');c.labConsume(offCenter(-.84),350,'open');
r=c.labConsume(offCenter(-1.2),400,'open');
assert.equal(r.inCenter,false,'the angle classifier does not require a center box');
assert.equal(r.action,'next','a coherent fast finger-axis rotation is classified without using whole-hand translation');

assert.equal(c.labConsume(null,450).spent,true,'the detector stays latched until the hand is hidden');
c.labConsume(null,650);c.labConsume(null,850);
assert.equal(c.labConsume(null,950).spent,false,'500 ms without a detected hand rearms the detector');
for(const [at,angle] of [[1000,0],[1100,0],[1200,0],[1300,.42],[1325,.84],[1350,1.2]]) r=c.labConsume(offCenter(angle),at,'open');
assert.equal(r.action,'previous','a second swipe is classified after the hide reset');
console.log('PASS: four direction labels, palm-flex rejection, live threshold, geometric pose fallback and engine diagnostics');

// MediaPipe may extrapolate a wrist just outside the viewport while visible fingertips remain tracked.
c.labReset();const edgeHand=hand();edgeHand[0].x=1.14;assert.notEqual(c.labConsume(edgeHand,0).rawPoint,null,'partial edge landmarks must not discard the whole tracked hand');edgeHand[0].x=100;assert.equal(c.labConsume(edgeHand,100).rawPoint,null,'unreasonable coordinates still fail validation');
