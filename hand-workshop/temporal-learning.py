#!/usr/bin/env python3
"""Small supervised temporal ridge classifier. Inference needs landmarks and weights, never labels/time tables."""
import argparse, hashlib, json
from pathlib import Path
import numpy as np
ROOT=Path(__file__).resolve().parent
ACTIONS=['none','next','previous','scrollUp','scrollDown','brighter','darker','zoomIn','zoomOut']
LAGS=[133,333,533]

def rows(path):
    result=[json.loads(l) for l in Path(path).read_text().splitlines() if l.strip()]
    if not result or any(not np.isfinite(r.get('at',float('nan'))) for r in result):raise ValueError('Invalid frame timestamps')
    if any(b['at']<=a['at'] for a,b in zip(result,result[1:])):raise ValueError('Frame timestamps must increase')
    return result

def base(points,aspect):
    if not points or len(points)!=21:return None
    p=np.array([[1-q['x'],q['y'],q.get('z',0)] for q in points],dtype=float)
    if not np.isfinite(p).all():return None
    p[:,0]*=aspect;p[:,2]*=aspect
    scale=max(.025,float(np.linalg.norm(p[9,:2]-p[0,:2])))
    v=(p-p[0])/scale
    f=list(v[9,:2])
    for a,b in [(5,8),(9,12),(13,16),(17,20)]:f.extend(((p[b]-p[a])/scale).tolist())
    f.extend([float(np.linalg.norm(v[i])) for i in [4,8,12,16,20]])
    f.extend([float(np.linalg.norm(p[4]-p[8])/scale),float(np.linalg.norm(p[8]-p[12])/scale),float(np.linalg.norm(p[5]-p[17])/scale)])
    return np.clip(f,-6,6)

def features(frames,aspect=.5625):
    times=np.array([r['at'] for r in frames]); history=[];out=[]
    for i,r in enumerate(frames):
        f=base(r.get('points'),aspect)
        if f is None:history.append(None);out.append(np.zeros(88));continue
        history.append(f);vec=list(f)
        for lag in LAGS:
            j=int(np.searchsorted(times[:i+1],r['at']-lag,side='right')-1)
            previous=history[j] if j>=0 and history[j] is not None and r['at']-times[j]<lag+220 else f
            vec.extend(f-previous)
        out.append(np.array(vec))
    return np.array(out),times

def fit(x,y,alpha):
    mean=x.mean(axis=0);scale=np.maximum(x.std(axis=0),.08)
    a=np.column_stack([np.clip((x-mean)/scale,-8,8),np.ones(len(x))])
    classes=sorted(set(y));target=np.eye(len(classes))[[classes.index(k) for k in y]]
    counts=np.bincount([classes.index(k) for k in y]);weights=np.array([1/counts[classes.index(k)] for k in y]);weights*=len(y)/weights.sum()
    penalty=np.eye(a.shape[1])*alpha;penalty[-1,-1]=.001
    w=np.linalg.solve(a.T@(a*weights[:,None])+penalty,a.T@(target*weights[:,None]))
    return {'mean':mean.tolist(),'scale':scale.tolist(),'weights':w.tolist(),'classes':classes,'alpha':alpha}

def logits(x,m):
    return np.column_stack([np.clip((x-np.array(m['mean']))/np.array(m['scale']),-8,8),np.ones(len(x))])@np.array(m['weights'])

def infer(frames,m):
    x,times=features(frames,m['aspect']);x=project(x,m.get('featureMode','geometry'));scores=logits(x,m);pred=[];trace=[];last=-1e12;armed=True;quiet=0;candidate=None;streak=0
    for i,(row,sc) in enumerate(zip(frames,scores)):
        order=np.argsort(sc);k=int(order[-1]);name=m['classes'][k];value=float(sc[k]);margin=value-float(sc[order[-2]]) if len(sc)>1 else value
        action=name if row.get('points') and name!='none' and value>=m['threshold'] and margin>=m['margin'] else ''
        if action==candidate:streak+=1
        else:candidate=action;streak=1
        if not action:quiet+=1
        else:quiet=0
        if not armed and quiet>=m['releaseFrames'] and times[i]-last>=m['cooldownMs']:armed=True
        emitted=''
        if action and streak>=m['confirmFrames'] and armed and times[i]-last>=m['cooldownMs']:
            emitted=action;pred.append({'at':float(times[i]),'action':action,'score':value,'margin':margin});last=times[i];armed=False;quiet=0
        trace.append({'at':float(times[i]),'candidate':action,'action':emitted,'score':value,'margin':margin,'armed':armed,'reason':'learned-temporal-ridge'})
    return pred,trace

