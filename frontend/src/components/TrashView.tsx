import { useState } from 'react'
import type { Kind } from '../api/sync'
import { useLiveQuery } from '../db/hooks'
import { TRASH_DAYS, listTrash, purge, restore } from '../db/store'
import type { Go, Tab } from '../lib/nav'

interface Props {
  run: (fn: () => Promise<void>) => Promise<void>
  go: Go
}

const KIND: Record<Kind, { label: string; icon: string; tab: Tab }> = {
  todos: { label: '할 일', icon: '☐', tab: 'todo' },
  assignments: { label: '업무', icon: '⏰', tab: 'assignment' },
  schedules: { label: '일정', icon: '📅', tab: 'schedule' },
  notes: { label: '메모', icon: '📝', tab: 'note' },
}

function when(iso: string) {
  return new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** 휴지통: 최근 삭제한 항목을 되살리거나 완전히 지운다 (동기화 중이면 다른 기기에서도 되살아남) */
export default function TrashView({ run, go }: Props) {
  const items = useLiveQuery(listTrash)
  /** 완전히 삭제할지 묻는 중: 항목 id 또는 'all' */
  const [asking, setAsking] = useState<string | null>(null)
  const confirmPurge = (targets: { kind: Kind; id: string }[]) => (
    <>
      <button className="ghost small danger" autoFocus onClick={() => { setAsking(null); void run(() => purge(targets)) }}>{targets.length > 1 ? `${targets.length}개 모두 삭제` : '삭제'}</button>
      <button className="ghost small" onClick={() => setAsking(null)}>취소</button>
    </>
  )

  return (
    <div className="trash">
      <div className="form-row">
        <h2 className="today-title">🗑 휴지통</h2>
        <span className="spacer" />
        <button className="ghost small" onClick={() => go({ tab: 'settings' })}>← 설정</button>
      </div>
      <p className="muted section-meta">최근 {TRASH_DAYS}일 안에 삭제한 항목이에요. 되살리면 원래 자리로 돌아가요.</p>
      {items && items.length > 1 && (
        <div className="form-row section-meta">
          {asking === 'all'
            ? <><span className="small-text">모두 지우면 되살릴 수 없어요.</span>{confirmPurge(items)}</>
            : <button className="ghost small danger" onClick={() => setAsking('all')}>휴지통 비우기</button>}
        </div>
      )}

      {items === undefined ? (
        <p className="muted">불러오는 중…</p>
      ) : items.length === 0 ? (
        <p className="muted empty">휴지통이 비어 있어요.</p>
      ) : (
        <ul className="todo-list compact">
          {items.map((x) => (
            <li key={`${x.kind}:${x.id}`} className="todo-item">
              <div className="todo-main">
                <span className="badge">{KIND[x.kind].icon} {KIND[x.kind].label}</span>
                <span className="todo-title">{x.title}</span>
                <span className="muted small-text">{when(x.deletedAt)}</span>
                <div className="actions">
                  {asking === x.id ? <><span className="small-text">되살릴 수 없어요.</span>{confirmPurge([x])}</> : <>
                  <button
                    className="ghost small"
                    onClick={() => run(async () => {
                      await restore(x.kind, x.id)
                      // 일정은 날짜를 알아야 찾아갈 수 있어서 휴지통에 머문다
                      if (x.kind !== 'schedules') go({ tab: KIND[x.kind].tab, id: x.id })
                    })}
                  >
                    되살리기
                  </button>
                  <button className="ghost small danger" onClick={() => setAsking(x.id)}>완전히 삭제</button>
                  </>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
