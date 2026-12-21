// 일요일 '이번 주 복습': 월~토에 체크한 범위를 과목별로 모음
import type { DailyTaskWithBook, DateString, Subject } from '../types'
import { weekRange } from './date'
import { unitsLabel } from './plan'
import { BOOK_SUBJECTS } from './subjects'

export type ReviewSubject = { subject: Subject; books: { id: number; title: string; range: string }[] }

export const isSunday = (date: DateString) => weekRange(date).end === date

/** weekStart(월요일)부터 토요일까지 체크한 할 일을 과목 → 책별 범위로. 체크한 게 없으면 빈 목록 */
export function reviewRanges(tasks: DailyTaskWithBook[], weekStart: DateString): ReviewSubject[] {
  const sunday = weekRange(weekStart).end
  const books = new Map<number, { book: DailyTaskWithBook['book']; units: number[] }>()
  for (const t of tasks) {
    if (!t.done || t.task_date < weekStart || t.task_date >= sunday) continue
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
