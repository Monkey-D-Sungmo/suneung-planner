import { useEffect, useState, type ReactNode } from 'react'
import Card from '../../components/Card'
import SubjectTag from '../../components/SubjectTag'
import { fetchReflection } from '../../lib/data'
import {
  AMOUNT,
  FOCUS,
  isEmptyReflection,
  labelOf,
  labelsOf,
  LECTURE_FIRST,
  MOODS,
  PLEDGE_KEPT,
  PLEDGES,
  REASONS,
} from '../../lib/reflection'
import { BOOK_SUBJECTS } from '../../lib/subjects'
import type { DateString, WeeklyReflection } from '../../types'

/**
 * 보호자용 일요일 돌아보기 (읽기 전용). 고른 것만 보여 주고, 주를 넘기면 그 주 것을 봄.
 * 따로 불러와서, 못 불러와도 나머지 주간 요약은 그대로 보임
 */
export default function ReflectionCard({ weekStart }: { weekStart: DateString }) {
  const [loaded, setLoaded] = useState<{
    week: DateString
    data: { saved: WeeklyReflection | null; lastPledge: string | null } | null
  } | null>(null)
  useEffect(() => {
    let cancelled = false
    fetchReflection(weekStart)
      .then((data) => !cancelled && setLoaded({ week: weekStart, data }))
      .catch((e: Error) => {
        console.error(e.message)
        if (!cancelled) setLoaded({ week: weekStart, data: null })
      })
    return () => {
      cancelled = true
    }
  }, [weekStart])

  const state = loaded?.week === weekStart ? loaded : null
  const r = state?.data?.saved
  if (!r || isEmptyReflection(r))
    return (
      <Card title="돌아보기">
        <p className="text-caption text-ink-2">
          {!state ? '불러오는 중…' : !state.data ? '돌아보기를 불러오지 못했어요.' : '이 주에 쓴 돌아보기가 없어요.'}
        </p>
      </Card>
    )

  const subjects = BOOK_SUBJECTS.flatMap((subject) => {
    const answer = r.subjects[subject]
    const mood = MOODS.find((m) => m.value === answer?.mood)
    return answer && mood ? [{ subject, mood, reasons: labelsOf(REASONS[subject], answer.reasons) }] : []
  })
  const lastPledge = labelOf(PLEDGES, state?.data?.lastPledge ?? null)
  const kept = labelOf(PLEDGE_KEPT, r.pledge_kept)

  return (
    <Card title="돌아보기" aside="학생이 고른 답">
      {subjects.length > 0 && (
        <ul className="mb-4 flex flex-col gap-2.5 border-b border-line pb-4">
          {subjects.map(({ subject, mood, reasons }) => (
            <li key={subject} className="flex items-start gap-3">
              <span className="w-[72px] shrink-0 pt-0.5">
                <SubjectTag subject={subject} plain />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-body font-medium">
                  <span aria-hidden>{mood.emoji}</span> {mood.label}
                </p>
                {reasons.length > 0 && <p className="text-caption text-ink-2">{reasons.join(' · ')}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <dl className="flex flex-col gap-2.5">
        <Row label="국어 인강, 문제 먼저 풀고 들었어?">{labelOf(LECTURE_FIRST, r.lecture_first)}</Row>
        <Row label="집중은 잘 됐어?">{labelsOf(FOCUS, r.focus).join(' · ')}</Row>
        <Row label="이번 주 양은?">{labelOf(AMOUNT, r.amount)}</Row>
        <Row label={lastPledge ? `지난주 다짐: ${lastPledge}` : '지난주 다짐'}>{kept}</Row>
        <Row label="다음 주엔 이거 하나만!">{labelOf(PLEDGES, r.pledge)}</Row>
        <Row label="하고 싶은 말">{r.note}</Row>
      </dl>
    </Card>
  )
}

/** 안 고른 질문은 보여 주지 않음 */
function Row({ label, children }: { label: string; children: ReactNode }) {
  if (!children) return null
  return (
    <div>
      <dt className="text-caption text-ink-2">{label}</dt>
      <dd className="text-body font-medium break-words">{children}</dd>
    </div>
  )
}
