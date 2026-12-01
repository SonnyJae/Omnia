import { useSyncState } from '../db/hooks'
import { syncLabel } from '../db/sync'

/** 헤더의 작은 동기화 상태 표시 */
export default function SyncBadge({ onClick }: { onClick?: () => void }) {
  const s = useSyncState()
  return (
    <button className={`sync-badge ${s.status}`} onClick={onClick} title={s.error ?? undefined}>
      <span className="sync-dot" />
      {syncLabel(s)}
    </button>
  )
}
