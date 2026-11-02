#!/usr/bin/env python3
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parent
model=json.loads((ROOT/'training/research/20261025-supervised/model.json').read_text())
assert model['featureMode']=='geometry' and len(model['mean'])==88
engine=ROOT/'engine.js';source=engine.read_text();start='/* BEGIN LEARNED MODEL */';end='/* END LEARNED MODEL */'
if source.startswith(start):source=source.split(end,1)[1].lstrip('\n')
block=start+'\nconst LEARNED_GESTURE_MODEL='+json.dumps(model,separators=(',',':'))+';\n'+(ROOT/'learned-runtime.js').read_text()+'\n'+end+'\n'
engine.write_text(block+source)
