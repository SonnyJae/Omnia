// 웹 화면에 노출하는 최소한의 데스크톱 기능 (Node 기능은 직접 노출하지 않음)
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('omniaDesktop', {
  isDesktop: true,
  /** 저장 대화상자로 텍스트 파일 저장 → 경로, 취소 시 null */
  saveFile: (defaultName, content) => ipcRenderer.invoke('omnia:save-file', { defaultName, content }),
})
