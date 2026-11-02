# Source and live development

The canonical Hand Workshop source lives in this `hand-workshop/` folder
inside the Selah task branch. The former `outputs/HandWorkshop` location holds
the signed app, Python runtime, recordings, sessions, and training data; those
remain local and are never copied into the reader or Git source. Run `./dev.sh`
from this folder to sync modules, wait for InjectionNext, and launch the existing
Debug app. Saves to `engine.js` and `modules/gesture-detector.js` are validated
and reloaded by the running app; `modules/decision-card.html` is reloaded from
disk. Both paths were verified live without replacing the app bundle. No full
app build is needed for these module edits.

Debug SwiftUI injection is configured with HotSwiftUI and InjectionNext, and
`⌘,` opens the camera workspace settings tab. On this Mac, changing
`TrainingLab.swift` still caused InjectionNext to disconnect, so live SwiftUI
body injection is not yet verified; use a Debug build for Swift source changes
until that connection issue is fixed. Structural Swift changes require a build.
The initial Debug build after enabling compiler-command capture is a one-time
setup step. Release does not enable function interposing or Debug's reduced
hardening.

# 0.9.1 입력 스킬 UI와 멈춰서 정답 입력

Space로 훈련을 시작하고 언제든 같은 키로 멈추거나 이어서 재생할 수 있습니다. 멈춘 동안에도 방향키·+/−·Z/X로 현재 장면에 정답을 저장합니다. 같은 정지 시각에 다시 입력하면 마지막 정답을 수정합니다. 다른 시각의 기록은 보존됩니다. Delete로 마지막 정답을 취소할 수도 있습니다.

입력하면 영상 중앙에 큰 화살표/기호와 동작 이름이 스프링 애니메이션으로 표시됩니다. 재생 중에는 1.4초 동안, 정지 중에는 계속 표시됩니다. 녹화 카메라는 기존과 같이 연속 녹화하며 Space 재생 제어는 영상 모드에 적용됩니다.

# 0.9.0 키보드 훈련 게임

`Selah Hand Workshop.app`을 실행하면 `IMG_9737.MOV`가 정답 없이 준비됩니다. Enter로 새 라운드를 시작합니다. 방향키는 다음/이전 장과 상하 스크롤, +/−는 밝기, Z/X는 확대/축소입니다. 한글 입력 상태에서도 물리 키 위치로 동작합니다. Space는 재생/정지, Delete는 마지막 정답 취소, ⌘S는 저장, Enter는 라운드 저장·종료입니다. 재생 위치는 영상 시각이며 느리게 재생해도 판정 속도 계산은 원본 시간축을 사용합니다.

카메라 모드를 켜고 Enter를 누르면 **영상(무음)과 관절·판정·키보드 정답을 로컬에 녹화**합니다. Enter 또는 앱 종료 시 영상 파일 마무리를 기다린 뒤 카메라를 끕니다. 한 라운드는 최대 5분입니다. 일반 상세 작업실의 좌표 로깅은 영상 녹화를 하지 않습니다. 마이크는 요청하지 않습니다. 네트워크 전송은 없습니다.

`training/sessions/<라운드>/session.json`, `frames.jsonl`, 원래 판정은 별도 `observed.jsonl`(카메라는 frames.jsonl 안 result), 카메라의 경우 `camera.mov`를 함께 보존합니다. 제공 MOV는 복제하지 않고 원본 경로와 SHA-256을 기록하므로 원본을 옮기거나 삭제하면 재생할 수 없습니다. 녹화 및 사용자 정답은 실험 원본으로 자동 삭제하지 않습니다. `engine/`에는 당시 코드가 작은 스냅샷으로 남습니다. 훈련용 정답은 자동 저장되며 앱을 다시 열면 **저장 세션 열기 → session.json**으로 복구합니다.

라운드 종료 후 **실패 분석 / 현재 코드 재생**은 현재 코드로 캐시된 관절을 다시 판정하고 `evaluation.json`에 정답 누락, 방향 오류, 불필요 판정, ±450ms 비교, 당시 상태·각도·속도·재설정 정보를 남깁니다. 실패 버튼은 해당 영상 구간으로 이동합니다. 입력 시차 슬라이더는 사람의 키 입력 지연을 보정합니다. 판정 코드 `engine.js`, `modules/gesture-detector.js`는 저장 후 약 0.5초 내 다시 읽히며, 수치 슬라이더는 즉시 적용됩니다. native SwiftUI 변경은 앱 빌드가 필요합니다.

