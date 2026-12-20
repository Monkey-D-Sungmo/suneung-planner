// DB에서 학습 데이터를 불러오고 고치는 함수 모음.
// RLS 덕분에 학생은 자기 데이터, 보호자는 연결된 학생 데이터만 받습니다.
// 실패하면 에러를 던지므로, 쓰는 쪽에서 try/catch 로 메시지를 보여 주세요.

import type {
  Book,
  BookStatus,
  DailyTaskWithBook,
  DateString,
  MockExamWithScores,
  Phase,
} from '../types'
import { appToday, diffDays } from './date'
import { supabase } from './supabase'

export { todayString } from './date'

const BOOK_COLUMNS =
  'id, student_id, phase_id, subject, title, total, unit, completed, sort_order, optional'

/** 학습 단계 전체 (순서대로) */
export async function fetchPhases(): Promise<Phase[]> {
  const { data, error } = await supabase
    .from('phases')
    .select('id, student_id, name, start_date, end_date, goal, sort_order')
    .order('sort_order')
  if (error) throw new Error(`단계를 불러오지 못했습니다: ${error.message}`)
  return data as Phase[]
}

/** 교재 전체, phaseId 를 주면 그 단계 교재만 (순서대로) */
export async function fetchBooks(phaseId?: number): Promise<Book[]> {
  let query = supabase.from('books').select(BOOK_COLUMNS).order('sort_order')
  if (phaseId !== undefined) query = query.eq('phase_id', phaseId)
  const { data, error } = await query
  if (error) throw new Error(`교재를 불러오지 못했습니다: ${error.message}`)
  return data as Book[]
}

/** 교재 전체 + 잠금 여부 (같은 과목에서 앞 필수 교재를 끝내야 열림) */
export async function fetchBookStatuses(): Promise<BookStatus[]> {
  const { data, error } = await supabase
    .from('book_status')
    .select(`${BOOK_COLUMNS}, unlocked`)
    .order('sort_order')
  if (error) throw new Error(`교재를 불러오지 못했습니다: ${error.message}`)
  return data as BookStatus[]
}

/** from ~ to (양 끝 포함) 기간의 할 일, 교재 정보 포함. to 를 생략하면 from 하루만 */
export async function fetchDailyTasks(
  from: DateString,
  to: DateString = from,
): Promise<DailyTaskWithBook[]> {
  const { data, error } = await supabase
    .from('daily_tasks')
    .select(
      'id, student_id, task_date, book_id, amount, done, carried_over, planned_date, book:books(id, title, subject, unit, sort_order)',
    )
    .gte('task_date', from)
    .lte('task_date', to)
    .order('task_date')
    .order('id')
  if (error) throw new Error(`할 일을 불러오지 못했습니다: ${error.message}`)
  return data as unknown as DailyTaskWithBook[]
}

/** 그날 할 일 만들기: 못 한 일 이월 + 열린 교재마다 하루 분량 (학생만, 여러 번 불러도 안전) */
export async function generateDailyTasks(date: DateString): Promise<void> {
  const { error } = await supabase.rpc('generate_daily_tasks', { p_date: date })
  if (error) throw new Error(`오늘 할 일을 만들지 못했습니다: ${error.message}`)
}

/** 할 일 체크/해제. 교재 완료량도 함께 바뀜 */
export async function setTaskDone(taskId: number, done: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_task_done', { p_task_id: taskId, p_done: done })
  if (error) throw new Error(`저장하지 못했습니다: ${error.message}`)
}

/** 모의고사 회차 전체 (날짜순) + 과목별 점수 */
export async function fetchMockExams(): Promise<MockExamWithScores[]> {
  const { data, error } = await supabase
    .from('mock_exams')
    .select(
      'id, student_id, name, exam_date, scores:exam_scores(id, student_id, mock_exam_id, subject, raw_score, grade, percentile)',
    )
    .order('exam_date')
  if (error) throw new Error(`모의고사를 불러오지 못했습니다: ${error.message}`)
  return data as unknown as MockExamWithScores[]
}

/** 주어진 날짜가 속한 단계. 기간 밖이면 가장 가까운 단계(시작 전 → 첫 단계, 끝난 뒤 → 마지막 단계) */
export function findCurrentPhase(phases: Phase[], date: DateString = appToday()): Phase | null {
  if (phases.length === 0) return null
  const sorted = [...phases].sort((a, b) => a.start_date.localeCompare(b.start_date))
  const inside = sorted.find((p) => p.start_date <= date && date <= p.end_date)
  if (inside) return inside
  const next = sorted.find((p) => date < p.start_date)
  return next ?? sorted[sorted.length - 1]
}

/** 수능일 = 마지막 단계의 종료일 */
export function examDay(phases: Phase[]): DateString | null {
  if (phases.length === 0) return null
  return phases.reduce((last, p) => (p.end_date > last.end_date ? p : last)).end_date
}

/** 이월이 며칠째인지 (처음 계획된 날부터 오늘까지) */
export function carriedDays(task: { planned_date: DateString }, today: DateString): number {
  return diffDays(task.planned_date, today)
}

/** 이월이 이 일수 이상 쌓이면 하루 분량을 줄이자고 안내 */
export const CARRY_WARNING_DAYS = 3
