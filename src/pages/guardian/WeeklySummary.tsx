import { useCallback, useEffect, useState } from 'react'
import Card from '../../components/Card'
import ErrorBox from '../../components/ErrorBox'
import { addDays, appToday, diffDays, formatKoreanDate, formatShortDate, weekRange } from '../../lib/date'
import {
  fetchBookStatuses,
  fetchDailyTasks,
  fetchLongCarried,
  fetchMockExams,
  fetchPhases,
  fetchStudyNotes,
  fetchTargetGrades,
  findCurrentPhase,
  type LongCarriedBook,
} from '../../lib/data'
import { EXAM_SUBJECTS, withUnit } from '../../lib/subjects'
import { subjectVar } from '../../lib/theme'
import { CheckIcon, LockIcon } from '../../components/icons'
import ProgressRing from '../../components/ProgressRing'
import SubjectTag from '../../components/SubjectTag'
import {
  summarizeWeek,
  TARGET_COMPLETION_RATE,
  TARGET_STUDY_DAYS,
  weekHighlights,
  type WeekSummary,
} from '../../lib/summary'
import type {
  BookStatus,
  DailyTaskWithBook,
  ExamSubject,
  MockExamWithScores,
  Phase,
} from '../../types'
import ReadingCard from './ReadingCard'
import ReflectionCard from './ReflectionCard'
import ReviewStatusCard from './ReviewStatusCard'
import StudyNotesCard from './StudyNotesCard'
import WeekendReviewCard from './WeekendReviewCard'
import StudyTimeCard from './StudyTimeCard'
import { reviewRanges } from '../../lib/review'
import { WEEKEND_REVIEW_FROM } from '../../lib/weekendReview'

type Base = {
  phases: Phase[]
  books: BookStatus[]
  exams: MockExamWithScores[]
  targets: Partial<Record<ExamSubject, number>>
  longCarried: LongCarriedBook[]
}

