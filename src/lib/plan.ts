import type { DailyTaskWithBook, PlanDay } from '../types'
import { withUnit } from './subjects'

/** 단원 번호는 책처럼 두 자리로: 1 → 01 */
const pad = (n: number) => String(n).padStart(2, '0')

/** 이어진 번호끼리 묶기: [1,2,5] → [[1,2],[5,5]] */
function toRuns(numbers: number[]): [number, number][] {
  const runs: [number, number][] = []
  for (const n of [...numbers].sort((a, b) => a - b)) {
    const last = runs[runs.length - 1]
    if (last && n === last[1] + 1) last[1] = n
    else runs.push([n, n])
  }
  return runs
}

/** 오늘 할 범위: '오리엔테이션', '2~3강', 'Day 1~3', '08단원 + Ⅰ단원 총정리' */
export function taskRange(task: DailyTaskWithBook): string {
  const { unit, has_ot } = task.book
  if (task.units.length === 0) return withUnit(task.amount, unit)

  const parts: string[] = []
  if (has_ot && task.units.includes(1)) parts.push('오리엔테이션')
  // OT 있는 책은 번호 2가 1강
  const numbers = has_ot ? task.units.filter((n) => n > 1).map((n) => n - 1) : task.units
  if (numbers.length > 0) {
    const show = (n: number) => (unit === '단원' ? pad(n) : String(n))
    const range = toRuns(numbers)
      .map(([a, b]) => (a === b ? show(a) : `${show(a)}~${show(b)}`))
      .join(', ')
    parts.push(unit === 'Day' ? `Day ${range}` : `${range}${unit}`)
  }
  if (task.extra) parts.push(task.extra)
  return parts.join(' + ')
}

/** 진도표 → 설정 화면 글 (한 줄 = 하루): '01~02', '08 + Ⅰ단원 총정리' */
export const planToText = (plan: PlanDay[] | null) =>
  (plan ?? [])
    .map((d) => (d.from === d.to ? pad(d.from) : `${pad(d.from)}~${pad(d.to)}`) + (d.extra ? ` + ${d.extra}` : ''))
    .join('\n')

/**
 * 설정 화면 글 → 진도표. 빈 글이면 null (자동으로 나눔).
 * last = 책의 마지막 번호. 1부터 last 까지 빠짐없이 이어져야 하고, 아니면 한국어 안내와 함께 오류
 */
export function parsePlan(text: string, last: number): PlanDay[] | null {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  if (lines.length === 0) return null
  let next = 1
  const plan = lines.map((line, i): PlanDay => {
    const m = line.match(/^(\d+)(?:\s*[~-]\s*(\d+))?(?:\s*\+\s*(.+))?$/)
    if (!m) throw new Error(`진도표 ${i + 1}번째 줄을 읽을 수 없어요. '01~02' 또는 '08 + 총정리'처럼 적어 주세요.`)
    const from = Number(m[1])
    const to = Number(m[2] ?? m[1])
    if (from !== next || to < from) throw new Error(`진도표 ${i + 1}번째 줄은 ${next}번부터 시작해야 해요.`)
    next = to + 1
    return m[3] ? { from, to, extra: m[3].trim() } : { from, to }
  })
  if (next - 1 !== last) throw new Error(`진도표가 ${next - 1}번에서 끝나요. ${last}번에서 끝나게 맞춰 주세요.`)
  return plan
}
