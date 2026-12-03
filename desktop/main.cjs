// Omnia 설치형 데스크톱 앱 (Electron)
// - 빌드된 프론트(app/)를 app://omnia 주소로 띄운다 (보안 컨텍스트 → IndexedDB 등 정상 동작)
// - 데이터는 이 PC의 앱 전용 저장소(IndexedDB)에 저장, 서버 동기화는 설정에서 켜고 끈다
// - 창을 닫아도 트레이에 남아 알림(Windows 토스트)을 보낸다. 완전히 끄려면 트레이 메뉴 → 종료
const {
  app, BrowserWindow, Menu, Notification, Tray, clipboard, dialog, globalShortcut, ipcMain, nativeImage, nativeTheme, net, protocol, screen, shell,
} = require('electron')
const { readFileSync, writeFileSync } = require('node:fs')
const fs = require('node:fs/promises')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const SCHEME = 'app'
const HOST = 'omnia'
const APP_URL = `${SCHEME}://${HOST}/`
const DIST = path.join(__dirname, 'app')
const ICON = path.join(__dirname, 'build', 'icon.png')
/** 설치형 appId 와 같아야 토스트에 'Omnia' 이름·아이콘이 나온다 */
const APP_ID = 'com.omnia.desktop'
/** 로그인 시 자동 실행으로 켜졌을 때: 창 없이 트레이로 시작 */
const START_HIDDEN = process.argv.includes('--hidden')

app.setAppUserModelId(APP_ID)

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
])

// 같은 데이터 폴더를 두 프로세스가 동시에 쓰지 않도록 한 번만 실행
if (!app.requestSingleInstanceLock()) {
  app.quit()
}

/** @type {BrowserWindow | null} */
let win = null
/** @type {Tray | null} */
let tray = null
/** 트레이 메뉴 '종료' 등으로 진짜 끄는 중 (아니면 창 닫기 = 트레이로 숨기기) */
let quitting = false
/** 표시 중인 토스트 (참조를 잃으면 클릭 이벤트가 사라짐) */
const shownNotifications = new Set()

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

// ─── 창 크기·위치 기억 ─────────────────────────────────────

const windowStateFile = () => path.join(app.getPath('userData'), 'window-state.json')

/** 지난번 창 크기·위치. 그 자리에 모니터가 없으면 크기만 쓰고 가운데에 띄운다 */
function loadWindowState() {
  const initial = { bounds: { width: 1200, height: 820 }, maximized: false }
  if (process.env.OMNIA_SMOKE_TEST) return initial
  try {
    const { x, y, width, height, maximized } = JSON.parse(readFileSync(windowStateFile(), 'utf8'))
    if (![x, y, width, height].every(Number.isInteger)) return initial
    const area = screen.getDisplayMatching({ x, y, width, height }).workArea
    const size = { width: Math.min(width, area.width), height: Math.min(height, area.height) }
    // 제목 줄을 잡을 수 있는 위치인지
    const reachable = x + width > area.x + 100 && x < area.x + area.width - 100 && y >= area.y - 10 && y < area.y + area.height - 50
    return { bounds: reachable ? { x, y, ...size } : size, maximized: maximized === true }
  } catch {
    return initial // 처음 실행이거나 파일이 깨짐
  }
}

function saveWindowState() {
  // 숨김·최소화 상태의 값은 저장하지 않음
  if (!win || !win.isVisible() || win.isMinimized() || process.env.OMNIA_SMOKE_TEST) return
  try {
    writeFileSync(windowStateFile(), JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() }))
  } catch {
    // 저장 못 해도 다음에 기본 크기로 뜰 뿐
  }
}

// ─── 우클릭 메뉴 ───────────────────────────────────────────

/** 입력칸: 잘라내기·복사·붙여넣기 / 선택한 글: 복사 / 링크: 열기·주소 복사. 해당 없으면 메뉴 없음 */
function showContextMenu(_event, { isEditable, editFlags, selectionText, linkURL }) {
  const items = []
  if (/^https?:\/\//i.test(linkURL)) {
    items.push(
      { label: '링크 열기', click: () => void shell.openExternal(linkURL) },
      { label: '링크 주소 복사', click: () => clipboard.writeText(linkURL) },
    )
  }
  if (isEditable) {
    items.push(
      { label: '실행 취소', role: 'undo', enabled: editFlags.canUndo },
      { type: 'separator' },
      { label: '잘라내기', role: 'cut', enabled: editFlags.canCut },
      { label: '복사', role: 'copy', enabled: editFlags.canCopy },
      { label: '붙여넣기', role: 'paste', enabled: editFlags.canPaste },
      { type: 'separator' },
      { label: '모두 선택', role: 'selectAll', enabled: editFlags.canSelectAll },
    )
  } else if (selectionText.trim()) {
    items.push({ label: '복사', role: 'copy' })
  }
  if (items.length) Menu.buildFromTemplate(items).popup()
}

