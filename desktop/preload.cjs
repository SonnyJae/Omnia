// 웹 화면에 노출하는 최소한의 데스크톱 기능 (Node 기능은 직접 노출하지 않음)
const { contextBridge, ipcRenderer, webUtils } = require('electron')

contextBridge.exposeInMainWorld('omniaDesktop', {
  isDesktop: true,
  /** 저장 대화상자로 텍스트 파일 저장 → 경로, 취소 시 null */
  saveFile: (defaultName, content) => ipcRenderer.invoke('omnia:save-file', { defaultName, content }),
  /** Windows 토스트 알림 */
  notify: (payload) => ipcRenderer.send('omnia:notify', payload),
  /** 토스트를 눌렀을 때 이동 요청 → 해제 함수 */
  onNavigate: (fn) => {
    const listener = (_event, target) => fn(target)
    ipcRenderer.on('omnia:navigate', listener)
    return () => ipcRenderer.removeListener('omnia:navigate', listener)
  },
  /** 토스트의 '다시 알림' 버튼 → 해제 함수 */
  onSnooze: (fn) => {
    const listener = (_event, snooze, index) => fn(snooze, index)
    ipcRenderer.on('omnia:snooze', listener)
    return () => ipcRenderer.removeListener('omnia:snooze', listener)
  },
  /** 로그인할 때 자동 실행 (트레이로 시작) */
  getAutoLaunch: () => ipcRenderer.invoke('omnia:auto-launch:get'),
  setAutoLaunch: (on) => ipcRenderer.invoke('omnia:auto-launch:set', on),
  /** 빠른 메모 단축키 */
  getQuickShortcut: () => ipcRenderer.invoke('omnia:quick:get'),
  setQuickShortcut: (shortcut) => ipcRenderer.invoke('omnia:quick:set', shortcut),
  /** 자동 백업 */
  writeBackup: (p) => ipcRenderer.invoke('omnia:backup:write', p),
  missingBackupFiles: (folder, ids) => ipcRenderer.invoke('omnia:backup:missing-files', folder, ids),
  writeBackupFile: (p) => ipcRenderer.invoke('omnia:backup:write-file', p),
  readBackupFile: (json, id) => ipcRenderer.invoke('omnia:backup:read-file', webUtils.getPathForFile(json), id),
  defaultBackupFolder: () => ipcRenderer.invoke('omnia:backup:default-folder'),
  chooseFolder: (current) => ipcRenderer.invoke('omnia:backup:choose-folder', current),
  openFolder: (folder) => ipcRenderer.invoke('omnia:backup:open-folder', folder),
})
