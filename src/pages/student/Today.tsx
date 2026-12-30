import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import ErrorBox from '../../components/ErrorBox'
import type { ManualTime } from '../../components/FinishForm'
import Notice from '../../components/Notice'
import ProgressRing from '../../components/ProgressRing'
import ReadingLine from '../../components/ReadingLine'
import StudyGuide from '../../components/StudyGuide'
import StudyPrompt from '../../components/StudyPrompt'
import TaskRow from '../../components/TaskRow'
import TestDateBanner from '../../components/TestDateBanner'
import WeeklyReviewCard from '../../components/WeeklyReviewCard'
import { appToday, diffDays, formatKoreanDate, weekRange } from '../../lib/date'
import {
  CARRY_WARNING_DAYS,
  carriedDays,
  completeManually,
  completeStudy,
  confirmStudy,
  countStartedBooks,
  examDay,
  fetchDailyTasks,
  fetchPhases,
  fetchReflection,
  fetchStudyToday,
  fetchWeeklyReviewDone,
  fixStudyEnd,
  generateDailyTasks,
  leaveStudy,
  pauseStudy,
  saveReflection,
  setWeeklyReviewDone,
  startStudy,
  type StudyToday,
  undoTask,
} from '../../lib/data'
import { isEmptyReflection } from '../../lib/reflection'
import { isOtOnly } from '../../lib/plan'
import { heardKoreanLecture, isSunday, reviewRanges, type ReviewSubject } from '../../lib/review'
import { countedMinutes, formatMinutes, needsAnswer, onDate, taskSessions, totalMinutes } from '../../lib/study'
import { useAppToday } from '../../lib/useAppToday'
import type { DailyTask, DailyTaskWithBook, DateString, WeeklyReflection } from '../../types'
import { btnPrimary, leaveButtonId, taskElementId } from '../../lib/ui'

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
  /** 오늘 공부 시간 + 지금 하는 할 일. 못 불러왔으면 null (할 일은 보이지만 시작·완료는 못 함) */
  study: StudyToday | null
}

