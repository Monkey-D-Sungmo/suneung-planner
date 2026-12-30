// 토·일 '복습하기' (023): 그 기간에 완료한 할 일을 과목별로 모음. 할 일·진도·완료율·공부 시간과는 따로
import type { Book, DailyTaskWithBook, DateString, ReviewCheck, ReviewItemKey, Subject } from '../types'
import { addDays, weekRange } from './date'
import { unitsLabel } from './plan'

/** 이날(토)부터 새 복습. 그 전 주는 옛 '일요일 복습'(weekly_reviews) */
export const WEEKEND_REVIEW_FROM: DateString = '2027-01-02'

const isSaturday = (date: DateString) => addDays(weekRange(date).end, -1) === date
const isWeekend = (date: DateString) => isSaturday(date) || weekRange(date).end === date

/** 복습할 기간: 토요일 = 지난 일·월·화, 일요일 = 이번 주 수·목·금·토 → 일주일이 겹치지도 빠지지도 않음 */
export const reviewPeriod = (reviewDate: DateString): { from: DateString; to: DateString } =>
  isSaturday(reviewDate)
    ? { from: addDays(reviewDate, -6), to: addDays(reviewDate, -4) }
    : { from: addDays(reviewDate, -4), to: addDays(reviewDate, -1) }

/** 오늘 할 수 있는 복습 날짜들: 밀린 것(어제) 먼저, 그다음 오늘 것 */
export const openReviewDates = (today: DateString): DateString[] =>
  [addDays(today, -1), today].filter((d) => isWeekend(d) && d >= WEEKEND_REVIEW_FROM)

/** '토요일' / '일요일' */
export const reviewDayName = (reviewDate: DateString) => (isSaturday(reviewDate) ? '토요일' : '일요일')

export type ReviewItem = {
  key: ReviewItemKey
  subject: Subject
  /** 예상 시간(분) */
  minutes: number
  books: { id: number; title: string; range: string }[]
  /** 완료할 때 적은 한 줄 (날짜순, 쓴 그대로) */
  notes: { taskId: number; date: DateString; text: string }[]
  notesTitle: string
  steps: string[]
}

/** 화면에 나오는 순서와 예상 시간 */
const MINUTES: Record<ReviewItemKey, number> = {
  수학: 25,
  '영어 단어': 15,
  '영어 독해': 15,
  영어듣기: 10,
  국어: 15,
  통합과학: 15,
  통합사회: 15,
  한국사: 15,
  종합: 15,
}
const ORDER = Object.keys(MINUTES) as ReviewItemKey[]

/** 어느 과목 칸에 들어가는지. 영어만 단어·독해·듣기로 나눔 (단어장 판단은 DB 함수 private.default_memo 와 같은 규칙) */
function itemKey(book: Pick<Book, 'subject' | 'track' | 'unit' | 'title'>): ReviewItemKey {
  if (book.subject !== '영어') return book.subject
  if (book.track === '듣기') return '영어듣기'
  return book.unit === 'Day' || /단어|어휘|워드|보카|voca/i.test(book.title) ? '영어 단어' : '영어 독해'
}

/** 번호 지시 (번호는 화면에서 붙임). 한 줄이 없으면 그 한 줄이 필요한 지시는 뺌 */
function reviewSteps(key: ReviewItemKey, hasNote: boolean, titles: string[]): string[] {
  const ifNote = (step: string) => (hasNote ? [step] : [])
  switch (key) {
    case '수학':
      return [
        ...ifNote('네가 어렵다고 쓴 부분, 책 설명 다시 읽기'),
        '별표 문제 답 안 보고 전부 다시 풀기',
        '별표가 5개보다 적으면 이 범위에서 골라 5개 채우기',
        '또 틀린 문제는 공책에 풀이까지 쓰기',
      ]
    case '영어 단어':
      return [
        '이 범위 Day, 뜻 가리고 처음부터 끝까지 말해 보기',
        hasNote ? '틀린 단어와 네가 어렵다고 쓴 단어만 공책에 3번씩 쓰기' : '틀린 단어만 공책에 3번씩 쓰기',
        '쓴 단어만 뜻 가리고 한 번 더 말해 보기',
      ]
    case '영어 독해':
      return [
        '틀린 문제 답 안 보고 다시 풀기',
        '3개보다 적으면 이 범위에서 골라 3개 채우기',
        '답의 근거가 되는 문장에 밑줄 긋기',
      ]
    case '영어듣기':
      return [
        '틀린 문제 대본 없이 다시 듣고 풀기',
        '2개보다 적으면 이 범위에서 골라 2개 채우기',
        ...ifNote('네가 못 들었다고 쓴 문장, 다시 듣고 받아쓰기'),
      ]
    case '국어':
      return [
        ...(titles.some((t) => t.includes('개념의 나비효과')) ? ['이 범위에서 배운 개념 3개, 책 덮고 뜻을 공책에 쓰기'] : []),
        '이 범위에서 제일 많이 틀린 지문 하나 처음부터 다시 읽기',
        '그 지문 문제 전부 다시 풀기',
        '답의 근거가 되는 문장에 밑줄 긋기',
        '그 지문을 한 문장으로 공책에 쓰기',
      ]
    default:
      return [
        ...ifNote('네가 쓴 한 줄이 나온 부분, 책 설명 다시 읽기'),
        '별표 문제 답 안 보고 다시 풀기',
        '3개보다 적으면 이 범위에서 골라 3개 채우기',
        '배운 것 중 중요한 말 3개, 책 덮고 뜻을 공책에 쓰기',
      ]
  }
}

