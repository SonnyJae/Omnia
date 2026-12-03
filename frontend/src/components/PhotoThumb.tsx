import { useEffect, useState } from 'react'
import { photoUrl } from '../db/photos'

/** 편집기의 작은 사진 + 빼기 버튼 */
export default function PhotoThumb({ id, onRemove }: { id: string; onRemove: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => { void photoUrl(id).then(setUrl) }, [id])
  return (
    <span className="photo-thumb">
      {url ? <img src={url} alt="넣은 사진" /> : <span className="muted">📷</span>}
      <button type="button" onClick={onRemove} aria-label="사진 빼기">✕</button>
    </span>
  )
}
