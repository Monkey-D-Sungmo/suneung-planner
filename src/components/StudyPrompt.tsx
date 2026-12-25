import { useState } from 'react'
import { endTimeFromInput, formatClock } from '../lib/study'
import { btnPrimary, btnSecondary, inputClass, labelClass } from '../lib/ui'
import type { StudySession } from '../types'
import SubjectTag from './SubjectTag'

/**
 * 켜 둔 공부 확인 카드.
 * - 2시간 넘게 안 멈춤(mustAnswer): '응, 공부 중' 또는 끝난 시간 고치기
 * - 아침 6시가 지나 할 일이 이월됨(orphan): 지금 멈춤 또는 끝난 시간 고치기 (시작한 날의 공부로 남음).
 *   잠금은 이미 풀려 있어서, 답하지 않고 다른 과목을 시작해도 됨 (그때 저절로 끝남)
 */
export default function StudyPrompt({
  session,
  now,
  mustAnswer,
  orphan,
  busy,
  onStill,
  onPause,
  onFixEnd,
}: {
  session: StudySession
  now: number
  mustAnswer: boolean
  orphan: boolean
  busy: boolean
  onStill: () => void
  onPause: () => void
  onFixEnd: (endedAt: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [time, setTime] = useState('')
  const [invalid, setInvalid] = useState(false)

  function save() {
    const endedAt = endTimeFromInput(session.started_at, time, now)
    setInvalid(!endedAt)
    if (endedAt) onFixEnd(endedAt)
  }

  return (
    <section className="rounded-xl border-2 border-main bg-main-soft p-4">
      <h2 className="text-title">{mustAnswer ? '아직 공부 중이야?' : '켜 둔 공부가 있어요'}</h2>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 text-caption text-ink">
        <SubjectTag subject={session.book.subject} plain />
        <span className="font-medium">{session.book.title}</span>
      </div>
      <p className="mt-1 text-caption text-ink-2">
        {formatClock(session.started_at, true)}에 시작해서 {mustAnswer ? '2시간 넘게 ' : ''}켜져 있어요.
        {orphan && ' 그날 공부로 남고, 새로 시작하면 저절로 끝나요.'}
      </p>

      {editing ? (
        <div className="mt-3 flex flex-col gap-2">
          <label className={labelClass}>
            언제 끝났어?
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputClass} />
          </label>
          {invalid && (
            <p role="alert" className="text-caption text-err">
              시작한 시각({formatClock(session.started_at, true)})부터 지금 사이로 넣어 주세요.
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditing(false)} disabled={busy} className={`${btnSecondary} flex-1`}>
              취소
            </button>
            <button type="button" onClick={save} disabled={busy || !time} className={`${btnPrimary} flex-1`}>
              저장
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          <button type="button" onClick={mustAnswer ? onStill : onPause} disabled={busy} className={btnPrimary}>
            {mustAnswer ? '응, 공부 중' : '지금 멈춤'}
          </button>
          <button type="button" onClick={() => setEditing(true)} disabled={busy} className={btnSecondary}>
            {mustAnswer ? '아니, 끝난 시간 고치기' : '끝난 시간 고치기'}
          </button>
        </div>
      )}
    </section>
  )
}
