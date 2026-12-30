import { Link } from 'react-router-dom'
import { doneCount, isReviewDone, reviewDayName, type Review } from '../lib/weekendReview'
import { btnSmall } from '../lib/ui'

/** 오늘 화면 맨 위 한 줄씩: '이번 주 복습하기 0/5 완료 [열기]'. 밀린 것이 먼저 */
export default function ReviewLines({ reviews }: { reviews: Review[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {reviews.map((r) => {
        const done = isReviewDone(r)
        return (
          <li
            key={r.date}
            className={`flex items-center gap-3 rounded-xl border py-2.5 pr-2.5 pl-4 ${
              done ? 'border-ok bg-card' : r.overdue ? 'border-2 border-warn bg-card' : 'border-main bg-main-soft'
            }`}
          >
            <div className="min-w-0 flex-1">
              <p className="text-body leading-snug font-semibold text-ink">
                {r.overdue ? `밀린 ${reviewDayName(r.date)} 복습` : '이번 주 복습하기'}
              </p>
              <p className={`text-caption tabular-nums ${done ? 'font-semibold text-ok' : 'text-ink-2'}`}>
                {doneCount(r)}/{r.items.length} 완료{done && ' · 이번 복습 끝!'}
              </p>
            </div>
            <Link to="/student/review" className={`${btnSmall} shrink-0`}>
              열기
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