def score(labels,pred,tolerance=450):
    edges=sorted([(abs(l['at']-p['at']),i,j) for i,l in enumerate(labels) for j,p in enumerate(pred) if l['action']==p['action'] and abs(l['at']-p['at'])<=tolerance])
    usedl=set();usedp=set();matches=[]
    for dt,i,j in edges:
        if i not in usedl and j not in usedp:usedl.add(i);usedp.add(j);matches.append({'label':i,'prediction':j,'delayMs':pred[j]['at']-labels[i]['at']})
    tp=len(matches);fn=len(labels)-tp;fp=len(pred)-tp;f1=2*tp/(2*tp+fn+fp) if 2*tp+fn+fp else 0
    return {'tp':tp,'fn':fn,'fp':fp,'f1':f1,'matches':matches,'missed':[i for i in range(len(labels)) if i not in usedl],'extra':[i for i in range(len(pred)) if i not in usedp]}

def behavior_comparison(labels,baseline,candidate,heldout_indices,tolerance=450,baseline_available=True):
    held_labels=[labels[i] for i in heldout_indices]
    before=score(held_labels,baseline,tolerance) if baseline_available else None
    after=score(held_labels,candidate,tolerance)
    def by_action(predictions,result):
      matches=result['matches'];matched_predictions={m['prediction'] for m in matches}
      actions=sorted({l['action'] for l in held_labels}|{p['action'] for p in predictions})
      metrics={}
      for action in actions:
        support=sum(l['action']==action for l in held_labels)
        hits=sum(held_labels[m['label']]['action']==action for m in matches)
        false_positives=sum(p['action']==action and i not in matched_predictions for i,p in enumerate(predictions))
        if support or false_positives:
          metrics[action]={'hits':hits,'labels':support,'misses':support-hits,'falsePositives':false_positives,'hitRate':hits/support if support else None}
      return metrics
    old=by_action(baseline,before) if before is not None else {}
    new=by_action(candidate,after)
    behaviors=[]
    for action in sorted(set(old)|set(new)):
      item={'action':action,'baseline':old.get(action),'candidate':new.get(action)}
      a=old.get(action);b=new.get(action)
      if a and b and a['hitRate'] is not None and b['hitRate'] is not None:item['deltaPoints']=(b['hitRate']-a['hitRate'])*100
      behaviors.append(item)
    return {'scope':'same-session heldout gestures; not an independent-session accuracy estimate','baselineAvailable':before is not None,'baselineScore':before,'candidateScore':after,'behaviors':behaviors}

def align_labels(labels,x,times):
    centers=[]
    for l in labels:
      allowed=np.flatnonzero((times>=l['at']-600)&(times<=l['at']))
      if not len(allowed):centers.append(l['at']);continue
      if l['action'] in ['zoomIn','zoomOut']:
        signal=x[:,63]*(1 if l['action']=='zoomIn' else -1)
      elif l['action'] in ['brighter','darker']:
        signal=x[:,59:63].mean(axis=1)*(1 if l['action']=='brighter' else -1)
      else:signal=np.linalg.norm(x[:,24:36],axis=1)
      peak=int(allowed[np.argmax(signal[allowed])]);centers.append(float(times[peak]))
    return centers

def label_motion_timing(labels,centers):
    by_action={};by_family={'other':[],'zoom':[]}
    for label,center in zip(labels,centers):
      lag=float(label['at'])-float(center)
      by_action.setdefault(label['action'],[]).append(lag)
      by_family['zoom' if label['action'] in ['zoomIn','zoomOut'] else 'other'].append(lag)
    def summarize(values):
      if not values:return {'count':0,'medianMs':0,'p25Ms':0,'p75Ms':0}
      return {'count':len(values),'medianMs':round(float(np.median(values)),1),'p25Ms':round(float(np.percentile(values,25)),1),'p75Ms':round(float(np.percentile(values,75)),1)}
    return {'method':'action-specific strongest landmark-change signal within 600ms before the key label; diagnostic only','byAction':{k:summarize(v) for k,v in by_action.items()},'byFamily':{k:summarize(v) for k,v in by_family.items() if v}}

def project(x,mode):
    if mode=='geometry':return x
    columns=[]
    for lag in [22,44,66]:
      for indexes in [[2,5,8,11],[3,6,9,12],[5],[6],[15,16,17,18],[19],[0],[1]]:
        columns.append(x[:,[i+lag for i in indexes]].mean(axis=1))
    if mode=='kinematic':
      for indexes in [[2,5,8,11],[3,6,9,12],[15,16,17,18],[19],[0],[1],[20],[21]]:columns.append(x[:,indexes].mean(axis=1))
    return np.array(columns).T

