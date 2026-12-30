import { useState } from 'react'
import { EMPTY_REFLECTION, isEmptyReflection } from '../lib/reflection'
import { btnPrimary } from '../lib/ui'
import { useHoldReload } from '../lib/version'
import type { Subject, WeeklyReflection } from '../types'
import ErrorBox from './ErrorBox'
import { CheckIcon } from './icons'
import ReflectionForm, { LastPledgeQuestion } from './ReflectionForm'

/** 일요일 '돌아보기' 카드. 저장하면 한 줄로 접히고, 한 줄을 누르면 다시 펼쳐서 고칠 수 있음 */
export default function WeeklyReflectionCard({
  subjects,
  saved,
  lastPledge,
  askLecture,
  onSave,
}: {
  /** 이번 주 월~토에 체크한 과목 */
  subjects: Subject[]
  saved: WeeklyReflection | null
  lastPledge: string | null
  askLecture: boolean
  /** 실패하면 오류를 던짐 */
  onSave: (draft: WeeklyReflection) => Promise<void>
}) {
  const [draft, setDraftValue] = useState(saved ?? EMPTY_REFLECTION)
  // 고르고 아직 저장 안 한 답이 있으면 자동 새로고침을 미룸
  const [dirty, setDirty] = useState(false)
  useHoldReload(dirty)
  const setDraft = (next: WeeklyReflection) => {
    setDraftValue(next)
    setDirty(true)
  }
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setBusy(true)
    try {
      await onSave(draft)
      setError(null)
      setOpen(false)
      setDirty(false)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  if (saved && !open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={false}
        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-ok bg-card px-4 py-2 text-left"
      >
        <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ok text-white">
          <CheckIcon className="size-4" />
        </span>
        <span className="flex-1 text-body font-medium text-ink-2">돌아보기 했어요</span>
        <span className="text-caption text-ink-2 underline underline-offset-2">고치기</span>
      </button>
    )

  return (
    <section className="rounded-xl border border-main bg-main-soft px-4 py-3.5">
      <LastPledgeQuestion
        pledge={lastPledge}
        value={draft.pledge_kept}
        onPick={(pledge_kept) => setDraft({ ...draft, pledge_kept })}
      />
      <h2 className="text-title text-main">이번 주 돌아보기</h2>
      <p className="mt-0.5 mb-4 text-caption text-ink-2">1분이면 끝! 안 골라도 돼요. · 선생님도 볼 수 있어요</p>
      <ReflectionForm value={draft} onChange={setDraft} subjects={subjects} askLecture={askLecture} />
      {error && (
        <div className="mt-4">
          <ErrorBox message={error} />
        </div>
      )}
      <button
        type="button"
        disabled={busy || (!saved && isEmptyReflection(draft))}
        onClick={save}
        className={`${btnPrimary} mt-4 w-full`}
      >
        돌아보기 저장
      </button>
    </section>
  )
}
