import { useEffect, useState } from 'react'
import { previewUrl } from '../db/files'
import type { FileRef } from '../lib/fileText'

/** 편집기의 첨부 파일 (사진은 작은 그림) + 빼기 버튼 */
export default function FileThumb({ file, onRemove }: { file: FileRef; onRemove: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => { if (file.image) void previewUrl(file.id).then(setUrl) }, [file.id, file.image])
  return (
    <span className={`file-thumb ${file.image ? '' : 'doc'}`} title={file.name}>
      {url ? <img src={url} alt={file.name} /> : <span className="file-name">{file.image ? '📷' : `📎 ${file.name}`}</span>}
      <button type="button" onClick={onRemove} aria-label={`${file.name} 빼기`}>✕</button>
    </span>
  )
}
