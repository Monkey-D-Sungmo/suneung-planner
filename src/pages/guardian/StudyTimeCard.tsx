import { useEffect, useState } from 'react'
import Card from '../../components/Card'
import SubjectTag from '../../components/SubjectTag'
import { fetchStudy } from '../../lib/data'
import { addDays, appToday, formatKoreanDate } from '../../lib/date'
import { taskRange, unitsLabel } from '../../lib/plan'
import { formatMinutes, formatSpan, minutesBySubject, needsAnswer, onDate, totalMinutes } from '../../lib/study'
import type { DailyTaskWithBook, DateString, StudySession, Subject } from '../../types'

type Item = { key: string; note?: string; subject: Subject; title: string; range: string; sessions: StudySession[]; status: string }

/** 그날의 할 일마다 공부 시간. 끝냈거나 시간을 잰 것만 */
function dayItems(date: DateString, tasks: DailyTaskWithBook[], sessions: StudySession[], notes: Map<number, string>): Item[] {
  const items = tasks
    .filter((t) => t.task_date === date)
    .map((t): Item => {
      const own = sessions.filter((s) => s.task_id === t.id)
      const running = own.some((s) => s.ended_at === null)
      return {
        key: `t${t.id}`,
        subject: t.book.subject,
        title: t.book.title,
        range: taskRange(t),
        sessions: own,
        note: t.done ? notes.get(t.id) : undefined,
        status: t.done ? '완료' : running ? '공부 중' : own.length > 0 ? '아직 완료 전' : '',
      }
    })
    .filter((i) => i.status !== '')

  // 못 끝내서 다음 날로 이월된 것: 공부한 날에 책별로 모아 보여 줌
  const byBook = new Map<number, StudySession[]>()
  for (const s of onDate(sessions, date))
    if (s.task_id === null) byBook.set(s.book_id, [...(byBook.get(s.book_id) ?? []), s])
  for (const [bookId, own] of byBook) {
    const { book, extra } = own[own.length - 1]
    const units = [...new Set(own.flatMap((s) => s.units))]
    items.push({
      key: `b${bookId}`,
      subject: book.subject,
      title: book.title,
      range: [unitsLabel(units, book), extra].filter(Boolean).join(' + '),
      sessions: own,
      status: own.some((s) => s.ended_at === null) ? '공부 중' : '그날 못 끝냄',
    })
  }
  return items
}

/**
 * 보호자용 공부 시간 (읽기 전용): 오늘·이번 주 합계, 과목별, 할 일마다 시작·완료 시각.
 * 따로 불러와서, 못 불러와도 나머지 주간 요약은 그대로 보임
 */
