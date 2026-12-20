import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../auth/context'
import Card from '../../components/Card'
import ErrorBox from '../../components/ErrorBox'
import TestDateBanner from '../../components/TestDateBanner'
import { addDays, appToday, diffDays, formatKoreanDate, formatShortDate, weekRange } from '../../lib/date'
import {
  fetchBookStatuses,
  fetchDailyTasks,
  fetchMockExams,
  fetchPhases,
  fetchStudentName,
  fetchTargetGrades,
  findCurrentPhase,
} from '../../lib/data'
import { EXAM_SUBJECTS } from '../../lib/subjects'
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

type Base = {
  studentName: string | null
  phases: Phase[]
  books: BookStatus[]
  exams: MockExamWithScores[]
  targets: Partial<Record<ExamSubject, number>>
}

/** 보호자 화면: 읽기 전용 주간 요약 (PC·휴대폰 모두) */
export default function WeeklySummary() {
  const { signOut } = useAuth()
  const thisWeekStart = weekRange(appToday()).start
  const [weekStart, setWeekStart] = useState(thisWeekStart)
  const [base, setBase] = useState<Base | null>(null)
  const [tasks, setTasks] = useState<{ week: string; list: DailyTaskWithBook[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadBase = useCallback(() => {
    Promise.all([fetchStudentName(), fetchPhases(), fetchBookStatuses(), fetchMockExams(), fetchTargetGrades()])
      .then(([studentName, phases, books, exams, targets]) => {
        setBase({ studentName, phases, books, exams, targets })
        setError(null)
      })
      .catch((e: Error) => setError(e.message))
  }, [])
  useEffect(loadBase, [loadBase])

  // 주를 바꿀 때마다(또는 '다시 시도'를 누르면) 그 주의 할 일을 불러옴
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let cancelled = false
    fetchDailyTasks(weekStart, addDays(weekStart, 6))
      .then((list) => !cancelled && setTasks({ week: weekStart, list }))
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [weekStart, retry])

  const weekTasks = tasks?.week === weekStart ? tasks.list : null
  const isThisWeek = weekStart === thisWeekStart

  return (
    <div className="mx-auto min-h-dvh max-w-4xl px-4 py-6 md:px-8">
      <TestDateBanner />
      <header className="mt-2 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold md:text-2xl">
            {base?.studentName ? `${base.studentName}의 ` : ''}주간 요약
          </h1>
          <p className="mt-0.5 text-xs text-gray-500">읽기 전용 화면이에요</p>
        </div>
        <button onClick={signOut} className="shrink-0 text-sm text-gray-500 underline">
          로그아웃
        </button>
      </header>

      {/* 주 넘기기 */}
      <nav className="mt-5 flex items-center justify-between rounded-2xl bg-gray-100 p-1.5">
        <button
          onClick={() => setWeekStart(addDays(weekStart, -7))}
          className="rounded-xl px-4 py-2.5 text-sm font-medium active:bg-white"
        >
          ‹ 지난 주
        </button>
        <div className="text-center">
          <p className="text-sm font-semibold">{isThisWeek ? '이번 주' : weekLabel(weekStart, thisWeekStart)}</p>
          <p className="text-xs text-gray-500">
            {formatShortDate(weekStart)} ~ {formatShortDate(addDays(weekStart, 6))}
          </p>
        </div>
        <button
          onClick={() => setWeekStart(addDays(weekStart, 7))}
          disabled={isThisWeek}
          className="rounded-xl px-4 py-2.5 text-sm font-medium active:bg-white disabled:opacity-30"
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
        <p className="mt-6 text-gray-500">불러오는 중…</p>
      ) : (
        <WeekContent base={base} summary={summarizeWeek(weekTasks, weekStart)} weekStart={weekStart} />
      )}
    </div>
  )
}

