import { useState } from 'react'
import { EMPTY_REFLECTION } from '../lib/reflection'
import type { ReviewSubject } from '../lib/review'
import { btnPrimary } from '../lib/ui'
import { useHoldReload } from '../lib/version'
import type { WeeklyReflection } from '../types'
import ErrorBox from './ErrorBox'
import { CheckIcon } from './icons'
import ReflectionForm, { LastPledgeQuestion } from './ReflectionForm'
import SubjectTag from './SubjectTag'

/**
 * 일요일 '이번 주 복습' 카드 (진도·이월·완료율과 무관): 복습할 범위 + 돌아보기 + 저장 버튼 하나.
 * 저장하면 복습 체크도 되고 한 줄로 접힘. 한 줄을 누르면 다시 펼쳐서 고치거나 체크를 풀 수 있음
 */
export default function WeeklyReviewCard({
  subjects,
  done,
  reflection,
  askLecture,
  onSave,
  onUndo,
}: {
  subjects: ReviewSubject[]
  done: boolean
  /** 돌아보기. null = 못 불러옴 → 돌아보기 없이 복습 체크만 */
  reflection: { saved: WeeklyReflection | null; lastPledge: string | null } | null
  askLecture: boolean
  /** 실패하면 오류를 던짐 */
  onSave: (draft: WeeklyReflection | null) => Promise<void>
  onUndo: () => Promise<void>
}) {
  const [draft, setDraftValue] = useState(reflection?.saved ?? EMPTY_REFLECTION)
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

  async function run(save: () => Promise<void>) {
    setBusy(true)
    try {
      await save()
      setError(null)
      setOpen(false)
      setDirty(false)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  if (done && !open)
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
        <span className="flex-1 text-body font-medium text-ink-2">이번 주 복습 했어요</span>
        <span className="text-caption text-ink-2 underline underline-offset-2">
          {!reflection ? '열기' : reflection.saved ? '돌아보기 고치기' : '돌아보기 쓰기'}
        </span>
      </button>
    )

  return (
    <section className="rounded-xl border border-main bg-main-soft px-4 py-3.5">
      {reflection && (
        <LastPledgeQuestion
          pledge={reflection.lastPledge}
          value={draft.pledge_kept}
          onPick={(pledge_kept) => setDraft({ ...draft, pledge_kept })}
        />
      )}
      <h2 className="text-title text-main">이번 주 복습</h2>
      <p className="mt-1 text-caption leading-snug text-ink-2">
        새 공부 전에 30~40분만! 틀린 문제랑 헷갈린 단어만 다시 보기
      </p>
      <ul className="mt-3 flex flex-col gap-2.5 border-t border-outline pt-3">
        {subjects.map(({ subject, books }) => (
          <li key={subject} className="flex items-start gap-3">
            <span className="w-[72px] shrink-0 pt-0.5">
              <SubjectTag subject={subject} plain />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              {books.map((b) => (
                <div key={b.id}>
                  <p className="text-body leading-snug font-semibold text-ink tabular-nums">{b.range}</p>
                  <p className="truncate text-caption text-ink-2">{b.title}</p>
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>

      {reflection && (
        <div className="mt-4 border-t border-outline pt-4">
          <h3 className="text-body font-semibold text-ink">돌아보기</h3>
          <p className="mt-0.5 mb-4 text-caption text-ink-2">1분이면 끝! 안 골라도 돼요. · 선생님도 볼 수 있어요</p>
          <ReflectionForm
            value={draft}
            onChange={setDraft}
            subjects={subjects.map((s) => s.subject)}
            askLecture={askLecture}
          />
        </div>
      )}

      {error && (
        <div className="mt-4">
          <ErrorBox message={error} />
        </div>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => run(() => onSave(reflection && draft))}
        className={`${btnPrimary} mt-4 w-full`}
      >
        {done ? '저장' : '복습 했어요'}
      </button>
      {done && (
        <button
          type="button"
          disabled={busy}
          onClick={() => run(onUndo)}
          className="mt-1 min-h-11 w-full text-caption font-medium text-ink-2 underline underline-offset-2 disabled:opacity-40"
        >
          복습 체크 풀기
        </button>
      )}
    </section>
  )
}
