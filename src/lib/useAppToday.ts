import { useEffect, useState } from 'react'
import { appToday, getTestDate, isEarlyMorning } from './date'

/** 이만큼마다 시계를 다시 봄 (켜 둔 채 아침 6시가 지나는 경우) */
const CHECK_MS = 30 * 1000

/**
 * 지금 '오늘'과 새벽 여부. 30초마다, 그리고 다른 앱에 갔다가 돌아오면 다시 확인함.
 * 화면을 다시 그리기만 하고 새로 만들지는 않으므로 입력 중인 내용은 그대로 남음
 */
export function useAppToday(): { today: string; earlyMorning: boolean } {
  const [, setTick] = useState(0)
  useEffect(() => {
    const check = () => setTick((n) => n + 1)
    const onVisible = () => document.visibilityState === 'visible' && check()
    const timer = setInterval(check, CHECK_MS)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', check)
    window.addEventListener('pageshow', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', check)
      window.removeEventListener('pageshow', check)
    }
  }, [])
  // 테스트 날짜(?date=)를 쓰는 중에는 새벽 안내를 띄우지 않음
  return { today: appToday(), earlyMorning: !getTestDate() && isEarlyMorning() }
}
