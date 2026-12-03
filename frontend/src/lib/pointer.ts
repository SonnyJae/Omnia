/**
 * 누르는 중(pointerdown ~ click)에 화면이 밀리면 버튼이 손끝에서 벗어나 클릭이 빗나간다.
 * 입력칸에서 포커스가 빠질 때 높이가 바뀌는 일은 이 함수로 클릭이 끝난 뒤에 한다.
 */
let down = false
let waiting: (() => void)[] = []

if (typeof window !== 'undefined') {
  const release = () => {
    down = false
    const run = waiting
    waiting = []
    if (run.length) setTimeout(() => run.forEach((fn) => fn()))
  }
  window.addEventListener('pointerdown', () => { down = true }, true)
  window.addEventListener('pointerup', release, true)
  window.addEventListener('pointercancel', release, true)
}

export function afterPointer(fn: () => void) {
  if (down) waiting.push(fn)
  else setTimeout(fn)
}
