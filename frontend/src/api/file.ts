import { ApiError, request } from './client'

const check = (res: Response) => {
  if (!res.ok) throw new ApiError(res.status, `파일 전송 실패 (${res.status})`)
  return res
}

export const fileApi = {
  /** 서버에 없는 파일 id */
  missing: (ids: string[], base: string) => request<string[]>('/attachments/missing', { method: 'POST', body: JSON.stringify(ids) }, base),
  upload: async (id: string, blob: Blob, base: string) => {
    check(await fetch(`${base}/api/attachments/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: blob }))
  },
  download: async (id: string, base: string) => check(await fetch(`${base}/api/attachments/${id}`)).blob(),
}