정답 6개 이상이면 앞 70%의 동작으로 임계값 후보를 찾고 뒤 구간의 F1·오탐이 나빠지지 않은 경우만 보정안 적용 버튼을 켭니다. **이것은 지도식 파라미터 보정이며 새 신경망 학습이나 다른 영상의 무오류 보장이 아닙니다.** 실제 의도 라벨 없이 정확도를 표시하지 않습니다. `--current-engine` 없는 CLI 평가는 저장 당시 코드로 재현합니다. 재생 중 설정을 바꾼 기록은 settingsHistory와 원래 predictions에 보존하고, 분석은 선택한 한 설정으로 전체를 재생합니다. iOS·웹의 배포 판정기는 이 실험으로 자동 교체하지 않습니다.

검사: `node test-training-score.cjs`, `node test-training-replay.cjs`, `node test-engine.cjs`, `node test-live-gesture.cjs`, 앱 실행 파일의 `--training-self-test`(8개 키, 정답 저장/읽기, 실제 무음 MOV 작성/읽기), `--self-test-decision`.

아래는 이전 버전 상세 작업실의 설명입니다. 영상 미저장 설명은 **일반 상세 작업실**에 해당하며 위의 명시적 훈련 녹화에는 해당하지 않습니다.

---

# 셀라 손동작 작업실

`Selah Hand Workshop.app`을 열고 **카메라 켜기**를 누릅니다. 처음에는 macOS 카메라 권한이 필요합니다.

- 왼쪽: 거울 방향 카메라 영상, 21개 관절과 관절축 변화.
- 오른쪽: 카메라 선택, 손 숨김 확인·관절축 회전속도 문턱·손 모양 점수와 판정 로그.
- 기존 알고리즘 비교는 참고용으로 기본 꺼져 있습니다. 켜면 기존 판정과 조정 판정을 같은 좌표로 봅니다. 실제 셀라 페이지·밝기·시스템 설정은 변경하지 않습니다.
- 화면 안 어디서든 펼친 손을 잠깐 안정시키면 준비됩니다. 진입 시의 빠른 회전은 준비 동작으로 보고 무시하며, 손의 위치 이동만으로는 넘김을 판정하지 않습니다. 판정 뒤에는 손이 500ms 연속 보이지 않아야 다음 동작을 준비합니다. 짧은 추적 끊김은 숨김으로 치지 않습니다.
- 잘못 판정되면 **방금 판정 표시**를 눌러 좌표와 결과에 표시를 남깁니다.
- 수치 변경은 즉시 적용되고 기준점을 초기화합니다. 기본값 복원으로 되돌릴 수 있습니다.
- `modules/gesture-detector.js`와 `engine.js`는 앱이 실행 중일 때 저장하면 약 0.5초 안에 함께 검증·교체됩니다. 오류가 있으면 직전 정상 모듈을 유지합니다. 판정 상태는 초기화되므로 손바닥을 다시 안정시켜 준비합니다. `baseline.js`는 비교 기준으로 고정됩니다.

## 기록

녹화·음성 녹음·네트워크 전송은 없습니다. `좌표·판정 기록`이 켜져 있으면 이 폴더의 `sessions/*.jsonl`에 프레임 시각, 21개 좌표, 최저 관절 신뢰도, 설정, 기존/조정 판정과 이유를 기록합니다. 파일당 최대 20MB이며 도달하면 기록을 끕니다. 영상은 저장하지 않습니다. 카메라 끄기 또는 앱 종료 시 파일을 닫습니다. 각 실행의 로그는 사용자의 실험 자료이므로 자동 삭제하지 않습니다.

현재 설정은 세션 로그에 남습니다. 카메라 처리 빈도는 앱에서 5–15 FPS로 조절하고, 목표 FPS와 실제 처리 FPS·입력부터 판정까지 걸린 시간을 함께 확인할 수 있습니다. 프레임이 적으면 CPU 작업은 줄지만 빠른 회전이 두 프레임 사이에 지나가 판정을 놓칠 수 있습니다. 앱 재실행 시 기본값으로 시작합니다. `runtime-status.json`은 마지막 카메라/프레임 상태이며 실시간 화면이나 손동작 성공을 대신하지 않습니다.

