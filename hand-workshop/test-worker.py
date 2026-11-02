"""Exercise the production IPC worker using public MediaPipe reference images."""
import base64, json, subprocess, sys
from pathlib import Path
root=Path(__file__).resolve().parent
fixtures=[(Path(sys.argv[1]),'Closed_Fist'),(Path(sys.argv[2]),'Thumb_Up')]
lines=['{invalid-json']
for i,(path,_) in enumerate(fixtures):
    lines.append(json.dumps({'at':1000*(i+1),'jpeg':base64.b64encode(path.read_bytes()).decode()}))
run=subprocess.run([sys.executable,str(root/'mediapipe-worker.py')],input='\n'.join(lines)+'\n',text=True,capture_output=True,timeout=60,check=True)
rows=[json.loads(line) for line in run.stdout.splitlines()]
assert rows[0]['ready'] is True
assert 'error' in rows[1],rows
results=rows[2:]
assert len(results)==len(fixtures)
for result,(_,expected) in zip(results,fixtures):
    assert len(result['points'])==21,result
    assert result['gesture']==expected,result
    assert result['score']>.5,result
report={'status':'PASS','checks':['malformed IPC input recovered','21 landmarks on public reference hands','Closed_Fist recognized','Thumb_Up recognized'],'version':rows[0]['version'],'samples':[{'gesture':r['gesture'],'score':r['score'],'landmarks':len(r['points'])} for r in results]}
(root/'worker-verification.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report))
