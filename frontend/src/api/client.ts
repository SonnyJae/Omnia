export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/**
 * @param base 서버 주소 ('' 이면 지금 연 주소와 같은 서버). 예: 'https://omnia.example.ts.net'
 */
export async function request<T>(path: string, init?: RequestInit, base = ''): Promise<T> {
  const res = await fetch(`${base}/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new ApiError(res.status, body?.detail ?? `요청 실패 (${res.status})`)
  }
  return res.status === 204 ? (undefined as T) : res.json()
}
