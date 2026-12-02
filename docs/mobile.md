# 모바일에서 오프라인으로 쓰기 (서버 없이)

서버 없이 휴대폰 안에만 저장하는 **로컬 전용** 방식. 데이터 옮기기·백업은 JSON 내보내기/불러오기로 한다.

| 기기 | 방식 | 받는 곳 |
|---|---|---|
| 안드로이드 | **APK 설치** (설치형 앱) | GitHub Actions → *Build Android APK* → Artifacts |
| 아이폰 (안드로이드도 가능) | **PWA** (홈 화면에 추가) | `https://sonnyjae.github.io/Omnia/` |

나중에 동기화하고 싶으면 앱의 ⚙ 설정 → *동기화 서버 주소* 에 서버 주소를 넣으면 된다(데스크톱 앱과 동일).

---

## 1. 안드로이드: APK 설치

### 받기
1. GitHub 저장소 → **Actions** 탭 → 왼쪽 **Build Android APK** → 가장 최근 성공(✅) 실행
2. 아래 **Artifacts** 의 `omnia-android` 다운로드 (zip) → 압축 풀면 `Omnia-<번호>.apk`
   - main 에 프론트 변경이 올라가면 자동 빌드된다. 수동 실행: *Run workflow* 버튼

### 설치
1. APK 파일을 휴대폰으로 옮긴다 (구글 드라이브, 카톡 나에게 보내기, USB 등)
2. 파일을 눌러 설치 → *"출처를 알 수 없는 앱"* 경고가 나오면 **설정 → 이 출처 허용** 후 설치
3. Play 프로텍트가 *"확인되지 않은 앱"* 이라고 하면 **무시하고 설치** (스토어 등록 앱이 아니라서 뜨는 정상 경고)

### 업데이트
새 APK 를 그대로 설치하면 덮어써지고 **데이터는 유지**된다.
(모든 빌드가 저장소의 같은 키 `frontend/android/app/omnia-debug.keystore` 로 서명되기 때문. 앱을 삭제하면 데이터도 지워지니 먼저 JSON 내보내기로 백업)

### 백업·옮기기
- ⚙ 설정 → **JSON 내보내기** → 공유 화면에서 드라이브·파일 앱·카톡 등으로 저장
- ⚙ 설정 → **JSON 불러오기** → 파일 선택 (같은 항목은 나중에 수정된 쪽이 남음)

## 2. 아이폰: PWA (홈 화면에 추가)

1. **사파리**로 `https://sonnyjae.github.io/Omnia/` 접속
2. 공유 버튼 → **홈 화면에 추가**
3. 홈 화면 아이콘으로 실행. 한 번 열고 나면 **비행기 모드에서도 실행**된다

- 데이터는 그 아이폰의 Omnia 앱(홈 화면 아이콘) 저장소에 남는다. 사파리 탭에서 연 것과 홈 화면 앱은 저장소가 따로일 수 있으니 **홈 화면 앱으로만** 쓰자.
- 아이폰 설치형 앱(App Store/TestFlight)은 맥 + Apple 개발자 계정(연 $99)이 필요해서 지금은 PWA 로 쓴다.
- 안드로이드도 크롬으로 같은 주소를 열고 *앱 설치* 하면 PWA 로 쓸 수 있다.

### 최초 1회: GitHub Pages 켜기
저장소 **Settings → Pages → Build and deployment → Source: GitHub Actions**.
이후 main 에 프론트 변경이 올라가면 *Deploy PWA (GitHub Pages)* 가 자동 배포한다.
(무료 GitHub Pages 는 Public 저장소에서만 동작. Private 로 바꾸면 Cloudflare Pages 등으로 옮겨야 함)

---

## 알림 (안드로이드 앱)

- 앞으로 7일치 알림을 기기에 예약해서 **앱이 꺼져 있어도** 정한 시각에 온다. 앱을 열거나 내용을 바꿀 때마다 다시 예약.
- 처음 한 번 알림 권한을 허용해야 한다(⚙ 설정 → 알림 → 알림 허용).
- '알람 및 리마인더'(정확한 시각)를 허용하지 않으면 몇 분 늦게 올 수 있다 → 설정 화면의 **정확한 시각 허용** 버튼.
- 기본은 하루 요약(08:30 또는 그날 처음 켤 때) 하나. 나머지는 설정에서 켠다.
- 아이폰(PWA)은 앱이 열려 있을 때만 알림 — 꺼져 있을 때 받는 웹 푸시는 나중에 추가 예정.

## 개발 메모

| 명령 (frontend/) | 용도 |
|---|---|
| `npm run build:static` | 정적 호스팅용 웹 빌드 (기본 로컬 전용, `.env.static`) |
| `npm run build:mobile` | 모바일 앱용 빌드 (`.env.mobile`: 로컬 전용 + 서비스 워커 없음 + 공유 화면 내보내기) |
| `npm run android:sync` | 모바일 빌드 → `android/` 프로젝트에 복사 |
| `npm run android:open` | Android Studio 로 열기 (에뮬레이터·기기 실행) |

- **Capacitor 9** (Node 24 이상, JDK 21). 안드로이드 네이티브 프로젝트는 `frontend/android/`.
- 로컬에서 APK 만들기: `npm run android:sync` 후 `cd android` → `gradlew.bat assembleDebug` (Windows) / `./gradlew assembleDebug` → `app/build/outputs/apk/debug/app-debug.apk`. Android Studio(SDK) 필요. 필요 없으면 GitHub Actions 로 빌드.
- 실행 형태 구분: `lib/platform.ts` 의 `isDesktop`(Electron) · `isNative`(Capacitor) · `isStandalone`(같은 주소에 서버 없음 → 기본 로컬 전용)
- 서비스 워커·manifest 는 상대 경로라 `/` 와 `/Omnia/` 어디에 올려도 동작한다.
- 서버는 `https://localhost`(안드로이드 앱), `https://sonnyjae.github.io`(Pages)의 요청을 CORS 로 허용한다(`omnia.cors.allowed-origins` 기본값, 데스크톱 `app://omnia` 포함). 저장소를 옮기면 이 값을 바꾼다.
- 동기화 서버 주소는 **HTTPS** 여야 한다(앱이 HTTPS 라 HTTP 서버는 브라우저가 막음). Tailscale 주소(`https://…ts.net`)는 그대로 쓸 수 있고, 휴대폰에 Tailscale 이 켜져 있어야 한다.
