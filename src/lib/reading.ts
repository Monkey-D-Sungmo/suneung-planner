// 독서 계산 모음 (하루 분량은 없음: 마감날과 '어디까지 읽었는지'만. 마감이 지나도 경고하지 않음)
import type { DateString, ReadingBook } from '../types'

/** 지금 쪽 = 읽은 기록 중 가장 큰 쪽 (기록이 없으면 0) */
export const currentPage = (book: ReadingBook) => Math.max(0, ...book.logs.map((l) => l.page))

export const readPercent = (book: ReadingBook) =>
  book.total_pages ? Math.min(100, Math.round((currentPage(book) / book.total_pages) * 100)) : 0

/** 마지막 쪽까지 읽었는지 */
export const reachedEnd = (book: ReadingBook) => !!book.total_pages && currentPage(book) >= book.total_pages

/** '1/9까지'. 마감날이 없으면 null */
export function dueText({ due_date }: { due_date: DateString | null }): string | null {
  if (!due_date) return null
  const [, m, d] = due_date.split('-').map(Number)
  return `${m}/${d}까지`
}

/** 읽는 중(시작함 + 아직 안 끝냄), 마감이 가까운 순 */
export const readingNow = (books: ReadingBook[]) =>
  books
    .filter((b) => b.started_on && !b.finished_on)
    .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || a.id - b.id)

/** 다음 책, 읽을 순서대로. 순서가 없는 책(학생이 넣은 책)은 맨 아래 (DB 함수 private.reading_start_next 와 같은 순서) */
export const nextBooks = (books: ReadingBook[]) =>
  books
    .filter((b) => !b.started_on && !b.finished_on)
    .sort((a, b) => (a.sort_order ?? Infinity) - (b.sort_order ?? Infinity) || a.id - b.id)

/** 다 읽은 책, 최근에 읽은 순 */
export const finishedBooks = (books: ReadingBook[]) =>
  books
    .filter((b) => b.finished_on)
    .sort((a, b) => b.finished_on!.localeCompare(a.finished_on!) || b.id - a.id)

/** '다 읽었어요' 소감: 세 문장, 문장마다 이 글자 수 이상. 한 줄에 한 문장씩 저장 (DB 함수 private.reading_review_ok 와 같은 규칙) */
export const SENTENCE_MIN = 10
export const REVIEW_SHORT = '세 문장은 꼭 써야 다음 책으로 넘어가!'
const isSentenceOk = (s: string) => [...s.trim()].length >= SENTENCE_MIN

/** 세 문장 규칙대로 쓴 소감이면 문장 셋, 아니면(예전 소감) null */
export function reviewSentences(review: string | null): string[] | null {
  const lines = (review ?? '').split('\n')
  return lines.length === 3 && lines.every(isSentenceOk) ? lines : null
}

/** 문장 셋 → 저장할 글. 모자라면 오류를 던짐 */
export function joinSentences(sentences: string[]): string {
  const review = sentences.map((s) => s.replace(/\s+/g, ' ').trim()).join('\n')
  if (!reviewSentences(review)) throw new Error(REVIEW_SHORT)
  return review
}
