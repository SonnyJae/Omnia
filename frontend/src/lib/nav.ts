export type Tab = 'trash' | 'review' | 'today' | 'todo' | 'assignment' | 'schedule' | 'note' | 'search' | 'settings'

/** 화면 이동 대상: 탭 + (선택) 강조할 항목 id / 캘린더에서 선택할 날짜 */
export interface NavTarget {
  tab: Tab
  id?: string
  date?: string
  /** 할 일·업무: 이 태그만 보기 */
  tag?: string
  /** 메모: 업무·일정에 연결된 새 메모 쓰기 (저장해야 만들어짐) */
  newNote?: { title: string; links: string[] }
}

export type Go = (target: NavTarget) => void
