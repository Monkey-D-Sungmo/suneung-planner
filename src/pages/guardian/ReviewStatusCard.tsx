import { useEffect, useState } from 'react'
import { CheckIcon } from '../../components/icons'
import { fetchWeeklyReviewDone } from '../../lib/data'
import type { DateString } from '../../types'

/**
 * 보호자용 주간 복습 한 줄: 했음 / 아직 (지난 주는 했음 / 안 함).
 * 따로 불러와서, 못 불러와도 나머지 주간 요약은 그대로 보임
 */
export default function ReviewStatusCard({
  weekStart,
  isThisWeek,
  hasStudied,
}: {
  weekStart: DateString
  isThisWeek: boolean
  /** 그 주 월~토에 체크한 공부가 있는지 (없으면 학생에게 복습 카드가 안 나옴) */
  hasStudied: boolean
}) {
  const [loaded, setLoaded] = useState<{ week: DateString; done: boolean | null } | null>(null)
  useEffect(() => {
    let cancelled = false
    fetchWeeklyReviewDone(weekStart)
      .then((done) => !cancelled && setLoaded({ week: weekStart, done }))
      .catch((e: Error) => {
        console.error(e.message)
        if (!cancelled) setLoaded({ week: weekStart, done: null })
      })
    return () => {
      cancelled = true
    }
  }, [weekStart])

  const state = loaded?.week === weekStart ? loaded : null
  const label = !state
    ? '…'
    : state.done === null
      ? '불러오지 못했어요'
      : state.done
        ? '했음'
        : !isThisWeek && !hasStudied
          ? '복습할 것 없음'
          : isThisWeek
            ? '아직'
            : '안 함'
  return (
    <section className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-outline bg-card px-5 py-3">
      <div>
        <h2 className="text-body font-semibold">{isThisWeek ? '이번 주 복습' : '주간 복습'}</h2>
        <p className="text-caption text-ink-2">일요일에 월~토 공부한 범위를 다시 보기</p>
      </div>
      <span
        className={`flex shrink-0 items-center gap-1.5 text-body font-semibold ${state?.done ? 'text-ok' : 'text-ink-2'}`}
      >
        {state?.done && <CheckIcon className="size-5" />}
        {label}
      </span>
    </section>
  )
}
