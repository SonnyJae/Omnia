import { STATUS_LABEL, STATUS_ORDER, type AssignmentStatus } from '../api/assignment'

/** 업무 상태를 바로 바꿀 수 있는 작은 드롭다운 (업무 목록·캘린더 상세에서 사용) */
export default function StatusSelect({ status, onChange }: { status: AssignmentStatus; onChange: (s: AssignmentStatus) => void }) {
  return (
    <select
      className={`status-select st-${status.toLowerCase()}`}
      value={status}
      onChange={(e) => onChange(e.target.value as AssignmentStatus)}
      aria-label="상태 변경"
    >
      {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
    </select>
  )
}
