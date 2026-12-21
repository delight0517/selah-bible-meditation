#!/usr/bin/env python3
"""Auditable geometry, velocity and joint-angle records from MediaPipe landmarks only."""
import argparse,csv,hashlib,json,math
from pathlib import Path
import numpy as np
FINGERS={'thumb':[1,2,3,4],'index':[5,6,7,8],'middle':[9,10,11,12],'ring':[13,14,15,16],'little':[17,18,19,20]}

def extract(frames,aspect):
    previous=None;output=[]
    for frame in frames:
      at=frame['at'];points=frame.get('points');r={'atMs':at,'tracked':bool(points and len(points)==21)}
      if not r['tracked']:previous=None;output.append(r);continue
      p=np.array([[1-q['x'],q['y']] for q in points],dtype=float);p[:,0]*=aspect
      palm=max(.025,float(np.linalg.norm(p[9]-p[0])));dt=(at-previous['at'])/1000 if previous else 0
      valid_dt=0<dt<=.3
      r.update(palmScale=palm,dtMs=dt*1000 if valid_dt else None)
      for i in range(21):
        r[f'p{i}.x']=float(p[i,0]);r[f'p{i}.y']=float(p[i,1]);r[f'p{i}.zProxy']=float(points[i].get('z',0))
        if valid_dt:
          v=(p[i]-previous['points'][i])/dt/palm
          r[f'p{i}.vxPalmPerSec']=float(v[0]);r[f'p{i}.vyPalmPerSec']=float(v[1]);r[f'p{i}.speedPalmPerSec']=float(np.linalg.norm(v))
      def angle(a,b):return math.degrees(math.atan2(float(b[1]-a[1]),float(b[0]-a[0])))
      r['palm.angleDeg']=angle(p[0],p[9])
      for name,ids in FINGERS.items():
        a,b=ids[0],ids[-1];v=(p[b]-p[a])/palm;length=float(np.linalg.norm(v));r[f'{name}.axisDx']=float(v[0]);r[f'{name}.axisDy']=float(v[1]);r[f'{name}.axisLength']=length;r[f'{name}.angleDeg']=angle(p[a],p[b]);r[f'{name}.extension']=float(np.linalg.norm(p[b]-p[0])/palm)
        for j,(u,vv,w) in enumerate([(0,ids[0],ids[1]),tuple(ids[:3]),tuple(ids[1:])]):
          u1=p[u]-p[vv];u2=p[w]-p[vv];denom=np.linalg.norm(u1)*np.linalg.norm(u2)
          r[f'{name}.joint{j}.angleDeg']=float(np.degrees(np.arccos(np.clip(np.dot(u1,u2)/max(1e-9,denom),-1,1))))
        if valid_dt:
          tip=(p[b]-previous['points'][b])/dt/palm;base=(p[a]-previous['points'][a])/dt/palm
          r[f'{name}.opposingVelocityDot']=float(np.dot(tip,base));r[f'{name}.relativeSpeedPalmPerSec']=float(np.linalg.norm(tip-base))
      r['pinch.gapPalm']=float(np.linalg.norm(p[4]-p[8])/palm);r['hand.openRatio']=float(np.mean([r[f'{n}.extension'] for n in ['index','middle','ring','little']]))
      if valid_dt:
        for key,value in list(r.items()):
          if key.endswith('angleDeg') and key in previous['metrics']:
            finger=key.split('.')[0]
            if key==finger+'.angleDeg' and finger in FINGERS and min(r[finger+'.axisLength'],previous['metrics'].get(finger+'.axisLength',0))<.15:
              r[finger+'.angularVelocityValid']=False;continue
            old=previous['metrics'][key];difference=(value-old+180)%360-180
            r[key.replace('angleDeg','angularVelocityDegSec')]=difference/dt
          if (key.endswith('extension') or key.endswith('axisDx') or key.endswith('axisDy') or key in ['pinch.gapPalm','hand.openRatio']) and key in previous['metrics']:
            r[key+'.velocityPerSec']=(value-previous['metrics'][key])/dt
      output.append(r);previous={'at':at,'points':p,'metrics':r}
    return output

def export(session,output):
    source=Path(session);data=json.loads(source.read_text());frames=[json.loads(l) for l in Path(data['frames']).read_text().splitlines() if l.strip()]
    aspect=data.get('width',720)/data.get('height',1280);metrics=extract(frames,aspect);labels=data['labels'];out=Path(output);out.mkdir(parents=True,exist_ok=True)
    (out/'landmark-metrics.jsonl').write_text('\n'.join(json.dumps(r,separators=(',',':')) for r in metrics)+'\n')
    fields=list(dict.fromkeys(k for row in metrics for k in row));
    with (out/'landmark-metrics.csv').open('w',newline='') as f:
      writer=csv.DictWriter(f,fieldnames=fields);writer.writeheader();writer.writerows(metrics)
    numeric=[k for k in fields if not (k.startswith('p') and len(k)>1 and k[1].isdigit()) and any(s in k for s in ['velocity','Velocity','axis','Ratio','gapPalm'])]
    per_event=[]
    for i,label in enumerate(labels):
      window=[r for r in metrics if label['at']-600<=r['atMs']<=label['at']+100]
      peaks={k:max((r[k] for r in window if k in r),key=abs,default=0) for k in numeric}
      per_event.append({'labelIndex':i,'action':label['action'],'labelAtMs':label['at'],'windowMs':[-600,100],'peaks':peaks})
    summaries={}
    for action in sorted({l['action'] for l in labels}):
      examples=[r for r in per_event if r['action']==action]
      summaries[action]={k:{'median':float(np.median([r['peaks'][k] for r in examples])),'min':min(r['peaks'][k] for r in examples),'max':max(r['peaks'][k] for r in examples)} for k in numeric}
    ranks=[]
    for k in numeric:
      groups=[[r['peaks'][k] for r in per_event if r['action']==a] for a in summaries]
      between=float(np.var([np.mean(g) for g in groups]));within=float(np.mean([np.var(g) for g in groups]));ranks.append({'feature':k,'betweenWithinRatio':between/(within+1e-6)})
    report={'sourceSessionSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'frames':len(metrics),'trackedFrames':sum(r['tracked'] for r in metrics),'columns':len(fields),'units':{'position':'normalized image coordinates with x corrected by frame aspect','linearVelocity':'palm lengths per second','angle':'projected2D degrees','angularVelocity':'wrapped2D degrees per second','z':'MediaPipe depth proxy, not calibrated real-world depth'},'perEvent':per_event,'classSummary':summaries,'rankedPatterns':sorted(ranks,key=lambda r:r['betweenWithinRatio'],reverse=True),'limitations':'Descriptive pattern ranking on this recording, not independent prediction accuracy; peak windows include human label timing uncertainty.'}
    (out/'landmark-patterns.json').write_text(json.dumps(report,ensure_ascii=False,indent=2));print(json.dumps({'frames':len(metrics),'tracked':report['trackedFrames'],'columns':len(fields),'topPatterns':report['rankedPatterns'][:10]},indent=2));return report
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('session');p.add_argument('--output',required=True);a=p.parse_args();export(a.session,a.output)
