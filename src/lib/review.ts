// 일요일 '돌아보기'에 쓰는 과목, 옛 일요일 복습(2026-12-27 까지)의 범위: 월~토에 체크한 것을 과목별로 모음.
// 토·일 복습하기는 weekendReview.ts
import type { DailyTaskWithBook, DateString, Subject } from '../types'
import { weekRange } from './date'
import { unitsLabel } from './plan'
import { BOOK_SUBJECTS } from './subjects'

export type ReviewSubject = { subject: Subject; books: { id: number; title: string; range: string }[] }

export const isSunday = (date: DateString) => weekRange(date).end === date

/** weekStart(월요일)부터 토요일까지 체크한 할 일 */
const doneBeforeSunday = (tasks: DailyTaskWithBook[], weekStart: DateString) =>
  tasks.filter((t) => t.done && t.task_date >= weekStart && t.task_date < weekRange(weekStart).end)

/** 월~토에 국어 강의('강' 단위 책)를 들었는지. 오리엔테이션만 들은 주는 풀 문제가 없으니 뺌 */
export const heardKoreanLecture = (tasks: DailyTaskWithBook[], weekStart: DateString) =>
  doneBeforeSunday(tasks, weekStart).some(
    (t) => t.book.subject === '국어' && t.book.unit === '강' && t.units.some((n) => !t.book.has_ot || n > 1),
  )

/** weekStart(월요일)부터 토요일까지 체크한 할 일을 과목 → 책별 범위로. 체크한 게 없으면 빈 목록 */
export function reviewRanges(tasks: DailyTaskWithBook[], weekStart: DateString): ReviewSubject[] {
  const books = new Map<number, { book: DailyTaskWithBook['book']; units: number[] }>()
  for (const t of doneBeforeSunday(tasks, weekStart)) {
    const entry = books.get(t.book_id) ?? { book: t.book, units: [] }
    entry.units.push(...t.units)
    books.set(t.book_id, entry)
  }
  const list = [...books.values()].sort((a, b) => a.book.sort_order - b.book.sort_order)
  return BOOK_SUBJECTS.map((subject) => ({
    subject,
    books: list
      .filter((e) => e.book.subject === subject)
      .map(({ book, units }) => {
        // 오리엔테이션은 복습할 게 없으니 강의도 들었으면 뺌
        const lectures = book.has_ot ? units.filter((n) => n > 1) : units
        return { id: book.id, title: book.title, range: unitsLabel(lectures.length > 0 ? lectures : units, book) }
      }),
  })).filter((s) => s.books.length > 0)
}
