// 날짜는 모두 'YYYY-MM-DD' 문자열로 다룹니다.
// '오늘'은 항상 한국 시간(Asia/Seoul, UTC+9) 기준 — 휴대폰·PC·서버 시간대가 달라도 같은 날짜.
// 날짜 더하기·빼기는 시간대와 상관없게 'UTC 자정'으로 바꿔서 계산합니다.
// (toISOString() 같은 UTC 문자열 변환은 쓰지 않음)
import type { DateString } from '../types'

/** 한국은 서머타임이 없어서 항상 UTC+9 */
const KST_OFFSET_MS = 9 * 60 * 60 * 1000

/** 한국 시간 기준 오늘 (now = 지금 시각, 테스트할 때만 넘김) */
export function todayString(now: Date = new Date()): DateString {
  return fromUtc(now.getTime() + KST_OFFSET_MS)
}

function toUtc(date: DateString) {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

function fromUtc(ms: number): DateString {
  const d = new Date(ms)
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${d.getUTCFullYear()}-${m}-${day}`
}

const DAY = 24 * 60 * 60 * 1000

export function addDays(date: DateString, days: number): DateString {
  return fromUtc(toUtc(date) + days * DAY)
}

/** to − from (일) */
export function diffDays(from: DateString, to: DateString): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY)
}

/** 그 날짜가 속한 주의 월요일~일요일 */
export function weekRange(date: DateString): { start: DateString; end: DateString } {
  const weekday = new Date(toUtc(date)).getUTCDay() // 0=일 … 6=토
  const start = addDays(date, weekday === 0 ? -6 : 1 - weekday)
  return { start, end: addDays(start, 6) }
}

/** '2027-03-02' → '3월 2일 (화)' */
export function formatKoreanDate(date: DateString): string {
  const d = new Date(toUtc(date))
  const weekday = '일월화수목금토'[d.getUTCDay()]
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${weekday})`
}

/** '2027-03-01' → '2027.3.1' */
export function formatShortDate(date: DateString): string {
  const [y, m, d] = date.split('-').map(Number)
  return `${y}.${m}.${d}`
}

// ─────────────────────────────────────────────
// 테스트용 날짜 바꾸기 (npm run dev 에서만)
//   주소 뒤에 ?date=2027-01-05 → 그 날짜를 '오늘'로 사용 (탭을 옮겨도 유지)
//   ?date=today → 원래 오늘로 되돌림
// ─────────────────────────────────────────────
const TEST_DATE_KEY = 'test-date'

export function getTestDate(): DateString | null {
  if (!import.meta.env.DEV) return null
  const param = new URLSearchParams(window.location.search).get('date')
  if (param === 'today') sessionStorage.removeItem(TEST_DATE_KEY)
  else if (param && /^\d{4}-\d{2}-\d{2}$/.test(param)) sessionStorage.setItem(TEST_DATE_KEY, param)
  return sessionStorage.getItem(TEST_DATE_KEY)
}

/** 앱이 '오늘'로 쓰는 날짜 (테스트 날짜가 있으면 그 날짜) */
export function appToday(): DateString {
  return getTestDate() ?? todayString()
}