/** 공부 시간을 못 불러와도 오늘 할 일은 그대로 보이게 */
const loadStudy = (today: DateString, todayTasks: DailyTask[]) =>
  // 이월된 할 일은 처음 계획한 날부터의 공부 시간도 합침
  fetchStudyToday(today, todayTasks.reduce((min, t) => (t.planned_date < min ? t.planned_date : min), today)).catch((e: Error) => {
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
  const [phases, weekTasks, startedCount] = await Promise.all([
    fetchPhases(),
    fetchDailyTasks(week.start, week.end),
    countStartedBooks(),
  ])
  const todayTasks = sortTasks(weekTasks.filter((t) => t.task_date === today))
  const study = await loadStudy(today, todayTasks)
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
    todayTasks,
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
  const todayTasksRef = useRef<DailyTask[]>([])
  useEffect(() => {
    todayTasksRef.current = data?.todayTasks ?? []
  }, [data?.todayTasks])
  const refreshStudy = useCallback(async (today: DateString) => {
    const study = await loadStudy(today, todayTasksRef.current)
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
  /** 화면 가운데 띄우는 한마디 */
  const [notice, setNotice] = useState<string | null>(null)
  /** 잠긴 버튼을 눌러서 데려온 할 일 (잠깐 강조) */
  const [highlightId, setHighlightId] = useState<number | null>(null)
  useEffect(() => {
    if (highlightId === null) return
    const timer = setTimeout(() => setHighlightId(null), 2000)
    return () => clearTimeout(timer)
  }, [highlightId])
  const promptRef = useRef<HTMLDivElement>(null)

  /** 저장 → 공부 시간 다시 불러오기. 실패하면 안내 글을 돌려줌 */
  async function save(run: () => Promise<void>, check?: { taskId: number; done: boolean }): Promise<string | null> {
    if (!data || busy) return '저장하는 중이에요. 잠시 뒤에 다시 눌러 주세요'
    setBusy(true)
    let failed: string | null = null
    try {
      await run()
      setError(null)
      if (check)
        setData(
          (d) =>
            d && {
              ...d,
              todayTasks: d.todayTasks.map((t) => (t.id === check.taskId ? { ...t, done: check.done } : t)),
            },
        )
    } catch (e) {
      failed = (e as Error).message
    }
    await refreshStudy(data.today)
    setBusy(false)
    return failed
  }

  /** 버튼 하나로 끝나는 일: 실패하면 화면 위 오류 상자에 */
  async function act(run: () => Promise<void>, check?: { taskId: number; done: boolean }) {
    const failed = await save(run, check)
    if (failed) setError(failed)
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
  // 켜 둔 채 아침 6시가 지나 이월됐거나 책 시작을 취소하면 맞는 할 일이 없음 → 잠그지 않음
  const runningTask = running && todayTasks.find((t) => t.id === running.task_id && !t.done)
  // 지금 하는 할 일 (멈춤 포함). 있으면 나머지는 잠김
  const current = runningTask ?? todayTasks.find((t) => t.id === study?.lockedTaskId && !t.done)
  const studiedToday = study ? totalMinutes(onDate(study.sessions, today), now) : null

  /** 지금 하는 할 일을 2시간 넘게 켜 뒀으면 먼저 답하게 위로 데려감 */
  function askFirst() {
    const ask = mustAnswer && runningTask !== undefined
    if (ask) promptRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    return ask
  }

  /** 잠긴 버튼: 지금 하는 할 일로 데려가 '나중에 이어서'를 누를 수 있게 */
  function goToCurrent() {
    if (!current) return
    document.getElementById(taskElementId(current.id))?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    document.getElementById(leaveButtonId(current.id))?.focus({ preventScroll: true })
    setHighlightId(current.id)
  }

  const row = (task: DailyTaskWithBook) => {
    const sessions = study && taskSessions(study.sessions, task)
    // 누르는 순간의 서버 시각으로 다시 계산 (화면은 30초마다 다시 그려짐)
    const minMinutes = study && (isOtOnly(task) ? study.minMinutesOt : study.minMinutes)
    const enough = (extraMinutes = 0) =>
      study !== null &&
      minMinutes !== null &&
      countedMinutes(taskSessions(study.sessions, task), study.now()) + extraMinutes >= minMinutes
    const tooShort = `${minMinutes}분도 안 걸린다는 게 말이냐!!`
    const check = { taskId: task.id, done: true }
    return (
      <TaskRow
        key={task.id}
        task={task}
        today={today}
        showMemo={memoTaskIds.has(task.id)}
        sessions={sessions}
        now={now}
        busy={busy}
        current={task === current}
        lockedBy={current && task !== current ? current.book.subject : null}
        highlight={task.id === highlightId}
        canFinish={enough()}
        note={study?.notes.get(task.id) ?? ''}
        onStart={() => act(() => startStudy(task.id))}
        onPause={() => running && (askFirst() || act(() => pauseStudy(running.id)))}
        onLeave={() => askFirst() || act(() => leaveStudy(task.id))}
        onLocked={goToCurrent}
        onUndo={() => act(() => undoTask(task.id), { taskId: task.id, done: false })}
        allowForm={(kind) => {
          if (task === current && askFirst()) return false
          if (kind === 'manual' && study?.manualUsed) setNotice('오늘은 이미 썼어요. 시작부터 눌러 주세요')
          else if (kind === 'note' && !enough()) setNotice(tooShort)
          else return true
          return false
        }}
        onSubmit={async (note: string, time: ManualTime | null) => {
          if (!time) return save(() => completeStudy(task.id, note), check)
          if (study && time.end > study.now()) return '아직 오지 않은 시각은 적을 수 없어요'
          if (!enough((time.end - time.start) / 60000)) {
            setNotice(tooShort)
            return tooShort
          }
          return save(() => completeManually(task.id, time.start, time.end, note), check)
        }}
      />
    )
  }
  const weekTasks = [...otherWeekTasks, ...todayTasks]
  const weekDone = weekTasks.filter((t) => t.done).length
  const weekRate = weekTasks.length ? Math.round((weekDone / weekTasks.length) * 100) : 0
  const todayDone = todayTasks.filter((t) => t.done).length
  const allDone = todayTasks.length > 0 && todayDone === todayTasks.length

  const carried = todayTasks.filter((t) => t.carried_over)
  const fresh = todayTasks.filter((t) => !t.carried_over)
  // 같은 책이 두 줄(이월 + 오늘 분량)이면 메모는 아직 안 한 첫 줄에만 (OT 만 있는 줄은 안내가 달라서 따로)
  const memoTaskIds = new Set(
    todayTasks
      .filter((t) => t === todayTasks.find((o) => o.book_id === t.book_id && !o.done && isOtOnly(o) === isOtOnly(t)))
      .map((t) => t.id),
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
        {/* 응원 문구: 오늘 할 일을 다 끝내면 아래 안내 문구가 축하로 바뀜 */}
        {!allDone && <p className="mb-1 text-body font-semibold text-main">훈아 넌 할 수 있어!!</p>}
        <div className="flex items-baseline justify-between">
          <h1 className="text-title">오늘 할 일</h1>
          <p className="text-caption text-ink-2">
            <b className="text-ink">{todayDone}</b> / {todayTasks.length} 완료
          </p>
        </div>
      </div>

      {error && <ErrorBox message={error} onRetry={reload} />}
      {!study && !error && (
        <ErrorBox message="공부 시간을 불러오지 못해서 지금은 시작·완료를 할 수 없어요." onRetry={reload} />
      )}

      {running && (mustAnswer || !runningTask) && (
        <div ref={promptRef}>
          <StudyPrompt
            key={running.id}
            session={running}
            now={now}
            mustAnswer={mustAnswer}
            orphan={!runningTask}
            busy={busy}
            onStill={() => act(() => confirmStudy(running.id))}
            onPause={() => act(() => pauseStudy(running.id))}
            onFixEnd={(endedAt) => act(() => fixStudyEnd(running.id, endedAt))}
          />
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
          {(study || allDone) && (
            <StudyGuide
              mode={allDone ? 'done' : !current ? 'idle' : runningTask ? 'running' : 'paused'}
              subject={current?.book.subject}
            />
          )}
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
      {notice && <Notice message={notice} onClose={() => setNotice(null)} />}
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
