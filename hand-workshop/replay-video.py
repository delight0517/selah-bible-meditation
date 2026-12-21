#!/usr/bin/env python3
"""Replay local videos through the same MediaPipe worker and JS gesture engine."""
import argparse
import base64
import json
from collections import Counter
import subprocess
import tempfile
import time
from pathlib import Path

import cv2

ROOT = Path(__file__).resolve().parent
RUNTIME_PYTHON = ROOT / "runtime" / "bin" / "python"
WORKER = ROOT / "mediapipe-worker.py"
REPLAY = ROOT / "replay.cjs"
DEFAULT_SETTINGS = {
    "hideMs": 500,
    "confidence": 0.6,
    "smoothing": 1,
    "minCutoff": 1.0,
    "beta": 0.5,
    "rotationThreshold": 400,
    "handShapeSpeedThreshold": 150,
}


def latest_settings(path):
    settings = DEFAULT_SETTINGS.copy()
    with Path(path).open(encoding="utf-8") as source:
        for line in source:
            try:
                row = json.loads(line)
            except json.JSONDecodeError:
                continue
            if row.get("type") in ("session", "settings"):
                settings.update(row.get("settings") or {})
    return settings


def camera_frame(frame):
    """Match AVCapture's VGA 4:3 input size without distorting the hand."""
    height, width = frame.shape[:2]
    target_ratio = 4 / 3
    if width / height > target_ratio:
        crop_width = int(height * target_ratio)
        left = (width - crop_width) // 2
        frame = frame[:, left:left + crop_width]
    else:
        crop_height = int(width / target_ratio)
        top = (height - crop_height) // 2
        frame = frame[top:top + crop_height, :]
    return cv2.resize(frame, (640, 480), interpolation=cv2.INTER_AREA)


def replay_one(video, settings, fps):
    video = Path(video).expanduser().resolve()
    if not video.is_file():
        raise FileNotFoundError(video)

    cap = cv2.VideoCapture(str(video))
    if not cap.isOpened():
        raise RuntimeError(f"영상 열기 실패: {video.name}")
    if hasattr(cv2, "CAP_PROP_ORIENTATION_AUTO"):
        cap.set(cv2.CAP_PROP_ORIENTATION_AUTO, 1)
    source_fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    sample_ms = 1000.0 / fps
    next_sample = 0.0
    frame_index = sampled = tracked = 0
    worker_roundtrips = []
    sample_times = []

    with tempfile.TemporaryDirectory(prefix="selah-video-replay-") as temporary:
        session = Path(temporary) / "frames.jsonl"
        worker = subprocess.Popen(
            [str(RUNTIME_PYTHON), str(WORKER)],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
            bufsize=1,
        )
        try:
            ready = json.loads(worker.stdout.readline())
            if ready.get("ready") is not True:
                raise RuntimeError(f"MediaPipe worker 시작 실패: {ready}")

            with session.open("w", encoding="utf-8") as output:
                output.write(json.dumps({"type": "session", "settings": settings}) + "\n")
                while True:
                    ok, frame = cap.read()
                    if not ok:
                        break
                    at = round(frame_index * 1000.0 / source_fps)
                    frame_index += 1
                    if at + 0.5 < next_sample:
                        continue
                    while next_sample <= at + 0.5:
                        next_sample += sample_ms

                    ok, encoded = cv2.imencode(".jpg", camera_frame(frame))
                    if not ok:
                        raise RuntimeError(f"프레임 인코딩 실패: {video.name} @{at}ms")
                    request = {"at": at, "jpeg": base64.b64encode(encoded).decode("ascii")}
                    request_started = time.perf_counter()
                    worker.stdin.write(json.dumps(request, separators=(",", ":")) + "\n")
                    worker.stdin.flush()
                    response_line = worker.stdout.readline()
                    if not response_line:
                        raise RuntimeError(f"MediaPipe worker가 중단됨: {video.name} @{at}ms")
                    result = json.loads(response_line)
                    worker_roundtrips.append((time.perf_counter() - request_started) * 1000)
                    sample_times.append(at)
                    if "error" in result:
                        raise RuntimeError(f"MediaPipe 오류: {video.name} @{at}ms: {result['error']}")

                    score = float(result.get("score", 0))
                    gesture = result.get("gesture", "None")
                    pose = "unknown"
                    if score >= max(0.5, float(settings.get("confidence", 0.6))):
                        pose = {"Open_Palm": "open", "Closed_Fist": "fist"}.get(gesture, "unknown")
                    points = result.get("points")
                    tracked += bool(points and len(points) == 21)
                    sampled += 1
                    output.write(json.dumps({
                        "type": "frame", "at": at, "points": points,
                        "poseOverride": pose,
                    }, separators=(",", ":")) + "\n")

            worker.stdin.close()
            worker.wait(timeout=15)
            if worker.returncode != 0:
                raise RuntimeError(f"MediaPipe worker 종료 코드 {worker.returncode}: {video.name}")
            replay = subprocess.run(
                ["node", str(REPLAY), str(session), json.dumps(settings, separators=(",", ":")), "--trace"],
                check=True, capture_output=True, text=True,
            )
            summary = json.loads(replay.stdout)
            trace = summary.pop("trace", [])
            summary["diagnostics"] = {
                "states": dict(Counter(row["state"] for row in trace)),
                "reasons": dict(Counter(row["reason"] for row in trace).most_common(4)),
                "phases": dict(Counter(row["fingerPhase"] for row in trace)),
                "candidates": dict(Counter(row["candidate"] for row in trace if row["candidate"])),
                "peakMiddleSpeed": round(max((abs(row["middleSpeed"]) for row in trace), default=0), 1),
                "peakPalmSpeed": round(max((row["palmSpeed"] for row in trace), default=0), 1),
                "peakActiveAxes": max((row["activeAxes"] for row in trace), default=0),
                "centerFrames": sum(row["inCenter"] is True for row in trace),
                "openFrames": sum(row["pose"] == "open" for row in trace),
                "workerRoundTripMedianMs": round(sorted(worker_roundtrips)[len(worker_roundtrips) // 2], 1) if worker_roundtrips else 0,
                "workerRoundTripP95Ms": round(sorted(worker_roundtrips)[min(len(worker_roundtrips) - 1, int(len(worker_roundtrips) * 0.95))], 1) if worker_roundtrips else 0,
                "observedSampleFps": round((len(sample_times) - 1) * 1000 / (sample_times[-1] - sample_times[0]), 2) if len(sample_times) > 1 and sample_times[-1] > sample_times[0] else 0,
            }
            return {
                "video": video.name,
                "sampleFps": fps,
                "sampledFrames": sampled,
                "trackedFrames": tracked,
                "results": summary,
            }
        finally:
            cap.release()
            if worker.poll() is None:
                worker.terminate()
                try:
                    worker.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    worker.kill()
                    worker.wait()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("videos", nargs="+", help="local MOV/MP4 files")
    parser.add_argument("--fps", type=float, default=10, help="camera-like sampling rate (default: 10)")
    parser.add_argument("--settings-from-session", help="use the most recent settings in an app JSONL log")
    parser.add_argument("--settings", default="{}", help="JSON settings overrides for the gesture engine")
    args = parser.parse_args()
    if not 1 <= args.fps <= 30:
        parser.error("--fps must be between 1 and 30")
    settings = latest_settings(args.settings_from_session) if args.settings_from_session else DEFAULT_SETTINGS.copy()
    settings.update(json.loads(args.settings))
    print(json.dumps({"settings": settings, "videos": [replay_one(v, settings, args.fps) for v in args.videos]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
