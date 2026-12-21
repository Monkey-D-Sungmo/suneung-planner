import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import ErrorBox from '../../components/ErrorBox'
import { CheckIcon } from '../../components/icons'
import ProgressRing from '../../components/ProgressRing'
import ReadingLine from '../../components/ReadingLine'
import SubjectTag from '../../components/SubjectTag'
import TestDateBanner from '../../components/TestDateBanner'
import WeeklyReviewCard from '../../components/WeeklyReviewCard'
import { appToday, diffDays, formatKoreanDate, weekRange } from '../../lib/date'
import {
  CARRY_WARNING_DAYS,
  carriedDays,
  countStartedBooks,
  examDay,
  fetchDailyTasks,
  fetchPhases,
  fetchWeeklyReviewDone,
  generateDailyTasks,
  setTaskDone,
  setWeeklyReviewDone,
} from '../../lib/data'
import { taskRange } from '../../lib/plan'
import { isSunday, reviewRanges, type ReviewSubject } from '../../lib/review'
import { useAppToday } from '../../lib/useAppToday'
import type { DailyTaskWithBook, DateString } from '../../types'
import { btnPrimary } from '../../lib/ui'

type Loaded = {
  today: DateString
  dday: number | null
  todayTasks: DailyTaskWithBook[]
  /** 이번 주(월~일) 할 일 중 오늘 것을 뺀 나머지 */
  otherWeekTasks: DailyTaskWithBook[]
  /** 교재 탭에서 시작한 책 수 (0이면 대기 화면) */
  startedCount: number
  /** 일요일의 '이번 주 복습' (일요일이 아니거나 월~토에 체크한 게 없으면 null) */
  review: { subjects: ReviewSubject[]; done: boolean } | null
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
  const [phases, weekTasks, startedCount] = await Promise.all([
    fetchPhases(),
    fetchDailyTasks(week.start, week.end),
    countStartedBooks(),
  ])
  const subjects = isSunday(today) ? reviewRanges(weekTasks, week.start) : []
  // 복습 기록을 못 불러와도 오늘 할 일은 그대로 보이게 (체크할 때 오류가 나면 그때 알려 줌)
  const reviewDone =
    subjects.length > 0 &&
    (await fetchWeeklyReviewDone(week.start).catch((e: Error) => {
      console.error(e.message)
      return false
    }))
  const exam = examDay(phases)
  return {
    today,
    dday: exam ? diffDays(today, exam) : null,
    todayTasks: sortTasks(weekTasks.filter((t) => t.task_date === today)),
    otherWeekTasks: weekTasks.filter((t) => t.task_date !== today),
    startedCount,
    review: subjects.length > 0 ? { subjects, done: reviewDone } : null,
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

  // 켜 둔 채 아침 6시가 지났거나 다른 앱에서 돌아왔을 때 날짜가 바뀌었으면 새 할 일을 불러옴
  const clock = useAppToday()
  const loadedDay = data?.today
  useEffect(() => {
    if (loadedDay && loadedDay !== clock.today) reload()
  }, [loadedDay, clock.today, reload])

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

  async function toggleReview() {
    if (!data?.review) return
    const next = !data.review.done
    const flip = (done: boolean) => setData((d) => d && { ...d, review: d.review && { ...d.review, done } })
    flip(next)
    try {
      await setWeeklyReviewDone(weekRange(data.today).start, next, data.today)
    } catch (e) {
      flip(!next)
      setError((e as Error).message)
    }
  }

  if (!data) {
    return (
      <section className="flex flex-col gap-4">
        <TestDateBanner />
        {error ? <ErrorBox message={error} onRetry={reload} /> : <p className="text-ink-2">불러오는 중…</p>}
      </section>
    )
  }

  const { today, dday, todayTasks, otherWeekTasks, startedCount, review } = data
  const weekTasks = [...otherWeekTasks, ...todayTasks]
  const weekDone = weekTasks.filter((t) => t.done).length
  const weekRate = weekTasks.length ? Math.round((weekDone / weekTasks.length) * 100) : 0
  const todayDone = todayTasks.filter((t) => t.done).length
  const allDone = todayTasks.length > 0 && todayDone === todayTasks.length

  const carried = todayTasks.filter((t) => t.carried_over)
  const fresh = todayTasks.filter((t) => !t.carried_over)
  // 같은 책이 두 줄(이월 + 오늘 분량)이면 메모는 아직 안 한 첫 줄에만
  const memoTaskIds = new Set(
    todayTasks.filter((t) => t === todayTasks.find((o) => o.book_id === t.book_id && !o.done)).map((t) => t.id),
  )
  const longCarried = todayTasks.filter(
    (t) => t.carried_over && !t.done && carriedDays(t, today) >= CARRY_WARNING_DAYS,
  )

  return (
    <section className="flex flex-col gap-5">
      <TestDateBanner />

      {/* 이월 3일 이상 경고 */}
      {longCarried.length > 0 && (
        <div role="alert" className="rounded-xl border-2 border-warn bg-warn-soft p-4">
          <p className="flex items-center gap-2 text-body font-bold text-warn-ink">
            <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-warn text-caption font-bold text-white">
              !
            </span>
            3일간 못하면 보호자에게 연락하세요.
          </p>
          <p className="mt-1 pl-8 text-body font-semibold text-ink">작심3일 인간이 되지 맙시다.</p>
          <p className="mt-2 pl-8 text-caption text-ink-2">
            {longCarried.map((t) => `${t.book.title} (${carriedDays(t, today)}일째)`).join(', ')}
          </p>
        </div>
      )}

      {/* D-day + 이번 주 완료율 */}
      <header className="flex items-center justify-between gap-4 rounded-xl border border-outline bg-card p-5">
        <div className="min-w-0">
          <p className="text-title font-bold text-ink">{formatKoreanDate(today)}</p>
          {clock.earlyMorning && (
            <p className="mt-1 text-caption leading-snug text-ink-2">
              🌙 새벽이라 아직 어제 할 일이에요. 아침 6시에 새 할 일로 바뀌어요.
            </p>
          )}
          <p className="mt-3 text-caption text-ink-2">수능까지</p>
          <p className="text-num leading-tight text-main">{ddayLabel(dday)}</p>
        </div>
        <ProgressRing percent={weekRate}>
          <span className="text-title leading-none">{weekRate}%</span>
          <span className="mt-1 text-caption text-ink-2">이번 주</span>
        </ProgressRing>
      </header>

      <div>
        {/* 응원 문구: 오늘 할 일을 다 끝내면 아래 축하 메시지로 바뀜 */}
        {!allDone && <p className="mb-1 text-body font-semibold text-main">훈아 넌 할 수 있어!!</p>}
        <div className="flex items-baseline justify-between">
          <h1 className="text-title">오늘 할 일</h1>
          <p className="text-caption text-ink-2">
            <b className="text-ink">{todayDone}</b> / {todayTasks.length} 완료
          </p>
        </div>
      </div>

      {error && <ErrorBox message={error} onRetry={reload} />}

      {allDone && (
        <div className="animate-rise-in flex items-center gap-3 rounded-xl border border-ok bg-ok-soft p-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ok text-white">
            <CheckIcon />
          </span>
          <div>
            <p className="text-body font-semibold text-ink">오늘 할 일 끝! 수고했어요</p>
            <p className="text-caption text-ink-2">내일도 이렇게만 하면 돼요.</p>
          </div>
        </div>
      )}

      {/* 일요일: 이월보다 위. 완료 개수·완료율에는 안 들어감 */}
      {review && <WeeklyReviewCard subjects={review.subjects} done={review.done} onToggle={toggleReview} />}

      {startedCount === 0 && todayTasks.length === 0 ? (
        // 대기 화면: 아직 시작한 책이 없음
        <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-outline px-5 py-8 text-center">
          <p className="text-body font-semibold text-ink">
            교재 탭에서 받은 책의
            <br />
            '시작하기'를 눌러 주세요!
          </p>
          <p className="-mt-2 text-caption text-ink-2">시작한 책만 오늘 할 일이 만들어져요.</p>
          <Link to="/student/books" className={`${btnPrimary} w-full max-w-60`}>
            교재 탭으로 가기
          </Link>
        </div>
      ) : todayTasks.length === 0 ? (
        <p className="rounded-xl border border-dashed border-outline p-8 text-center text-body text-ink-2">
          오늘은 할 일이 없어요.
        </p>
      ) : (
        <div className="flex flex-col gap-5">
          {carried.length > 0 && (
            <TaskGroup title="밀린 일" note="먼저 끝내요">
              {carried.map((task) => (
                <TaskRow key={task.id} task={task} today={today} showMemo={memoTaskIds.has(task.id)} onToggle={() => toggle(task)} />
              ))}
            </TaskGroup>
          )}
          {fresh.length > 0 && (
            <TaskGroup title={carried.length > 0 ? '오늘 분량' : undefined}>
              {fresh.map((task) => (
                <TaskRow key={task.id} task={task} today={today} showMemo={memoTaskIds.has(task.id)} onToggle={() => toggle(task)} />
              ))}
            </TaskGroup>
          )}
        </div>
      )}

      <ReadingLine today={today} />
    </section>
  )
}

function TaskGroup({ title, note, children }: { title?: string; note?: string; children: ReactNode }) {
  return (
    <div>
      {title && (
        <p className="mb-2 flex items-baseline gap-2 px-1 text-caption font-semibold text-ink-2">
          {title}
          {note && <span className="font-normal text-ink-3">{note}</span>}
        </p>
      )}
      <ul className="flex flex-col gap-3">{children}</ul>
    </div>
  )
}

function TaskRow({
  task,
  today,
  showMemo,
  onToggle,
}: {
  task: DailyTaskWithBook
  today: DateString
  showMemo: boolean
  onToggle: () => void
}) {
  const days = carriedDays(task, today)
  const memo = showMemo ? task.book.memo?.trim() : ''
  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={task.done}
        className={`block min-h-[72px] w-full rounded-xl border bg-card px-4 py-3 text-left transition-all duration-200 active:scale-[0.985] ${
          task.done ? 'border-ok' : task.carried_over ? 'border-2 border-warn' : 'border-outline'
        }`}
      >
        <span className="flex items-center gap-3">
          <span className={`block min-w-0 flex-1 transition-opacity duration-200 ${task.done ? 'opacity-45' : ''}`}>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <SubjectTag subject={task.book.subject} plain />
              {task.carried_over && (
                <span className="text-caption font-semibold text-warn-ink">이월{days > 0 ? ` · ${days}일째` : ''}</span>
              )}
            </span>
            <span className="mt-1 block text-body leading-snug text-ink-2">{task.book.title}</span>
            {/* 완료해도 취소선은 긋지 않음: '2~3강'의 ~ 와 겹쳐 안 읽힘 */}
            <span className="mt-0.5 block text-title leading-snug tabular-nums">{taskRange(task)}</span>
          </span>
          <span
            aria-hidden
            className={`flex size-9 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-200 ${
              task.done ? 'border-ok bg-ok text-white' : 'border-line-strong'
            }`}
          >
            {task.done && <CheckIcon className="animate-check-pop" />}
          </span>
        </span>
        {memo && (
          // 말풍선: 위쪽 꼬리가 할 일을 가리킴
          <span className="relative mt-2.5 block rounded-xl bg-main-soft px-3 py-2 text-caption font-medium text-ink">
            <span aria-hidden className="absolute -top-1 left-4 size-2.5 rotate-45 rounded-[2px] bg-main-soft" />
            <span className="relative">{memo}</span>
          </span>
        )}
      </button>
    </li>
  )
}

function ddayLabel(dday: number | null) {
  if (dday === null) return '-'
  if (dday === 0) return 'D-DAY'
  return dday > 0 ? `D-${dday}` : `D+${-dday}`
}
