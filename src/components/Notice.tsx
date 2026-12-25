import { useEffect, useRef } from 'react'
import { btnPrimary } from '../lib/ui'

/** 화면 가운데 뜨는 한마디 + 확인 버튼 */
export default function Notice({ message, onClose }: { message: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label="안내"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      className="m-auto w-[min(20rem,calc(100vw-3rem))] rounded-xl border border-outline bg-card p-5 text-center text-ink backdrop:bg-black/50"
    >
      <p className="text-title leading-snug">{message}</p>
      <button type="button" onClick={onClose} className={`${btnPrimary} mt-5 w-full`}>
        확인
      </button>
    </dialog>
  )
}
