// 공부 시간 계산 (화면과 분리해 둔 순수 함수). now 는 항상 DB 서버 시각(ms) — 기기 시계를 쓰지 않음
import type { Book, DailyTask, DateString, StudySession, Subject } from '../types'
import { DAY_START_HOUR } from './date'

const MINUTE = 60 * 1000
const KST_OFFSET_MS = 9 * 60 * MINUTE

/** 이만큼 안 멈추고 켜져 있으면 '아직 공부 중이야?' (DB 함수 private.study_stop, private.study_close_orphan 과 같은 값) */
const ASK_AFTER_MS = 120 * MINUTE

const toMinute = (ms: number) => Math.floor(ms / MINUTE)
const askAt = (s: StudySession) => Date.parse(s.confirmed_at ?? s.started_at) + ASK_AFTER_MS

/** 2시간 넘게 켜져 있어서 먼저 물어봐야 하는지 */
export const needsAnswer = (s: StudySession, now: number) => s.ended_at === null && now >= askAt(s)

/**
 * 한 구간의 분. 화면에 보이는 시각(시:분)끼리 빼서 '7:10~8:05 = 55분'이 항상 맞음.
 * 진행 중이면 지금까지, 답을 안 했으면 물어볼 때(2시간)까지만 셈
 */
export function sessionMinutes(s: StudySession, now: number): number {
  const end = s.ended_at ? Date.parse(s.ended_at) : Math.min(now, askAt(s))
  return Math.max(0, toMinute(end) - toMinute(Date.parse(s.started_at)))
}

export const totalMinutes = (sessions: StudySession[], now: number) =>
  sessions.reduce((sum, s) => sum + sessionMinutes(s, now), 0)

/**
 * 그 할 일의 공부 구간: 직접 한 것 + 이월되기 전 날들에 같은 범위를 공부한 것.
 * (DB 함수 private.study_counted_minutes 와 같은 규칙)
 */
export const taskSessions = (sessions: StudySession[], task: DailyTask) =>
  sessions.filter(
    (s) =>
      s.task_id === task.id ||
      (s.task_id === null &&
        s.ended_at !== null &&
        s.book_id === task.book_id &&
        s.study_date >= task.planned_date &&
        s.units.some((u) => task.units.includes(u))),
  )

/** 완료할 수 있는지 볼 때 쓰는 분. 2시간 넘게 켜 두고 확인 안 된 시간은 '응, 공부 중'을 누른 때까지만 셈 */
export const countedMinutes = (sessions: StudySession[], now: number) =>
  sessions.reduce(
    (sum, s) =>
      sum +
      (s.unconfirmed || needsAnswer(s, now)
        ? toMinute(Date.parse(s.confirmed_at ?? s.started_at)) - toMinute(Date.parse(s.started_at))
        : sessionMinutes(s, now)),
    0,
  )

/** 완료할 때 적는 한 줄: 과목별로 무엇을 적을지 */
const SCIENCE_NOTE = { ask: '오늘 새로 안 것 하나', example: '예: 판의 경계에서 지진이 잦다' }
type NotePrompt = { ask: string; example: string }
const NOTE_PROMPT: Record<Subject, NotePrompt> = {
  수학: { ask: '오늘 제일 이해 안 된 부분', example: '예: 일차함수 그래프 그리기' },
  영어: { ask: '오늘 제일 안 외워진 단어 3개', example: '예: abandon, vague, retain' },
  국어: { ask: '오늘 지문이 무슨 내용이었는지', example: '예: 조선 시대 화폐가 퍼진 과정' },
  통합과학: SCIENCE_NOTE,
  통합사회: { ...SCIENCE_NOTE, example: '예: 기후에 따라 집 모양이 다르다' },
  한국사: { ...SCIENCE_NOTE, example: '예: 대동법은 광해군 때 시작' },
  종합: { ask: '오늘 제일 아쉬웠던 문제 하나', example: '예: 수학 21번 계산 실수' },
}

const LISTENING_NOTE: NotePrompt = {
  ask: '오늘 틀린 문제 번호랑, 못 들은 문장 하나를 영어로 써 줘',
  example: '예: 3번, 7번 / I was about to leave',
}
export const notePrompt = (book: Pick<Book, 'subject' | 'track'>) =>
  book.track === '듣기' ? LISTENING_NOTE : NOTE_PROMPT[book.subject]

/** 한 줄 최소 글자 수 (DB 함수 private.study_clean_note 와 같은 값) */
const NOTE_MIN = 5
export const NOTE_MAX = 200
export const isNoteOk = (note: string) => [...note.trim()].length >= NOTE_MIN

/** 그날(아침 6시 ~ 다음 날 아침 6시)의 'HH:MM' → 시각(ms). 새벽 0~6시는 다음 날짜 */
export function timeOnDay(day: DateString, hhmm: string): number | null {
  if (!/^\d{2}:\d{2}/.test(hhmm)) return null
  const ms = Date.parse(`${day}T${hhmm.slice(0, 5)}:00+09:00`)
  return Number(hhmm.slice(0, 2)) < DAY_START_HOUR ? ms + 24 * 60 * MINUTE : ms
}

/** 과목별 분, 많은 순 */
export function minutesBySubject(sessions: StudySession[], now: number): [Subject, number][] {
  const map = new Map<Subject, number>()
  for (const s of sessions) map.set(s.book.subject, (map.get(s.book.subject) ?? 0) + sessionMinutes(s, now))
  return [...map.entries()].sort((a, b) => b[1] - a[1])
}

export const onDate = (sessions: StudySession[], date: DateString) => sessions.filter((s) => s.study_date === date)

/** 55 → '55분', 65 → '1시간 5분' */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m}분`
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`
}

function kstMinuteOfDay(iso: string) {
  return toMinute(Date.parse(iso) + KST_OFFSET_MS) % (24 * 60)
}

/** 한국 시각 '7:10', withAmPm 이면 '오후 7:10' */
export function formatClock(iso: string, withAmPm = false): string {
  const minutes = kstMinuteOfDay(iso)
  const h = Math.floor(minutes / 60)
  const text = `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')}`
  return withAmPm ? `${h < 12 ? '오전' : '오후'} ${text}` : text
}

/** 구간들의 처음 시작 ~ 마지막 끝: '7:10~8:05'. 진행 중이면 '7:10~' */
export function formatSpan(sessions: StudySession[], withAmPm = false): string {
  const sorted = [...sessions].sort((a, b) => a.started_at.localeCompare(b.started_at))
  const last = sorted[sorted.length - 1]
  const start = formatClock(sorted[0].started_at, withAmPm)
  return `${start}~${last.ended_at ? formatClock(last.ended_at, withAmPm) : ''}`
}

/** 입력칸의 'HH:MM'(한국 시각) → 시작한 뒤 처음 오는 그 시각. 시작 ~ 지금 사이가 아니면 null */
export function endTimeFromInput(startedAt: string, hhmm: string, now: number): string | null {
  const m = hhmm.match(/^(\d{2}):(\d{2})/)
  if (!m) return null
  const start = Date.parse(startedAt)
  const diff = (Number(m[1]) * 60 + Number(m[2]) - kstMinuteOfDay(startedAt) + 24 * 60) % (24 * 60)
  const end = Math.max(start, (toMinute(start) + diff) * MINUTE)
  return end <= now ? new Date(end).toISOString() : null
}
