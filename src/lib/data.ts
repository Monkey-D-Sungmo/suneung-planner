// DB에서 학습 데이터를 불러오고 고치는 함수 모음.
// RLS 덕분에 학생은 자기 데이터, 보호자는 연결된 학생 데이터만 받습니다.
// 실패하면 에러를 던지므로, 쓰는 쪽에서 try/catch 로 메시지를 보여 주세요.

import type {
  Book,
  BookInput,
  BookStatus,
  DailyTaskWithBook,
  DateString,
  ExamSubject,
  MockExamInput,
  MockExamWithScores,
  Phase,
  ReadingBook,
  ReadingBookInput,
  ReadingLog,
  StudySession,
  Subject,
  ReviewCheck,
  ReviewItemKey,
  TargetGrade,
  WeeklyReflection,
} from '../types'
import { addDays, appToday, diffDays } from './date'
import { supabase } from './supabase'
import {
  isReviewOpen,
  openReviewDates,
  reviewItems,
  reviewPeriod,
  type Review,
  type ReviewNumbers,
} from './weekendReview'

export { todayString } from './date'

const BOOK_COLUMNS =
  'id, student_id, phase_id, subject, title, total, unit, completed, sort_order, optional, price, purchased, started, release_note, started_on, target_date, target_days, has_ot, memo, needs_prev, plan, early_start, no_block, start_date, track'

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
  let query = supabase.from('books').select(BOOK_COLUMNS).order('sort_order').order('id')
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
    .order('id')
  if (error) throw new Error(`교재를 불러오지 못했습니다: ${error.message}`)
  return data as BookStatus[]
}

/**
 * 끝나지 않은 교재마다 목표 종료일 (DB 함수 book_targets).
 * 같은 과목·같은 단계의 필수 책은 남은 분량 비율로 단계 기간을 나눠 가짐. 하루 분량도 이 날짜 기준
 */
export async function fetchBookTargets(date: DateString): Promise<Map<number, DateString>> {
  const { data, error } = await supabase.rpc('book_targets', { p_date: date })
  if (error) throw new Error(`목표 종료일을 계산하지 못했습니다: ${error.message}`)
  return new Map((data as { book_id: number; target_end: DateString }[]).map((r) => [r.book_id, r.target_end]))
}

