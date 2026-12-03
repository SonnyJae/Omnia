/**
 * 메모 글 속의 첨부 파일: 한 줄에 하나. 파일 자체는 따로 저장한다(db/files).
 *   사진   ![이름](photo:<id>)
 *   그 외  [이름](photo:<id>)
 * 편집기에서는 글과 떼어 작은 그림으로 보여 준다.
 */
export interface FileRef {
  id: string
  name: string
  image: boolean
}

const ID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
const REF = `(!?)\\[((?:\\\\.|[^\\]\\\\\\n])*)\\]\\(photo:(${ID})\\)`
const LINE = new RegExp(`^${REF}\\s*$`)

/** 이름 속의 마크다운 기호가 서식으로 바뀌지 않게 */
const escapeName = (s: string) => s.replace(/[\\[\]*_`~<>!&]/g, '\\$&')
const toRef = (m: RegExpMatchArray): FileRef => ({ id: m[3], name: m[2].replace(/\\(.)/g, '$1'), image: m[1] === '!' })

export const isFileId = (v: unknown): v is string => typeof v === 'string' && new RegExp(`^${ID}$`).test(v)

/** 글에 쓰인 파일 */
export const fileRefs = (text: string | null | undefined) => [...(text ?? '').matchAll(new RegExp(REF, 'g'))].map(toRef)

export function splitFiles(value: string): { text: string; files: FileRef[] } {
  const rest: string[] = []
  const files: FileRef[] = []
  for (const line of value.split('\n')) {
    const m = LINE.exec(line)
    if (m) files.push(toRef(m))
    else rest.push(line)
  }
  if (!files.length) return { text: value, files }
  return { text: rest.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, ''), files }
}

/** 글 + 파일 → 저장할 원문 (파일은 글 아래에) */
export function joinFiles(text: string, files: FileRef[]): string {
  if (!files.length) return text
  const list = files.map((f) => `${f.image ? '!' : ''}[${escapeName(f.name)}](photo:${f.id})`).join('\n')
  return text.trim() ? `${text.replace(/\s+$/, '')}\n\n${list}` : list
}

/** 목록·검색에 보여 줄 글 (파일만 있으면 첫 파일 이름) */
export function plainNote(content: string | null | undefined): string {
  const { text, files } = splitFiles(content ?? '')
  return text.trim() ? text : files.length ? `${files[0].image ? '📷' : '📎'} ${files[0].name}` : ''
}
