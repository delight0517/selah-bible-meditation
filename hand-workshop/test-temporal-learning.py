import importlib.util,json,tempfile
from pathlib import Path
import numpy as np
root=Path(__file__).resolve().parent
s=importlib.util.spec_from_file_location('tl',root/'temporal-learning.py');tl=importlib.util.module_from_spec(s);s.loader.exec_module(tl)
m=json.loads((root/'training/research/20261025-supervised/model.json').read_text());d=json.loads((root/'training/sessions/2026-10-25T12-23-21Z-06E093/session.json').read_text());frames=tl.rows(d['frames'])
p,t=tl.infer(frames,m)
shift=[{**r,'at':r['at']+987654321} for r in frames];q,_=tl.infer(shift,m)
assert [e['action'] for e in p]==[e['action'] for e in q]
assert all(abs(a['at']+987654321-b['at'])<.001 for a,b in zip(p,q)),'absolute movie time must not affect predictions'
assert len(p)==22 and tl.score(d['labels'],p)['fp']==0
assert all(b['at']-a['at']>=m['cooldownMs'] for a,b in zip(p,p[1:])),'no double/simultaneous emission'
held=[{**frames[0],'at':i*66.667} for i in range(100)]
r,_=tl.infer(held,m);assert len(r)==0,'held hand is not a gesture'
for idx in range(0,len(frames),20):
 static=[{**frames[idx],'at':j*66.667} for j in range(60)];assert tl.infer(static,m)[0]==[],'static poses cannot trigger a gesture'
for f in [0,100,200]:
 bad=[{'at':f,'points':None},{'at':f+66,'points':None}];assert tl.infer(bad,m)[0]==[]
assert m['classes'].count('none')==1
# Model data contains weights and relative timing parameters, never an event schedule.
assert not any(k in m for k in ['labels','eventTimes','videoDuration','predictions'])
with tempfile.TemporaryDirectory(prefix='selah-temporal-test-') as tmp:
 tl.fit_candidate(root/'training/sessions/2026-10-25T12-23-21Z-06E093/session.json',tmp)
 reproduced=json.loads((Path(tmp)/'model.json').read_text());assert np.allclose(reproduced['weights'],m['weights']),'exported candidate must be reproducible from source'
 path=Path(tmp)/'model.json';path.write_text(json.dumps(m));assert tl.infer(frames,json.loads(path.read_text()))[0]==p
fps={}
for step in [1,2,3]:
 events,_=tl.infer(frames[::step],m);scores=tl.score(d['labels'],events);fps[str(round(15/step,1))]={k:scores[k] for k in ['tp','fn','fp','f1']}
(root/'training/research/20261025-supervised/fps-and-tests.json').write_text(json.dumps({'tests':'PASS: clock-shift invariance, no truth input, no simultaneous/double events, held-hand rejection, missing-hand rejection, model save/read roundtrip','fps':fps},indent=2));print(json.dumps(fps,indent=2))