function createWindow() {
  const { bounds, maximized } = loadWindowState()
  win = new BrowserWindow({
    ...bounds,
    minWidth: 360,
    minHeight: 480,
    title: 'Omnia',
    icon: ICON,
    show: !START_HIDDEN,
    autoHideMenuBar: true,
    // 화면이 그려지기 전 창 배경 (OS 다크 모드면 어둡게 → 번쩍임 방지)
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1a1a1a' : '#f6f5f2',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      // 창을 숨겨도 알림 타이머가 늦어지지 않게
      backgroundThrottling: false,
    },
  })

  // 트레이로 시작할 때 바로 최대화하면 창이 떠 버리므로 처음 보일 때 한다
  if (maximized && START_HIDDEN) win.once('show', () => win?.maximize())
  else if (maximized) win.maximize()
  for (const name of ['resized', 'moved', 'maximize', 'unmaximize']) win.on(name, saveWindowState)
  win.webContents.on('context-menu', showContextMenu)

  // 닫기 = 트레이로 숨기기
  win.on('close', (event) => {
    saveWindowState()
    if (quitting || process.env.OMNIA_SMOKE_TEST) return
    event.preventDefault()
    win?.hide()
    void showTrayHintOnce()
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

function showWindow() {
  if (!win) createWindow()
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

// ─── 트레이 ───────────────────────────────────────────────

/** 로그인 항목에 등록할 실행 파일 (포터블은 압축 풀린 임시 경로가 아니라 원래 exe) */
const loginItem = () => ({ path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath, args: ['--hidden'] })

function getAutoLaunch() {
  if (!app.isPackaged) return false // 개발 실행(electron .)은 등록하지 않음
  return app.getLoginItemSettings(loginItem()).openAtLogin
}

function setAutoLaunch(on) {
  if (!app.isPackaged) return false
  app.setLoginItemSettings({ ...loginItem(), openAtLogin: Boolean(on) })
  refreshTrayMenu()
  return getAutoLaunch()
}

function refreshTrayMenu() {
  if (!tray) return
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Omnia 열기', click: showWindow },
    { label: '빠른 메모', click: showQuickNote },
    { type: 'separator' },
    {
      label: '로그인할 때 자동 실행',
      type: 'checkbox',
      enabled: app.isPackaged,
      checked: getAutoLaunch(),
      click: (item) => setAutoLaunch(item.checked),
    },
    { type: 'separator' },
    { label: '종료', click: () => { quitting = true; app.quit() } },
  ]))
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }))
  tray.setToolTip('Omnia')
  tray.on('click', showWindow)
  tray.on('double-click', showWindow)
  refreshTrayMenu()
}

/** 처음 창을 닫았을 때 한 번: 트레이에서 계속 실행 중임을 알림 */
async function showTrayHintOnce() {
  const flag = path.join(app.getPath('userData'), 'tray-hint-shown')
  try {
    await fs.access(flag)
    return
  } catch {
    // 아직 안내 안 함
  }
  await fs.writeFile(flag, '1').catch(() => {})
  notify({ title: 'Omnia 는 트레이에서 실행 중이에요', body: '알림을 계속 보내 드려요. 완전히 끄려면 트레이 아이콘 → 종료.' })
}

// ─── 알림 (Windows 토스트) ─────────────────────────────────

/** 알림 버튼 (순서는 화면 쪽 lib/snooze.ts 와 같게) */
const SNOOZE_BUTTONS = ['10분 뒤 다시', '1시간 뒤 다시']

/** @param {{ title: string, body: string, target?: unknown, snooze?: unknown }} p */
function notify({ title, body, target, snooze }) {
  if (!Notification.isSupported()) return
  const actions = snooze ? SNOOZE_BUTTONS.map((text) => ({ type: 'button', text })) : []
  const n = new Notification({ title, body, icon: ICON, actions })
  shownNotifications.add(n)
  const forget = () => shownNotifications.delete(n)
  n.on('click', () => {
    showWindow()
    if (target) win?.webContents.send('omnia:navigate', target)
    forget()
  })
  n.on('action', ({ actionIndex }) => {
    win?.webContents.send('omnia:snooze', snooze, actionIndex)
    forget()
  })
  // 시간이 지나 알림 센터로 들어간 것은 나중에 누를 수 있으니 계속 기억
  n.on('close', ({ reason }) => { if (reason !== 'timedOut') forget() })
  n.on('failed', forget)
  n.show()
}

