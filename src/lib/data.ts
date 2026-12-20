// DB에서 학습 데이터를 불러오는 함수 모음.
// RLS 덕분에 학생은 자기 데이터, 보호자는 연결된 학생 데이터만 받습니다.
// 실패하면 에러를 던지므로, 쓰는 쪽에서 try/catch 로 메시지를 보여 주세요.

import type {
  Book,
  DailyTaskWithBook,
  DateString,
  MockExamWithScores,
  Phase,
} from '../types'
import { supabase } from './supabase'

/** 오늘(휴대폰 현지 시간) 날짜를 'YYYY-MM-DD' 로 */
export function todayString(now = new Date()): DateString {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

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
  let query = supabase
    .from('books')
    .select('id, student_id, phase_id, subject, title, total, unit, completed, sort_order, optional')
    .order('sort_order')
  if (phaseId !== undefined) query = query.eq('phase_id', phaseId)
  const { data, error } = await query
  if (error) throw new Error(`교재를 불러오지 못했습니다: ${error.message}`)
  return data as Book[]
}

/** from ~ to (양 끝 포함) 기간의 할 일, 교재 정보 포함. to 를 생략하면 from 하루만 */
export async function fetchDailyTasks(
  from: DateString,
  to: DateString = from,
): Promise<DailyTaskWithBook[]> {
  const { data, error } = await supabase
    .from('daily_tasks')
    .select(
      'id, student_id, task_date, book_id, amount, done, carried_over, book:books(id, title, subject, unit)',
    )
    .gte('task_date', from)
    .lte('task_date', to)
    .order('task_date')
    .order('id')
  if (error) throw new Error(`할 일을 불러오지 못했습니다: ${error.message}`)
  return data as unknown as DailyTaskWithBook[]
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
export function findCurrentPhase(phases: Phase[], date: DateString = todayString()): Phase | null {
  if (phases.length === 0) return null
  const sorted = [...phases].sort((a, b) => a.start_date.localeCompare(b.start_date))
  const inside = sorted.find((p) => p.start_date <= date && date <= p.end_date)
  if (inside) return inside
  return date < sorted[0].start_date ? sorted[0] : sorted[sorted.length - 1]
}

/** 수능일 = 마지막 단계의 종료일 */
export function examDay(phases: Phase[]): DateString | null {
  if (phases.length === 0) return null
  return phases.reduce((last, p) => (p.end_date > last.end_date ? p : last)).end_date
}
