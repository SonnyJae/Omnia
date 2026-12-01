# 배포 가이드 — 집 PC + Tailscale (무료)

이 PC에서 Omnia를 Docker로 띄워 두고, **Tailscale**로 내 기기(휴대폰·노트북)에서만 HTTPS로 접속한다.

```
휴대폰 / 노트북 ──(Tailscale, 내 기기끼리만)──▶ https://<PC이름>.<tailnet>.ts.net
                                                   │ tailscale serve
                                                   ▼
                                  이 PC  127.0.0.1:8088 ─ web(nginx) ─ /api ─▶ backend ─▶ db
```

- **비용 0원**, HTTPS 인증서 자동 → PWA(홈 화면 설치) 가능
- 내 Tailscale 계정에 연결된 기기만 접속 가능 → 로그인 기능 없이도 안전
- PC가 꺼져 있어도 앱은 기기 안 데이터로 동작하고, PC가 켜지면 자동 동기화

> ⚠️ `tailscale funnel` 은 쓰지 않는다. Funnel 은 **인터넷 전체에 공개**한다. 여기서는 내 기기끼리만 쓰는 `tailscale serve` 를 사용한다.

---

## 1. 이 PC 준비 (최초 1회)

1. **Docker Desktop** 설정 → General → *Start Docker Desktop when you sign in* 켜기 (재부팅 후 자동 실행)
2. Windows **전원 설정** → 절전 모드 *사용 안 함* (PC가 잠들면 동기화가 멈춤. 앱은 계속 쓸 수 있음)
3. 프로젝트 폴더에 `.env` 만들기 (`.env.example` 복사 후 `DB_PASSWORD` 를 길고 무작위로)

## 2. 운영 스택 실행

```powershell
cd C:\Users\shj\IdeaProjects\Omnia
docker compose -f docker-compose.prod.yml up -d --build
```

- 처음엔 이미지 빌드로 몇 분 걸린다. 이후엔 빠름.
- 확인: 이 PC 브라우저에서 http://127.0.0.1:8088
- `restart: unless-stopped` 라서 PC·Docker 가 재시작되면 자동으로 다시 뜬다.
- 개발용(`docker-compose.yml`, 5173/8080)과는 DB가 **분리**되어 있어 동시에 띄워도 된다.

## 3. Tailscale 연결

### 3-1. PC에 설치·로그인
```powershell
winget install --id tailscale.tailscale -e
```
설치 후 작업 표시줄의 Tailscale 아이콘 → **Log in** (Google/Microsoft/GitHub 계정 등).

### 3-2. 관리 콘솔에서 HTTPS 켜기
https://login.tailscale.com/admin/dns 에서
- **MagicDNS** 켜기
- **HTTPS Certificates** → *Enable HTTPS*

### 3-3. 앱을 Tailscale 주소로 열기
```powershell
tailscale serve --bg 8088
```
출력되는 `https://<PC이름>.<tailnet이름>.ts.net` 이 Omnia 주소다. (처음 접속 시 인증서 발급에 수십 초 걸릴 수 있음)

| 명령 | 용도 |
|---|---|
| `tailscale serve status` | 현재 공개 상태 확인 |
| `tailscale serve reset` | 공개 중지 |

`--bg` 로 실행하면 설정이 저장되어 재부팅 후에도 유지된다.

### 3-4. 휴대폰
1. 앱스토어/플레이스토어에서 **Tailscale** 설치 → PC와 **같은 계정**으로 로그인 → 연결 켜기
2. 브라우저로 위 주소 열기
3. 홈 화면에 추가
   - Android(Chrome): 메뉴 ⋮ → **앱 설치** (또는 홈 화면에 추가)
   - iPhone(Safari): 공유 버튼 → **홈 화면에 추가**

## 4. 개발 중 입력한 데이터 옮기기 (선택)

개발 화면(5173)과 운영 화면(ts.net)은 주소가 달라 **기기 안 저장소도 따로**다.
1. 개발 화면 → ⚙ 설정 → **JSON 내보내기**
2. 운영 화면 → ⚙ 설정 → **JSON 불러오기** → 자동으로 운영 서버에 동기화

## 5. 새 버전 배포 (업데이트)

```powershell
git pull                      # 또는 main 에 병합된 최신 코드
docker compose -f docker-compose.prod.yml up -d --build
```
- DB 데이터는 볼륨에 남아 유지된다.
- 테이블 변경이 있으면 백엔드 시작 시 **Flyway 가 자동 적용**(`backend/src/main/resources/db/migration`).
- 앱은 서비스 워커가 다음 방문 때 새 버전을 받는다. 바로 보려면 새로고침.

## 6. 백업과 복원

### 백업
```powershell
powershell -ExecutionPolicy Bypass -File deploy\backup.ps1
```
→ `backups\omnia-YYYYMMDD-HHmm.dump` (git 에 올라가지 않음). 주기적으로 다른 곳(클라우드 드라이브 등)에도 복사해 두자.
앱의 ⚙ 설정 → JSON 내보내기도 간단한 백업이 된다.

### 복원 (기존 데이터를 백업 시점으로 덮어씀)
```powershell
docker compose -f docker-compose.prod.yml cp backups\omnia-YYYYMMDD-HHmm.dump db:/tmp/restore.dump
docker compose -f docker-compose.prod.yml exec db pg_restore -U omnia -d omnia --clean --if-exists /tmp/restore.dump
docker compose -f docker-compose.prod.yml restart backend
```

## 7. 문제 해결

| 증상 | 확인 |
|---|---|
| 화면이 안 열림 | `docker compose -f docker-compose.prod.yml ps` — 세 컨테이너가 Up 인지 |
| 동기화 오류 | `docker compose -f docker-compose.prod.yml logs backend --tail 100` |
| 휴대폰에서 주소 접속 불가 | 휴대폰 Tailscale 연결이 켜져 있는지, `tailscale serve status` |
| 인증서 오류 | 관리 콘솔에서 MagicDNS·HTTPS 가 켜져 있는지, 첫 접속 후 1분 정도 기다리기 |

## 나중에 다른 서버로 옮길 때

같은 `docker-compose.prod.yml` 을 리눅스 서버(VPS 등)에서 그대로 쓴다. 단, 인터넷에 공개할 경우 **로그인 기능을 먼저 구현**하거나 서버 앞단에 인증을 두어야 한다. 데이터는 위 백업/복원으로 옮긴다.