ipcMain.on('omnia:notify', (_event, p) => {
  if (!p || typeof p.title !== 'string' || typeof p.body !== 'string') return
  notify({ title: p.title.slice(0, 200), body: p.body.slice(0, 1000), target: p.target, snooze: p.snooze })
})
ipcMain.handle('omnia:auto-launch:get', () => getAutoLaunch())
ipcMain.handle('omnia:auto-launch:set', (_event, on) => setAutoLaunch(on))

// ─── 빠른 메모 (전역 단축키) ────────────────────────────────

const QUICK_SHORTCUTS = ['Control+Alt+M', 'Control+Alt+N', 'Control+Shift+Space']
const quickFile = () => path.join(app.getPath('userData'), 'quick-note.json')
/** @type {BrowserWindow | null} */
let quickWin = null
let quick = { shortcut: QUICK_SHORTCUTS[0], ok: true }

/** 지금 쓰는 화면 가운데에 작은 메모 창 (이미 떠 있으면 앞으로) */
function showQuickNote() {
  if (quickWin) {
    quickWin.show()
    quickWin.focus()
    return
  }
  const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const width = 460
  const height = 280
  quickWin = new BrowserWindow({
    width,
    height,
    x: Math.round(workArea.x + (workArea.width - width) / 2),
    y: Math.round(workArea.y + (workArea.height - height) / 3),
    title: '빠른 메모',
    icon: ICON,
    show: false,
    alwaysOnTop: true,
    minimizable: false,
    maximizable: false,
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1a1a1a' : '#f6f5f2',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  })
  quickWin.on('page-title-updated', (event) => event.preventDefault())
  quickWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  quickWin.webContents.on('will-navigate', (event) => event.preventDefault())
  quickWin.webContents.on('context-menu', showContextMenu)
  quickWin.once('ready-to-show', () => {
    quickWin?.show()
    quickWin?.focus()
  })
  quickWin.on('closed', () => { quickWin = null })
  void quickWin.loadURL(`${APP_URL}?quick`)
}

function registerQuick(shortcut) {
  if (quick.shortcut && quick.ok) globalShortcut.unregister(quick.shortcut)
  quick = { shortcut, ok: shortcut === '' || globalShortcut.register(shortcut, showQuickNote) }
}

function initQuickShortcut() {
  let shortcut = QUICK_SHORTCUTS[0]
  try {
    const saved = JSON.parse(readFileSync(quickFile(), 'utf8')).shortcut
    if (saved === '' || QUICK_SHORTCUTS.includes(saved)) shortcut = saved
  } catch {
    // 처음 실행 → 기본 단축키
  }
  quick = { shortcut: '', ok: true }
  registerQuick(shortcut)
}

const quickState = () => ({ ...quick, options: QUICK_SHORTCUTS })
ipcMain.handle('omnia:quick:get', quickState)
ipcMain.handle('omnia:quick:set', (_event, shortcut) => {
  if (shortcut !== '' && !QUICK_SHORTCUTS.includes(shortcut)) throw new Error('잘못된 요청')
  registerQuick(shortcut)
  writeFileSync(quickFile(), JSON.stringify({ shortcut }))
  return quickState()
})

// ─── 자동 백업 ─────────────────────────────────────────────

/** 이 앱이 만든 백업 파일만 정리 대상 (다른 파일은 절대 지우지 않음) */
const BACKUP_FILE = /^omnia-backup-\d{8}-\d{6}\.json$/
const defaultBackupFolder = () => path.join(app.getPath('documents'), 'Omnia 백업')
const backupFolder = (folder) => (typeof folder === 'string' && folder.trim() && path.isAbsolute(folder.trim()) ? folder.trim() : defaultBackupFolder())

function backupName() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `omnia-backup-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.json`
}

/** 메모 첨부 파일: 백업 폴더 안에 '<id>_<이름>' 으로 한 번만 복사 (탐색기에서도 열 수 있음) */
const FILES_DIR = '첨부 파일'
const ATTACHMENT = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})_/
const readAttachments = (dir) => fs.readdir(path.join(dir, FILES_DIR)).then((names) => names.filter((n) => ATTACHMENT.test(n) && !n.endsWith('.tmp')), () => [])

/** 남아 있는 어느 백업에도 없는 첨부 파일 정리 */
async function cleanAttachments(dir) {
  const names = await readAttachments(dir)
  if (!names.length) return
  const unused = new Map(names.map((n) => [n, ATTACHMENT.exec(n)[1]]))
  for (const f of (await fs.readdir(dir)).filter((n) => /\.json$/i.test(n))) {
    const text = await fs.readFile(path.join(dir, f), 'utf8')
    for (const [n, id] of unused) if (text.includes(id)) unused.delete(n)
    if (!unused.size) return
  }
  for (const n of unused.keys()) await fs.unlink(path.join(dir, FILES_DIR, n))
}