/** 보호자 화면: 읽기 전용 주간 요약 (PC·휴대폰 모두) */
export default function WeeklySummary() {
  const thisWeekStart = weekRange(appToday()).start
  const [weekStart, setWeekStart] = useState(thisWeekStart)
  const [base, setBase] = useState<Base | null>(null)
  const [tasks, setTasks] = useState<{ week: string; list: DailyTaskWithBook[]; notes: Map<number, string> | null } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadBase = useCallback(() => {
    Promise.all([
      fetchPhases(),
      fetchBookStatuses(),
      fetchMockExams(),
      fetchTargetGrades(),
      fetchLongCarried(appToday()),
    ])
      .then(([phases, books, exams, targets, longCarried]) => {
        setBase({ phases, books, exams, targets, longCarried })
        setError(null)
      })
      .catch((e: Error) => setError(e.message))
  }, [])
  useEffect(loadBase, [loadBase])

  // 주를 바꿀 때마다(또는 '다시 시도'를 누르면) 그 주의 할 일을 불러옴
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let cancelled = false
    const weekEnd = addDays(weekStart, 6)
    // 한 줄 기록을 못 불러와도 나머지 요약은 그대로 보임
    const notesOrNull = fetchStudyNotes(weekStart, weekEnd).catch((e: Error) => {
      console.error(e.message)
      return null
    })
    Promise.all([fetchDailyTasks(weekStart, weekEnd), notesOrNull])
      .then(([list, notes]) => !cancelled && setTasks({ week: weekStart, list, notes }))
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [weekStart, retry])

  const weekTasks = tasks?.week === weekStart ? tasks.list : null
  const notes = tasks?.week === weekStart ? tasks.notes : null
  const isThisWeek = weekStart === thisWeekStart

  return (
    <div>
      {/* 이월 3일 이상 쌓인 교재 */}
      {base && base.longCarried.length > 0 && (
        <div role="alert" className="mt-6 rounded-xl border-2 border-warn bg-warn-soft p-4 md:p-5">
          <p className="flex items-center gap-2 text-body font-bold text-warn-ink">
            <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-warn text-caption font-bold text-white">
              !
            </span>
            이월 3일 이상 쌓인 교재가 있어요
          </p>
          <ul className="mt-2 flex flex-col gap-1 pl-8">
            {base.longCarried.map((b) => (
              <li key={b.title} className="flex flex-wrap items-center gap-x-2 text-caption text-ink">
                <SubjectTag subject={b.subject} plain />
                <span className="font-medium">{b.title}</span>
                <span className="font-semibold text-warn-ink">{b.days}일째</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 주 넘기기 */}
      <nav className="mt-6 flex items-center justify-between rounded-xl border border-outline bg-card p-1.5">
        <button
          onClick={() => setWeekStart(addDays(weekStart, -7))}
          className="min-h-11 rounded-2xl px-4 text-caption font-medium text-ink active:bg-fill"
        >
          ‹ 지난 주
        </button>
        <div className="text-center">
          <p className="text-body font-semibold">{isThisWeek ? '이번 주' : weekLabel(weekStart, thisWeekStart)}</p>
          <p className="text-caption text-ink-2">
            {formatShortDate(weekStart)} ~ {formatShortDate(addDays(weekStart, 6))}
          </p>
        </div>
        <button
          onClick={() => setWeekStart(addDays(weekStart, 7))}
          disabled={isThisWeek}
          className="min-h-11 rounded-2xl px-4 text-caption font-medium text-ink active:bg-fill disabled:opacity-30"
        >
          다음 주 ›
        </button>
      </nav>

      {error && (
        <div className="mt-4">
          <ErrorBox
            message={error}
            onRetry={() => {
              loadBase()
              setRetry((n) => n + 1)
            }}
          />
        </div>
      )}

      {!base || !weekTasks ? (
        <p className="mt-6 text-ink-2">불러오는 중…</p>
      ) : (
        <>
          <div className="mt-3">
            {addDays(weekStart, 5) >= WEEKEND_REVIEW_FROM ? (
              <WeekendReviewCard weekStart={weekStart} />
            ) : (
              <ReviewStatusCard weekStart={weekStart} hasStudied={reviewRanges(weekTasks, weekStart).length > 0} />
            )}
          </div>
          <div className="mt-3">
            <ReflectionCard weekStart={weekStart} />
          </div>
          <div className="mt-3">
            <StudyTimeCard weekStart={weekStart} isThisWeek={isThisWeek} tasks={weekTasks} notes={notes ?? new Map()} />
          </div>
          <div className="mt-3">
            <StudyNotesCard tasks={weekTasks} notes={notes} />
          </div>
          <WeekContent base={base} summary={summarizeWeek(weekTasks, weekStart)} weekStart={weekStart} />
        </>
      )}
    </div>
  )
}

function WeekContent({ base, summary, weekStart }: { base: Base; summary: WeekSummary; weekStart: string }) {
  const highlights = weekHighlights(summary)
  return (
    <div className="mt-3 grid gap-3 md:grid-cols-2">
      <CompletionCard summary={summary} />
      <StudyDaysCard summary={summary} weekStart={weekStart} />

      <Card title="이번 주 잘한 점">
        {highlights.length === 0 ? (
          <p className="text-body text-ink-2">이번 주는 아직 끝낸 공부 기록이 없어요.</p>
        ) : (
          <ul className="flex flex-col gap-3 text-body">
            {highlights.map((line) => (
              <li key={line} className="flex gap-2.5">
                <span aria-hidden className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-ok-soft text-ok">
                  <CheckIcon className="size-3.5" />
                </span>
                {line}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <RecentExamCard exams={base.exams} targets={base.targets} />

      <div className="md:col-span-2">
        <StartedBooksCard books={base.books} />
      </div>

      <div className="md:col-span-2">
        <ReadingCard />
      </div>

      <div className="md:col-span-2">
        <PhaseProgressCard phases={base.phases} books={base.books} />
      </div>
    </div>
  )
}

/** 학생이 교재 탭에서 '시작하기'를 누른 책 (아직 못 끝냈고, 앞 책 때문에 잠기지 않은 것) */
function StartedBooksCard({ books }: { books: BookStatus[] }) {
  const started = books.filter((b) => b.started && b.unlocked && b.completed < b.total)
  return (
    <Card title="진행 중인 교재" aside={`${started.length}권`}>
      {started.length === 0 ? (
        <p className="text-body text-ink-2">아직 시작한 교재가 없어요. 학생이 교재 탭에서 '시작하기'를 누르면 여기에 나와요.</p>
      ) : (
        <ul className="grid gap-2.5 md:grid-cols-2">
          {started.map((b) => (
            <li key={b.id} className="flex items-center gap-3 rounded-xl border border-outline px-3.5 py-3">
              <div className="min-w-0 flex-1">
                <SubjectTag subject={b.subject} plain />
                <p className="mt-0.5 text-body leading-snug font-medium">{b.title}</p>
              </div>
              <span className="shrink-0 text-caption text-ink-2 tabular-nums">
                {b.completed} / {withUnit(b.total, b.unit)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/** 목표 대비 상태 문구 (색만으로 구분하지 않게 글자로도 표시) */
function GoalStatus({ met, text }: { met: boolean; text: string }) {
  return (
    <p className={`mt-3 flex items-center gap-1.5 text-caption ${met ? 'font-semibold text-ok' : 'text-ink-2'}`}>
      {met && <CheckIcon className="size-4" />}
      {text}
    </p>
  )
}

function CompletionCard({ summary }: { summary: WeekSummary }) {
  const met = summary.rate >= TARGET_COMPLETION_RATE
  return (
    <Card title="계획 완료율" aside={`목표 ${TARGET_COMPLETION_RATE}%`}>
      <div className="flex items-center gap-5">
        <ProgressRing percent={summary.rate} color={met ? 'var(--ok)' : 'var(--main)'}>
          <span className="text-title leading-none">{summary.rate}%</span>
        </ProgressRing>
        <div>
          <p className="text-num">
            {summary.done}
            <span className="text-body font-medium text-ink-2"> / {summary.total}개</span>
          </p>
          <p className="mt-1 text-caption text-ink-2">할 일 중 끝낸 개수</p>
        </div>
      </div>
      <GoalStatus
        met={met}
        text={
          summary.total === 0
            ? '이 주에는 계획된 할 일이 없어요'
            : met
              ? '목표를 달성했어요'
              : `목표까지 ${TARGET_COMPLETION_RATE - summary.rate}%p 남았어요`
        }
      />
    </Card>
  )
}

function StudyDaysCard({ summary, weekStart }: { summary: WeekSummary; weekStart: string }) {
  const met = summary.studyDays >= TARGET_STUDY_DAYS
  return (
    <Card title="공부한 날" aside={`목표 ${TARGET_STUDY_DAYS}일`}>
      <p className="text-num">
        {summary.studyDays}
        <span className="text-body font-medium text-ink-2">일 / 7일</span>
      </p>
      <ol className="mt-4 grid grid-cols-7 gap-1.5">
        {summary.studiedByDay.map((studied, i) => (
          <li key={i} className="flex flex-col items-center gap-1">
            <span
              className={`flex aspect-square w-full max-w-12 items-center justify-center rounded-xl ${
                studied ? 'bg-main-btn text-white' : 'bg-fill text-ink-3'
              }`}
              title={formatKoreanDate(addDays(weekStart, i))}
            >
              {studied && <CheckIcon className="size-4" />}
            </span>
            <span className="text-caption text-ink-2">{'월화수목금토일'[i]}</span>
          </li>
        ))}
      </ol>
      <GoalStatus
        met={met}
        text={met ? '목표를 달성했어요' : `목표까지 ${TARGET_STUDY_DAYS - summary.studyDays}일 남았어요`}
      />
    </Card>
  )
}

function RecentExamCard({
  exams,
  targets,
}: {
  exams: MockExamWithScores[]
  targets: Partial<Record<ExamSubject, number>>
}) {
  const latest = [...exams].sort((a, b) => b.exam_date.localeCompare(a.exam_date))[0]
  return (
    <Card title="최근 모의고사" aside={latest && `${latest.name} · ${formatShortDate(latest.exam_date)}`}>
      {!latest ? (
        <p className="text-body text-ink-2">아직 입력된 모의고사가 없어요.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-2">
          {EXAM_SUBJECTS.map((subject) => {
            const grade = latest.scores.find((s) => s.subject === subject)?.grade ?? null
            const target = targets[subject]
            const met = grade !== null && target !== undefined && grade <= target
            return (
              <li key={subject} className="rounded-2xl bg-fill p-3 text-center">
                <SubjectTag subject={subject} plain />
                <p className="mt-1 text-title tabular-nums">
                  {grade !== null ? grade : '-'}
                  {grade !== null && <span className="text-caption font-medium text-ink-2">등급</span>}
                </p>
                <p className={`text-caption ${met ? 'font-semibold text-ok' : 'text-ink-3'}`}>
                  {target !== undefined ? `목표 ${target}${met ? ' 달성' : ''}` : '목표 없음'}
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

function PhaseProgressCard({ phases, books }: { phases: Phase[]; books: BookStatus[] }) {
  const current = findCurrentPhase(phases, appToday())
  if (!current) return <Card title="현재 단계">단계 정보가 없어요.</Card>
  // 현재 단계 교재 + 지난 단계에서 아직 못 끝낸 교재
  const phaseOrder = new Map(phases.map((p) => [p.id, p.sort_order]))
  const shown = books.filter((b) => {
    const order = phaseOrder.get(b.phase_id) ?? 0
    return order === current.sort_order || (order < current.sort_order && b.completed < b.total)
  })
  return (
    <Card title={`현재 단계: ${current.name}`} aside="진도는 지금 기준">
      <p className="-mt-2 text-caption text-ink-2">
        {formatShortDate(current.start_date)} ~ {formatShortDate(current.end_date)}
      </p>
      <p className="mt-1 text-body text-ink-2">{current.goal}</p>
      <ul className="mt-5 grid gap-x-8 gap-y-4 md:grid-cols-2">
        {shown.map((b) => {
          const percent = Math.round((b.completed / b.total) * 100)
          return (
            <li key={b.id} className={b.unlocked ? '' : 'opacity-50'}>
              <div className="flex items-center gap-2">
                <SubjectTag subject={b.subject} plain />
                <span className="ml-auto shrink-0 text-caption font-semibold tabular-nums">{percent}%</span>
              </div>
              <p className="mt-1 flex items-center gap-1 text-body font-medium">
                {!b.unlocked && (
                  <span className="shrink-0 text-ink-3" aria-label="잠김">
                    <LockIcon />
                  </span>
                )}
                <span className="min-w-0 leading-snug">{b.title}</span>
              </p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-fill">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${percent}%`, background: b.completed >= b.total ? 'var(--ok)' : subjectVar(b.subject) }}
                />
              </div>
              <p className="mt-1 text-caption text-ink-3">
                {b.completed} / {withUnit(b.total, b.unit)}
                {b.completed < b.total && (!b.started ? ' · 아직 시작 전' : b.unlocked ? ' · 진행 중' : ' · 대기 중 (앞 책을 끝내면 열려요)')}
                {(phaseOrder.get(b.phase_id) ?? 0) < current.sort_order && ' · 지난 단계 교재'}
              </p>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

function weekLabel(weekStart: string, thisWeekStart: string) {
  const weeksAgo = Math.round(diffDays(weekStart, thisWeekStart) / 7)
  return weeksAgo === 1 ? '지난 주' : `${weeksAgo}주 전`
}
