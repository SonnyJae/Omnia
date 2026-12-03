import { useState } from 'react'
import { useLiveQuery } from '../db/hooks'
import { listAssignments, listNotes, listRequesters, listTodos } from '../db/store'
import { today } from '../lib/date'
import type { Go } from '../lib/nav'
import { countTags } from '../lib/tags'
import { AssignmentDetail, ScheduleDetail, TodoDetail, type DetailMode } from './ItemDetail'

export interface ViewTarget {
  kind: 'todos' | 'assignments' | 'schedules'
  id: string
  /** 반복 일정의 회차 날짜 */
  occurrence?: string
  mode?: DetailMode
}

interface Props {
  target: ViewTarget
  onClose: () => void
  run: (fn: () => Promise<void>) => Promise<void>
  go: Go
}

/** 지금 화면에 그대로 있으면서 할 일·업무·일정 상세 창 열기 (오늘, 캘린더). 항목마다 key 를 다르게 줄 것 */
export default function ItemViewer({ target, onClose, run, go }: Props) {
  const [mode, setMode] = useState<DetailMode>(target.mode ?? 'view')
  const todos = useLiveQuery(listTodos)
  const assignments = useLiveQuery(listAssignments)
  const notes = useLiveQuery(listNotes) ?? []
  const requesters = useLiveQuery(listRequesters) ?? []
  const common = { mode, setMode, onClose, run }

  if (target.kind === 'schedules') {
    return <ScheduleDetail {...common} id={target.id} occurrence={target.occurrence} day={today()} go={go} notes={notes} />
  }
  if (target.kind === 'todos') {
    const todo = todos?.find((t) => t.id === target.id)
    return todo && (
      <TodoDetail {...common} todo={todo} allTags={countTags(todos!).map(([t]) => t)} onTag={(tag) => go({ tab: 'todo', tag })} />
    )
  }
  const assignment = assignments?.find((a) => a.id === target.id)
  return assignment && (
    <AssignmentDetail
      {...common}
      assignment={assignment}
      go={go}
      notes={notes}
      requesters={requesters}
      allTags={countTags(assignments!).map(([t]) => t)}
      onTag={(tag) => go({ tab: 'assignment', tag })}
    />
  )
}
