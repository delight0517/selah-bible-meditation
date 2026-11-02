// Geometry uses only current/past MediaPipe landmarks, never human labels or absolute video position.
let learnedHistory=[],learnedLast=-Infinity,learnedArmed=true,learnedQuiet=0,learnedCandidate='',learnedStreak=0;
function learnedReset(){learnedHistory=[];learnedLast=-Infinity;learnedArmed=true;learnedQuiet=0;learnedCandidate='';learnedStreak=0;}
function learnedBase(points,aspect){
 if(!points||points.length!==21)return null;
 const p=points.map(q=>[(1-q.x)*aspect,q.y,(q.z||0)*aspect]);
 if(p.some(q=>q.some(v=>!Number.isFinite(v))))return null;
 const norm=v=>Math.hypot(...v),sub=(a,b)=>a.map((v,i)=>v-b[i]);
 const scale=Math.max(.025,Math.hypot(p[9][0]-p[0][0],p[9][1]-p[0][1]));
 const v=p.map(q=>sub(q,p[0]).map(x=>x/scale));const f=v[9].slice(0,2);
 for(const [a,b] of [[5,8],[9,12],[13,16],[17,20]])f.push(...sub(p[b],p[a]).map(x=>x/scale));
 for(const i of [4,8,12,16,20])f.push(norm(v[i]));
 f.push(norm(sub(p[4],p[8]))/scale,norm(sub(p[8],p[12]))/scale,norm(sub(p[5],p[17]))/scale);
 return f.map(x=>Math.max(-6,Math.min(6,x)));
}
function learnedGestureConsume(points,now,aspect){
 const m=LEARNED_GESTURE_MODEL;aspect=Number.isFinite(aspect)&&aspect>0?aspect:m.aspect;
 if(learnedHistory.length && now<=learnedHistory[learnedHistory.length-1].at)learnedReset();
 const base=learnedBase(points,aspect);learnedHistory.push({at:now,base});
 let x=Array(88).fill(0);
 if(base){x=[...base];for(const lag of m.lagsMs){let prior=null;for(let i=learnedHistory.length-1;i>=0;i--){if(learnedHistory[i].at<=now-lag){prior=learnedHistory[i];break;}}
 const old=prior&&prior.base&&now-prior.at<lag+220?prior.base:base;x.push(...base.map((v,i)=>v-old[i]));}}
 learnedHistory=learnedHistory.filter(r=>now-r.at<1200);
 const z=x.map((v,i)=>Math.max(-8,Math.min(8,(v-m.mean[i])/m.scale[i])));z.push(1);
 const scores=m.classes.map((_,j)=>z.reduce((sum,v,i)=>sum+v*m.weights[i][j],0));
 const order=scores.map((_,i)=>i).sort((a,b)=>scores[a]-scores[b]);const best=order[order.length-1],score=scores[best],margin=score-scores[order[order.length-2]];
 const candidate=base&&m.classes[best]!=='none'&&score>=m.threshold&&margin>=m.margin?m.classes[best]:'';
 learnedStreak=candidate===learnedCandidate?learnedStreak+1:1;learnedCandidate=candidate;learnedQuiet=candidate?0:learnedQuiet+1;
 if(!learnedArmed&&learnedQuiet>=m.releaseFrames&&now-learnedLast>=m.cooldownMs)learnedArmed=true;
 let action='';if(candidate&&learnedStreak>=m.confirmFrames&&learnedArmed&&now-learnedLast>=m.cooldownMs){action=candidate;learnedLast=now;learnedArmed=false;learnedQuiet=0;}
 return {action,candidate,score,margin,armed:learnedArmed,kind:'supervised-temporal-ridge',experimental:true};
}
