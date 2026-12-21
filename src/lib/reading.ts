// 독서 계산 모음 (하루 분량은 없음: 마감날과 '어디까지 읽었는지'만)
import type { DateString, ReadingBook } from '../types'
import { diffDays } from './date'

/** 마감이 이만큼 남았는데 절반도 못 읽었으면 오늘 화면에 알림 */
const BEHIND_DAYS = 3

/** 지금 쪽 = 읽은 기록 중 가장 큰 쪽 (기록이 없으면 0) */
export const currentPage = (book: ReadingBook) => Math.max(0, ...book.logs.map((l) => l.page))

export const readPercent = (book: ReadingBook) =>
  book.total_pages ? Math.min(100, Math.round((currentPage(book) / book.total_pages) * 100)) : 0

/** 마지막 쪽까지 읽었는지 */
export const reachedEnd = (book: ReadingBook) => !!book.total_pages && currentPage(book) >= book.total_pages

/** 'D-5', 'D-DAY', '2일 지남'. 마감날이 없으면 null */
export function dueLabel(book: ReadingBook, today: DateString): string | null {
  if (!book.due_date) return null
  const left = diffDays(today, book.due_date)
  if (left === 0) return 'D-DAY'
  return left > 0 ? `D-${left}` : `${-left}일 지남`
}

/** 마감 3일 전부터(지난 뒤에도) 절반을 못 읽었으면 true */
export function isBehind(book: ReadingBook, today: DateString): boolean {
  if (!book.due_date || !book.total_pages) return false
  return diffDays(today, book.due_date) <= BEHIND_DAYS && currentPage(book) * 2 < book.total_pages
}

/** 읽는 중(시작함 + 아직 안 끝냄), 마감이 가까운 순 */
export const readingNow = (books: ReadingBook[]) =>
  books
    .filter((b) => b.started_on && !b.finished_on)
    .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || a.id - b.id)

/** 다 읽은 책, 최근에 읽은 순 */
export const finishedBooks = (books: ReadingBook[]) =>
  books
    .filter((b) => b.finished_on)
    .sort((a, b) => b.finished_on!.localeCompare(a.finished_on!) || b.id - a.id)
