const fs=require('node:fs'),vm=require('node:vm'),readline=require('node:readline');
const file=process.argv[2];if(!file){console.error('Usage: node replay.cjs SESSION.jsonl [settings JSON]');process.exit(1);}
const context=vm.createContext({});vm.runInContext(['baseline.js','one-euro.js','modules/gesture-detector.js','engine.js'].map(n=>fs.readFileSync(__dirname+'/'+n,'utf8')).join('\n'),context);
const override=process.argv[3]?JSON.parse(process.argv[3]):null;const traceEnabled=process.argv.includes('--trace');
(async()=>{let frames=0,baseline=0,tuned=0,annotations=0;const actions=[],trace=[];let previousPalm=null;const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
for await(const line of readline.createInterface({input:fs.createReadStream(file),crlfDelay:Infinity})){
 if(!line.trim())continue;const row=JSON.parse(line);
 if(row.type==='session'||row.type==='settings')context.labConfigure({...row.settings,...override});
 if(row.type==='annotation')annotations++;
 if(row.type!=='frame')continue;
 const points=Array.isArray(row.points)&&row.points.length===21?row.points:null;let palmSpeed=0;
 if(points){const mirrored=i=>({x:1-points[i].x,y:points[i].y});const wrist=mirrored(0),middle=mirrored(9),index=mirrored(5),little=mirrored(17);const angles=[angle(wrist,middle),angle(index,little)];if(previousPalm&&row.at>previousPalm.at&&row.at-previousPalm.at<=300)palmSpeed=Math.max(...angles.map((value,i)=>Math.abs(wrap(value-previousPalm.angles[i])/((row.at-previousPalm.at)/1000)*180/Math.PI)));previousPalm={at:row.at,angles};}else previousPalm=null;
 const result=context.labConsume(row.points,row.at,row.poseOverride);frames++;baseline+=result.legacy.length;if(traceEnabled){const middleAxis=result.fingerRotation?.pairs.find(pair=>pair.base===9&&pair.tip===12);trace.push({at:row.at,state:result.state,reason:result.reason,pose:result.pose,inCenter:result.inCenter,fingerPhase:result.fingerGesture?.phase,middleSpeed:middleAxis?.velocity??0,palmSpeed,activeAxes:result.fingerGesture?.activeAxes??0,candidate:result.fingerGesture?.candidateAction??''});}
 if(result.action){tuned++;actions.push({at:row.at,action:result.action,reason:result.reason});}
}
console.log(JSON.stringify({frames,baseline,tuned,annotations,override,actions,...(traceEnabled?{trace}:{})},null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
