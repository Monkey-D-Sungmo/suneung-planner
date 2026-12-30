import { useState, type FormEvent } from 'react'
import { isNoteOk, NOTE_MAX, notePrompt, timeOnDay } from '../lib/study'
import { btnPrimary, btnSecondary, inputClass, labelClass } from '../lib/ui'
import { useHoldReload } from '../lib/version'
import type { Book, DateString } from '../types'

export type ManualTime = { start: number; end: number }

/**
 * 완료할 때 적는 칸. manual 이면 실제 시작·끝 시각도 적음('시작을 깜빡했어요').
 * onSubmit 은 저장에 실패하면 안내 글을, 잘 되면 null 을 돌려줌 (실패해도 적던 내용은 그대로)
 */
export default function FinishForm({
  book,
  day,
  manual,
  initialNote,
  busy,
  onSubmit,
  onCancel,
}: {
  book: Pick<Book, 'subject' | 'track'>
  day: DateString
  manual: boolean
  initialNote: string
  busy: boolean
  onSubmit: (note: string, time: ManualTime | null) => Promise<string | null>
  onCancel: () => void
}) {
  const [note, setNote] = useState(initialNote)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [error, setError] = useState<string | null>(null)
  useHoldReload(true)
  const { ask, example } = notePrompt(book)

  async function submit(e: FormEvent) {
    e.preventDefault()
    let time: ManualTime | null = null
    if (manual) {
      const start = timeOnDay(day, from)
      const end = timeOnDay(day, to)
      if (start === null || end === null) return setError('시작한 시각과 끝난 시각을 적어 주세요')
      if (end <= start) return setError('끝난 시각은 시작한 시각보다 뒤여야 해요')
      time = { start, end }
    }
    setError(await onSubmit(note.trim(), time))
  }

  return (
    <form onSubmit={submit} className="mt-3 flex flex-col gap-3 border-t border-line pt-3">
      {manual && (
        <div className="grid grid-cols-2 gap-2">
          <label className={labelClass}>
            시작한 시각
            <input type="time" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
          </label>
          <label className={labelClass}>
            끝난 시각
            <input type="time" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
          </label>
        </div>
      )}
      <label className={labelClass}>
        <span className="text-body leading-snug font-semibold text-ink">{ask}</span>
        <textarea
          rows={2}
          maxLength={NOTE_MAX}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={example}
          className={`${inputClass} py-2.5 placeholder:text-ink-3`}
        />
      </label>
      <p className="-mt-1.5 text-caption text-ink-2">5글자 이상 · 선생님도 볼 수 있어요</p>
      {error && (
        <p role="alert" className="text-caption font-medium text-err">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} disabled={busy} className={`${btnSecondary} flex-1`}>
          취소
        </button>
        <button type="submit" disabled={busy || !isNoteOk(note)} className={`${btnPrimary} flex-[1.6]`}>
          완료하기
        </button>
      </div>
    </form>
  )
}
