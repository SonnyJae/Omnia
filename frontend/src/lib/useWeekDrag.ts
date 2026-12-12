import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import type { ScheduleOccurrence } from '../api/schedule'

const START_PX = 5
const STEP_MIN = 15
const LAST_MIN = 24 * 60 - 1
/** 위·아래 끝에 가까이 가면 자동 스크롤 */
const EDGE_PX = 32
const SCROLL_PX = 8

export const minutesOf = (dt: string) => Number(dt.slice(11, 13)) * 60 + Number(dt.slice(14, 16))

/** 끄는 중인 일정이 놓일 자리 */
export interface WeekDrag {
  schedule: ScheduleOccurrence
  day: string
  /** 새 시작 시각 (분) */
  start: number
}

interface Options {
  days: string[]
  hourPx: number
  gutterPx: number
  grid: RefObject<HTMLDivElement | null>
  scroller: RefObject<HTMLDivElement | null>
  onMove?: (s: ScheduleOccurrence, day: string, start: number) => void
}

/**
 * 주 보기에서 일정을 끌어 날짜·시각 옮기기 (15분 단위, 길이 유지, 그날 안에서만).
 * 손가락으로 끄는 것은 화면 스크롤이라 마우스·펜만 받는다. Esc 로 취소.
 */
export function useWeekDrag({ days, hourPx, gutterPx, grid, scroller, onMove }: Options) {
  const [drag, setDrag] = useState<WeekDrag | null>(null)
  const stop = useRef<(() => void) | null>(null)
  // 화면을 떠나면 정리
  useEffect(() => () => stop.current?.(), [])

  const begin = (e: ReactPointerEvent, schedule: ScheduleOccurrence) => {
    if (!onMove || e.button !== 0 || e.pointerType === 'touch' || !grid.current) return
    stop.current?.()
    const { clientX: x0, clientY: y0 } = e
    const gridTop = grid.current.getBoundingClientRect().top
    const from = minutesOf(schedule.startAt)
    const duration = minutesOf(schedule.endAt) - from
    let point = { x: x0, y: y0 }
    let current: WeekDrag | null = null
    let raf = 0

    const update = () => {
      const rect = grid.current?.getBoundingClientRect()
      if (!rect) return
      const colWidth = (rect.width - gutterPx) / days.length
      const col = Math.max(0, Math.min(days.length - 1, Math.floor((point.x - rect.left - gutterPx) / colWidth)))
      // 격자 기준으로 움직인 거리 (끄는 동안 스크롤된 만큼 포함)
      const moved = ((point.y - rect.top - (y0 - gridTop)) / hourPx) * 60
      const steps = Math.max(
        -Math.floor(from / STEP_MIN),
        Math.min(Math.floor((LAST_MIN - duration - from) / STEP_MIN), Math.round(moved / STEP_MIN)),
      )
      const next = { schedule, day: days[col], start: from + steps * STEP_MIN }
      if (current && current.day === next.day && current.start === next.start) return
      current = next
      setDrag(next)
    }

    const autoScroll = () => {
      const box = scroller.current
      if (box) {
        const r = box.getBoundingClientRect()
        const by = point.y < r.top + EDGE_PX ? -SCROLL_PX : point.y > r.bottom - EDGE_PX ? SCROLL_PX : 0
        if (by) {
          box.scrollTop += by
          update()
        }
      }
      raf = requestAnimationFrame(autoScroll)
    }

    const onPointerMove = (ev: PointerEvent) => {
      point = { x: ev.clientX, y: ev.clientY }
      if (!current) {
        if (Math.hypot(point.x - x0, point.y - y0) < START_PX) return
        raf = requestAnimationFrame(autoScroll)
      }
      update()
    }
    const onPointerUp = () => {
      const done = current
      if (done) swallowClick()
      stop.current?.()
      if (done && (done.day !== schedule.startAt.slice(0, 10) || done.start !== from)) onMove(schedule, done.day, done.start)
    }
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || !current) return
      ev.stopPropagation()
      // 버튼을 놓을 때의 클릭이 상세 창을 열지 않게
      window.addEventListener('pointerup', swallowClick, { once: true, capture: true })
      stop.current?.()
    }
    const cancel = () => stop.current?.()

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('blur', cancel)
    window.addEventListener('keydown', onKey, true)
    stop.current = () => {
      stop.current = null
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('keydown', onKey, true)
      setDrag(null)
    }
  }

  return { drag, begin }
}

/** 끌기를 마치며 생기는 클릭 한 번은 무시 (상세 창·새 일정이 열리지 않게) */
function swallowClick() {
  const block = (e: MouseEvent) => {
    e.stopPropagation()
    e.preventDefault()
  }
  window.addEventListener('click', block, { capture: true, once: true })
  setTimeout(() => window.removeEventListener('click', block, true))
}
