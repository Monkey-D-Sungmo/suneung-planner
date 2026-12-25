// 새 버전이 배포되면 옛 화면을 자동으로 새로고침 (적던 내용이 있으면 저장하거나 닫을 때까지 기다림)
// 빌드할 때마다 새 번호가 만들어짐: 화면 안의 __BUILD_ID__ 와 서버의 /version.json (vite.config.ts)
import { useEffect } from 'react'

/** 켜 둔 동안 이만큼마다 새 버전을 확인 */
const CHECK_MS = 5 * 60 * 1000
/** 적는 중이라 미룬 새로고침을 이만큼마다 다시 시도 */
const RETRY_MS = 2000
/** 같은 버전으로는 이 시간 안에 다시 새로고침하지 않음 (끝없이 반복하지 않게) */
const SAME_VERSION_MS = 10 * 60 * 1000
const RELOADED_KEY = 'reloaded-for'

/** 새로고침을 막는 이유의 개수 (열린 입력 창, 저장 중인 요청) */
let holds = 0
export function holdReload(): () => void {
  holds++
  let released = false
  return () => {
    if (!released) holds--
    released = true
  }
}

/** active 인 동안 새로고침하지 않음 (버튼으로 고르는 화면처럼 입력칸이 아닌 것) */
export function useHoldReload(active: boolean) {
  useEffect(() => (active ? holdReload() : undefined), [active])
}

/** 글자를 적은 입력칸. 저장하거나 닫아서 화면에서 사라지면 저절로 빠짐 */
const touched = new Set<Element>()

function canReload() {
  for (const el of touched) if (!el.isConnected) touched.delete(el)
  return holds === 0 && touched.size === 0
}

export function watchVersion() {
  let pending: string | null = null
  document.addEventListener('input', (e) => e.target instanceof Element && touched.add(e.target), true)

  function tryReload() {
    if (!pending || !canReload()) return
    const [version, at] = (sessionStorage.getItem(RELOADED_KEY) ?? '').split('@')
    if (version === pending && Date.now() - Number(at) < SAME_VERSION_MS) return
    sessionStorage.setItem(RELOADED_KEY, `${pending}@${Date.now()}`)
    location.reload()
  }

  async function check() {
    if (document.visibilityState !== 'visible') return
    try {
      const res = await fetch('/version.json', { cache: 'no-store' })
      const { id } = (await res.json()) as { id: string }
      pending = id !== __BUILD_ID__ ? id : null
      tryReload()
    } catch {
      // 인터넷이 끊겼으면 다음에 다시 확인
    }
  }

  check()
  setInterval(check, CHECK_MS)
  setInterval(tryReload, RETRY_MS)
  document.addEventListener('visibilitychange', check)
  window.addEventListener('pageshow', check)
  window.addEventListener('online', check)
}
