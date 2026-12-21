"""Local-only MediaPipe worker. JSONL over private pipes; never opens a camera or network."""
import base64, io, json, sys
from pathlib import Path
import numpy as np
from PIL import Image
import mediapipe as mp
from mediapipe.tasks import python
from mediapipe.tasks.python import vision


def recognize(recognizer, image, timestamp):
    result = recognizer.recognize_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.asarray(image.convert('RGB'))), timestamp)
    category = result.gestures[0][0] if result.gestures and result.gestures[0] else None
    points = [{'x': float(p.x), 'y': float(p.y), 'z': float(p.z)} for p in result.hand_landmarks[0]] if result.hand_landmarks else None
    return {'points': points, 'gesture': category.category_name if category else 'None', 'score': float(category.score) if category else 0.0, 'at': timestamp}


def main():
    options = vision.GestureRecognizerOptions(base_options=python.BaseOptions(model_asset_path=str(Path(__file__).parent/'vendor/gesture_recognizer.task')), running_mode=vision.RunningMode.VIDEO, num_hands=1, min_hand_detection_confidence=0.6, min_hand_presence_confidence=0.6, min_tracking_confidence=0.6)
    with vision.GestureRecognizer.create_from_options(options) as recognizer:
        if '--self-test' in sys.argv:
            result = recognize(recognizer, Image.new('RGB', (320,240)), 1)
            assert result['points'] is None and result['gesture']=='None'
            print(json.dumps({'selfTest':'PASS','version':mp.__version__,'blankFrame':result}),flush=True)
            return
        print(json.dumps({'ready':True,'version':mp.__version__}),flush=True)
        previous=0
        for line in sys.stdin:
            try:
                if len(line)>1500000: raise ValueError('frame too large')
                frame=json.loads(line)
                timestamp=max(previous+1,int(frame['at']));previous=timestamp
                data=base64.b64decode(frame['jpeg'],validate=True)
                with Image.open(io.BytesIO(data)) as image:
                    if image.width*image.height>1280*720: raise ValueError('image too large')
                    result=recognize(recognizer,image,timestamp)
                print(json.dumps(result,separators=(',',':')),flush=True)
            except Exception as error:
                print(json.dumps({'error':str(error)}),flush=True)

if __name__=='__main__':
    try: main()
    except Exception as error:
        print(json.dumps({'error':str(error)}),flush=True);sys.exit(1)