ipcMain.handle('omnia:backup:missing-files', async (_event, folder, ids) => {
  const have = new Set((await readAttachments(backupFolder(folder))).map((n) => ATTACHMENT.exec(n)[1]))
  return ids.filter((id) => !have.has(id))
})
ipcMain.handle('omnia:backup:write-file', async (_event, { folder, id, name, data }) => {
  // 윈도우 파일 이름에 못 쓰는 글자 바꾸기. 길면 확장자를 살리고 줄인다
  const safe = String(name).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/, '')
  const ext = path.extname(safe).slice(0, 12)
  const file = `${id}_${path.basename(safe, ext).slice(0, 80)}${ext}`
  if (!ATTACHMENT.test(file)) throw new Error('잘못된 요청')
  const dir = path.join(backupFolder(folder), FILES_DIR)
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, file + '.tmp'), Buffer.from(data))
  await fs.rename(path.join(dir, file + '.tmp'), path.join(dir, file))
})
ipcMain.handle('omnia:backup:read-file', async (_event, json, id) => {
  if (typeof json !== 'string' || !path.isAbsolute(json)) return null
  const dir = path.dirname(json)
  const name = (await readAttachments(dir)).find((n) => ATTACHMENT.exec(n)[1] === id)
  return name ? fs.readFile(path.join(dir, FILES_DIR, name)) : null
})

ipcMain.handle('omnia:backup:write', async (_event, p) => {
  if (!p || typeof p.content !== 'string') throw new Error('잘못된 요청')
  const dir = backupFolder(p.folder)
  const keep = Math.max(1, Math.min(365, Math.round(Number(p.keep) || 14)))
  await fs.mkdir(dir, { recursive: true })
  const file = path.join(dir, backupName())
  // 쓰다가 꺼져도 깨진 백업이 남지 않게: 임시 파일에 쓴 뒤 이름 바꾸기
  await fs.writeFile(file + '.tmp', p.content, 'utf8')
  await fs.rename(file + '.tmp', file)
  const old = (await fs.readdir(dir)).filter((n) => BACKUP_FILE.test(n)).sort().reverse().slice(keep)
  await Promise.all(old.map((n) => fs.unlink(path.join(dir, n)).catch(() => {})))
  await cleanAttachments(dir).catch((e) => console.warn('첨부 파일 정리 실패', e))
  return file
})
ipcMain.handle('omnia:backup:default-folder', () => defaultBackupFolder())
ipcMain.handle('omnia:backup:choose-folder', async (_event, current) => {
  const result = await dialog.showOpenDialog(win ?? undefined, {
    title: '자동 백업 폴더 선택',
    defaultPath: backupFolder(current),
    properties: ['openDirectory', 'createDirectory'],
  })
  return result.canceled || !result.filePaths[0] ? null : result.filePaths[0]
})
ipcMain.handle('omnia:backup:open-folder', async (_event, folder) => {
  const dir = backupFolder(folder)
  await fs.mkdir(dir, { recursive: true })
  const err = await shell.openPath(dir)
  if (err) throw new Error(err)
})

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

// 이미 실행 중(트레이 포함)인데 또 실행하면 기존 창을 띄운다
app.on('second-instance', showWindow)
app.on('before-quit', () => { quitting = true })

app.whenReady().then(() => {
  protocol.handle(SCHEME, serveFile)
  const w = createWindow()
  if (!process.env.OMNIA_SMOKE_TEST) {
    createTray()
    initQuickShortcut()
  }
  if (process.env.OMNIA_SMOKE_TEST) runSmokeTest(w)
})

// 창을 닫아도 트레이로 숨기므로 여기 오는 건 진짜 종료 때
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

      // 자동 백업: OMNIA_SMOKE_BACKUP_DIR 에 3번 쓰고 keep=2 로 오래된 것이 지워지는지
      const backupDir = process.env.OMNIA_SMOKE_BACKUP_DIR
      if (backupDir) {
        await w.webContents.executeJavaScript(`(async () => { for (let i = 0; i < 3; i++) { await window.omniaDesktop.writeBackup({ content: '{"n":' + i + '}', folder: ${JSON.stringify(backupDir)}, keep: 2 }); await new Promise(r => setTimeout(r, 1100)) } })()`)
        const files = (await fs.readdir(backupDir)).sort()
        result.backup = { files, last: files.length ? await fs.readFile(path.join(backupDir, files.at(-1)), 'utf8') : null }
      }

      console.log('SMOKE_RESULT ' + JSON.stringify(result))
      app.exit(result.header && result.desktopBridge ? 0 : 1)
    } catch (e) {
      console.log('SMOKE_ERROR ' + (e && (e.stack || e.message) ? (e.stack || e.message) : JSON.stringify(e)))
      app.exit(1)
    }
  })
}