## 비교 범위

인식 엔진은 MediaPipe 1.1.1(기본) 또는 Apple Vision(비교용)을 선택합니다. 기존 판정은 확인한 Selah 체크아웃의 JS 파일 스냅샷입니다. 출처와 SHA-256은 `source-receipt.json`에 있습니다. 현재 배포본과의 일치는 미확인입니다. 맥 웹캠은 미러 미리보기에 맞춘 좌표를 사용하므로, iOS 네이티브 카메라의 좌우 변환과 최종 방향 일치는 별도 기기 검증이 필요합니다. 조정 판정은 스와이프만 대상으로 하며 주먹/펼침 밝기 동작은 기존 판정 로그에만 표시합니다.

## 검증·재빌드

`node test-engine.cjs` : 네 방향 회전, 빠른 동작 확정, 느린 복귀 배제, 손 숨김 후 재진입, 추적 소실, 임계값과 입력 검증. `node test-decision-card.cjs` : UI 모듈의 큰 판정/대기 표시 검증.

재빌드할 때는 기존 앱을 종료한 뒤 이 폴더를 대상으로 storage-guard를 사용합니다:

```sh
/Users/rogan/bin/storage-guard run --task selah-hand-workshop --peak-gib 1 --target "$PWD" -- /bin/zsh "$PWD/build.sh"
```

앱은 `com.rogan.selah.handworkshop` 식별자와 동일한 Developer ID 서명으로 빌드합니다. 이전 adhoc 서명에서 처음 전환할 때는 macOS가 카메라 권한을 한 번 다시 확인할 수 있습니다. 이후에는 같은 Team ID·앱 식별자로 서명하므로 코드 변경 빌드마다 권한을 새로 받지 않도록 합니다. 이 Mac에서 로컬로 실행하는 빌드는 공증이 필요하지 않습니다.

저장한 좌표를 영상 없이 다시 판정할 수 있습니다:

```sh
node replay.cjs sessions/SESSION.jsonl
node replay.cjs sessions/SESSION.jsonl '{"rotationThreshold":450}'
```

## 실제 영상으로 카메라 프레임 재생 테스트

사용자가 앞에 없어도 제공한 MOV/MP4를 640×480으로 지정 FPS에 맞춰 샘플링해 현재 앱과 같은 로컬 MediaPipe worker와 JS 판정 엔진에 넣습니다. 기본값은 10 FPS이며 `--fps`로 조절합니다. 결과에는 실제 표본 FPS, MediaPipe 요청 왕복시간 중앙값·95백분위, 관절 추적 수, 판정 상태·이유 분포, 축 속도와 실제 판정이 포함됩니다. 전체 화면 영상이나 임시 관절 좌표 파일은 보관하지 않습니다. 예:

```sh
runtime/bin/python replay-video.py /Users/rogan/Downloads/IMG_9695.MOV
runtime/bin/python replay-video.py --fps 5 /Users/rogan/Downloads/scroll\ left.MOV
runtime/bin/python replay-video.py --settings-from-session sessions/현재세션.jsonl --settings '{"rotationThreshold":450}' /Users/rogan/Downloads/IMG_9695.MOV
```

여러 파일을 한 번에 지정할 수 있습니다. 이 재생은 macOS의 전역 카메라 장치를 바꾸지 않고 영상 프레임을 앱의 MediaPipe·판정 처리 경로에 직접 주입합니다. 따라서 관절 추적과 판정 엔진은 반복 검증할 수 있지만, 실제 AVCapture 장치 권한이나 SwiftUI 미리보기 화면 자체를 검증하지는 않습니다. 로컬에서만 처리하며 결과는 사용자의 의도 방향이 따로 표시되지 않은 한 예측 로그이지 정확도 점수가 아닙니다.


## 큰 판정 표시와 보존 (0.3.0)

