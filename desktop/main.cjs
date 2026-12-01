// Omnia 설치형 데스크톱 앱 (Electron)
// - 빌드된 프론트(app/)를 app://omnia 주소로 띄운다 (보안 컨텍스트 → IndexedDB 등 정상 동작)
// - 데이터는 이 PC의 앱 전용 저장소(IndexedDB)에 저장, 서버 동기화는 설정에서 켜고 끈다
const { app, BrowserWindow, dialog, ipcMain, nativeTheme, net, protocol, shell } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const SCHEME = 'app'
const HOST = 'omnia'
const APP_URL = `${SCHEME}://${HOST}/`
const DIST = path.join(__dirname, 'app')

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
])

// 같은 데이터 폴더를 두 프로세스가 동시에 쓰지 않도록 한 번만 실행
if (!app.requestSingleInstanceLock()) {
  app.quit()
}

/** @type {BrowserWindow | null} */
let win = null

/** app://omnia/경로 → app/ 폴더의 파일. 없는 경로는 index.html (SPA) */
async function serveFile(request) {
  const { pathname } = new URL(request.url)
  const target = path.normalize(path.join(DIST, decodeURIComponent(pathname)))
  if (!target.startsWith(DIST)) return new Response('Forbidden', { status: 403 })
  let file = path.join(DIST, 'index.html')
  try {
    if ((await fs.stat(target)).isFile()) file = target
  } catch {
    // 없는 파일 → index.html
  }
  return net.fetch(pathToFileURL(file).toString())
}

function createWindow() {
  win = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 360,
    minHeight: 480,
    title: 'Omnia',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    // 화면이 그려지기 전 창 배경 (OS 다크 모드면 어둡게 → 번쩍임 방지)
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1a1a1a' : '#f6f5f2',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  })

  // 메모 속 링크 등 외부 주소는 기본 브라우저로
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(APP_URL)) {
      event.preventDefault()
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    }
  })

  void win.loadURL(APP_URL)
  win.on('closed', () => { win = null })
  return win
}

// 웹 화면 → 저장 대화상자로 JSON 저장
ipcMain.handle('omnia:save-file', async (_event, { defaultName, content }) => {
  if (typeof defaultName !== 'string' || typeof content !== 'string') throw new Error('잘못된 요청')
  const result = await dialog.showSaveDialog(win ?? undefined, {
    title: '백업 파일 저장',
    defaultPath: path.join(app.getPath('documents'), path.basename(defaultName)),
    filters: [{ name: 'Omnia 백업 (JSON)', extensions: ['json'] }],
  })
  if (result.canceled || !result.filePath) return null
  await fs.writeFile(result.filePath, content, 'utf8')
  return result.filePath
})

app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore()
    win.focus()
  }
})

app.whenReady().then(() => {
  protocol.handle(SCHEME, serveFile)
  const w = createWindow()
  if (process.env.OMNIA_SMOKE_TEST) runSmokeTest(w)
})

app.on('window-all-closed', () => app.quit())

/**
 * 자동 점검 (개발용): OMNIA_SMOKE_TEST=1 [OMNIA_SMOKE_SERVER=https://...] electron .
 * 화면이 뜨는지, 데스크톱 기능·저장소가 동작하는지, (주소를 주면) 서버와 통신되는지 확인 후 종료
 */
function runSmokeTest(w) {
  const server = process.env.OMNIA_SMOKE_SERVER ?? ''
  w.webContents.once('did-finish-load', async () => {
    try {
      const result = await w.webContents.executeJavaScript(`
        (async () => { try {
          for (let i = 0; i < 50 && !document.querySelector('.app-header'); i++) await new Promise(r => setTimeout(r, 100))
          await new Promise(r => setTimeout(r, 1500)) // 앱이 로컬 DB 를 열고 첫 화면을 그릴 시간
          const out = {
            origin: location.origin,
            header: !!document.querySelector('.app-header'),
            welcomeCard: !!document.querySelector('.welcome'),
            tabs: [...document.querySelectorAll('.tab')].map(b => b.textContent),
            desktopBridge: !!(window.omniaDesktop && window.omniaDesktop.isDesktop),
            syncBadge: document.querySelector('.sync-badge')?.textContent ?? null,
            indexedDB: await new Promise(res => { const r = indexedDB.open('omnia'); r.onsuccess = () => res([...r.result.objectStoreNames]); r.onerror = () => res('error') }),
            // app:// 에서는 서비스 워커 자체가 지원되지 않음 (앱도 등록하지 않음)
            serviceWorker: await navigator.serviceWorker?.getRegistrations().then(r => r.length, () => 'unsupported'),
          }
          if (${JSON.stringify(server)}) {
            try {
              const res = await fetch(${JSON.stringify(server)} + '/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ since: '2100-01-01T00:00:00Z' }) })
              out.server = res.status + ' ' + (await res.json()).serverTime
            } catch (e) { out.server = 'ERROR ' + e }
          }
          return out
        } catch (e) { return { scriptError: String(e && e.stack || e) } } })()
      `)
      // 테마 전환: 헤더 버튼을 눌러 배경색·data-theme 이 바뀌는지 (+ 화면 캡처)
      const shotDir = process.env.OMNIA_SMOKE_SCREENSHOTS
      const readTheme = () => w.webContents.executeJavaScript(
        `({ attr: document.documentElement.dataset.theme ?? 'system', bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(), saved: localStorage.getItem('omnia.theme') })`)
      const shot = async (name) => {
        if (!shotDir) return
        await new Promise((r) => setTimeout(r, 400)) // 전환 애니메이션
        const img = await w.webContents.capturePage()
        await fs.writeFile(path.join(shotDir, `${name}.png`), img.toPNG())
      }
      const clickTheme = () => w.webContents.executeJavaScript(
        `document.querySelector('[aria-label="다크 모드로"], [aria-label="라이트 모드로"]').click()`)
      result.theme = { before: await readTheme() }
      await shot(`theme-${result.theme.before.bg === '#1a1a1a' ? 'dark' : 'light'}-1`)
      await clickTheme()
      result.theme.afterClick = await readTheme()
      await shot(`theme-${result.theme.afterClick.bg === '#1a1a1a' ? 'dark' : 'light'}-2`)
      await clickTheme()
      result.theme.afterSecondClick = await readTheme()
      await w.webContents.executeJavaScript(`localStorage.removeItem('omnia.theme')`) // 점검 흔적 정리

      console.log('SMOKE_RESULT ' + JSON.stringify(result))
      app.exit(result.header && result.desktopBridge ? 0 : 1)
    } catch (e) {
      console.log('SMOKE_ERROR ' + (e && (e.stack || e.message) ? (e.stack || e.message) : JSON.stringify(e)))
      app.exit(1)
    }
  })
}
