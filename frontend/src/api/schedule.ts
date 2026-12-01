/** 날짜/시각은 타임존 없는 로컬 시간 문자열: 'YYYY-MM-DDTHH:mm:ss' */
export interface Schedule {
  id: string
  title: string
  allDay: boolean
  startAt: string
  endAt: string
  location: string | null
  memo: string | null
  deleted: boolean
  createdAt: string
  /** 사용자가 실제로 수정한 시각 → 충돌 시 마지막 수정 우선 */
  editedAt: string
  /** 서버에 저장된 시각 (아직 동기화 전이면 null) */
  updatedAt: string | null
}

export interface ScheduleInput {
  title: string
  allDay: boolean
  startAt: string
  endAt: string
  location: string | null
  memo: string | null
}
