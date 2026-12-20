import type { ReactNode } from 'react'

/** 로딩·안내 메시지를 화면 가운데에 보여 줌 */
export default function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-6 text-center text-ink-2">
      {children}
    </div>
  )
}
