import type { ReviewSubject } from '../lib/review'
import { CheckIcon } from './icons'
import SubjectTag from './SubjectTag'

/** 일요일 '이번 주 복습' 카드 (진도·이월·완료율과 무관). 체크하면 한 줄로 접힘, 다시 누르면 풀림 */
export default function WeeklyReviewCard({
  subjects,
  done,
  onToggle,
}: {
  subjects: ReviewSubject[]
  done: boolean
  onToggle: () => void
}) {
  if (done)
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-pressed
        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-ok bg-card px-4 py-2 text-left"
      >
        <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ok text-white">
          <CheckIcon className="size-4" />
        </span>
        <span className="text-body font-medium text-ink-2">이번 주 복습 했어요</span>
      </button>
    )

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={false}
      className="block w-full rounded-xl border border-main bg-main-soft px-4 py-3.5 text-left transition-transform duration-200 active:scale-[0.985]"
    >
      <span className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block text-title text-main">이번 주 복습</span>
          <span className="mt-1 block text-caption leading-snug text-ink-2">
            새 공부 전에 30~40분만! 틀린 문제랑 헷갈린 단어만 다시 보기
          </span>
        </span>
        <span aria-hidden className="size-9 shrink-0 rounded-full border-2 border-main bg-card" />
      </span>
      <span className="mt-3 flex flex-col gap-2.5 border-t border-outline pt-3">
        {subjects.map(({ subject, books }) => (
          <span key={subject} className="flex items-start gap-3">
            <span className="w-[72px] shrink-0 pt-0.5">
              <SubjectTag subject={subject} plain />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              {books.map((b) => (
                <span key={b.id} className="block">
                  <span className="block text-body leading-snug font-semibold text-ink tabular-nums">{b.range}</span>
                  <span className="block truncate text-caption text-ink-2">{b.title}</span>
                </span>
              ))}
            </span>
          </span>
        ))}
      </span>
    </button>
  )
}
