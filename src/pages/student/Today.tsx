import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import ErrorBox from '../../components/ErrorBox'
import { CheckIcon } from '../../components/icons'
import ProgressRing from '../../components/ProgressRing'
import ReadingLine from '../../components/ReadingLine'
import StudyPrompt from '../../components/StudyPrompt'
import TaskRow from '../../components/TaskRow'
import TestDateBanner from '../../components/TestDateBanner'
import WeeklyReviewCard from '../../components/WeeklyReviewCard'
import { appToday, diffDays, formatKoreanDate, weekRange } from '../../lib/date'
import {
  CARRY_WARNING_DAYS,
  carriedDays,
  confirmStudy,
  countStartedBooks,
  examDay,
  fetchDailyTasks,
  fetchPhases,
  fetchReflection,
  fetchStudy,
  fetchWeeklyReviewDone,
  finishStudy,
  fixStudyEnd,
  generateDailyTasks,
  pauseStudy,
  saveReflection,
  setTaskDone,
  setWeeklyReviewDone,
  startStudy,
  type StudyData,
} from '../../lib/data'
import { isEmptyReflection } from '../../lib/reflection'
import { heardKoreanLecture, isSunday, reviewRanges, type ReviewSubject } from '../../lib/review'
import { formatMinutes, needsAnswer, onDate, totalMinutes } from '../../lib/study'
import { useAppToday } from '../../lib/useAppToday'
import type { DailyTaskWithBook, DateString, WeeklyReflection } from '../../types'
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
  review: {
    subjects: ReviewSubject[]
    done: boolean
    /** 국어 강의를 들은 주인지 (질문 하나 더) */
    askLecture: boolean
    /** 돌아보기. 못 불러왔으면 null (복습 체크만 할 수 있음) */
    reflection: { saved: WeeklyReflection | null; lastPledge: string | null } | null
  } | null
  /** 오늘 공부 시간 + 진행 중인 것. 못 불러왔으면 null (체크는 '시간 없이 완료'로 할 수 있음) */
  study: StudyData | null
}

