// 공부 시간 계산 (화면과 분리해 둔 순수 함수). now 는 항상 DB 서버 시각(ms) — 기기 시계를 쓰지 않음
import type { DateString, StudySession, Subject } from '../types'

const MINUTE = 60 * 1000
const KST_OFFSET_MS = 9 * 60 * MINUTE

/** 이만큼 안 멈추고 켜져 있으면 '아직 공부 중이야?' (DB 함수 private.study_stop 과 같은 값) */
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