/** from ~ to (양 끝 포함) 기간의 할 일, 교재 정보 포함. to 를 생략하면 from 하루만 */
export async function fetchDailyTasks(
  from: DateString,
  to: DateString = from,
): Promise<DailyTaskWithBook[]> {
  const { data, error } = await supabase
    .from('daily_tasks')
    .select(
      'id, student_id, task_date, book_id, amount, done, carried_over, planned_date, units, extra, book:books(id, title, subject, unit, sort_order, memo, has_ot, track)',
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

/** 완료 취소. 교재 완료량도 함께 줄어듦 (체크는 completeStudy·completeManually 로만 할 수 있음) */
export async function undoTask(taskId: number): Promise<void> {
  const { error } = await supabase.rpc('set_task_done', { p_task_id: taskId, p_done: false })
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

/** 이월이 이 일수 이상 쌓이면 오늘 화면 맨 위에 경고, 보호자 화면에도 표시 */
export const CARRY_WARNING_DAYS = 3

export type LongCarriedBook = { title: string; subject: Subject; days: number }

/**
 * 이월이 CARRY_WARNING_DAYS 일 이상 쌓인 교재 (보호자 화면용, 읽기만).
 * 학생이 오늘 앱을 아직 안 열었어도 지난 날짜에 남은 "못 한" 할 일로 계산
 */
export async function fetchLongCarried(today: DateString): Promise<LongCarriedBook[]> {
  const { data, error } = await supabase
    .from('daily_tasks')
    .select('book_id, planned_date, book:books(title, subject, completed, total)')
    .eq('done', false)
    .lte('task_date', today)
  if (error) throw new Error(`이월 기록을 불러오지 못했습니다: ${error.message}`)
  type Row = {
    book_id: number
    planned_date: DateString
    book: { title: string; subject: Subject; completed: number; total: number }
  }
  const oldest = new Map<number, Row>()
  for (const row of data as unknown as Row[]) {
    if (row.book.completed >= row.book.total) continue
    const prev = oldest.get(row.book_id)
    if (!prev || row.planned_date < prev.planned_date) oldest.set(row.book_id, row)
  }
  return [...oldest.values()]
    .map((r) => ({ title: r.book.title, subject: r.book.subject, days: diffDays(r.planned_date, today) }))
    .filter((b) => b.days >= CARRY_WARNING_DAYS)
    .sort((a, b) => b.days - a.days)
}

// ─────────────────────────────────────────────
// 4단계: 모의고사·목표 등급·설정
// ─────────────────────────────────────────────

/** 학생 이름 (학생은 자기, 보호자는 연결된 학생) */
export async function fetchStudentName(): Promise<string | null> {
  const { data, error } = await supabase
    .from('users')
    .select('name')
    .eq('role', 'student')
    .maybeSingle()
  if (error) throw new Error(`학생 정보를 불러오지 못했습니다: ${error.message}`)
  return data?.name ?? null
}

/** 과목별 목표 등급. 목표가 없는 과목은 빠짐 */
export async function fetchTargetGrades(): Promise<Partial<Record<ExamSubject, number>>> {
  const { data, error } = await supabase
    .from('target_grades')
    .select('id, student_id, subject, grade')
  if (error) throw new Error(`목표 등급을 불러오지 못했습니다: ${error.message}`)
  return Object.fromEntries((data as TargetGrade[]).map((t) => [t.subject, t.grade]))
}

/** 목표 등급 저장. grade 가 null 이면 목표 없음으로 */
export async function saveTargetGrade(subject: ExamSubject, grade: number | null): Promise<void> {
  const { error } =
    grade === null
      ? await supabase.from('target_grades').delete().eq('subject', subject)
      : await supabase
          .from('target_grades')
          .upsert({ subject, grade }, { onConflict: 'student_id,subject' })
  if (error) throw new Error(`목표 등급을 저장하지 못했습니다: ${error.message}`)
}

/** 모의고사 저장 (id 가 있으면 수정). 세 칸 모두 빈 과목은 점수를 지움. 저장된 회차 id 를 돌려줌 */
export async function saveMockExam(input: MockExamInput): Promise<number> {
  const exam = { name: input.name.trim(), exam_date: input.exam_date }
  const { data, error } = input.id
    ? await supabase.from('mock_exams').update(exam).eq('id', input.id).select('id').single()
    : await supabase.from('mock_exams').insert(exam).select('id').single()
  if (error) throw new Error(`모의고사를 저장하지 못했습니다: ${error.message}`)
  const examId = (data as { id: number }).id

  const isEmpty = (s: MockExamInput['scores'][number]) =>
    s.raw_score === null && s.grade === null && s.percentile === null
  const filled = input.scores.filter((s) => !isEmpty(s))
  const cleared = input.scores.filter(isEmpty).map((s) => s.subject)

  if (filled.length > 0) {
    const { error: upsertError } = await supabase
      .from('exam_scores')
      .upsert(
        filled.map((s) => ({ ...s, mock_exam_id: examId })),
        { onConflict: 'mock_exam_id,subject' },
      )
    if (upsertError) throw new Error(`점수를 저장하지 못했습니다: ${upsertError.message}`)
  }
  if (cleared.length > 0) {
    const { error: deleteError } = await supabase
      .from('exam_scores')
      .delete()
      .eq('mock_exam_id', examId)
      .in('subject', cleared)
    if (deleteError) throw new Error(`점수를 저장하지 못했습니다: ${deleteError.message}`)
  }
  return examId
}

/** 모의고사 회차 삭제 (점수도 함께 지워짐) */
export async function deleteMockExam(id: number): Promise<void> {
  const { error } = await supabase.from('mock_exams').delete().eq('id', id)
  if (error) throw new Error(`삭제하지 못했습니다: ${error.message}`)
}

/** 단계 기간 수정 (마지막 단계의 종료일 = 수능일) */
export async function updatePhaseDates(
  id: number,
  start_date: DateString,
  end_date: DateString,
): Promise<void> {
  const { error } = await supabase.from('phases').update({ start_date, end_date }).eq('id', id)
  if (error) throw new Error(`단계 기간을 저장하지 못했습니다: ${error.message}`)
}

/** 교재 추가: 그 단계 교재들의 맨 뒤 순서로 들어감 */
export async function addBook(input: BookInput, phaseOrder: number): Promise<void> {
  const { data: last, error: orderError } = await supabase
    .from('books')
    .select('sort_order')
    .eq('phase_id', input.phase_id)
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (orderError) throw new Error(`교재를 추가하지 못했습니다: ${orderError.message}`)
  const sort_order = last ? last.sort_order + 1 : phaseOrder * 100 + 10
  const { error } = await supabase.from('books').insert({ ...input, sort_order })
  if (error) throw new Error(`교재를 추가하지 못했습니다: ${error.message}`)
}

/** 교재 수정 */
export async function updateBook(id: number, patch: Partial<BookInput>): Promise<void> {
  const { error } = await supabase.from('books').update(patch).eq('id', id)
  if (error) {
    if (error.message.includes('books_completed_le_total'))
      throw new Error('전체 분량은 이미 끝낸 양보다 작을 수 없어요.')
    throw new Error(`교재를 저장하지 못했습니다: ${error.message}`)
  }
}

/**
 * 교재 '시작하기' / 시작 취소 (학생만, DB 함수 set_book_started).
 * 시작 = 샀음 + 시작 + 시작일(today) 저장, 취소 = 그 책의 못 한 할 일 정리 (체크한 기록·진도는 그대로)
 */
export async function setBookStarted(id: number, started: boolean, today: DateString): Promise<void> {
  const { error } = await supabase.rpc('set_book_started', { p_book_id: id, p_started: started, p_date: today })
  if (error) throw new Error(`저장하지 못했습니다: ${error.message}`)
}

/** 보호자의 '샀어요' / 되돌리기. '샀음'만 바뀜 (022). 시작한 책은 되돌릴 수 없음 */
export async function setBookPurchased(id: number, purchased: boolean, today: DateString): Promise<void> {
  const { error } = await supabase.rpc('set_book_purchased', { p_book_id: id, p_purchased: purchased, p_date: today })
  if (error) throw new Error(`저장하지 못했습니다: ${error.message}`)
}

/** 시작했고 아직 못 끝낸 교재 수 (0이면 오늘 화면에 '시작하기' 안내) */
export async function countStartedBooks(): Promise<number> {
  const { data, error } = await supabase.from('books').select('completed, total, started').eq('started', true)
  if (error) throw new Error(`교재를 불러오지 못했습니다: ${error.message}`)
  return (data as Pick<Book, 'completed' | 'total' | 'started'>[]).filter((b) => b.started && b.completed < b.total).length
}

/** 알라딘에서 책 이름으로 검색하는 주소 */
export function aladinSearchUrl(title: string): string {
  return `https://www.aladin.co.kr/search/wsearchresult.aspx?SearchWord=${encodeURIComponent(title)}`
}

/** 교재 삭제 (그 교재의 할 일도 함께 지워짐) */
export async function deleteBook(id: number): Promise<void> {
  const { error } = await supabase.from('books').delete().eq('id', id)
  if (error) throw new Error(`교재를 삭제하지 못했습니다: ${error.message}`)
}

// ─────────────────────────────────────────────
// 독서 (공부 교재·할 일과 따로)
// ─────────────────────────────────────────────

/** 독서 책 전체 + 읽은 기록 (기록은 최근 것부터) */
export async function fetchReadingBooks(): Promise<ReadingBook[]> {
  const { data, error } = await supabase
    .from('reading_books')
    .select(
      'id, title, author, total_pages, started_on, due_date, finished_on, review, sort_order, start_date, purchased, logs:reading_logs(id, book_id, log_date, page, note)',
    )
    .order('id')
  if (error) throw new Error(`독서 기록을 불러오지 못했습니다: ${error.message}`)
  const books = data as unknown as ReadingBook[]
  return books.map((b) => ({
    ...b,
    logs: [...b.logs].sort((x, y) => y.log_date.localeCompare(x.log_date) || y.id - x.id),
  }))
}

/** 읽는 책이 없으면 다음 책을 시작 (샀을 때만). 학생이 독서 탭을 열 때 */
export async function startNextReading(today: DateString): Promise<void> {
  const { error } = await supabase.rpc('start_next_reading', { p_date: today })
  if (error) throw new Error(`다음 책을 시작하지 못했습니다: ${error.message}`)
}

/** 보호자가 독서책의 '샀음'만 바꿈. 읽는 책이 없으면 산 책이 바로 시작됨 */
export async function setReadingPurchased(id: number, purchased: boolean, today: DateString): Promise<void> {
  const { error } = await supabase.rpc('set_reading_purchased', { p_book_id: id, p_purchased: purchased, p_date: today })
  if (error) throw new Error(`저장하지 못했습니다: ${error.message}`)
}

export async function addReadingBook(values: Partial<ReadingBookInput> & { title: string }): Promise<void> {
  const { error } = await supabase.from('reading_books').insert(values)
  if (error) throw new Error(`책을 추가하지 못했습니다: ${error.message}`)
}

export async function updateReadingBook(id: number, values: Partial<ReadingBookInput>): Promise<void> {
  const { error } = await supabase.from('reading_books').update(values).eq('id', id)
  if (error) throw new Error(`책을 저장하지 못했습니다: ${error.message}`)
}

/** 읽은 기록도 함께 지워짐 */
export async function deleteReadingBook(id: number): Promise<void> {
  const { error } = await supabase.from('reading_books').delete().eq('id', id)
  if (error) throw new Error(`책을 지우지 못했습니다: ${error.message}`)
}

export async function addReadingLog(values: Omit<ReadingLog, 'id'>): Promise<void> {
  const { error } = await supabase.from('reading_logs').insert(values)
  if (error) throw new Error(`읽은 기록을 저장하지 못했습니다: ${error.message}`)
}

export async function updateReadingLog(id: number, values: Pick<ReadingLog, 'page' | 'note'>): Promise<void> {
  const { error } = await supabase.from('reading_logs').update(values).eq('id', id)
  if (error) throw new Error(`읽은 기록을 저장하지 못했습니다: ${error.message}`)
}

export async function deleteReadingLog(id: number): Promise<void> {
  const { error } = await supabase.from('reading_logs').delete().eq('id', id)
  if (error) throw new Error(`읽은 기록을 지우지 못했습니다: ${error.message}`)
}

// ─────────────────────────────────────────────
// 2026-12-27 까지의 일요일 복습 (보호자가 지난 주를 볼 때만 읽음) + 일요일 돌아보기
// ─────────────────────────────────────────────

/** weekStart = 그 주 월요일 */
export async function fetchWeeklyReviewDone(weekStart: DateString): Promise<boolean> {
  const { data, error } = await supabase.from('weekly_reviews').select('week_start').eq('week_start', weekStart)
  if (error) throw new Error(`복습 기록을 불러오지 못했습니다: ${error.message}`)
  return data.length > 0
}

/** 그 주의 돌아보기 + 그 전주에 고른 다짐. weekStart = 그 주 월요일 */
export async function fetchReflection(
  weekStart: DateString,
): Promise<{ saved: WeeklyReflection | null; lastPledge: string | null }> {
  const lastWeek = addDays(weekStart, -7)
  const { data, error } = await supabase
    .from('weekly_reflections')
    .select('week_start, subjects, lecture_first, focus, amount, pledge, pledge_kept, note')
    .in('week_start', [lastWeek, weekStart])
  if (error) throw new Error(`돌아보기를 불러오지 못했습니다: ${error.message}`)
  const rows = data as (WeeklyReflection & { week_start: DateString })[]
  const row = rows.find((r) => r.week_start === weekStart)
  let saved: WeeklyReflection | null = null
  if (row) {
    const { week_start: _, ...rest } = row
    saved = rest
  }
  return { saved, lastPledge: rows.find((r) => r.week_start === lastWeek)?.pledge ?? null }
}

export async function saveReflection(weekStart: DateString, values: WeeklyReflection): Promise<void> {
  const { error } = await supabase
    .from('weekly_reflections')
    .upsert({ ...values, week_start: weekStart }, { onConflict: 'student_id,week_start' })
  if (error) throw new Error(`돌아보기를 저장하지 못했습니다: ${error.message}`)
}

// ─────────────────────────────────────────────
// 토·일 복습하기 (023). 범위와 한 줄은 그 기간에 완료한 할 일에서 계산, 저장하는 것은 체크와 숫자뿐
// ─────────────────────────────────────────────

const CHECK_COLUMNS = 'item, solved, correct, wrong, checked_on, checked_at'

/** 그 토요일(또는 일요일)의 복습 */
export async function fetchReview(reviewDate: DateString, today: DateString): Promise<Review> {
  const { from, to } = reviewPeriod(reviewDate)
  const [tasks, notes, checks] = await Promise.all([
    fetchDailyTasks(from, to),
    fetchStudyNotes(from, to),
    supabase.from('review_checks').select(CHECK_COLUMNS).eq('review_date', reviewDate),
  ])
  if (checks.error) throw new Error(`복습 기록을 불러오지 못했습니다: ${checks.error.message}`)
  return {
    date: reviewDate,
    overdue: reviewDate < today,
    items: reviewItems(tasks, notes, reviewDate),
    checks: new Map((checks.data as ReviewCheck[]).map((c) => [c.item, c])),
  }
}

/** 학생이 오늘 할 수 있는 복습: 밀린 것 먼저. 평일(월요일 빼고)에는 아무것도 부르지 않음 */
export async function fetchOpenReviews(today: DateString): Promise<Review[]> {
  const reviews = await Promise.all(openReviewDates(today).map((d) => fetchReview(d, today)))
  return reviews.filter((r) => isReviewOpen(r, today))
}

/** 체크하기 / 숫자 고치기 (복습 날과 그다음 날만) */
export async function saveReviewCheck(
  reviewDate: DateString,
  item: ReviewItemKey,
  numbers: ReviewNumbers,
  today: DateString,
): Promise<ReviewCheck> {
  const { error } = await supabase.rpc('save_review_check', {
    p_review_date: reviewDate,
    p_item: item,
    p_solved: numbers.solved,
    p_correct: numbers.correct,
    p_wrong: numbers.wrong,
    p_date: today,
  })
  if (error) throw new Error(error.message)
  const saved = await supabase.from('review_checks').select(CHECK_COLUMNS).eq('review_date', reviewDate).eq('item', item).single()
  if (saved.error) throw new Error(`복습 기록을 불러오지 못했습니다: ${saved.error.message}`)
  return saved.data as ReviewCheck
}

// ─────────────────────────────────────────────
// 공부 시간 (017). 표에는 직접 쓰지 못하고 DB 함수로만 기록. 시각은 모두 DB 서버 시계
// ─────────────────────────────────────────────

/** 불러온 공부 시간 + 서버 시계 */
export type StudyData = {
  sessions: StudySession[]
  /** 지금 서버 시각(ms). 받은 뒤 흐른 시간만 더하므로 휴대폰 시계를 바꿔도 그대로 */
  now: () => number
}

/**
 * 기간 안의 공부 시간 + 지금 진행 중인 것(날짜가 지났어도).
 * carriedFrom 을 주면 그날부터의 '이월되기 전 공부'도 같이 (이월된 할 일의 시간을 합칠 때)
 */
export async function fetchStudy(from: DateString, to: DateString, carriedFrom?: DateString): Promise<StudyData> {
  const carried = carriedFrom ? `,and(task_id.is.null,study_date.gte.${carriedFrom})` : ''
  const [list, clock] = await Promise.all([
    supabase
      .from('study_sessions')
      .select(
        'id, task_id, book_id, study_date, units, extra, started_at, ended_at, confirmed_at, edited, manual, unconfirmed, book:books(title, subject, unit, has_ot)',
      )
      .or(`and(study_date.gte.${from},study_date.lte.${to}),ended_at.is.null${carried}`)
      .order('started_at'),
    supabase.rpc('study_clock').then((r) => ({ ...r, receivedAt: performance.now() })),
  ])
  const error = list.error ?? clock.error
  if (error) throw new Error(`공부 시간을 불러오지 못했습니다: ${error.message}`)
  const base = Date.parse(clock.data as string) - clock.receivedAt
  return { sessions: list.data as unknown as StudySession[], now: () => base + performance.now() }
}

/** 학생 '오늘' 화면에 필요한 공부 상태 (019) */
export type StudyToday = StudyData & {
  /** 지금 하는 할 일(멈춤 포함). 없으면 null = 아무거나 시작할 수 있음 */
  lockedTaskId: number | null
  /** '시작을 깜빡했어요'를 오늘 이미 썼는지 */
  manualUsed: boolean
  /** 완료할 수 있는 최소 공부 시간(분). DB 함수 study_min_minutes 한 곳에서만 정함 */
  minMinutes: number
  /** 오리엔테이션만 있는 할 일의 최소 공부 시간(분). DB 함수 study_min_minutes_ot */
  minMinutesOt: number
  notes: Map<number, string>
}

export async function fetchStudyToday(today: DateString, carriedFrom: DateString): Promise<StudyToday> {
  const [study, state, min, minOt, notes] = await Promise.all([
    fetchStudy(today, today, carriedFrom),
    supabase.from('study_state').select('task_id, manual_on').maybeSingle(),
    supabase.rpc('study_min_minutes'),
    supabase.rpc('study_min_minutes_ot'),
    fetchStudyNotes(today, today),
  ])
  const error = state.error ?? min.error ?? minOt.error
  if (error) throw new Error(`공부 상태를 불러오지 못했습니다: ${error.message}`)
  const row = state.data as { task_id: number | null; manual_on: DateString | null } | null
  return {
    ...study,
    lockedTaskId: row?.task_id ?? null,
    manualUsed: row?.manual_on != null && row.manual_on >= today,
    minMinutes: min.data as number,
    minMinutesOt: minOt.data as number,
    notes,
  }
}

/** 기간 안의 할 일마다 완료할 때 적은 한 줄 (할 일 id → 글) */
export async function fetchStudyNotes(from: DateString, to: DateString): Promise<Map<number, string>> {
  const { data, error } = await supabase
    .from('study_notes')
    .select('task_id, note, task:daily_tasks!inner(task_date)')
    .gte('task.task_date', from)
    .lte('task.task_date', to)
  if (error) throw new Error(`한 줄 기록을 불러오지 못했습니다: ${error.message}`)
  return new Map((data as { task_id: number; note: string }[]).map((r) => [r.task_id, r.note]))
}

async function studyRpc(name: string, args: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.rpc(name, args)
  if (!error) return
  // P0001 = DB 함수가 한국어로 알려 주는 안내 → 그대로 보여 줌
  throw new Error(error.code === 'P0001' ? error.message : `공부 시간을 저장하지 못했습니다: ${error.message}`)
}

/** 시작·이어서. 다른 할 일을 하는 중이면(멈춤 포함) DB가 거절 */
export const startStudy = (taskId: number) => studyRpc('study_start', { p_task_id: taskId })
export const pauseStudy = (sessionId: number) => studyRpc('study_pause', { p_session_id: sessionId })
/** 30분이 됐으면 한 줄과 함께 체크 + 진도 반영 + 잠금 풀기 */
export const completeStudy = (taskId: number, note: string) =>
  studyRpc('study_complete', { p_task_id: taskId, p_note: note })
/** 나중에 이어서: 체크 없이 시간은 남기고 잠금만 풀기 */
export const leaveStudy = (taskId: number) => studyRpc('study_leave', { p_task_id: taskId })
/** 시작을 깜빡했어요: 실제 시각을 적고 바로 완료 (하루 한 번) */
export const completeManually = (taskId: number, startedAt: number, endedAt: number, note: string) =>
  studyRpc('study_manual', {
    p_task_id: taskId,
    p_started_at: new Date(startedAt).toISOString(),
    p_ended_at: new Date(endedAt).toISOString(),
    p_note: note,
  })
/** '응, 공부 중' */
export const confirmStudy = (sessionId: number) => studyRpc('study_still', { p_session_id: sessionId })
export const fixStudyEnd = (sessionId: number, endedAt: string) =>
  studyRpc('study_fix_end', { p_session_id: sessionId, p_ended_at: endedAt })
