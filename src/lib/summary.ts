// 보호자 주간 요약 계산 (화면과 분리해 둔 순수 함수)
import type { DailyTaskWithBook, DateString, Subject } from '../types'
import { addDays } from './date'

export const TARGET_COMPLETION_RATE = 70 // %
export const TARGET_STUDY_DAYS = 5 // 일

export type WeekSummary = {
  total: number
  done: number
  /** 0~100 */
  rate: number
  /** 월~일 7칸: 그날 하나라도 끝냈으면 true */
  studiedByDay: boolean[]
  studyDays: number
  /** 이번 주 안에서 가장 길게 이어서 공부한 날 수 */
  longestStreak: number
  /** 끝낸 할 일이 가장 많은 과목들 (같으면 여러 개) */
  topSubjects: Subject[]
  topSubjectCount: number
}

export function summarizeWeek(tasks: DailyTaskWithBook[], weekStart: DateString): WeekSummary {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const inWeek = tasks.filter((t) => days.includes(t.task_date))
  const doneTasks = inWeek.filter((t) => t.done)

  const studiedByDay = days.map((d) => doneTasks.some((t) => t.task_date === d))

  let longestStreak = 0
  let run = 0
  for (const studied of studiedByDay) {
    run = studied ? run + 1 : 0
    longestStreak = Math.max(longestStreak, run)
  }

  const bySubject = new Map<Subject, number>()
  for (const t of doneTasks) bySubject.set(t.book.subject, (bySubject.get(t.book.subject) ?? 0) + 1)
  const topSubjectCount = Math.max(0, ...bySubject.values())
  const topSubjects = [...bySubject.entries()]
    .filter(([, n]) => n === topSubjectCount && n > 0)
    .map(([s]) => s)

  return {
    total: inWeek.length,
    done: doneTasks.length,
    rate: inWeek.length ? Math.round((doneTasks.length / inWeek.length) * 100) : 0,
    studiedByDay,
    studyDays: studiedByDay.filter(Boolean).length,
    longestStreak,
    topSubjects,
    topSubjectCount,
  }
}

/** '이번 주 잘한 점' 문장들 (데이터에서 자동으로) */
export function weekHighlights(s: WeekSummary): string[] {
  const lines: string[] = []
  if (s.topSubjects.length > 0)
    lines.push(`${s.topSubjects.join('·')} 공부를 가장 많이 끝냈어요 (${s.topSubjectCount}개)`)
  if (s.longestStreak >= 2) lines.push(`${s.longestStreak}일 연속으로 공부했어요`)
  if (s.total > 0 && s.rate >= TARGET_COMPLETION_RATE) lines.push(`계획 완료율 목표(${TARGET_COMPLETION_RATE}%)를 넘었어요`)
  if (s.studyDays >= TARGET_STUDY_DAYS) lines.push(`공부한 날 목표(${TARGET_STUDY_DAYS}일)를 채웠어요`)
  return lines
}
