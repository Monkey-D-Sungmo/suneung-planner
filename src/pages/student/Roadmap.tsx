import { useCallback, useEffect, useState } from 'react'
import ErrorBox from '../../components/ErrorBox'
import TestDateBanner from '../../components/TestDateBanner'
import { appToday, formatShortDate } from '../../lib/date'
import { fetchBookStatuses, fetchBookTargets, fetchPhases, findCurrentPhase } from '../../lib/data'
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
  if (!data) return <p className="text-gray-500">불러오는 중…</p>

  const { phases, books, targets, currentId } = data
  const currentOrder = phases.find((p) => p.id === currentId)?.sort_order ?? 0

  return (
    <section className="flex flex-col gap-4">
      <TestDateBanner />
      <h1 className="text-xl font-bold">로드맵</h1>

      {phases.length === 0 && (
        <p className="rounded-xl bg-gray-50 p-6 text-center text-sm text-gray-500">
          아직 학습 단계가 없어요. Supabase에서 seed_study.sql을 실행했는지 확인해 주세요.
        </p>
      )}

      <ol className="flex flex-col gap-4">
        {phases.map((phase, i) => {
          const isCurrent = phase.id === currentId
          const isPast = phase.sort_order < currentOrder
          const phaseBooks = books.filter((b) => b.phase_id === phase.id)
          return (
            <li
              key={phase.id}
              className={`rounded-2xl border-2 p-4 ${
                isCurrent ? 'border-blue-600 bg-blue-50/50' : 'border-gray-200'
              } ${isPast ? 'opacity-70' : ''}`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`flex size-7 items-center justify-center rounded-full text-sm font-bold ${
                    isCurrent ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-600'
                  }`}
                >
                  {i + 1}
                </span>
                <h2 className="text-lg font-bold">{phase.name}</h2>
                {isCurrent && (
                  <span className="rounded-full bg-blue-600 px-2 py-0.5 text-xs font-semibold text-white">
                    지금
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-gray-500">
                {formatShortDate(phase.start_date)} ~ {formatShortDate(phase.end_date)}
              </p>
              <p className="mt-2 text-sm">{phase.goal}</p>

              {phaseBooks.length === 0 ? (
                <p className="mt-4 text-sm text-gray-500">이 단계에 교재가 없어요. 설정에서 추가할 수 있어요.</p>
              ) : (
                <ul className="mt-4 flex flex-col gap-3">
                  {phaseBooks.map((book) => (
                    <BookProgress key={book.id} book={book} target={targets.get(book.id)} />
                  ))}
                </ul>
              )}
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
    <li className={locked ? 'opacity-40' : ''}>
      <div className="flex items-center gap-1.5 text-sm">
        {locked && <span aria-label="잠김">🔒</span>}
        <span className="shrink-0 text-xs text-gray-500">{book.subject}</span>
        <span className="min-w-0 flex-1 truncate font-medium">{book.title}</span>
        {book.optional && (
          <span className="shrink-0 rounded border border-gray-300 px-1 text-[10px] text-gray-600">
            선택
          </span>
        )}
      </div>
      <div className="mt-1 flex items-center gap-2">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-200">
          <div
            className={`h-full rounded-full ${finished ? 'bg-green-500' : 'bg-blue-600'}`}
            style={{ width: `${percent}%` }}
          />
        </div>
        <span className="w-24 shrink-0 text-right text-xs text-gray-600">
          {finished ? '완료 ✓' : `${book.completed} / ${book.total}${book.unit}`}
        </span>
      </div>
      {!finished && (
        <p className="mt-0.5 flex justify-between gap-2 text-[11px] text-gray-500">
          <span>{locked ? '같은 과목 앞 교재를 끝내면 열려요' : ''}</span>
          {target && <span className="shrink-0">목표 ~{formatMonthDay(target)}</span>}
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
