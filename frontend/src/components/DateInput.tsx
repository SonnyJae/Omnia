interface Props {
  value: string | null
  onChange: (value: string | null) => void
  /** 비어 있을 때 보일 안내 (모바일은 빈 날짜 칸이 그냥 공백으로 보여서 무슨 칸인지 알기 어려움) */
  placeholder: string
  min?: string
  /** 값이 있을 때 ✕ 로 지우기 (모바일 날짜 선택기에는 지우기 버튼이 없는 경우가 많음) */
  clearable?: boolean
}

/** 비워 둘 수 있는 날짜 칸 */
export default function DateInput({ value, onChange, placeholder, min, clearable = true }: Props) {
  return (
    <span className={`date-field ${value ? '' : 'is-empty'}`}>
      <input
        type="date"
        value={value ?? ''}
        min={min}
        aria-label={placeholder}
        title={placeholder}
        onChange={(e) => onChange(e.target.value || null)}
      />
      {!value && <span className="date-placeholder" aria-hidden="true">📅 {placeholder}</span>}
      {clearable && value && (
        <button type="button" className="date-clear" onClick={() => onChange(null)} aria-label={`${placeholder} 지우기`} title="지우기">
          ✕
        </button>
      )}
    </span>
  )
}
