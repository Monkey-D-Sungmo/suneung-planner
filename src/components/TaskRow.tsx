import { carriedDays } from '../lib/data'
import { taskRange } from '../lib/plan'
import { formatClock, formatMinutes, formatSpan, needsAnswer, totalMinutes } from '../lib/study'
import type { DailyTaskWithBook, DateString, StudySession } from '../types'
import { CheckIcon } from './icons'
import SubjectTag from './SubjectTag'

const btnBase =
  'inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-body font-semibold transition active:scale-[0.98] disabled:opacity-40'
const btnMain = `${btnBase} flex-1 bg-main-btn text-white`
const btnLine = `${btnBase} flex-1 border border-line-strong bg-card text-ink active:bg-fill`
const btnText =
  'inline-flex min-h-11 shrink-0 items-center px-2 text-caption font-medium text-ink-2 underline underline-offset-2 disabled:opacity-40'

/** 오늘 할 일 한 줄: 시작 → 잠깐 멈춤·완료 → 완료 취소 */
export default function TaskRow({
  task,
  today,
  showMemo,
  sessions,
  now,
  busy,
  onStart,
  onPause,
  onFinish,
  onUndo,
}: {
  task: DailyTaskWithBook
  today: DateString
  showMemo: boolean
  /** 이 할 일의 공부 구간. null = 공부 시간을 못 불러옴 */
  sessions: StudySession[] | null
  /** 서버 시각(ms) */
  now: number
  busy: boolean
  onStart: () => void
  onPause: () => void
  onFinish: () => void
  onUndo: () => void
}) {
  const days = carriedDays(task, today)
  const memo = showMemo ? task.book.memo?.trim() : ''
  const running = task.done ? undefined : sessions?.find((s) => s.ended_at === null)
  const hasTime = sessions !== null && sessions.length > 0
  const minutes = sessions ? totalMinutes(sessions, now) : 0

  return (
    <li
      className={`rounded-xl border bg-card px-4 py-3 transition-colors duration-200 ${
        task.done
          ? 'border-ok'
          : running
            ? 'border-2 border-main'
            : task.carried_over
              ? 'border-2 border-warn'
              : 'border-outline'
      }`}
    >
      <div className="flex items-center gap-3">
        <div className={`min-w-0 flex-1 transition-opacity duration-200 ${task.done ? 'opacity-45' : ''}`}>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <SubjectTag subject={task.book.subject} plain />
            {task.carried_over && (
              <span className="text-caption font-semibold text-warn-ink">이월{days > 0 ? ` · ${days}일째` : ''}</span>
            )}
          </p>
          <p className="mt-1 text-body leading-snug text-ink-2">{task.book.title}</p>
          {/* 완료해도 취소선은 긋지 않음: '2~3강'의 ~ 와 겹쳐 안 읽힘 */}
          <p className="mt-0.5 text-title leading-snug tabular-nums">{taskRange(task)}</p>
        </div>
        {task.done && (
          <span role="img" aria-label="완료" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ok text-white">
            <CheckIcon className="animate-check-pop" />
          </span>
        )}
      </div>

      {memo && (
        // 말풍선: 위쪽 꼬리가 할 일을 가리킴
        <p className="relative mt-2.5 rounded-xl bg-main-soft px-3 py-2 text-caption font-medium text-ink">
          <span aria-hidden className="absolute -top-1 left-4 size-2.5 rotate-45 rounded-[2px] bg-main-soft" />
          <span className="relative">{memo}</span>
        </p>
      )}

      {task.done ? (
        <div className="mt-1 flex items-center justify-between gap-2">
          <p className="text-caption text-ink-2 tabular-nums">
            {hasTime ? `${formatSpan(sessions)} · ${formatMinutes(minutes)}` : sessions && '시간 기록 없음'}
            {sessions?.some((s) => s.edited) && ' · 수정함'}
          </p>
          <button type="button" onClick={onUndo} disabled={busy} className={btnText}>
            완료 취소
          </button>
        </div>
      ) : (
        <>
          {hasTime && (
            <p className="mt-2 text-caption font-medium text-ink-2 tabular-nums">
              {running
                ? `${formatClock(running.started_at, true)} 시작 · ${
                    needsAnswer(running, now) ? '2시간 넘게 켜져 있음' : formatMinutes(minutes)
                  }`
                : `멈춤 · 지금까지 ${formatMinutes(minutes)}`}
              {sessions.some((s) => s.edited) && ' · 수정함'}
            </p>
          )}
          <div className="mt-2 flex items-center gap-2">
            {sessions &&
              (running ? (
                <button type="button" onClick={onPause} disabled={busy} className={btnLine}>
                  잠깐 멈춤
                </button>
              ) : (
                <button type="button" onClick={onStart} disabled={busy} className={hasTime ? btnLine : btnMain}>
                  {hasTime ? '계속' : '시작'}
                </button>
              ))}
            <button type="button" onClick={onFinish} disabled={busy} className={hasTime ? btnMain : btnText}>
              {hasTime ? '완료' : '시간 없이 완료'}
            </button>
          </div>
        </>
      )}
    </li>
  )
}
