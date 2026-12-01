/**
 * UUID v4. crypto.randomUUID 는 HTTPS/localhost 에서만 동작하므로
 * (휴대폰에서 http://192.168.x.x 로 접속하는 경우 대비) getRandomValues 로 직접 만든다.
 */
export function uuid(): string {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40 // version 4
  b[8] = (b[8] & 0x3f) | 0x80 // variant
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
