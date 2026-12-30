import { useCallback, useEffect, useState } from 'react'
import ErrorBox from '../../components/ErrorBox'
import { CheckIcon, LockIcon } from '../../components/icons'
import SubjectTag from '../../components/SubjectTag'
import TestDateBanner from '../../components/TestDateBanner'
import { appToday, formatShortDate } from '../../lib/date'
import { fetchBookStatuses, fetchBookTargets, fetchPhases, findCurrentPhase } from '../../lib/data'
import { withUnit } from '../../lib/subjects'
import { subjectVar } from '../../lib/theme'
import { emptyClass } from '../../lib/ui'
import type { BookStatus, DateString, Phase } from '../../types'

type Loaded = {
  phases: Phase[]
  books: BookStatus[]
  targets: Map<number, DateString>
  currentId: number | null
}

async function load(): Promise<Loaded> {
  const today = appToday()
  const [phases, books, targets] = await Promise.all([fetchPhases(), fetchBookStatuses(), fetchBookTargets(today)])
  return { phases, books, targets, currentId: findCurrentPhase(phases, today)?.id ?? null }
}

export default function Roadmap() {
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(() => {
    load()
      .then((d) => {
        setData(d)
        setError(null)
      })
      .catch((e: Error) => setError(e.message))
  }, [])
  useEffect(reload, [reload])

  if (error) return <ErrorBox message={error} onRetry={reload} />
  if (!data) return <p className="text-ink-2">불러오는 중…</p>

  const { phases, books, targets, currentId } = data
  const currentOrder = phases.find((p) => p.id === currentId)?.sort_order ?? 0

  return (
    <section className="flex flex-col gap-5">
      <TestDateBanner />
      <h1 className="text-title">로드맵</h1>

      {phases.length === 0 && (
        <p className={emptyClass}>아직 학습 단계가 없어요. Supabase에서 seed_study.sql을 실행했는지 확인해 주세요.</p>
      )}

      {/* 세로 타임라인: 왼쪽 점과 선 */}
      <ol className="relative">
        {phases.map((phase, i) => {
          const isCurrent = phase.id === currentId
          const isPast = phase.sort_order < currentOrder
          const isLast = i === phases.length - 1
          const phaseBooks = books.filter((b) => b.phase_id === phase.id)
          return (
            <li key={phase.id} className="relative flex gap-4 pb-6">
              {/* 선 */}
              {!isLast && (
                <span
                  aria-hidden
                  className={`absolute top-8 bottom-0 left-[13px] w-0.5 ${isPast ? 'bg-ok' : 'bg-line'}`}
                />
              )}
              {/* 점 */}
              <span
                aria-hidden
                className={`relative z-[1] mt-1 flex size-7 shrink-0 items-center justify-center rounded-full text-caption font-bold ${
                  isCurrent
                    ? 'bg-main-btn text-white ring-4 ring-main-soft'
                    : isPast
                      ? 'bg-ok text-white'
                      : 'border-2 border-line-strong bg-card text-ink-3'
                }`}
              >
                {isPast ? <CheckIcon className="size-4" /> : i + 1}
              </span>

              <div
                className={`min-w-0 flex-1 rounded-xl border bg-card p-5 ${
                  isCurrent ? 'border-main' : 'border-outline'
                }`}
              >
                <div className="flex items-center gap-2">
                  <h2 className={`text-title ${isPast ? 'text-ink-2' : ''}`}>{phase.name}</h2>
                  {isCurrent && (
                    <span className="rounded-full bg-main-btn px-2 py-0.5 text-caption font-semibold text-white">지금</span>
                  )}
                  {isPast && <span className="text-caption text-ok">지난 단계</span>}
                </div>
                <p className="mt-0.5 text-caption text-ink-2">
                  {formatShortDate(phase.start_date)} ~ {formatShortDate(phase.end_date)}
                </p>
                <p className="mt-2 text-body text-ink-2">{phase.goal}</p>

                {phaseBooks.length === 0 ? (
                  <p className="mt-4 text-caption text-ink-2">이 단계에 교재가 없어요. 설정에서 추가할 수 있어요.</p>
                ) : (
                  <ul className="mt-5 flex flex-col gap-2.5">
                    {phaseBooks.map((book) => (
                      <BookProgress key={book.id} book={book} target={targets.get(book.id)} />
                    ))}
                  </ul>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function BookProgress({ book, target }: { book: BookStatus; target?: DateString }) {
  const percent = Math.round((book.completed / book.total) * 100)
  const finished = book.completed >= book.total
  const locked = !book.unlocked
  return (
    <li className={`rounded-xl border border-outline px-3.5 py-3 ${locked ? 'opacity-50' : ''}`}>
      <div className="flex items-center gap-2">
        <SubjectTag subject={book.subject} plain />
        {book.optional && (
          <span className="rounded-md border border-line-strong px-1.5 text-caption text-ink-2">선택</span>
        )}
        {!book.started && !finished && <span className="text-caption text-ink-3">아직 시작 전</span>}
        <span className="ml-auto shrink-0 text-caption text-ink-2 tabular-nums">
          {finished ? (
            <span className="inline-flex items-center gap-1 font-semibold text-ok">
              <CheckIcon className="size-4" />
              완료
            </span>
          ) : (
            `${book.completed} / ${withUnit(book.total, book.unit)}`
          )}
        </span>
      </div>
      <p className="mt-1 flex items-start gap-1 text-body leading-snug font-medium">
        {locked && (
          <span className="mt-0.5 shrink-0 text-ink-3" aria-label="잠김">
            <LockIcon />
          </span>
        )}
        <span className="min-w-0">{book.title}</span>
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-fill">
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{ width: `${percent}%`, background: finished ? 'var(--ok)' : subjectVar(book.subject) }}
        />
      </div>
      {!finished && (
        <p className="mt-1 flex justify-between gap-2 text-caption text-ink-3">
          <span>{locked ? '같은 과목 앞 교재를 끝내면 열려요' : ''}</span>
          {target && (
            <span className="shrink-0">
              {/* 아직 시작 전이면 예정 기간, 하는 중이면 목표일만 */}
              {book.start_date && book.completed === 0
                ? `예정 ${formatMonthDay(book.start_date)}~${formatMonthDay(target)}`
                : `목표 ~${formatMonthDay(target)}`}
            </span>
          )}
        </p>
      )}
    </li>
  )
}

/** '2027-03-15' → '3/15' */
function formatMonthDay(date: DateString) {
  const [, m, d] = date.split('-').map(Number)
  return `${m}/${d}`
}