function WeekContent({ base, summary, weekStart }: { base: Base; summary: WeekSummary; weekStart: string }) {
  const highlights = weekHighlights(summary)
  return (
    <div className="mt-4 grid gap-4 md:grid-cols-2">
      <CompletionCard summary={summary} />
      <StudyDaysCard summary={summary} weekStart={weekStart} />

      <Card title="이번 주 잘한 점">
        {highlights.length === 0 ? (
          <p className="text-sm text-gray-500">이번 주는 아직 끝낸 공부 기록이 없어요.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {highlights.map((line) => (
              <li key={line} className="flex gap-2">
                <span aria-hidden>👍</span>
                {line}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <RecentExamCard exams={base.exams} targets={base.targets} />

      <div className="md:col-span-2">
        <PhaseProgressCard phases={base.phases} books={base.books} />
      </div>
    </div>
  )
}

/** 목표 대비 상태 문구 (색만으로 구분하지 않게 글자로도 표시) */
function GoalStatus({ met, text }: { met: boolean; text: string }) {
  return (
    <p className={`mt-2 text-sm ${met ? 'font-semibold text-gray-900' : 'text-gray-500'}`}>
      {met ? '✓ ' : ''}
      {text}
    </p>
  )
}

function CompletionCard({ summary }: { summary: WeekSummary }) {
  const met = summary.rate >= TARGET_COMPLETION_RATE
  return (
    <Card title="계획 완료율" aside={`목표 ${TARGET_COMPLETION_RATE}%`}>
      <p className="text-4xl font-bold">
        {summary.rate}
        <span className="text-xl">%</span>
      </p>
      <p className="text-xs text-gray-500">
        할 일 {summary.total}개 중 {summary.done}개 완료
      </p>
      {/* 막대 + 70% 기준선 */}
      <div className="relative mt-4 mb-5">
        <div className="h-3 overflow-hidden rounded-full bg-gray-200">
          <div className="h-full rounded-full bg-blue-600" style={{ width: `${summary.rate}%` }} />
        </div>
        <div
          className="absolute -top-1 h-5 border-l-2 border-dashed border-gray-600"
          style={{ left: `${TARGET_COMPLETION_RATE}%` }}
        />
        <span
          className="absolute top-5 -translate-x-1/2 text-[11px] text-gray-600"
          style={{ left: `${TARGET_COMPLETION_RATE}%` }}
        >
          목표 {TARGET_COMPLETION_RATE}%
        </span>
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
      <p className="text-4xl font-bold">
        {summary.studyDays}
        <span className="text-xl">일</span>
        <span className="ml-1 text-base font-normal text-gray-500">/ 7일</span>
      </p>
      <ol className="mt-4 grid grid-cols-7 gap-1.5">
        {summary.studiedByDay.map((studied, i) => (
          <li key={i} className="flex flex-col items-center gap-1">
            <span
              className={`flex aspect-square w-full items-center justify-center rounded-lg text-sm ${
                studied ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-400'
              }`}
              title={formatKoreanDate(addDays(weekStart, i))}
            >
              {studied ? '✓' : ''}
            </span>
            <span className="text-[11px] text-gray-500">{'월화수목금토일'[i]}</span>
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
        <p className="text-sm text-gray-500">아직 입력된 모의고사가 없어요.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-2">
          {EXAM_SUBJECTS.map((subject) => {
            const grade = latest.scores.find((s) => s.subject === subject)?.grade ?? null
            const target = targets[subject]
            const met = grade !== null && target !== undefined && grade <= target
            return (
              <li key={subject} className="rounded-xl bg-gray-50 p-2.5 text-center">
                <p className="text-xs text-gray-500">{subject}</p>
                <p className="mt-0.5 text-xl font-bold">{grade !== null ? `${grade}등급` : '-'}</p>
                <p className="text-[11px] text-gray-500">
                  {target !== undefined ? `목표 ${target}${met ? ' ✓' : ''}` : '목표 없음'}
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
      <p className="text-xs text-gray-500">
        {formatShortDate(current.start_date)} ~ {formatShortDate(current.end_date)}
      </p>
      <p className="mt-1 text-sm">{current.goal}</p>
      <ul className="mt-4 grid gap-x-6 gap-y-3 md:grid-cols-2">
        {shown.map((b) => {
          const percent = Math.round((b.completed / b.total) * 100)
          return (
            <li key={b.id} className={b.unlocked ? '' : 'opacity-40'}>
              <div className="flex items-center gap-1.5 text-sm">
                {!b.unlocked && <span aria-label="잠김">🔒</span>}
                <span className="shrink-0 text-xs text-gray-500">{b.subject}</span>
                <span className="min-w-0 flex-1 truncate">{b.title}</span>
                <span className="shrink-0 text-xs text-gray-600">{percent}%</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-200">
                <div className="h-full rounded-full bg-blue-600" style={{ width: `${percent}%` }} />
              </div>
              <p className="mt-0.5 text-[11px] text-gray-500">
                {b.completed} / {b.total}
                {b.unit}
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