카메라 바로 아래의 **조정 판정**과 **기존 셀라 판정** 카드에 마지막 결과를 각각 큰 글자로 표시합니다. 판정 전에는 작은 대기 안내만 보입니다. 결과는 자동으로 사라지지 않으며, 손을 내리거나 카메라를 꺼도 유지됩니다. 새 판정이 있을 때만 해당 카드가 바뀝니다. 조정 판정과 기존 판정은 별도이므로 기존 판정이 조정 결과를 덮지 않습니다.

각 카드에는 판정 시각, 판정 당시 Δx/Δy/시간, 인식 엔진과 이유를 고정해 둡니다. 실시간 수치와 별개입니다. `last-decision.json`과 `last-baseline-decision.json`에 각각 저장하여 앱을 다시 열면 복원합니다. 기록을 켜면 세션 로그에 독립된 `decision` 항목도 추가합니다. ‘방금 판정 표시’는 마지막 판정도 함께 남깁니다. 실험 자료이므로 자동 삭제하지 않습니다. 판정 표시는 관찰 결과이며 실제 셀라 페이지가 움직였다는 증거는 아닙니다.

## 연결한 오픈소스

- **Google MediaPipe Gesture Recognizer 1.1.1**: 로컬 CPU에서 21개 관절과 사전 학습된 손 모양을 인식합니다. [공식 가이드](https://developers.google.com/edge/mediapipe/solutions/vision/gesture_recognizer/python), [코드와 Apache-2.0 라이선스](https://github.com/google-ai-edge/mediapipe). 모델은 공식 float16/1 번들입니다. 펼친 손과 주먹 외의 모양도 표시하지만, 스와이프 준비에는 점수 문턱을 넘은 Open_Palm만 사용합니다.
- **One Euro Filter**: CHI 2012 연구의 공식 BSD-3-Clause JavaScript 구현입니다. [연구와 조정 설명](https://gery.casiez.net/1euro/), [원본](https://github.com/casiez/OneEuroFilter). 손 중심 궤적과 조정 판정에 적용합니다. 관절 그림과 기존 판정은 원래 좌표를 사용합니다. 느린 움직임 반응(Hz)을 낮추면 떨림은 줄지만 지연은 늘고, beta를 높이면 빠른 움직임에 빨리 반응합니다. 추적 소실이나 300ms 초과 간격에서는 필터를 초기화합니다.

`인식 엔진`은 카메라를 끈 뒤 바꿉니다. `One Euro · 떨림 보정`을 펼치면 켜기/끄기, minCutoff, beta를 조정할 수 있습니다. MediaPipe의 손 모양 점수는 Vision의 최저 관절 신뢰도와 다른 값이며 서로 직접 비교할 수 없습니다. MediaPipe가 추정하는 점수는 스와이프 의도나 성공률이 아닙니다.

`open-source-manifest.json`에 출처·라이선스·모델과 코드의 SHA-256을, `requirements.lock`에 설치된 Python 의존성을 기록했습니다. `vendor/`에 원본 라이선스와 모델을, `runtime/`에 이 작업실 전용 Python 환경을 보관합니다. 전체 폴더를 같은 위치에 두고 사용합니다. 모델을 다운로드한 뒤의 추론은 네트워크 없이 동작하며 카메라 영상은 로컬 프로세스 간 파이프로만 전달됩니다.

공식 예제 이미지의 주먹과 엄지 올림에서 21개 관절 및 올바른 손 모양을 확인했습니다(`worker-verification.json`). 사용자별 스와이프 정확도는 별도 측정이 필요합니다. $1 계열의 기본 회전 정규화는 좌우 방향 구별에 바로 맞지 않아 이번에는 넣지 않았습니다. 별도 TouchDesigner 설치도 추가하지 않았습니다.


## 천천히 한 동작씩 (0.8.0)

순서는 **화면 안에 손바닥을 펼침 → 150ms 안정 확인 → 관절축을 빠르게 한 번 회전 → 손 숨김 → 다시 펼친 손을 안정**시키는 것입니다. 중앙 위치 제한과 손의 좌우 이동만으로 넘기는 판정은 사용하지 않습니다. 상대 손가락축 변화와 속도로 분류합니다. 숨김 확인은 연속 500ms입니다. 준비 상태에는 제한 시간이 없어 읽는 속도에 맞춰 기다릴 수 있습니다.

한 번 판정되면 손이 계속 보이는 동안에는 또 세지 않습니다. 카메라가 연속해서 손을 못 찾은 뒤 다시 손바닥을 안정시켜야 다음 동작을 인식합니다. 추적이 끊긴 상태가 곧 실제로 손을 숨겼다는 뜻은 아니므로, 가림·조명·카메라 각도에 따라 숨김 감지 수치는 조정해야 합니다. 이 작업실은 Selah 앱을 조작하지 않고 결과와 좌표만 관찰합니다.

마지막 조정 판정은 크게 고정해 보여 주며 앱을 다시 열어도 남습니다. 기존 알고리즘 카드는 비교 토글을 켰을 때만 참고로 표시합니다.

## 독립 UI 모듈

판정 카드는 `modules/decision-card.html`, 손가락 판정기는 `modules/gesture-detector.js`, 준비·숨김 상태는 `engine.js`로 나뉩니다. 두 판정 파일을 저장하면 약 0.5초 간격으로 검증 후 교체되고, 오류면 마지막 정상 코드가 유지됩니다. SwiftUI 레이아웃이나 카메라 코드를 바꾸려면 앱 빌드가 필요합니다.

## 손바닥 회전 관찰 (0.5.0)

손 전체의 이동과 손바닥 회전을 구분하기 위해, 미러 화면에서 손목→중지 MCP(0→9) 축의 각도와 초당 각도 변화량을 표시합니다. 손바닥 가로축(MCP 5→17)의 회전 속도도 함께 계산하고 두 축의 변화 차이를 보여 줍니다. 화면 이동은 공통으로 상쇄되므로 손 전체가 옆으로 미끄러져도 회전값은 거의 0이어야 합니다. 추적이 끊기거나 프레임 간격이 길면 속도 계산을 다시 시작합니다.

이 값은 우선 관찰 로그에만 들어가며 페이지 넘김 판정에는 반영되지 않습니다. 실제 손목 회전에서 각도·속도가 어떻게 나오는지 확인하는 관찰값입니다. 영상은 저장하지 않고 프레임별 관절 좌표와 새 회전 수치는 기존 로컬 JSONL 기록 설정을 따릅니다.

## 손가락 축 회전 판정 (0.7.0)

MediaPipe가 주는 21개 관절 중 중지 뿌리→끝(9→12)을 주 기준축으로 사용합니다. 검지(5→8), 약지(13→16), 새끼(17→20)가 같은 빠른 방향으로 움직이는지 확인하며, 4개 중 3개 이상이 문턱을 넘어야 합니다. 기본 문턱은 400°/s이고 작업실에서 100–1200°/s로 조정할 수 있습니다. 같은 빠른 방향이 연속 두 프레임에서 확인되면 한 번 판정합니다. 손 위치와 관계없이 판정하지만 손바닥을 잠깐 안정시키고 시작해야 합니다. 한 번 판정 후 손이 연속 500ms 보이지 않으면 다시 준비합니다. 천천히 반대로 돌아오는 동작은 임계 속도 미만이면 무시됩니다.

큰 결과 카드에는 방향축, 측정 각속도, 일치한 손가락 수, 당시 문턱과 판정 이유가 남습니다. 중지축(9→12)을 방향 기준으로 삼고 나머지 세 손가락 축이 속도 부호와 방향축에 동의하는지 검사합니다. 좌우·상하 매핑은 시뮬레이션 테스트를 통과했지만 사용자의 실제 손 움직임으로 보정해야 합니다. 이 앱은 셀라 화면을 직접 넘기지 않습니다.

## 0.9.2 학습형 실험

`학습형 실험` 스위치는 MediaPipe 좌표의 과거133/333/533ms 변화와 학습 가중치로 판정하는 후보입니다. 기본은 꺼짐입니다. 정답을 추론 입력으로 사용하지 않습니다. 원본 영상의22개 학습 재현은 통과했지만, 미학습 동작6개 중3개만 맞혀 일반 사용 완료로 보지 않습니다. 좌표·각속도 등의222항목 표와 상세 결과는 `training/research/20261025-supervised/RESEARCH.txt`에 있습니다. Ctrl+S와 Cmd+S를 모두 지원합니다. 경계 밖의 일부 관절을 정상 범위 내에서 유지하는 수정과 오탐 계산 전 정답 유무 확인도 포함합니다.