def train(session,output):
    d=json.loads(Path(session).read_text());labels=sorted(d['labels'],key=lambda l:l['at']);frames=[r for r in rows(d['frames']) if r['at']<=d.get('coverageEndMs',float('inf'))]
    if d.get('verificationOnly') or len(labels)<6:raise ValueError('Need genuine human labels, at least6')
    aspect=d.get('width',720)/d.get('height',1280);raw,times=features(frames,aspect)
    counts={a:sum(l['action']==a for l in labels) for a in sorted({l['action'] for l in labels})}
    held=[max(i for i,l in enumerate(labels) if l['action']==a) for a,n in counts.items() if n>=2]
    boundaries=[0]+[(a['at']+b['at'])/2 for a,b in zip(labels,labels[1:])]+[float(times[-1])+1]
    intervals=lambda ids:[(boundaries[i],boundaries[i+1]) for i in ids]
    def mask_for(ids):
      mask=np.ones(len(times),dtype=bool)
      for a,b in intervals(ids):mask&=~((times>=a)&(times<=b+max(LAGS)))
      return mask
    outer_train=[i for i in range(len(labels)) if i not in held]
    inner=[max(i for i in outer_train if labels[i]['action']==a) for a in counts if sum(labels[i]['action']==a for i in outer_train)>=2]
    fitting=[i for i in outer_train if i not in inner]
    def subset_pred(pred,ids):return [p for p in pred if any(a<=p['at']<b for a,b in intervals(ids))]
    def targets(ids,policy):
      chosen=[labels[i] for i in ids]
      centers=align_labels(chosen,raw,times) if policy=='motion-aligned' else [l['at']+policy for l in chosen]
      result=[]
      for t in times:
        j=int(np.argmin(np.abs(np.array(centers)-t)));result.append(chosen[j]['action'] if abs(centers[j]-t)<=140 else 'none')
      return result
    best=None
    for mode in ['motion','kinematic','geometry']:
      x=project(raw,mode)
      for policy in [-300,-150,0,'motion-aligned']:
        y=targets(fitting,policy);mask=mask_for(held+inner)
        for alpha in [2,20,100]:
          m=fit(x[mask],[y[i] for i in np.flatnonzero(mask)],alpha)
          m.update({'schemaVersion':1,'kind':'causal-temporal-ridge','featureMode':mode,'aspect':aspect,'lagsMs':LAGS,'margin':.10,'confirmFrames':2,'releaseFrames':2,'trainingAlignment':policy})
          for threshold in [.35,.5,.65]:
            for cooldown in [450,650,850]:
              m.update(threshold=threshold,cooldownMs=cooldown)
              pred,_=infer(frames,m);validation=score([labels[i] for i in inner],subset_pred(pred,inner));training=score([labels[i] for i in fitting],subset_pred(pred,fitting))
              rank=(validation['f1'],-validation['fp'],training['f1'],-len(m['mean']))
              if best is None or rank>best[0]:best=(rank,json.loads(json.dumps(m)),validation)
    _,chosen,inner_score=best
    def refit(ids):
      mask=mask_for([i for i in range(len(labels)) if i not in ids]);y=targets(ids,chosen['trainingAlignment']);x=project(raw,chosen['featureMode'])
      model=fit(x[mask],[y[i] for i in np.flatnonzero(mask)],chosen['alpha']);model.update({k:v for k,v in chosen.items() if k not in model});return model
    candidate=refit(outer_train);pred,trace=infer(frames,candidate)
    full=refit(list(range(len(labels))));pfull,tfull=infer(frames,full)
    output=Path(output);output.mkdir(parents=True,exist_ok=True)
    (output/'model.json').write_text(json.dumps(full,separators=(',',':')));(output/'heldout-model.json').write_text(json.dumps(candidate,separators=(',',':')))
    motion_centers=align_labels(labels,raw,times)
    centers=motion_centers if chosen['trainingAlignment']=='motion-aligned' else [l['at']+chosen['trainingAlignment'] for l in labels]
    heldout_score=score([labels[i] for i in held],subset_pred(pred,held))
    baseline_available=isinstance(d.get('predictions'),list)
    baseline=subset_pred(d.get('predictions',[]),held)
    behavior=behavior_comparison(labels,baseline,subset_pred(pred,held),held,d.get('toleranceMs',450),baseline_available)
    report={'schemaVersion':1,'behaviorComparisonVersion':1,'session':str(Path(session).resolve()),'sourceSessionSha256':hashlib.sha256(Path(session).read_bytes()).hexdigest(),'labelCounts':counts,'labelMotionTiming':label_motion_timing(labels,motion_centers),'trainingAlignmentMs':[{'labelAt':l['at'],'alignedAt':c,'action':l['action']} for l,c in zip(labels,centers)],'missingActions':[a for a in ACTIONS[1:] if a not in counts],'frames':len(frames),'heldoutLabelIndices':held,'heldoutIntervalsMs':intervals(held),'innerValidationLabelIndices':inner,'innerValidationScore':inner_score,'trainingScore':score([labels[i] for i in outer_train],subset_pred(pred,outer_train)),'heldoutScore':heldout_score,'behaviorComparison':behavior,'candidateWholeVideoScore':score(labels,pred),'refitSameVideoScore':score(labels,pfull),'predictions':pfull,'heldoutPredictions':pred,'refitTrace':tfull,'autoApplyEligible':False,'autoApplyReason':'현재 후보는 동일 녹화 내 홀드아웃 평가만 통과할 수 있으며, Selah 실시간 판정기와 모델 런타임도 아직 연결되지 않았습니다.','inputContract':'21 hand-joint landmark coordinates, relative geometry, and motion timing only; video pixels are not read','note':'Nested gesture-group selection with causal533ms purge. Same-video heldout validation was inspected during research, not an independent final test. Refit score is training replay. No absolute time or truth supplied at inference.'}
    (output/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2));print(json.dumps({k:v for k,v in report.items() if k not in ['refitTrace','predictions','heldoutPredictions']},ensure_ascii=False,indent=2));return report

