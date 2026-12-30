import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import ErrorBox from '../../components/ErrorBox'
import { CheckIcon } from '../../components/icons'
import NumberedLines from '../../components/NumberedLines'
import SubjectTag from '../../components/SubjectTag'
import TestDateBanner from '../../components/TestDateBanner'
import { fetchOpenReviews, saveReviewCheck } from '../../lib/data'
import { formatKoreanDate } from '../../lib/date'
import { btnPrimary, btnSecondary, emptyClass, inputClass, labelClass } from '../../lib/ui'
import { useAppToday } from '../../lib/useAppToday'
import {
  doneCount,
  isReviewDone,
  parseNumbers,
  resultText,
  reviewDayName,
  reviewPeriod,
  type Review,
  type ReviewItem,
  type ReviewNumbers,
} from '../../lib/weekendReview'
import type { ReviewCheck } from '../../types'

/** 토·일 복습 화면. 오늘 화면의 [열기]로만 들어옴 (하단 탭 없음). 시간을 재지 않고 다른 과목도 잠그지 않음 */
export default function WeekendReview() {
  const { today } = useAppToday()
  const [reviews, setReviews] = useState<Review[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(() => {
    fetchOpenReviews(today)
      .then((r) => {
        setReviews(r)
        setError(null)
      })
      .catch((e: Error) => setError(e.message))
  }, [today])
  useEffect(reload, [reload])

  async function save(review: Review, item: ReviewItem, numbers: ReviewNumbers) {
    const check = await saveReviewCheck(review.date, item.key, numbers, today)
    setReviews(
      (all) =>
        all && all.map((r) => (r.date === review.date ? { ...r, checks: new Map(r.checks).set(item.key, check) } : r)),
    )
  }

  return (
    <section className="flex flex-col gap-5">
      <TestDateBanner />
      <div>
        <Link to="/student/today" className="-ml-1 inline-flex min-h-11 items-center px-1 text-caption font-medium text-ink-2">
          ‹ 오늘 할 일로
        </Link>
        <h1 className="text-title">복습하기</h1>
      </div>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {!reviews ? (
        !error && <p className="text-ink-2">불러오는 중…</p>
      ) : reviews.length === 0 ? (
        <p className={emptyClass}>지금 할 복습이 없어요.</p>
      ) : (
        reviews.map((r) => <ReviewSection key={r.date} review={r} onSave={(item, n) => save(r, item, n)} />)
      )}
    </section>
  )
}

function ReviewSection({
  review,
  onSave,
}: {
  review: Review
  onSave: (item: ReviewItem, numbers: ReviewNumbers) => Promise<void>
}) {
  const { from, to } = reviewPeriod(review.date)
  const left = review.items.filter((i) => !review.checks.has(i.key)).reduce((sum, i) => sum + i.minutes, 0)
  return (
    <section>
      <div className="px-1">
        <h2 className={`text-body font-bold ${review.overdue ? 'text-warn-ink' : 'text-main'}`}>
          {review.overdue ? `밀린 ${reviewDayName(review.date)} 복습` : `${reviewDayName(review.date)} 복습`}{' '}
          <span className="tabular-nums">
            {doneCount(review)}/{review.items.length}
          </span>
        </h2>
        <p className="mt-0.5 text-caption text-ink-2">
          {formatKoreanDate(from)} ~ {formatKoreanDate(to)}에 끝낸 것
          {left > 0 && <span className="whitespace-nowrap"> · 남은 시간 약 {left}분</span>}
        </p>
        {review.overdue && !isReviewDone(review) && (
          <p className="mt-0.5 text-caption font-semibold text-warn-ink">오늘까지만 할 수 있어요</p>
        )}
      </div>
      {isReviewDone(review) && (
        <p role="status" className="mt-3 rounded-xl border border-ok bg-ok-soft p-4 text-center text-title text-ok">
          이번 복습 끝!
        </p>
      )}
      <ul className="mt-3 flex flex-col gap-3">
        {review.items.map((item) => (
          <ItemCard key={item.key} item={item} check={review.checks.get(item.key)} onSave={(n) => onSave(item, n)} />
        ))}
      </ul>
    </section>
  )
}

function ItemCard({
  item,
  check,
  onSave,
}: {
  item: ReviewItem
  check: ReviewCheck | undefined
  onSave: (numbers: ReviewNumbers) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  return (
    <li className={`rounded-xl border bg-card px-4 py-3.5 ${check ? 'border-ok' : 'border-outline'}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5">
          <SubjectTag subject={item.subject} plain />
          {item.key !== item.subject && (
            <span className="text-caption font-medium text-ink-2">{item.key.replace(item.subject, '').trim()}</span>
          )}
        </p>
        <span className="text-caption text-ink-2">약 {item.minutes}분</span>
      </div>
      <ul className="mt-1.5 flex flex-col gap-1.5">
        {item.books.map((b) => (
          <li key={b.id}>
            <p className="text-caption leading-snug text-ink-2">{b.title}</p>
            <p className="text-title leading-snug tabular-nums">{b.range}</p>
          </li>
        ))}
      </ul>

      {item.notes.length > 0 && (
        <div className="mt-3 border-l-2 border-line-strong pl-3">
          <p className="text-caption font-semibold text-ink-2">{item.notesTitle}</p>
          <ul className="mt-1 flex flex-col gap-1">
            {item.notes.map((n) => (
              <li key={n.taskId} className="flex gap-2 text-caption leading-snug text-ink">
                <span className="shrink-0 text-ink-2">{formatKoreanDate(n.date).slice(-2, -1)}</span>
                <span className="min-w-0 whitespace-pre-wrap wrap-anywhere">{n.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-3 rounded-xl bg-main-soft px-3 py-2 text-caption font-medium text-ink">
        <NumberedLines text={item.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')} />
      </div>

      {check && !editing ? (
        <div className="mt-2 flex items-center gap-2">
          <span role="img" aria-label="완료" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ok text-white">
            <CheckIcon className="size-4" />
          </span>
          <p className="flex-1 text-body font-semibold tabular-nums">{resultText(check)}</p>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="min-h-11 px-1 text-caption font-medium text-ink-2 underline underline-offset-2"
          >
            숫자 고치기
          </button>
        </div>
      ) : (
        <NumbersForm
          item={item}
          check={check}
          onCancel={check && (() => setEditing(false))}
          onSave={async (n) => {
            await onSave(n)
            setEditing(false)
          }}
        />
      )}
    </li>
  )
}

/** 숫자를 적어야 체크됨 */
function NumbersForm({
  item,
  check,
  onSave,
  onCancel,
}: {
  item: ReviewItem
  check: ReviewCheck | undefined
  onSave: (numbers: ReviewNumbers) => Promise<void>
  onCancel?: () => void
}) {
  const words = item.key === '영어 단어'
  const [first, setFirst] = useState(String((words ? check?.wrong : check?.solved) ?? ''))
  const [second, setSecond] = useState(String(check?.correct ?? ''))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const numbers = parseNumbers(item.key, first, second)
    if (typeof numbers === 'string') return setError(numbers)
    setBusy(true)
    try {
      await onSave(numbers)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const box = (label: string, value: string, onChange: (v: string) => void) => (
    <label className={`${labelClass} min-w-0 flex-1`}>
      {label}
      <input
        inputMode="numeric"
        maxLength={4}
        placeholder="0"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, ''))}
        className={`${inputClass} tabular-nums placeholder:text-ink-3`}
      />
    </label>
  )

  return (
    <form onSubmit={submit} className="mt-3">
      <div className="flex items-end gap-2">
        {words ? (
          box('틀린 단어 몇 개', first, setFirst)
        ) : (
          <>
            {box('푼 개수', first, setFirst)}
            {box('맞은 개수', second, setSecond)}
          </>
        )}
        <button type="submit" disabled={busy} className={`${btnPrimary} shrink-0`}>
          {check ? '저장' : '체크'}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-caption font-medium text-err">
          {error}
        </p>
      )}
      {onCancel && (
        <button type="button" onClick={onCancel} disabled={busy} className={`${btnSecondary} mt-2 w-full`}>
          취소
        </button>
      )}
    </form>
  )
}
