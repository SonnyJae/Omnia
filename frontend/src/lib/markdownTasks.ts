/**
 * 메모 속 체크 목록('- [ ] 할 것')을 눌러서 체크하기 위한 도우미.
 * 화면의 n번째 체크박스 = 원문의 n번째 '- [ ]'/'- [x]' 줄 (코드 블록 안은 세지 않음 — 화면에도 체크박스로 안 나옴).
 */
const TASK = /^(\s*(?:[-*+]|\d+[.)])\s+)\[( |x|X)\]/

/** index 번째 체크 항목의 체크 상태를 뒤집은 원문. 해당 항목이 없으면 원문 그대로 */
export function toggleTask(text: string, index: number): string {
  const lines = text.split('\n')
  let n = 0
  let inCode = false
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*(```|~~~)/.test(lines[i])) {
      inCode = !inCode
      continue
    }
    if (inCode) continue
    const m = TASK.exec(lines[i])
    if (!m) continue
    if (n === index) {
      const checked = m[2] !== ' '
      lines[i] = lines[i].replace(TASK, `${m[1]}[${checked ? ' ' : 'x'}]`)
      return lines.join('\n')
    }
    n++
  }
  return text
}

/** 체크 항목 수 / 체크된 수 */
export function countTasks(text: string | null | undefined): { total: number; done: number } {
  let total = 0
  let done = 0
  let inCode = false
  for (const line of (text ?? '').split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) { inCode = !inCode; continue }
    if (inCode) continue
    const m = TASK.exec(line)
    if (m) {
      total++
      if (m[2] !== ' ') done++
    }
  }
  return { total, done }
}
