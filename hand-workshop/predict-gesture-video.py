#!/usr/bin/env python3
"""Movie-only prediction; there is intentionally no label/session argument."""
import argparse,importlib.util,json
from pathlib import Path
ROOT=Path(__file__).resolve().parent

def load(name,file):
 spec=importlib.util.spec_from_file_location(name,ROOT/file);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m

def predict(video,model,output,fps=15):
 output=Path(output);output.mkdir(parents=True,exist_ok=True)
 prep=load('prepare','prepare-training.py');tl=load('temporal','temporal-learning.py')
 meta_path=prep.prepare(video,output/'landmarks',fps);meta=json.loads(meta_path.read_text())
 weights=json.loads(Path(model).read_text());weights['aspect']=meta['width']/meta['height']
 events,trace=tl.infer(tl.rows(meta['frames']),weights)
 result={'video':str(Path(video).resolve()),'model':str(Path(model).resolve()),'videoSha256':meta['sha256'],'frames':meta['sampledFrames'],'trackedFrames':meta['trackedFrames'],'fps':fps,'predictions':events,'trace':trace,'inputContract':'video + learned weights only; no truth labels or event-time schedule loaded'}
 destination=output/'predictions.json';destination.write_text(json.dumps(result,ensure_ascii=False,indent=2));return result

if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('video');p.add_argument('--model',required=True);p.add_argument('--output',required=True);p.add_argument('--fps',type=float,default=15);a=p.parse_args()
 if not 5<=a.fps<=30:p.error('FPS must be5–30')
 r=predict(a.video,a.model,a.output,a.fps);print(json.dumps({'events':r['predictions'],'output':str(Path(a.output)/'predictions.json')}))
