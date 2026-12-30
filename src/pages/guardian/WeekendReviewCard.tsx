import { useEffect, useState } from 'react'
import Card from '../../components/Card'
import { CheckIcon } from '../../components/icons'
import { fetchReview } from '../../lib/data'
import { addDays, appToday, formatKoreanDate } from '../../lib/date'
import { formatClock } from '../../lib/study'
import { doneCount, resultText, reviewPeriod, type Review } from '../../lib/weekendReview'
import type { DateString } from '../../types'

/**
 * 보호자용 (읽기 전용): 그 주 토·일 복습을 과목별로. 다음 날까지 안 한 것은 '안 함'.
 * 따로 불러와서, 못 불러와도 나머지 주간 요약은 그대로 보임
 */
export default function WeekendReviewCard({ weekStart }: { weekStart: DateString }) {
  const [loaded, setLoaded] = useState<{ week: DateString; reviews: Review[] | null } | null>(null)
  const today = appToday()
  useEffect(() => {
    let cancelled = false
    const days = [addDays(weekStart, 5), addDays(weekStart, 6)].filter((d) => d <= today)
    Promise.all(days.map((d) => fetchReview(d, today)))
      .then((reviews) => !cancelled && setLoaded({ week: weekStart, reviews }))
      .catch((e: Error) => {
        console.error(e.message)
        if (!cancelled) setLoaded({ week: weekStart, reviews: null })
      })
    return () => {
      cancelled = true
    }
  }, [weekStart, today])

  const state = loaded?.week === weekStart ? loaded : null
  return (
    <Card title="토·일 복습">
      {!state ? (
        <p className="text-caption text-ink-2">불러오는 중…</p>
      ) : !state.reviews ? (
        <p className="text-caption text-ink-2">복습 기록을 불러오지 못했어요.</p>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {state.reviews.map((r) => (
            <DayReview key={r.date} review={r} missed={today > addDays(r.date, 1)} />
          ))}
          {state.reviews.length === 0 && <p className="text-caption text-ink-2">토요일과 일요일에 나와요.</p>}
        </div>
      )}
    </Card>
  )
}

/** missed = 밀린 복습으로 남는 다음 날까지 지났음 */
function DayReview({ review, missed }: { review: Review; missed: boolean }) {
  const { from, to } = reviewPeriod(review.date)
  return (
    <section>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-body font-semibold">{formatKoreanDate(review.date)}</h3>
        {review.items.length > 0 && (
          <span className="text-caption text-ink-2 tabular-nums">
            {doneCount(review)}/{review.items.length} 완료
          </span>
        )}
      </div>
      <p className="text-caption text-ink-2">
        {formatKoreanDate(from)} ~ {formatKoreanDate(to)}에 끝낸 것
      </p>
      {review.items.length === 0 ? (
        <p className="mt-2 text-caption text-ink-2">복습할 것 없음</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-1.5">
          {review.items.map((item) => {
            const check = review.checks.get(item.key)
            return (
              <li
                key={item.key}
                className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 ${
                  check ? 'border-outline' : missed ? 'border-err bg-err-soft' : 'border-outline'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-body leading-snug font-medium">{item.key}</p>
                  {check && (
                    <p className="text-caption text-ink-2 tabular-nums">
                      {formatKoreanDate(check.checked_on)} {formatClock(check.checked_at, true)}
                      {check.checked_on > review.date && ' · 다음 날에 함'}
                    </p>
                  )}
                </div>
                <span
                  className={`flex shrink-0 items-center gap-1 text-right text-caption font-semibold tabular-nums ${
                    check ? 'text-ink' : missed ? 'text-err' : 'text-ink-2'
                  }`}
                >
                  {check && <CheckIcon className="size-4 text-ok" />}
                  {check ? resultText(check) : missed ? '안 함' : '아직'}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
