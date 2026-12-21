const assert=require('assert/strict'),{trainingScore}=require('./training-score');
let s=trainingScore([{at:1000,action:'next'},{at:1200,action:'next'}],[{at:1100,action:'next'}],300);
assert.equal(s.tp,1);assert.equal(s.fn,1,'one prediction cannot satisfy two human labels');
s=trainingScore([{at:1000,action:'scrollUp'}],[{at:1100,action:'scrollDown'}],300);assert.equal(s.wrong.length,1);assert.equal(s.fp,1);assert.equal(s.fn,1);
s=trainingScore([{at:1300,action:'zoomIn'}],[{at:1000,action:'zoomIn'}],100,Infinity,-300);assert.equal(s.tp,1);
s=trainingScore([{at:1000,action:'brighter'}],[],300,1100);assert.equal(s.pending,1);assert.equal(s.fn,0);
console.log('PASS: one-to-one matching, wrong directions, label offset and live pending window');
