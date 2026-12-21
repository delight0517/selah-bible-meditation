function trainingScore(labels,predictions,tolerance=450,now=Infinity,offset=0){
  const truth=labels.map((v,i)=>({...v,index:i,at:v.at+offset}));
  const usedL=new Set(),usedP=new Set(),matches=[],wrong=[];
  const edges=[];
  truth.forEach((l,i)=>predictions.forEach((p,j)=>{if(Math.abs(l.at-p.at)<=tolerance)edges.push({i,j,dt:p.at-l.at,same:l.action===p.action});}));
  edges.sort((a,b)=>Number(b.same)-Number(a.same)||Math.abs(a.dt)-Math.abs(b.dt));
  for(const e of edges){if(usedL.has(e.i)||usedP.has(e.j))continue;usedL.add(e.i);usedP.add(e.j);(e.same?matches:wrong).push({labelIndex:e.i,predictionIndex:e.j,delayMs:e.dt});}
  const missed=truth.map((l,i)=>({labelIndex:i,...l})).filter(l=>!usedL.has(l.index)&&l.at+tolerance<=now);
  const extra=predictions.map((p,i)=>({predictionIndex:i,...p})).filter(p=>!usedP.has(p.predictionIndex)&&p.at+tolerance<=now);
  const tp=matches.length,fn=missed.length+wrong.length,fp=extra.length+wrong.length;
  const precision=tp+fp?tp/(tp+fp):0,recall=tp+fn?tp/(tp+fn):0;
  return {labels:truth.length,predictions:predictions.length,tp,fn,fp,precision,recall,f1:precision+recall?2*precision*recall/(precision+recall):0,matches,wrong,missed,extra,pending:truth.length-tp-wrong.length-missed.length};
}
if(typeof module!=='undefined')module.exports={trainingScore};
