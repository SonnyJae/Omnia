import { ApiError, request } from './client'

const check = (res: Response) => {
  if (!res.ok) throw new ApiError(res.status, `사진 전송 실패 (${res.status})`)
  return res
}

export const photoApi = {
  /** 서버에 없는 사진 id */
  missing: (ids: string[], base: string) => request<string[]>('/photos/missing', { method: 'POST', body: JSON.stringify(ids) }, base),
  upload: async (id: string, blob: Blob, base: string) => {
    check(await fetch(`${base}/api/photos/${id}`, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: blob }))
  },
  download: async (id: string, base: string) => check(await fetch(`${base}/api/photos/${id}`)).blob(),
}