export default function StudyTimeCard({
  weekStart,
  isThisWeek,
  tasks,
  notes,
}: {
  weekStart: DateString
  isThisWeek: boolean
  tasks: DailyTaskWithBook[]
  /** 완료할 때 적은 한 줄 (할 일 id → 글) */
  notes: Map<number, string>
}) {
  const [loaded, setLoaded] = useState<{ week: DateString; sessions: StudySession[]; now: number } | null>(null)
  const [failedWeek, setFailedWeek] = useState<DateString | null>(null)
  useEffect(() => {
    let cancelled = false
    const weekEnd = addDays(weekStart, 6)
    fetchStudy(weekStart, weekEnd)
      .then(({ sessions, now }) => {
        if (cancelled) return
        const inWeek = sessions.filter((s) => s.study_date >= weekStart && s.study_date <= weekEnd)
        setLoaded({ week: weekStart, sessions: inWeek, now: now() })
      })
      .catch((e: Error) => {
        console.error(e.message)
        if (!cancelled) setFailedWeek(weekStart)
      })
    return () => {
      cancelled = true
    }
  }, [weekStart])

  if (loaded?.week !== weekStart)
    return (
      <Card title="공부 시간">
        <p className="text-caption text-ink-2">
          {failedWeek === weekStart ? '공부 시간을 불러오지 못했어요.' : '불러오는 중…'}
        </p>
      </Card>
    )

  const { sessions, now } = loaded
  const today = appToday()
  const subjects = minutesBySubject(sessions, now)
  const manualMinutes = totalMinutes(sessions.filter((s) => s.manual), now)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, 6 - i))
    .map((date) => ({ date, items: dayItems(date, tasks, sessions, notes), minutes: totalMinutes(onDate(sessions, date), now) }))
    .filter((d) => d.items.length > 0)

  return (
    <Card title="공부 시간">
      <dl className="flex gap-8">
        {isThisWeek && <Total label="오늘" minutes={totalMinutes(onDate(sessions, today), now)} />}
        <Total label={isThisWeek ? '이번 주' : '이 주 합계'} minutes={totalMinutes(sessions, now)} />
      </dl>
      {manualMinutes > 0 && (
        <p className="mt-2 text-caption text-ink-2 tabular-nums">
          앱으로 잰 시간 {formatMinutes(totalMinutes(sessions, now) - manualMinutes)} · 직접 입력 {formatMinutes(manualMinutes)}
        </p>
      )}
      {sessions.some((s) => needsAnswer(s, now)) && (
        <p className="mt-2 text-caption text-ink-2">2시간 넘게 켜 둔 공부가 있어요. 학생이 확인하기 전에는 2시간까지만 더해요.</p>
      )}

      {subjects.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2 border-t border-line pt-4" aria-label="과목별 공부 시간">
          {subjects.map(([subject, minutes]) => (
            <li key={subject} className="flex items-center justify-between">
              <SubjectTag subject={subject} plain />
              <span className="text-body font-medium tabular-nums">{formatMinutes(minutes)}</span>
            </li>
          ))}
        </ul>
      )}

      {days.length === 0 ? (
        <p className="mt-4 text-caption text-ink-2">아직 공부 기록이 없어요.</p>
      ) : (
        <div className="mt-4 border-t border-line">
          {days.map((d, i) => (
            // 가장 최근 날만 펼쳐 둠
            <details key={d.date} open={i === 0} className="border-b border-line last:border-b-0">
              <summary className="min-h-11 cursor-pointer py-2.5 text-body font-medium">
                {formatKoreanDate(d.date)}
                <span className="ml-2 text-caption font-normal text-ink-2 tabular-nums">{formatMinutes(d.minutes)}</span>
              </summary>
              <ul className="flex flex-col gap-3 pb-4">
                {d.items.map((item) => (
                  <li key={item.key}>
                    <p className="flex flex-wrap items-center gap-x-2 text-caption text-ink">
                      <SubjectTag subject={item.subject} plain />
                      <span className="font-medium">{item.title}</span>
                      <span className="tabular-nums">{item.range}</span>
                    </p>
                    <p className="mt-0.5 text-caption text-ink-2 tabular-nums">
                      <span className={item.status === '완료' ? 'font-semibold text-ok' : 'font-semibold'}>{item.status}</span>
                      {item.sessions.length === 0 && ' · 시간 기록 없음'}
                    </p>
                    <TimeLine label="앱으로 잰 시간" sessions={item.sessions.filter((s) => !s.manual)} now={now} />
                    <TimeLine label="직접 입력" sessions={item.sessions.filter((s) => s.manual)} now={now} />
                    {item.note && <p className="mt-1 text-body leading-snug break-words text-ink">✍️ {item.note}</p>}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      )}
    </Card>
  )
}

/** 잰 시간과 직접 적은 시간을 한 줄씩 따로 */
function TimeLine({ label, sessions, now }: { label: string; sessions: StudySession[]; now: number }) {
  if (sessions.length === 0) return null
  return (
    <p className="mt-0.5 text-caption text-ink-2 tabular-nums">
      <span className="font-medium text-ink">{label}</span> {formatSpan(sessions, true)} · {formatMinutes(totalMinutes(sessions, now))}
      {sessions.some((s) => s.edited) && ' · 끝난 시간 수정함'}
      {sessions.some((s) => s.unconfirmed) && ' · 2시간 넘게 켜 두고 확인 안 함'}
    </p>
  )
}

function Total({ label, minutes }: { label: string; minutes: number }) {
  return (
    <div>
      <dt className="text-caption text-ink-2">{label}</dt>
      <dd className="text-title font-bold tabular-nums">{formatMinutes(minutes)}</dd>
    </div>
  )
}
