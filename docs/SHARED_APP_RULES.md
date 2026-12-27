# 웹에서 한 번 만들고 iOS 가 같이 쓰기 (작업 전에 이 파일만 읽으면 됨)

## 구조
- 화면·기능의 원본은 저장소 루트(`index.html`, `assets/`, `styles/`, `scripts/`). iOS 앱은 Capacitor 로 같은 코드를 담는다.
- `mobile/www/` 는 자동 생성본. **손으로 고치지 않는다.**
- 새 기능은 `assets/selah-<기능>.js` + `.css` 한 벌로 만들고 `index.html` 에 두 줄만 추가한다. (예: `selah-church`, `selah-immersive-reader`)
- 서버: brainwire-app `cloudflare/brainwire-edge/selah.mjs` (`/api/selah/*`). 로그인은 BlueCloud 토큰 하나. 계정에 남길 값은 서버에 두고 localStorage 는 사본으로 쓴다.

## 끝낼 때 명령 하나
```sh
node scripts/ship-check.mjs          # iOS 묶음 다시 만들고 CI 와 같은 점검 전부
node scripts/ship-check.mjs --bump   # 버전·빌드 번호까지 올릴 때
```
`contracts/feature-parity.json` 에는 바꾼 기능의 `paths` 와 revision 을 갱신한다.

## iOS 에서 갈라지는 곳만
- 네이티브 여부: `window.Capacitor?.isNativePlatform?.()` (예: 유튜브는 앱 안 재생 대신 링크)
- 서버 CORS 에 `capacitor://localhost` 가 허용돼 있어야 한다.
- 녹음 형식은 AAC(mp4)를 먼저 쓴다. 마이크 설명은 `Info.plist`.
- 빌드·설치는 Mac: `npm --prefix mobile run sync:ios` 후 Xcode. 웹 확인만으로 설치됐다고 적지 않는다.
