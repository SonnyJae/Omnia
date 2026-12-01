/** 일반 메모 (마크다운), 태그로 분류 */
export interface Note {
  id: string
  title: string | null
  content: string | null
  pinned: boolean
  tags: string[]
  deleted: boolean
  createdAt: string
  editedAt: string
  updatedAt: string | null
}

export type NoteInput = Pick<Note, 'title' | 'content' | 'pinned' | 'tags'>
