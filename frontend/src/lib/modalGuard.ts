import { createContext, useContext, useEffect } from 'react'

/** 창(Modal) 안의 입력이 '저장 안 된 내용 있음'을 알리고, 창은 닫기 전에 한 번 묻는다 */
export const ModalContext = createContext({
  setDirty: (_dirty: boolean) => {},
  /** 저장 안 된 내용이 있으면 묻고, 없으면 바로 닫기 */
  requestClose: () => {},
})

export function useUnsaved(dirty: boolean) {
  const { setDirty } = useContext(ModalContext)
  useEffect(() => {
    setDirty(dirty)
    return () => setDirty(false)
  }, [dirty, setDirty])
}

export const useModalClose = () => useContext(ModalContext).requestClose
