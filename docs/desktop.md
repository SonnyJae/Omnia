# 설치형 데스크톱 앱 (Windows)

서버·인터넷 없이도 PC에 설치해서 쓰는 Omnia. 브라우저 엔진이 앱에 들어 있어 **어떤 Windows PC에서도 추가 설치 없이** 동작한다.

| 환경 | 사용 방식 |
|---|---|
| 인터넷(또는 Tailscale) 되는 PC | 설정에서 **동기화 서버 주소**를 넣으면 다른 기기들과 자동으로 같은 데이터 |
| 폐쇄망 PC | 서버 없이 **로컬 전용**으로 사용. 반입할 때 백업 파일(JSON)을 가져가서 그 상태로 시작 |

## 1. 설치 파일 받기

main 에 프론트·데스크톱 변경이 올라가면 GitHub Actions(*Build Desktop App*)가 자동으로 빌드해서 Releases 에 올린다. 항상 최신 빌드를 가리키는 고정 링크:

| 파일 | 링크 |
|---|---|
| 설치형 | https://github.com/SonnyJae/Omnia/releases/latest/download/Omnia-Setup.exe |
| 포터블 | https://github.com/SonnyJae/Omnia/releases/latest/download/Omnia-Portable.exe |

- 저장소 → **Releases → Omnia 데스크톱 (최신)** 에서도 받을 수 있다. 수동 빌드는 Actions → *Build Desktop App* → *Run workflow*.
- PR 빌드는 Releases 를 건드리지 않고 그 실행의 **Artifacts → omnia-desktop** 에만 올린다.

### 직접 만들기 (개발 PC에서)

```bash
cd desktop
npm install          # 최초 1회
npm run dist         # 프론트 빌드 → 앱 패키징
```

`desktop/release/` 에 두 가지가 생긴다.

| 파일 | 용도 |
|---|---|
| `Omnia-Setup-<버전>.exe` | **설치형**. 관리자 권한 없이 사용자 계정에 설치, 바탕화면·시작 메뉴 바로가기 |
| `Omnia-Portable-<버전>.exe` | **설치 없이 실행**. 설치가 막힌 PC나 잠깐 쓸 때 |

개발 중 바로 띄워 보기: `npm start`

> 코드 서명 인증서가 없어서 처음 실행 시 Windows가 *"Windows의 PC 보호"* 경고를 띄운다. **추가 정보 → 실행** 을 누르면 된다.

## 2. 인터넷 되는 PC: 서버와 동기화

1. 앱 실행 → 헤더 ⚙ **설정** → *동기화 서버 주소* 에 서버 주소 입력
   - 지금 구성(집 PC + Tailscale): `https://desktop-5tvhcaq.tailc937aa.ts.net`
   - 이 PC에도 **Tailscale 설치·같은 계정 로그인** 이 필요하다 ([deploy.md](deploy.md))
2. **연결 테스트** → 성공하면 **저장**
3. 이 PC의 데이터와 서버 데이터가 합쳐지고(마지막 수정 우선), 이후 자동 동기화

서버를 바꾸면(다른 주소 저장) 이 PC 데이터를 새 서버에 전부 올리고 새 서버 데이터를 전부 받아 합친다.
**로컬 전용으로** 버튼을 누르면 동기화를 끈다. 그동안 바뀐 내용은 '대기'로 쌓였다가 다시 켜면 올라간다.

## 3. 폐쇄망 PC: 파일로 가져가서 시작

1. (인터넷 되는 기기에서) ⚙ 설정 → **JSON 내보내기** → 백업 파일 저장
2. 설치 파일(또는 포터블 exe)과 백업 파일을 USB 등으로 반입
3. 폐쇄망 PC에서 앱 설치·실행 → 첫 화면의 **📂 백업 파일로 시작하기** → 파일 선택
4. 이후 그 PC에서는 독립적으로 사용(로컬 전용)

> 나중에 폐쇄망 PC 데이터를 반출해야 하면 같은 방법(내보내기 → 다른 기기에서 불러오기)으로 합칠 수 있다.

## 알림 · 트레이

- 창의 X 를 눌러도 꺼지지 않고 **작업 표시줄 오른쪽 트레이**에 남아 알림(화면 오른쪽 아래 Windows 토스트)을 보낸다. 완전히 끄려면 트레이 아이콘 우클릭 → **종료**.
- 기본 알림: **하루 요약** 한 번 — 그날 앱을 처음 켤 때 또는 08:30 중 먼저 오는 때. 꺼져 있다가 그 뒤에 켜면 켤 때 보낸다.
- ⚙ 설정 → **알림** 에서 요약 시각, 일정 N분 전, 업무 마감 N분 전, 남은 일 확인(저녁)을 켜고 끄거나 시간을 바꾼다. 설정은 기기별.
- **로그인할 때 자동 실행**(설정 또는 트레이 메뉴)을 켜면 Windows 를 켤 때 창 없이 트레이로 시작한다.
- 알림을 누르면 창이 뜨고 해당 화면(오늘 / 일정 / 업무)으로 이동한다.

## 데이터는 어디에 저장되나

- `%APPDATA%\Omnia` (앱 전용 저장소). 설치형·포터블 모두 같은 위치를 쓴다.
- 앱을 삭제해도 이 폴더는 남는다. 완전히 지우려면 이 폴더도 삭제.
- 정기적으로 **JSON 내보내기** 로 백업해 두자.

## 새 버전 배포

1. 코드 수정 후 `desktop/package.json` 의 `version` 을 올리고 `npm run dist`
2. 새 설치 파일로 덮어 설치 (데이터 유지)

## 개발 메모

- `main.cjs`: 빌드된 프론트(`app/`)를 `app://omnia` 주소로 띄운다. 외부 링크는 기본 브라우저로 연다. 한 번에 하나만 실행.
- `preload.cjs`: 웹 화면에 `window.omniaDesktop.saveFile()`(저장 대화상자)만 노출.
- 서버는 `app://omnia` 의 요청을 CORS 로 허용한다(`omnia.cors.allowed-origins`, 모바일 주소도 함께 허용 — docs/mobile.md).
- 자동 점검: `OMNIA_SMOKE_TEST=1 [OMNIA_SMOKE_SERVER=https://…] npx electron .` → 화면·저장소·서버 연결 결과를 출력하고 종료.
