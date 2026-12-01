import { request } from './client'

/** 날짜/시각은 타임존 없는 로컬 시간 문자열: 'YYYY-MM-DDTHH:mm:ss' */
export interface Schedule {
  id: string
  title: string
  allDay: boolean
  startAt: string
  endAt: string
  location: string | null
  memo: string | null
  createdAt: string
  updatedAt: string
}

export interface ScheduleInput {
  title: string
  allDay: boolean
  startAt: string
  endAt: string
  location: string | null
  memo: string | null
}

export const scheduleApi = {
  /** from ~ to 날짜(YYYY-MM-DD, 양 끝 포함)에 걸친 일정 */
  list: (from: string, to: string) =>
    request<Schedule[]>(`/schedules?from=${from}&to=${to}`),
  create: (input: ScheduleInput) =>
    request<Schedule>('/schedules', { method: 'POST', body: JSON.stringify(input) }),
  update: (id: string, input: ScheduleInput) =>
    request<Schedule>(`/schedules/${id}`, { method: 'PUT', body: JSON.stringify(input) }),
  remove: (id: string) => request<void>(`/schedules/${id}`, { method: 'DELETE' }),
}
