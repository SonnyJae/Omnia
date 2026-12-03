/** 쓰다 만 입력: 다른 화면에 다녀와도 남아 있게 앱이 켜져 있는 동안 기억한다 (저장하거나 비우면 지움) */
export interface Draft<T> {
  form: T
  /** 쓸 때 태그 필터 때문에 자동으로 붙은 태그 */
  baseTags: string[]
  /** 쓴 날 */
  day: string
}

const drafts = new Map<string, Draft<unknown>>()

export const readDraft = <T>(key: string) => drafts.get(key) as Draft<T> | undefined

export function saveDraft<T>(key: string, draft: Draft<T> | null) {
  if (draft) drafts.set(key, draft)
  else drafts.delete(key)
}

/** 다른 태그로 걸러 보는 중에 이어 쓰면, 자동으로 붙었던 태그만 지금 태그로 바꾼다 */
export const draftTags = (tags: string[] | undefined, baseTags: string[], defaults: string[]) =>
  [...new Set([...(tags ?? []).filter((t) => !baseTags.includes(t)), ...defaults])]
