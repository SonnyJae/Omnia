/** 태그별 개수 (많은 순 → 이름순) */
export function countTags(items: { tags?: string[] }[]): [string, number][] {
  const m = new Map<string, number>()
  items.forEach((x) => x.tags?.forEach((t) => m.set(t, (m.get(t) ?? 0) + 1)))
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}
