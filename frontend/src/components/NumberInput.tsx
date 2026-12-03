import { useState } from 'react'

interface Props {
  value: number
  min: number
  max: number
  onChange: (value: number) => void
  disabled?: boolean
  /** 다 쓴 뒤(칸을 벗어나거나 Enter)에만 반영 */
  lazy?: boolean
  'aria-label'?: string
}

/** 숫자 칸: 쓰는 동안은 비워 둘 수 있고, 칸을 벗어나면 허용 범위로 맞춘다 */
export default function NumberInput({ value, min, max, onChange, disabled, lazy, 'aria-label': label }: Props) {
  const [draft, setDraft] = useState<string | null>(null)

  const commit = () => {
    if (draft === null) return
    const n = Math.round(Number(draft))
    if (draft.trim() !== '' && Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n)))
    setDraft(null)
  }

  return (
    <input
      type="number"
      className="interval-input"
      min={min}
      max={max}
      disabled={disabled}
      aria-label={label}
      value={draft ?? String(value)}
      onChange={(e) => {
        const text = e.target.value
        setDraft(text)
        const n = Number(text)
        if (!lazy && text.trim() !== '' && Number.isInteger(n) && n >= min && n <= max) onChange(n)
      }}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter' && lazy) commit() }}
    />
  )
}
