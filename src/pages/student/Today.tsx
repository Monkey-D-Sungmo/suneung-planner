import { useCallback, useEffect, useState } from 'react'
import TestDateBanner from '../../components/TestDateBanner'
import { appToday, diffDays, formatKoreanDate, weekRange } from '../../lib/date'
import {
  CARRY_WARNING_DAYS,
  carriedDays,
  examDay,
  fetchDailyTasks,
  fetchPhases,
  generateDailyTasks,
  setTaskDone,
} from '../../lib/data'
import type { DailyTaskWithBook, DateString } from '../../types'

type Loaded = {
  today: DateString
  dday: number | null
  todayTasks: DailyTaskWithBook[]
  /** 이번 주(월~일) 할 일 중 오늘 것을 뺀 나머지 */
  otherWeekTasks: DailyTaskWithBook[]
}

/** 이월된 일 먼저(오래된 순), 그다음 교재 순서 */
function sortTasks(tasks: DailyTaskWithBook[]) {
  return [...tasks].sort((a, b) => {
    if (a.carried_over !== b.carried_over) return a.carried_over ? -1 : 1
    if (a.carried_over && a.planned_date !== b.planned_date)
      return a.planned_date.localeCompare(b.planned_date)
    return a.book.sort_order - b.book.sort_order
  })
}

async function load(): Promise<Loaded> {
  const today = appToday()
  await generateDailyTasks(today)
  const week = weekRange(today)
  const [phases, weekTasks] = await Promise.all([
    fetchPhases(),
    fetchDailyTasks(week.start, week.end),
  ])
  const exam = examDay(phases)
  return {
    today,
    dday: exam ? diffDays(today, exam) : null,
    todayTasks: sortTasks(weekTasks.filter((t) => t.task_date === today)),
    otherWeekTasks: weekTasks.filter((t) => t.task_date !== today),
  }
}

export default function Today() {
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

  async function toggle(task: DailyTaskWithBook) {
    if (!data) return
    const next = !task.done
    // 먼저 화면부터 바꿔서 바로 반응하게 하고, 저장이 실패하면 되돌림
    const flip = (done: boolean) =>
      setData((d) =>
        d && {
          ...d,
          todayTasks: d.todayTasks.map((t) => (t.id === task.id ? { ...t, done } : t)),
        },
      )
    flip(next)
    try {
      await setTaskDone(task.id, next)
    } catch (e) {
      flip(!next)
      setError((e as Error).message)
    }
  }

  if (!data) {
    return (
      <section>
        <TestDateBanner />
        {error ? <ErrorBox message={error} onRetry={reload} /> : <p className="text-gray-500">불러오는 중…</p>}
      </section>
    )
  }

  const { today, dday, todayTasks, otherWeekTasks } = data
  const weekTasks = [...otherWeekTasks, ...todayTasks]
  const weekDone = weekTasks.filter((t) => t.done).length
  const weekRate = weekTasks.length ? Math.round((weekDone / weekTasks.length) * 100) : 0
  const todayDone = todayTasks.filter((t) => t.done).length

  const longCarried = todayTasks.filter(
    (t) => t.carried_over && !t.done && carriedDays(t, today) >= CARRY_WARNING_DAYS,
  )

  return (
    <section className="flex flex-col gap-5">
      <TestDateBanner />

      {/* 위쪽: D-day, 이번 주 완료율 */}
      <header className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-blue-600 p-4 text-white">
          <p className="text-xs opacity-80">수능까지</p>
          <p className="mt-1 text-3xl font-bold">{ddayLabel(dday)}</p>
        </div>
        <div className="rounded-2xl bg-gray-100 p-4">
          <p className="text-xs text-gray-500">이번 주 완료율</p>
          <p className="mt-1 text-3xl font-bold">{weekRate}%</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-200">
            <div className="h-full bg-blue-600" style={{ width: `${weekRate}%` }} />
          </div>
        </div>
      </header>

      <div className="flex items-baseline justify-between">
        <h1 className="text-xl font-bold">{formatKoreanDate(today)}</h1>
        <p className="text-sm text-gray-500">
          {todayDone} / {todayTasks.length} 완료
        </p>
      </div>

      {error && <ErrorBox message={error} onRetry={reload} />}

      {/* 이월 3일 이상 안내 */}
      {longCarried.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">
            이월이 {Math.max(...longCarried.map((t) => carriedDays(t, today)))}일째 쌓였어요
          </p>
          <p className="mt-1">
            {longCarried.map((t) => t.book.title).join(', ')}
            {' — '}하루 분량을 줄여 보는 건 어때요? 설정에서 교재 분량이나 단계 종료일을 조정할 수
            있어요.
          </p>
        </div>
      )}

      {/* 체크리스트: 줄 전체가 버튼 */}
      {todayTasks.length === 0 ? (
        <p className="rounded-xl bg-gray-50 p-6 text-center text-gray-500">
          오늘 할 일이 없어요. 🎉
        </p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {todayTasks.map((task) => (
            <li key={task.id}>
              <TaskRow task={task} today={today} onToggle={() => toggle(task)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function TaskRow({
  task,
  today,
  onToggle,
}: {
  task: DailyTaskWithBook
  today: DateString
  onToggle: () => void
}) {
  const days = carriedDays(task, today)
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={task.done}
      className={`flex min-h-18 w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-colors active:scale-[0.99] ${
        task.done
          ? 'border-green-200 bg-green-50'
          : task.carried_over
            ? 'border-amber-300 bg-white'
            : 'border-gray-200 bg-white'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-xs">
          {task.carried_over && (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-800">
              이월{days > 0 ? ` · ${days}일째` : ''}
            </span>
          )}
          <span className="text-gray-500">{task.book.subject}</span>
        </div>
        <p
          className={`mt-0.5 truncate font-medium ${task.done ? 'text-gray-400 line-through' : ''}`}
        >
          {task.book.title}
        </p>
      </div>
      <span className={`shrink-0 text-lg font-bold ${task.done ? 'text-gray-400' : ''}`}>
        {task.amount}
        {task.book.unit}
      </span>
      <span
        aria-hidden
        className={`flex size-10 shrink-0 items-center justify-center rounded-full border-2 text-xl ${
          task.done ? 'border-green-500 bg-green-500 text-white' : 'border-gray-300'
        }`}
      >
        {task.done ? '✓' : ''}
      </span>
    </button>
  )
}

function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
      <p>{message}</p>
      <button onClick={onRetry} className="mt-2 font-semibold underline">
        다시 시도
      </button>
    </div>
  )
}

function ddayLabel(dday: number | null) {
  if (dday === null) return '-'
  if (dday === 0) return 'D-DAY'
  return dday > 0 ? `D-${dday}` : `D+${-dday}`
}
