# Omnia

웹·모바일에서 함께 쓰는 개인 수첩 (할 일 · 업무 지시 · 일정 · 메모).

| 탭 | 내용 |
|---|---|
| 오늘 | 첫 화면. 기한 지남 · 오늘 일정 · 오늘 기한 업무/할 일 · 진행 중 업무 · 다가오는 7일 · 고정 메모 |
| 할 일 | 개인 할 일, 마감일·우선순위·메모 |
| 업무 | 업무 지시: 누가(지시자) 무엇을 어떻게 언제까지, 상태(접수→진행중→완료, 보류), 하위 체크리스트, 처리 결과 |
| 일정 | 월간 캘린더. 일정 + 업무 기한(상태별 색) + 할 일 마감일을 함께 표시 |
| 메모 | 마크다운 메모, 태그 분류, 고정, 검색 |
| 🔍 검색 | 할 일·업무·일정·메모 통합 검색 (여러 단어 AND), 결과를 누르면 해당 항목으로 이동 |
| 🌙/☀️ | 다크·라이트 모드 바로 전환 (설정에서 '시스템 설정 따름'도 선택 가능, 기기별 저장) |
| ⚙ 설정 | 화면 테마, 동기화(서버 주소·로컬 전용), JSON 내보내기/불러오기 |

모든 메모 칸은 마크다운(체크리스트·목록·굵게·링크 등)으로 표시됩니다.

## 구조

```
omnia/
├─ backend/                 # Spring Boot 4 + JPA + PostgreSQL (Java 21+)
├─ frontend/                # React + TypeScript + Vite (웹·PWA, 데스크톱·모바일 앱 화면 공용)
│   └─ android/             # Capacitor 안드로이드 앱 (APK)
├─ desktop/                 # Electron 설치형 앱 (Windows)
├─ docker-compose.yml       # 개발용 로컬 PostgreSQL
└─ docker-compose.prod.yml  # 운영 배포 (DB + 백엔드 + nginx)
```

## 실행 방법

**필요한 것:** JDK 21 이상, Node.js LTS, Docker Desktop

```bash
# 1. DB 실행
docker compose up -d

# 2. 백엔드 (http://localhost:8080)
cd backend
./gradlew bootRun        # Windows: gradlew.bat bootRun

# 3. 프론트 (http://localhost:5173)
cd frontend
npm install
npm run dev
```

프론트의 `/api` 요청은 Vite 프록시로 백엔드(8080)에 전달됩니다.

IntelliJ에서는 `backend/build.gradle`을 열어 Gradle 프로젝트로 import한 뒤 `OmniaApplication`을 실행하면 됩니다.

### 설치형 데스크톱 앱 (Windows, 오프라인·폐쇄망)