def fit_candidate(session,output):
    data=json.loads(Path(session).read_text());labels=sorted(data['labels'],key=lambda l:l['at']);frames=rows(data['frames'])
    if data.get('verificationOnly') or len(labels)<6:raise ValueError('Need genuine human labels, at least6')
    aspect=data.get('width',720)/data.get('height',1280);x,t=features(frames,aspect)
    held=[max(i for i,l in enumerate(labels) if l['action']==a) for a in sorted({l['action'] for l in labels})]
    boundary=[0]+[(a['at']+b['at'])/2 for a,b in zip(labels,labels[1:])]+[t[-1]+1]
    def fitted(ids):
      selected=[labels[i] for i in ids];y=[]
      for at in t:
        nearest=min(selected,key=lambda l:abs(l['at']-at));y.append(nearest['action'] if abs(nearest['at']-at)<=180 else 'none')
      mask=np.ones(len(t),bool)
      for i in range(len(labels)):
        if i not in ids:mask&=~((t>=boundary[i])&(t<=boundary[i+1]+533))
      model=fit(x[mask],[y[i] for i in np.flatnonzero(mask)],2)
      model.update(schemaVersion=1,kind='causal-temporal-ridge',featureMode='geometry',aspect=aspect,lagsMs=LAGS,threshold=.65,margin=.1,confirmFrames=2,releaseFrames=2,cooldownMs=850,trainingAlignment=0)
      return model
    full=fitted(list(range(len(labels))));candidate=fitted([i for i in range(len(labels)) if i not in held]);pred,_=infer(frames,full);test,_=infer(frames,candidate)
    heldpred=[e for e in test if any(boundary[i]<=e['at']<boundary[i+1] for i in held)]
    report={'kind':'provisional-fit-all-model','sameVideoTrainingReplay':score(labels,pred),'gestureHeldoutValidation':score([labels[i] for i in held],heldpred),'heldoutIndices':held,'unsupportedActions':[a for a in ACTIONS[1:] if a not in full['classes']],'readyForGeneralUse':False,'decision':'Research-only; current movie fit is not proof of new gestures/people','sourceSessionSha256':hashlib.sha256(Path(session).read_bytes()).hexdigest()}
    out=Path(output);out.mkdir(parents=True,exist_ok=True)
    (out/'model.json').write_text(json.dumps(full,separators=(',',':')));(out/'heldout-model.json').write_text(json.dumps(candidate,separators=(',',':')));(out/'model-validation.json').write_text(json.dumps(report,indent=2));return report

if __name__=='__main__':
    p=argparse.ArgumentParser();sub=p.add_subparsers(dest='command',required=True)
    t=sub.add_parser('train');t.add_argument('session');t.add_argument('--output',required=True)
    c=sub.add_parser('fit-candidate');c.add_argument('session');c.add_argument('--output',required=True)
    i=sub.add_parser('predict');i.add_argument('--model',required=True);i.add_argument('--frames',required=True);i.add_argument('--output',required=True)
    a=p.parse_args()
    if a.command=='train':train(a.session,a.output)
    elif a.command=='fit-candidate':print(json.dumps(fit_candidate(a.session,a.output),indent=2))
    else:
      model=json.loads(Path(a.model).read_text());pred,trace=infer(rows(a.frames),model);Path(a.output).write_text(json.dumps({'predictions':pred,'trace':trace},indent=2));print(json.dumps({'output':a.output,'predictions':pred}))
