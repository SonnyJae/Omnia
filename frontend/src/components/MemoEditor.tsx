import { useEffect, useRef, useState, type ChangeEvent, type ClipboardEvent } from 'react'
import { addFile } from '../db/files'
import { joinTasks, splitTasks, type TaskItem } from '../lib/markdownTasks'
import { joinFiles, splitFiles, type FileRef } from '../lib/fileText'
import ChecklistEditor from './ChecklistEditor'
import Markdown from './Markdown'
import FileThumb from './FileThumb'

interface Props {
  value: string
  onChange: (value: string) => void
  placeholder: string
  rows?: number
  autoFocus?: boolean
  /**
   * 체크 목록을 체크박스로 편집 (기본 켬). 따로 체크리스트가 있는 칸(업무 지시 내용 등)은 끈다.
   * 저장 형식은 그대로 '- [ ] 항목' (다른 기기·내보내기와 호환) — 글 아래에 모아 둔다.
   */
  checklist?: boolean
  /** 파일 넣기 (메모만) */
  allowFiles?: boolean
  /** 파일을 넣는 중인지 (끝나기 전에 저장하면 파일이 빠지므로) */
  onBusy?: (busy: boolean) => void
}

/** 서식 기호가 들어 있는지 (있을 때만 미리보기를 보여 준다) */
const FORMATTED = /\*\*|~~|`|^\s*[-*+] |^\s*\d+\. |^#{1,6} |\]\(|https?:\/\//m

/**
 * 메모 입력: 글 칸 + (필요하면) 체크박스 목록.
 * 기호를 외우지 않아도 되게 서식 버튼, 서식을 쓰면 실제 보이는 모양 미리보기.
 */
export default function MemoEditor({ value, onChange, placeholder, rows = 4, autoFocus, checklist = true, allowFiles = false, onBusy }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const split = () => {
    const t = checklist ? splitTasks(value) : { text: value, tasks: [] as TaskItem[] }
    return { ...t, ...(allowFiles ? splitFiles(t.text) : { files: [] as FileRef[] }) }
  }
  const [text, setText] = useState(() => split().text)
  const [tasks, setTasks] = useState<TaskItem[]>(() => split().tasks)
  const [files, setFiles] = useState(() => split().files)
  const [fileState, setFileState] = useState<{ busy?: boolean; error?: string }>({})
  const fileInput = useRef<HTMLInputElement>(null)
  /** 쓰기 ↔ 미리보기 전환 (미리보기를 글 아래에 늘 붙이면 긴 메모가 두 배로 길어지므로) */
  const [previewing, setPreviewing] = useState(false)
  const [showChecklist, setShowChecklist] = useState(() => split().tasks.length > 0)
  /** ☐ 체크를 누를 때마다 체크 목록의 새 항목 칸으로 커서 */
  const [focusTick, setFocusTick] = useState(0)
  /** 마지막으로 내보낸 값 — 바깥에서 값을 바꾸면(저장 후 비우기 등) 다시 나눈다 */
  const emitted = useRef(value)

  useEffect(() => {
    if (value === emitted.current) return
    emitted.current = value
    const t = checklist ? splitTasks(value) : { text: value, tasks: [] }
    const s = { ...t, ...(allowFiles ? splitFiles(t.text) : { files: [] }) }
    setText(s.text)
    setFiles(s.files)
    setFileState((p) => (p.error ? {} : p))
    setTasks(s.tasks)
    setShowChecklist(s.tasks.length > 0)
    setPreviewing(false) // 저장 후 비운 칸에 다음 메모를 쓸 때는 쓰기부터
  }, [value, checklist, allowFiles])

  const emit = (nextText: string, nextTasks: TaskItem[], nextFiles = files) => {
    const body = joinFiles(nextText, nextFiles)
    const v = checklist ? joinTasks(body, nextTasks) : body
    emitted.current = v
    onChange(v)
  }
  const changeText = (t: string) => { setText(t); emit(t, tasks) }
  const changeTasks = (ts: TaskItem[]) => { setTasks(ts); emit(text, ts) }

  const changeFiles = (fs: FileRef[]) => { setFiles(fs); emit(text, tasks, fs) }
  /** 파일을 읽는 동안 글을 더 썼을 수 있으니 끝났을 때의 최신 내용에 붙인다 */
  const appendFiles = useRef((_added: FileRef[]) => {})
  useEffect(() => { appendFiles.current = (added) => changeFiles([...files, ...added]) })

  const addFiles = async (picked: File[]) => {
    if (!picked.length) return
    setFileState({ busy: true })
    onBusy?.(true)
    const added: FileRef[] = []
    let error: string | undefined
    for (const f of picked) {
      try {
        added.push(await addFile(f))
      } catch (e) {
        error = e instanceof Error ? e.message : String(e)
      }
    }
    if (added.length) appendFiles.current(added)
    setFileState({ error })
    onBusy?.(false)
  }
  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = [...(e.target.files ?? [])]
    e.target.value = '' // 같은 파일을 다시 고를 수 있도록
    void addFiles(picked)
  }
  /** 캡처한 화면·복사한 파일 붙여넣기 (글이 함께 있으면 글을 붙인다) */
  const onPaste = (e: ClipboardEvent) => {
    const pasted = [...e.clipboardData.files]
    if (!allowFiles || !pasted.length || e.clipboardData.getData('text/plain')) return
    e.preventDefault()
    void addFiles(pasted)
  }

  /** 바꾼 뒤 커서·선택 위치를 되돌려 놓는다 */
  const applyText = (next: string, selStart: number, selEnd: number) => {
    changeText(next)
    requestAnimationFrame(() => {
      const el = ref.current
      if (!el) return
      el.focus()
      el.setSelectionRange(selStart, selEnd)
    })
  }

  /** 선택한 글자를 앞뒤 기호로 감싸기 (선택이 없으면 예시 글자를 넣고 선택) */
  const wrap = (before: string, after: string, sample: string) => {
    const el = ref.current
    if (!el) return
    const { selectionStart: s, selectionEnd: e } = el
    const picked = text.slice(s, e) || sample
    const next = text.slice(0, s) + before + picked + after + text.slice(e)
    applyText(next, s + before.length, s + before.length + picked.length)
  }

  /** 선택한 줄들(없으면 지금 줄)의 범위 */
  const lineRange = () => {
    const el = ref.current
    if (!el) return null
    const { selectionStart: s, selectionEnd: e } = el
    const start = text.lastIndexOf('\n', s - 1) + 1
    const endIdx = text.indexOf('\n', e)
    const end = endIdx === -1 ? text.length : endIdx
    return { start, end, lines: text.slice(start, end).split('\n'), hasSelection: s !== e }
  }

  /** 선택한 줄들 앞에 '- ' 붙이기 / 떼기 */
  const toggleList = () => {
    const r = lineRange()
    if (!r) return
    const all = r.lines.every((l) => l.startsWith('- '))
    const changed = r.lines.map((l) => (all ? l.slice(2) : `- ${l}`)).join('\n')
    applyText(text.slice(0, r.start) + changed + text.slice(r.end), r.start, r.start + changed.length)
  }

  /** ☐ 체크: 글을 고른 채 누르면 그 줄들을 체크 항목으로 옮기고, 아니면 체크 목록을 열어 새 항목 칸으로 */
  const addChecklist = () => {
    const r = lineRange()
    if (r?.hasSelection) {
      const picked = r.lines.map((l) => l.replace(/^[-*+]\s+/, '').trim()).filter(Boolean)
      if (picked.length) {
        const nextText = (text.slice(0, r.start) + text.slice(r.end)).replace(/\n{3,}/g, '\n\n')
        const nextTasks = [...tasks, ...picked.map((t) => ({ text: t, done: false }))]
        setText(nextText)
        setTasks(nextTasks)
        emit(nextText, nextTasks)
      }
    }
    setShowChecklist(true)
    setFocusTick((n) => n + 1)
  }

  const canPreview = text.trim() !== '' && FORMATTED.test(text)
  const preview = previewing && canPreview

  return (
    <div className="memo-editor">
      <div className="memo-toolbar" role="toolbar" aria-label="서식">
        <button type="button" onClick={() => wrap('**', '**', '굵은 글씨')} disabled={preview} title="굵게"><b>B</b> 굵게</button>
        <button type="button" onClick={toggleList} disabled={preview} title="목록">• 목록</button>
        {checklist && <button type="button" onClick={addChecklist} disabled={preview} title="체크 목록">☐ 체크</button>}
        <button type="button" onClick={() => wrap('[', '](https://)', '링크 이름')} disabled={preview} title="링크 (괄호 안에 주소를 넣으세요)">🔗 링크</button>
        {allowFiles && (
          <>
            <button type="button" onClick={() => fileInput.current?.click()} disabled={fileState.busy} title="사진·파일 넣기 (캡처한 화면은 Ctrl+V)">
              📎 {fileState.busy ? '넣는 중…' : '파일'}
            </button>
            <input ref={fileInput} type="file" multiple hidden onChange={onPick} />
          </>
        )}
        {canPreview && (
          <button
            type="button"
            className={`memo-preview-toggle ${preview ? 'on' : ''}`}
            onClick={() => setPreviewing((v) => !v)}
            aria-pressed={preview}
            title="서식이 실제로 어떻게 보이는지 (다시 누르면 쓰기)"
          >
            {preview ? '✏️ 쓰기' : '👁 미리보기'}
          </button>
        )}
      </div>
      {preview ? (
        <div className="memo-preview">
          <Markdown text={text} />
        </div>
      ) : (
        <textarea
          ref={ref}
          placeholder={placeholder}
          rows={rows}
          value={text}
          onChange={(e) => changeText(e.target.value)}
          autoFocus={autoFocus}
          onPaste={onPaste}
        />
      )}
      {fileState.error && <p className="error">{fileState.error}</p>}
      {files.length > 0 && (
        <div className="file-strip">
          {files.map((f) => <FileThumb key={f.id} file={f} onRemove={() => changeFiles(files.filter((x) => x.id !== f.id))} />)}
        </div>
      )}
      {checklist && showChecklist && (
        <ChecklistEditor
          key={focusTick}
          items={tasks}
          onChange={changeTasks}
          title="☐ 체크 목록"
          placeholder="체크 항목 추가 (Enter)"
          autoFocus={focusTick > 0}
        />
      )}
    </div>
  )
}