/**
 * 그 복습 날에 할 과목들. 완료한 날(task_date: 이월된 일은 완료한 날로 옮겨져 있음) 기준.
 * 그 기간에 오리엔테이션만 들은 책은 다시 풀 문제가 없으니 뺌
 */
export function reviewItems(tasks: DailyTaskWithBook[], notes: Map<number, string>, reviewDate: DateString): ReviewItem[] {
  const { from, to } = reviewPeriod(reviewDate)
  const byBook = new Map<number, DailyTaskWithBook[]>()
  for (const t of tasks)
    if (t.done && t.task_date >= from && t.task_date <= to) byBook.set(t.book_id, [...(byBook.get(t.book_id) ?? []), t])
  const studied = [...byBook.values()]
    .map((list) => {
      const { book } = list[0]
      return { book, list, units: list.flatMap((t) => t.units).filter((u) => !book.has_ot || u > 1) }
    })
    .filter((e) => e.units.length > 0)
    .sort((a, b) => a.book.sort_order - b.book.sort_order || a.book.id - b.book.id)

  return ORDER.flatMap((key): ReviewItem[] => {
    const books = studied.filter((e) => itemKey(e.book) === key)
    if (books.length === 0) return []
    const written = books
      .flatMap((e) => e.list)
      .flatMap((t) => (notes.has(t.id) ? [{ taskId: t.id, date: t.task_date, text: notes.get(t.id)! }] : []))
      .sort((a, b) => a.date.localeCompare(b.date) || a.taskId - b.taskId)
    const { subject } = books[0].book
    return [
      {
        key,
        subject,
        minutes: MINUTES[key],
        books: books.map(({ book, units }) => ({ id: book.id, title: book.title, range: unitsLabel(units, book) })),
        notes: written,
        // 수학·영어만 어려운 것을 적는 질문이고, 나머지는 지문 내용 등을 적음
        notesTitle: subject === '수학' || subject === '영어' ? '네가 어렵다고 쓴 것' : '네가 쓴 한 줄',
        steps: reviewSteps(key, written.length > 0, books.map((e) => e.book.title)),
      },
    ]
  })
}

/** 하루치 복습: 과목들 + 체크한 것 */
export type Review = { date: DateString; overdue: boolean; items: ReviewItem[]; checks: Map<ReviewItemKey, ReviewCheck> }

export const doneCount = (r: Pick<Review, 'items' | 'checks'>) => r.items.filter((i) => r.checks.has(i.key)).length
export const isReviewDone = (r: Pick<Review, 'items' | 'checks'>) => doneCount(r) === r.items.length

/** 학생에게 보일지: 할 게 있어야 하고, 밀린 복습은 남은 게 있거나 오늘 마저 했을 때만 */
export const isReviewOpen = (r: Review, today: DateString) =>
  r.items.length > 0 && (!r.overdue || !isReviewDone(r) || [...r.checks.values()].some((c) => c.checked_on === today))

/** 적은 숫자. 단어는 틀린 개수만 */
export type ReviewNumbers = Pick<ReviewCheck, 'solved' | 'correct' | 'wrong'>

/** 입력칸 글 → 숫자. 잘못됐으면 안내 글 (DB 함수 save_review_check 와 같은 규칙) */
export function parseNumbers(key: ReviewItemKey, first: string, second: string): ReviewNumbers | string {
  const number = (s: string) => (/^\d{1,4}$/.test(s) ? Number(s) : null)
  const a = number(first)
  if (key === '영어 단어') return a === null ? '틀린 단어가 몇 개인지 적어 주세요' : { solved: null, correct: null, wrong: a }
  const b = number(second)
  if (a === null || b === null) return '푼 개수와 맞은 개수를 적어 주세요'
  if (a < 1) return '푼 개수는 1개 이상이어야 해요'
  if (b > a) return '맞은 개수는 푼 개수보다 클 수 없어요'
  return { solved: a, correct: b, wrong: null }
}

/** '10개 중 8개 맞음' / '틀린 단어 3개' */
export const resultText = (c: ReviewNumbers) =>
  c.wrong !== null ? `틀린 단어 ${c.wrong}개` : `${c.solved}개 중 ${c.correct}개 맞음`
