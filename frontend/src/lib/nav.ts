export type Tab = 'trash' | 'review' | 'today' | 'todo' | 'assignment' | 'schedule' | 'note' | 'search' | 'settings'

/** 화면 이동 대상: 탭 + (선택) 강조할 항목 id / 캘린더에서 선택할 날짜 */
export interface NavTarget {
  tab: Tab
  id?: string
  date?: string
  /** 메모: 열자마자 수정 상태로 */
  edit?: boolean
}

export type Go = (target: NavTarget) => void
