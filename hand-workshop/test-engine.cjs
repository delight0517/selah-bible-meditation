const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const c=vm.createContext({});vm.runInContext(['baseline.js','one-euro.js','modules/gesture-detector.js','engine.js'].map(n=>fs.readFileSync(__dirname+'/'+n,'utf8')).join('\n'),c);
function hand(x=.5,y=.5){const p=Array.from({length:21},()=>({x,y:y-.08}));p[0]={x,y:y+.2};p[5]={x:x-.07,y:y+.02};p[9]={x,y};p[17]={x:x+.07,y:y+.02};for(const [tip,joint] of [[8,6],[12,10],[16,14],[20,18]]){p[tip]={x,y:y-.25};p[joint]={x,y:y-.06};}return p;}
function shapeHand(curl=0){const p=hand();for(const base of [5,9,13,17]){const x=p[base].x;p[base]={x,y:.52};p[base+1]={x,y:.44};p[base+2]={x:x+.08*curl,y:.36+.18*curl};p[base+3]={x:x+.1*curl,y:.27+.3*curl};}return p;}
function rotateHand(p,angle){const wrist={x:1-p[0].x,y:p[0].y};return p.map(q=>{const x=1-q.x-wrist.x,y=q.y-wrist.y;return{x:1-(wrist.x+x*Math.cos(angle)-y*Math.sin(angle)),y:wrist.y+x*Math.sin(angle)+y*Math.cos(angle)};});}
function orientedHand(angle=0,x=.5,y=.5){const p=rotateHand(hand(),angle),dx=x-(1-p[9].x),dy=y-p[9].y;return p.map(q=>({x:q.x-dx,y:q.y+dy}));}
function reset(extra={}){c.labReset();c.labConfigure({shapeGestures:0,continuousRearm:0,distance:.18,ratio:1.35,window:2500,hideMs:500,smoothing:0,rotationThreshold:400,...extra});}
const feed=(x,t,y=.5,pose='open')=>c.labConsume(x===null?null:hand(x,y),t,pose);
const feedAngle=(angle,t,pose='open')=>c.labConsume(orientedHand(angle),t,pose);
function ready(at=0,angle=0){let r;for(let t=at;t<=at+200;t+=100)r=feedAngle(angle,t);assert.equal(r.state,'동작 대기');return r;}
function swipe(at=400,dx=-.25,dy=0){const start=Math.abs(dx)>Math.abs(dy)?0:Math.PI/2,sign=dx||dy,step=Math.sign(sign)*.42;feedAngle(start+step,at-100);feedAngle(start+step*2,at-50);return feedAngle(start+step*3,at);}
reset();let outside;for(let t=0;t<=2000;t+=100){outside=feed(.85,t);assert.equal(outside.action,'');}assert.equal(outside.state,'동작 대기','off-center hand arms without a center gate');
for(let t=2100;t<=2500;t+=100)assert.equal(feed(.85-(t-2100)/1000,t).action,'','translation alone never triggers a swipe');
reset();ready();assert.equal(swipe().action,'next');
for(let t=1200;t<=4000;t+=100){const r=feed(t%200===0?.5:.7,t);assert.equal(r.action,'');assert.equal(r.spent,true,'visible hand cannot rearm after cooldown');}
c.labConfigure({distance:.2});assert.equal(feed(.5,4100).spent,true,'settings must not bypass the hide latch');
feed(null,4200);feed(null,4300);assert.equal(feed(.5,4400).spent,true,'brief tracking loss must not rearm');
feed(null,4500);feed(null,4600);feed(null,4700);feed(null,4800);feed(null,4900);assert.equal(feed(null,5000).spent,false);
ready(5100);assert.equal(swipe(5500).action,'next','second action requires hiding then a short stable open palm');
reset();ready();swipe();feed(null,1500);assert.equal(feed(null,2100).spent,true,'a stalled stream is not evidence of continuous hiding');
reset();ready();assert.equal(feed(.8,1400).action,'');assert.equal(feed(.8,1500).state,'손바닥 안정 확인','capture gap resets the short pose stabilization');
reset();ready();for(let t=300;t<=12000;t+=100)assert.equal(feed(.5,t).state,'동작 대기','reader may hold a prepared hand without a timeout');assert.equal(swipe(12200).action,'next');
for(const [dx,dy,expected] of [[.25,0,'previous'],[-.25,0,'next'],[0,-.25,'scrollUp'],[0,.25,'scrollDown']]){reset();ready(0,Math.abs(dx)>Math.abs(dy)?0:Math.PI/2);const r=swipe(400,dx,dy);assert.equal(r.action,expected);assert.equal(r.spent,true);assert.equal(feed(.5,1200).action,'');}
reset();ready();for(let i=1;i<=8;i++)assert.equal(feedAngle(i*.04,700+i*100).action,'','slow rotation must not turn a page');assert.equal(feedAngle(.04,1600).state,'동작 대기','slow reverse hand reset stays armed');
reset({rotationThreshold:1000});ready();assert.equal(swipe().action,'','threshold is live and bounded');
reset();for(let t=0;t<=200;t+=100)assert.equal(feedAngle(0,t,'unknown').state,t<200?'손바닥 안정 확인':'동작 대기','tracking can arm without an Open_Palm classification');
reset();ready();assert.equal(feedAngle(-.42,300,'fist').action,'');assert.equal(feedAngle(-.84,350,'unknown').action,'');assert.equal(feedAngle(-1.26,400,'fist').action,'next','pose flicker must not cancel a tracked swipe');
reset({shapeGestures:1,continuousRearm:1,rearmMs:250});
c.labConsume(shapeHand(1),0,'fist');const fastOpen=c.labConsume(shapeHand(0),100,'open');assert.equal(fastOpen.action,'brighter');assert.ok(fastOpen.shapeMetrics.opennessSpeed>150);
for(let t=200;t<=600;t+=100)c.labConsume(shapeHand(0),t,'open');
assert.equal(c.labConsume(shapeHand(0),700,'open').spent,false,'quiet visible hand automatically rearms');
assert.equal(c.labConsume(shapeHand(1),800,'fist').action,'darker','closing works after quiet reset without hiding');
reset({shapeGestures:1,continuousRearm:1});let slowOpen;for(let t=0;t<=4000;t+=100){slowOpen=c.labConsume(shapeHand(1-t/4000),t,'unknown');assert.equal(slowOpen.action,'','slow opening is a reset, not brightness');}
function pinch(gap){const p=shapeHand(0);p[4]={x:p[8].x+gap,y:p[8].y};return p;}
reset({shapeGestures:1});c.labConsume(pinch(.02),0,'unknown');assert.equal(c.labConsume(pinch(.15),100,'unknown').action,'zoomIn');
reset({shapeGestures:1});c.labConsume(pinch(.15),0,'unknown');assert.equal(c.labConsume(pinch(.02),100,'unknown').action,'zoomOut');
reset({shapeGestures:0,continuousRearm:0});
reset();assert.equal(c.labConsume([{x:NaN,y:0}],0).state,'손 준비 대기');
reset();let palm=hand();c.labConsume(palm,0,'open');let rotated=c.labConsume(rotateHand(palm,Math.PI/6),100,'open');assert.ok(rotated.palmRotation.velocity>250,'palm rotation is measured clockwise in mirrored screen coordinates');assert.ok(rotated.palmRotation.axisDisagreement<1,'longitudinal and cross-palm axes agree');assert.ok(Math.abs(rotated.palmRotation.angle+60)<1);
assert.ok(rotated.fingerRotation.velocity>250,'relative finger axes report rotational speed');assert.equal(rotated.fingerRotation.pairs.length,4);assert.equal(JSON.stringify(rotated.fingerRotation.pairs.map(p=>[p.base,p.tip])),JSON.stringify([[5,8],[9,12],[13,16],[17,20]]));
reset();palm=hand(.4);c.labConsume(palm,0,'open');rotated=c.labConsume(hand(.6),100,'open');assert.ok(Math.abs(rotated.palmRotation.velocity)<1,'whole-hand translation does not look like palm rotation');feed(null,200);assert.equal(feed(.5,300).palmRotation,null,'tracking loss resets palm angular velocity');
reset({smoothing:1});const filtered=[];for(let t=0;t<=1500;t+=100){const r=feed(.5+(t%200===0?.015:-.015),t);filtered.push(r.filteredPoint.x);assert.equal(r.action,'');}
assert.ok(Math.max(...filtered.slice(4))-Math.min(...filtered.slice(4))<.03);feed(null,1600);assert.equal(feed(.9,1700).filteredPoint.x,1-.9);
reset({hideMs:-1,rotationThreshold:9999,handShapeSpeedThreshold:9999});const bounded=feed(.5,0).settings;assert.equal(bounded.hideMs,300);assert.equal(bounded.rotationThreshold,1200);assert.equal(bounded.handShapeSpeedThreshold,1000);
console.log('PASS: off-center readiness; pose-independent stabilization and swipe detection; four rotation directions; fast/slow hand opening and closing; two-frame confirmation; one action per hide cycle; slow swipe and reverse reset rejection; live thresholds; short loss and stalled stream; settings cannot unlock; slow reading; palm rotation axes and velocity; translation rejection; OneEuro reset; bounded settings');
