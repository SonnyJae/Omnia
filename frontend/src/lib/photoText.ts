/**
 * 메모 글 속의 사진: 한 줄에 하나 '![사진](photo:<id>)'. 사진 자체는 따로 저장한다(db/photos).
 * 편집기에서는 글과 떼어 작은 그림으로 보여 준다.
 */
const ID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
const LINE = new RegExp(`^!\\[[^\\]]*\\]\\(photo:(${ID})\\)\\s*$`)
const LINK = new RegExp(`\\(photo:(${ID})\\)`, 'g')

export const isPhotoId = (v: unknown): v is string => typeof v === 'string' && new RegExp(`^${ID}$`).test(v)

/** 글에 쓰인 사진 id */
export const photoIds = (text: string | null | undefined) => [...(text ?? '').matchAll(LINK)].map((m) => m[1])

export function splitPhotos(value: string): { text: string; photos: string[] } {
  const rest: string[] = []
  const photos: string[] = []
  for (const line of value.split('\n')) {
    const m = LINE.exec(line)
    if (m) photos.push(m[1])
    else rest.push(line)
  }
  if (!photos.length) return { text: value, photos }
  return { text: rest.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, ''), photos }
}

/** 글 + 사진 → 저장할 원문 (사진은 글 아래에) */
export function joinPhotos(text: string, photos: string[]): string {
  if (!photos.length) return text
  const list = photos.map((id) => `![사진](photo:${id})`).join('\n')
  return text.trim() ? `${text.replace(/\s+$/, '')}\n\n${list}` : list
}

/** 목록·검색에 보여 줄 글 (사진 표시는 빼고) */
export function plainNote(content: string | null | undefined): string {
  const { text, photos } = splitPhotos(content ?? '')
  return text.trim() ? text : photos.length ? '📷 사진' : ''
}
