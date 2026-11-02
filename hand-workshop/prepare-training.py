#!/usr/bin/env python3
"""Cache local video landmarks for deterministic, muted annotation playback."""
import argparse, base64, hashlib, json, os, subprocess, tempfile
from pathlib import Path
import cv2

ROOT = Path(__file__).resolve().parent

def prepare(video, output, fps=15):
    video = Path(video).expanduser().resolve(strict=True)
    output = Path(output).resolve(); output.mkdir(parents=True, exist_ok=True)
    cap = cv2.VideoCapture(str(video))
    if not cap.isOpened(): raise ValueError('영상 열기 실패')
    cap.set(cv2.CAP_PROP_ORIENTATION_AUTO, 1)
    source_fps = cap.get(cv2.CAP_PROP_FPS) or 30
    frame_count = cap.get(cv2.CAP_PROP_FRAME_COUNT)
    digest = hashlib.sha256(video.read_bytes()).hexdigest()
    destination = output / (video.stem + '-' + digest[:10] + '.frames.jsonl')
    meta_path = destination.with_suffix('.json')
    process = subprocess.Popen([str(ROOT/'runtime/bin/python'), str(ROOT/'mediapipe-worker.py')], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, bufsize=1)
    temporary = None
    try:
        ready = json.loads(process.stdout.readline())
        if not ready.get('ready'): raise RuntimeError(str(ready))
        fd, temporary = tempfile.mkstemp(prefix='.training-', dir=output)
        sampled = tracked = index = 0; next_at = 0; width = height = 0
        with os.fdopen(fd, 'w') as stream:
            while True:
                ok, frame = cap.read()
                if not ok: break
                at = index * 1000 / source_fps; index += 1
                if at + .01 < next_at: continue
                next_at += 1000/fps
                height, width = frame.shape[:2]
                scale = min(1, 640/max(width,height))
                resized = cv2.resize(frame, (round(width*scale),round(height*scale)))
                ok, jpeg = cv2.imencode('.jpg', resized)
                if not ok: raise RuntimeError('프레임 인코딩 실패')
                process.stdin.write(json.dumps({'at':round(at),'jpeg':base64.b64encode(jpeg).decode()})+'\n'); process.stdin.flush()
                row = json.loads(process.stdout.readline())
                if row.get('error'): raise RuntimeError(row['error'])
                points = row.get('points')
                # The shared engine mirrors its input; unmirrored movies need inverse-x input.
                if points: points=[dict(p,x=1-p['x']) for p in points]
                record={'type':'frame','at':round(at,3),'points':points,'gesture':row.get('gesture','None'),'score':row.get('score',0)}
                stream.write(json.dumps(record,separators=(',',':'))+'\n')
                sampled += 1; tracked += bool(points)
                if sampled%30==0: print(json.dumps({'progress':round(index/max(1,frame_count),3),'sampled':sampled}),flush=True)
            stream.flush(); os.fsync(stream.fileno())
        if not sampled: raise ValueError('읽을 수 있는 영상 프레임이 없습니다.')
        os.replace(temporary,destination); temporary=None
        meta={'schemaVersion':1,'video':str(video),'sha256':digest,'frames':str(destination),'fps':fps,'sourceFps':source_fps,'durationMs':round(index*1000/source_fps,3),'width':width,'height':height,'sampledFrames':sampled,'trackedFrames':tracked,'displayMirrored':False,'coordinateConvention':'shared-engine-input-mirrors-x','audio':'never played or recorded'}
        meta_path.write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
        os.chmod(destination,0o600); os.chmod(meta_path,0o600)
        print(json.dumps({'ready':True,'metadata':str(meta_path),**meta},ensure_ascii=False),flush=True)
        return meta_path
    finally:
        cap.release()
        if process.poll() is None:
            process.terminate()
            try: process.wait(timeout=5)
            except subprocess.TimeoutExpired: process.kill(); process.wait()
        if temporary and Path(temporary).exists(): Path(temporary).unlink()

if __name__=='__main__':
    parser=argparse.ArgumentParser(); parser.add_argument('video'); parser.add_argument('--output',default=str(ROOT/'training/clips')); parser.add_argument('--fps',type=float,default=15)
    args=parser.parse_args()
    if not 5<=args.fps<=30: parser.error('FPS must be5–30')
    path=prepare(args.video,args.output,args.fps)
    (ROOT/'training/default.json').write_text(json.dumps({'metadata':str(path)},indent=2)+'\n')