/** 공부 시간을 못 불러와도 오늘 할 일은 그대로 보이게 */
const loadStudy = (today: DateString) =>
  fetchStudy(today, today).catch((e: Error) => {
    console.error(e.message)
    return null
  })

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
  const [phases, weekTasks, startedCount, study] = await Promise.all([
    fetchPhases(),
    fetchDailyTasks(week.start, week.end),
    countStartedBooks(),
    loadStudy(today),
  ])
  const subjects = isSunday(today) ? reviewRanges(weekTasks, week.start) : []
  // 복습 기록을 못 불러와도 오늘 할 일은 그대로 보이게 (체크할 때 오류가 나면 그때 알려 줌)
  const skip = <T,>(fallback: T) => (e: Error) => {
    console.error(e.message)
    return fallback
  }
  const [reviewDone, reflection] =
    subjects.length > 0
      ? await Promise.all([
          fetchWeeklyReviewDone(week.start).catch(skip(false)),
          fetchReflection(week.start).catch(skip(null)),
        ])
      : [false, null]
  const exam = examDay(phases)
  return {
    today,
    dday: exam ? diffDays(today, exam) : null,
    todayTasks: sortTasks(weekTasks.filter((t) => t.task_date === today)),
    otherWeekTasks: weekTasks.filter((t) => t.task_date !== today),
    startedCount,
    review:
      subjects.length > 0
        ? { subjects, done: reviewDone, askLecture: heardKoreanLecture(weekTasks, week.start), reflection }
        : null,
    study,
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

  // 다른 앱에서 돌아오면 공부 시간과 서버 시각을 다시 받음 (휴대폰이 잠든 동안 멈춘 시계를 맞춤)
  const refreshStudy = useCallback(async (today: DateString) => {
    const study = await loadStudy(today)
    if (study) setData((d) => (d?.today === today ? { ...d, study } : d))
  }, [])
  useEffect(() => {
    if (!loadedDay) return
    const onVisible = () => document.visibilityState === 'visible' && refreshStudy(loadedDay)
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [loadedDay, refreshStudy])

  // 저장하는 동안 버튼을 잠가서 두 번 눌리지 않게
  const [busy, setBusy] = useState(false)
  const promptRef = useRef<HTMLDivElement>(null)

  /** 저장 → 공부 시간 다시 불러오기. 체크가 바뀌는 일은 화면부터 바꾸고, 실패하면 되돌림 */
  async function act(save: () => Promise<void>, check?: { taskId: number; done: boolean }) {
    if (!data || busy) return
    const flip = (done: boolean) =>
      check &&
      setData((d) =>
        d && {
          ...d,
          todayTasks: d.todayTasks.map((t) => (t.id === check.taskId ? { ...t, done } : t)),
        },
      )
    setBusy(true)
    flip(check?.done ?? false)
    try {
      await save()
      setError(null)
    } catch (e) {
      flip(!check?.done)
      setError((e as Error).message)
    }
    await refreshStudy(data.today)
    setBusy(false)
  }

  /** 돌아보기 저장 + 복습 체크. 아무것도 안 골랐으면 체크만. 실패하면 카드가 오류를 보여 줌 */
  async function saveReview(draft: WeeklyReflection | null) {
    if (!data?.review) return
    const week = weekRange(data.today).start
    const values = draft && { ...draft, note: draft.note?.trim() || null }
    const save = values && (data.review.reflection?.saved || !isEmptyReflection(values))
    if (save) await saveReflection(week, values)
    if (!data.review.done) await setWeeklyReviewDone(week, true, data.today)
    setData((d) => {
      if (!d?.review) return d
      const reflection = d.review.reflection && save ? { ...d.review.reflection, saved: values } : d.review.reflection
      return { ...d, review: { ...d.review, done: true, reflection } }
    })
  }

  /** 복습 체크만 풂. 고른 답은 남음 */
  async function undoReview() {
    if (!data?.review) return
    await setWeeklyReviewDone(weekRange(data.today).start, false, data.today)
    setData((d) => d && { ...d, review: d.review && { ...d.review, done: false } })
  }

  if (!data) {
    return (
      <section className="flex flex-col gap-4">
        <TestDateBanner />
        {error ? <ErrorBox message={error} onRetry={reload} /> : <p className="text-ink-2">불러오는 중…</p>}
      </section>
    )
  }

  const { today, dday, todayTasks, otherWeekTasks, startedCount, review, study } = data
  const now = study?.now() ?? 0
  const running = study?.sessions.find((s) => s.ended_at === null)
  const mustAnswer = running !== undefined && needsAnswer(running, now)
  // 켜 둔 채 아침 6시가 지나 이월됐거나 책 시작을 취소해서, 오늘 목록에 맞는 할 일이 없는 경우
  const runningTask = running && todayTasks.find((t) => t.id === running.task_id && !t.done)
  const studiedToday = study ? totalMinutes(onDate(study.sessions, today), now) : null

  /** 2시간 넘게 켜 둔 게 있으면 먼저 답하게 위로 데려감 */
  function askFirst() {
    if (mustAnswer) promptRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    return mustAnswer
  }

  const row = (task: DailyTaskWithBook) => (
    <TaskRow
      key={task.id}
      task={task}
      today={today}
      showMemo={memoTaskIds.has(task.id)}
      sessions={study && study.sessions.filter((s) => s.task_id === task.id)}
      now={now}
      busy={busy}
      onStart={() => askFirst() || act(() => startStudy(task.id))}
      onPause={() => running && (askFirst() || act(() => pauseStudy(running.id)))}
      onFinish={() =>
        (task.id === running?.task_id && askFirst()) ||
        act(() => (study ? finishStudy(task.id) : setTaskDone(task.id, true)), { taskId: task.id, done: true })
      }
      onUndo={() => act(() => setTaskDone(task.id, false), { taskId: task.id, done: false })}
    />
  )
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
          {studiedToday !== null && (
            <p className="mt-2 text-caption text-ink-2">
              오늘 공부 시간 <b className="text-body font-semibold text-ink tabular-nums">{formatMinutes(studiedToday)}</b>
            </p>
          )}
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

      {running && (mustAnswer || !runningTask) && (
        <div ref={promptRef}>
          <StudyPrompt
            key={running.id}
            session={running}
            now={now}
            mustAnswer={mustAnswer}
            busy={busy}
            onStill={() => act(() => confirmStudy(running.id))}
            onPause={() => act(() => pauseStudy(running.id))}
            onFixEnd={(endedAt) => act(() => fixStudyEnd(running.id, endedAt))}
          />
        </div>
      )}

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
      {review && (
        // key: 못 불러왔던 돌아보기를 다시 불러오면 저장된 답으로 새로 시작 (빈 답으로 덮어쓰지 않게)
        <WeeklyReviewCard
          key={`${today}-${review.reflection !== null}`}
          {...review}
          onSave={saveReview}
          onUndo={undoReview}
        />
      )}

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
              {carried.map(row)}
            </TaskGroup>
          )}
          {fresh.length > 0 && (
            <TaskGroup title={carried.length > 0 ? '오늘 분량' : undefined}>
              {fresh.map(row)}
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

function ddayLabel(dday: number | null) {
  if (dday === null) return '-'
  if (dday === 0) return 'D-DAY'
  return dday > 0 ? `D-${dday}` : `D+${-dday}`
}