**다운로드:** [Omnia-Setup.exe](https://github.com/SonnyJae/Omnia/releases/latest/download/Omnia-Setup.exe) (설치형) · [Omnia-Portable.exe](https://github.com/SonnyJae/Omnia/releases/latest/download/Omnia-Portable.exe) (설치 없이 실행) — main 에 변경이 올라가면 GitHub Actions 가 자동 빌드

```bash
cd desktop && npm install && npm run dist   # 직접 빌드: desktop/release/Omnia-Setup-*.exe, Omnia-Portable-*.exe
```

서버 없이 로컬 전용으로 쓰거나, 설정에서 동기화 서버 주소를 넣어 다른 기기와 맞춘다. 폐쇄망 반입 시 백업 JSON으로 시작.
자세한 내용은 **[docs/desktop.md](docs/desktop.md)**.

### 모바일 오프라인 (서버 없이)

- **안드로이드:** GitHub Actions *Build Android APK* 가 만든 APK 를 받아 설치 (Capacitor, `frontend/android/`)
- **아이폰:** `https://sonnyjae.github.io/Omnia/` 를 사파리로 열고 홈 화면에 추가 (PWA, GitHub Pages 자동 배포)

둘 다 기본 로컬 전용, 백업은 JSON 내보내기/불러오기. 자세한 내용은 **[docs/mobile.md](docs/mobile.md)**.

### 운영 배포 (집 PC + Tailscale, 무료)

```bash
cp .env.example .env     # DB_PASSWORD 변경
docker compose -f docker-compose.prod.yml up -d --build   # http://127.0.0.1:8088
```

휴대폰 연결·백업·업데이트 방법은 **[docs/deploy.md](docs/deploy.md)** 참고.

### PWA (홈 화면 설치) 확인

서비스 워커는 개발 서버(`npm run dev`)에서는 등록하지 않습니다(캐시 때문에 수정 사항이 안 보이는 문제 방지).
빌드 결과물로 확인합니다.

```bash
cd frontend
npm run build
npm run preview          # http://localhost:4173 (/api 프록시 동일)
```

- 데스크톱 Chrome/Edge: 주소창 오른쪽의 설치 아이콘 → 앱으로 설치
- 서비스 워커·설치는 **HTTPS 또는 localhost** 에서만 동작합니다. 휴대폰에서 PC의 IP(`http://192.168.x.x`)로 접속하면 화면은 보이지만 설치는 되지 않으며, 실제 설치는 HTTPS 배포 후 가능합니다.
- 앱 아이콘은 `npm run icons`(`scripts/gen-icons.mjs`)로 다시 생성합니다.
- 서비스 워커(`public/sw.js`)는 앱 화면만 캐시하고 `/api` 응답은 캐시하지 않습니다. 캐시 방식을 바꾸면 파일 안의 `VERSION`을 올립니다.

## API (Todo)

| Method | URL | 설명 |
|---|---|---|
| GET | `/api/todos` | 목록 (미완료 → 마감일 순) |
| GET | `/api/todos/{id}` | 단건 조회 |
| POST | `/api/todos` | 추가 `{title, dueDate, priority, memo}` |
| PUT | `/api/todos/{id}` | 수정 |
| PATCH | `/api/todos/{id}/toggle` | 완료 토글 |
| DELETE | `/api/todos/{id}` | 삭제 (soft delete) |

## API (일정)

| Method | URL | 설명 |
|---|---|---|
| GET | `/api/schedules?from=2026-12-01&to=2026-12-31` | 기간(양 끝 포함)에 걸친 일정 목록, 시작 순 |
| GET | `/api/schedules/{id}` | 단건 조회 |
| POST | `/api/schedules` | 추가 `{title, allDay, startAt, endAt, location, memo}` |
| PUT | `/api/schedules/{id}` | 수정 |
| DELETE | `/api/schedules/{id}` | 삭제 (soft delete) |

- `startAt`/`endAt`은 타임존 없는 로컬 일시(`2026-12-05T14:00:00`). `endAt` 생략 시 `startAt`과 동일.
- 하루 종일(`allDay`) 일정은 시각이 00:00으로 정규화되며 `endAt`은 마지막 날(포함) 기준.

## API (동기화)

| Method | URL | 설명 |
|---|---|---|
| POST | `/api/sync` | 기기 변경분을 보내고 서버 변경분을 받는다 `{since, todos, schedules, assignments, notes}` → `{serverTime, todos, schedules, assignments, notes, rejected}` |

업무 지시·메모는 별도 REST 없이 동기화로만 주고받는다.

## 오프라인 저장 · 동기화

- 화면은 항상 **브라우저 IndexedDB**(`frontend/src/db/`)에서 읽고 쓴다 → 서버 없이도 동작.
- 변경된 항목은 `dirty` 표시 후 서버 연결 시 `POST /api/sync` 한 번으로 올리고/받는다.
  실행 시점: 앱 시작, 변경 직후(0.8초 디바운스), 온라인 복귀, 앱으로 돌아왔을 때, 1분마다.
- 충돌은 **마지막 수정 우선**: `editedAt`(사용자가 실제로 수정한 기기 시각)이 늦은 쪽이 남는다.
  `updatedAt`(서버 저장 시각)은 "어디까지 받았는지"(`since`) 커서로만 쓴다.
- 새 항목 id는 기기에서 UUID로 만든다. 삭제는 `deleted=true`로 다른 기기에 전파된다.
- 설정 탭에서 JSON 내보내기/불러오기. 불러온 항목도 같은 규칙(마지막 수정 우선)으로 합쳐지고 다음 동기화 때 서버에 반영된다.

## 설계 메모

- 모든 항목은 `id(UUID)`, `userId`, `createdAt`, `updatedAt`, `editedAt`, `deleted`를 가진다 (`BaseEntity`).
- 로그인 전까지는 `CurrentUser.ID` 고정 사용자로 동작.
- 스키마는 **Flyway**(`backend/src/main/resources/db/migration/V*.sql`)로 관리하고 Hibernate 는 검증(`ddl-auto: validate`)만 한다.
  테이블을 바꿀 땐 새 `V{n}__설명.sql` 을 추가한다(적용된 파일은 수정 금지). 테스트(H2)도 같은 SQL 로 스키마를 만든다.

## 로드맵

- [x] 1. 프로젝트 세팅 (모노레포, DB, 백엔드/프론트 뼈대)
- [x] 2. Todo CRUD + 메모
- [x] 3. 일정 CRUD + 메모, 캘린더 뷰
- [x] 4. 반응형 다듬기 + PWA (모바일 홈 화면 설치)
- [x] 5. 오프라인 저장(IndexedDB) + 동기화, JSON 내보내기/불러오기
- [x] 기능 다듬기 1차: 업무 지시, 캘린더 연동(업무 기한·할 일 마감), 메모(태그·고정·검색), 마크다운 렌더링
- [x] 기능 다듬기 2차: 오늘 화면, 통합 검색, 업무 하위 체크리스트
- [x] 배포 준비: Docker 운영 구성(nginx + Spring Boot + PostgreSQL), Flyway 전환, 백업 스크립트, Tailscale 가이드
- [x] 설치형 데스크톱 앱(Electron): 로컬 전용/서버 동기화 선택, 백업 파일로 시작(폐쇄망 반입)
- [x] 반복 일정·할 일: 매일/매주(요일)/매월/매년 + 간격·종료일, 반복 일정 '이 날만 삭제', 반복 할 일은 완료 시 다음 회차 생성
- [x] 주간 리뷰: 한 일(완료 시각 기준)·밀린 일·진행 중 업무·다음 주, 회고 메모로 저장
- [x] 드래그: 할 일 순서(⠿), 캘린더에서 일정·업무 기한·할 일 마감을 다른 날짜로 이동
- [x] 알림: 하루 요약(기본 08:30 / 그날 처음 켤 때), 일정·업무 마감 N분 전, 남은 일 확인 — 데스크톱 토스트(트레이 상주), 안드로이드 로컬 예약. 아이폰 웹 푸시는 예정
- [x] 휴지통·실행 취소: 삭제·완료·날짜 이동 직후 되돌리기, 30일 안에 삭제한 항목 되살리기
- [x] 할 일·업무 태그(프로젝트): 태그별로 걸러 보기, 검색에 포함
- [x] 공휴일 표시: 캘린더에 한국 공휴일(설·추석·대체공휴일 계산, 노동절·제헌절 포함, 2024~2035 내장)
- [x] 자동 백업(데스크톱): 주기(매일·3일·매주)·보관 개수·폴더 설정, 바뀐 게 없으면 건너뜀
- [x] 캘린더 주간(시간대 격자)·목록 보기, 업무 칸반(끌어서 상태 변경), 메모 ↔ 업무·일정 연결(V7), 보관함(완료 후 N일 지난 항목 숨김)
- [ ] 6. 로그인 (후순위)
