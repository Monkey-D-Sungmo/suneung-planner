import { useState } from 'react'
import { carriedDays } from '../lib/data'
import { isOtOnly, taskRange } from '../lib/plan'
import { countedMinutes, formatClock, formatMinutes, formatSpan, needsAnswer } from '../lib/study'
import { leaveButtonId, taskElementId } from '../lib/ui'
import type { DailyTaskWithBook, DateString, StudySession, Subject } from '../types'
import FinishForm, { type ManualTime } from './FinishForm'
import { CheckIcon, LockIcon } from './icons'
import SubjectTag from './SubjectTag'

const btnBase =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-body font-semibold transition active:scale-[0.98] disabled:opacity-40'
const btnMain = `${btnBase} flex-1 bg-main-btn text-white`
const btnLine = `${btnBase} flex-1 border border-line-strong bg-card text-ink active:bg-fill`
const btnText =
  'inline-flex min-h-11 shrink-0 items-center px-2 text-caption font-medium text-ink-2 underline underline-offset-2 disabled:opacity-40'
/** 누를 수는 있지만(안내가 나옴) 아직 안 되는 버튼 */
const dim = 'opacity-40'

/** 메모를 줄마다. '1. …' 처럼 번호가 있으면 넘친 글이 번호 아래로 들어가지 않게 */
function MemoLines({ text }: { text: string }) {
  return (
    <ul className="relative flex flex-col gap-1">
      {text
        .split('\n')
        .filter((line) => line.trim())
        .map((line, i) => {
          const [, number, rest] = line.trim().match(/^(\d+\.)\s*(.+)$/) ?? [null, null, line.trim()]
          return (
            <li key={i} className="flex gap-1.5 leading-snug">
              {number && <span className="shrink-0 tabular-nums">{number}</span>}
              <span className="min-w-0 break-keep wrap-anywhere">{rest}</span>
            </li>
          )
        })}
    </ul>
  )
}

/**
 * 오늘 할 일 한 줄: 시작 → 잠깐 멈춤·완료·나중에 이어서 → 완료 취소.
 * 다른 할 일을 하는 중(lockedBy)이면 버튼이 잠기고, 누르면 그 할 일로 데려감
 */
export default function TaskRow({
  task,
  today,
  showMemo,
  sessions,
  now,
  busy,
  current,
  lockedBy,
  highlight,
  canFinish,
  note,
  onStart,
  onPause,
  onLeave,
  onLocked,
  onUndo,
  allowForm,
  onSubmit,
}: {
  task: DailyTaskWithBook
  today: DateString
  showMemo: boolean
  /** 이 할 일의 공부 구간(이월되기 전 것 포함). null = 공부 시간을 못 불러옴 */
  sessions: StudySession[] | null
  /** 서버 시각(ms) */
  now: number
  busy: boolean
  /** 지금 하는 할 일인지 (멈춤 포함) */
  current: boolean
  /** 지금 하는 다른 할 일의 과목 */
  lockedBy: Subject | null
  /** 잠긴 버튼을 눌러 여기로 왔을 때 잠깐 강조 */
  highlight: boolean
  /** 완료 버튼이 켜졌는지. 화면에는 흐리게만 보이고 이유는 미리 알려 주지 않음 */
  canFinish: boolean
  /** 완료할 때 적은 한 줄 */
  note: string
  onStart: () => void
  onPause: () => void
  onLeave: () => void
  onLocked: () => void
  onUndo: () => void
  /** 적는 칸을 열어도 되는지. 안 되면 부모가 안내를 띄우고 false */
  allowForm: (kind: 'note' | 'manual') => boolean
  /** 실패하면 안내 글, 잘 되면 null */
  onSubmit: (note: string, time: ManualTime | null) => Promise<string | null>
}) {
  const [form, setForm] = useState<'note' | 'manual' | null>(null)
  const days = carriedDays(task, today)
  const memo = showMemo ? (isOtOnly(task) ? '오늘은 OT 강의만 보면 끝!' : task.book.memo?.trim()) : ''
  // 오늘 이 줄에서 한 것만. 이월되기 전 날의 것은 합계에만 더함
  const own = sessions?.filter((s) => s.task_id === task.id) ?? []
  const running = task.done ? undefined : own.find((s) => s.ended_at === null)
  const minutes = sessions ? countedMinutes(sessions, now) : 0
  const earlier = minutes - countedMinutes(own, now)
  const hasTime = own.length > 0 || minutes > 0
  const marks = `${own.some((s) => s.manual) ? ' · 직접 입력' : ''}${own.some((s) => s.edited) ? ' · 수정함' : ''}`
  const open = (kind: 'note' | 'manual') => allowForm(kind) && setForm(kind)
  /** 잠겨 있으면 원래 하던 일 대신 지금 하는 할 일로 데려감 */
  const orLocked = (action: () => void) => (lockedBy ? onLocked : action)
  const lockProps = lockedBy ? { 'aria-disabled': true, title: `${lockedBy} 공부 중` } : {}

  return (
    <li
      id={taskElementId(task.id)}
      className={`rounded-xl border bg-card px-4 py-3 transition duration-200 ${
        task.done
          ? 'border-ok'
          : current
            ? 'border-2 border-main'
            : task.carried_over
              ? 'border-2 border-warn'
              : 'border-outline'
      } ${highlight ? 'ring-4 ring-main/30' : ''}`}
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
        <div className="relative mt-2.5 rounded-xl bg-main-soft px-3 py-2 text-caption font-medium text-ink">
          <span aria-hidden className="absolute -top-1 left-4 size-2.5 rotate-45 rounded-[2px] bg-main-soft" />
          <MemoLines text={memo} />
        </div>
      )}

      {task.done ? (
        <>
          {note && <p className="mt-2 text-caption leading-snug text-ink">✍️ {note}</p>}
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="text-caption text-ink-2 tabular-nums">
              {own.length > 0
                ? `${formatSpan(own)} · ${formatMinutes(minutes - earlier)}`
                : sessions && earlier === 0 && '시간 기록 없음'}
              {earlier > 0 && `${own.length > 0 ? ' + ' : ''}전날까지 ${formatMinutes(earlier)}`}
              {marks}
            </p>
            <button type="button" onClick={onUndo} disabled={busy} className={btnText}>
              완료 취소
            </button>
          </div>
        </>
      ) : (
        <>
          {hasTime && (
            <p className="mt-2 text-caption font-medium text-ink-2 tabular-nums">
              {running && `${formatClock(running.started_at, true)} 시작 · `}
              {!running && current && '멈춤 · '}
              {running && needsAnswer(running, now)
                ? '2시간 넘게 켜져 있음'
                : `지금까지 공부한 시간 ${formatMinutes(minutes)}`}
              {marks}
            </p>
          )}
          {lockedBy && (
            <p className="mt-2 flex items-center gap-1.5 text-caption font-semibold text-main">
              <LockIcon />
              {lockedBy} 공부 중
            </p>
          )}

          {form && !lockedBy ? (
            <FinishForm
              key={form}
              book={task.book}
              day={today}
              manual={form === 'manual'}
              initialNote={note}
              busy={busy}
              onCancel={() => setForm(null)}
              onSubmit={async (text, time) => {
                const failed = await onSubmit(text, time)
                if (failed === null) setForm(null)
                return failed
              }}
            />
          ) : (
            sessions && (
              <>
                <div className="mt-2 flex items-center gap-2">
                  {running ? (
                    <button type="button" onClick={onPause} disabled={busy} className={btnLine}>
                      잠깐 멈춤
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={orLocked(onStart)}
                      disabled={busy}
                      {...lockProps}
                      className={`${hasTime ? btnLine : btnMain} ${lockedBy ? dim : ''}`}
                    >
                      {lockedBy && <LockIcon />}
                      {own.length > 0 ? '이어서' : '시작'}
                    </button>
                  )}
                  {hasTime && (
                    <button
                      type="button"
                      onClick={orLocked(() => open('note'))}
                      disabled={busy}
                      aria-disabled={lockedBy !== null || !canFinish}
                      className={`${btnMain} ${lockedBy || !canFinish ? dim : ''}`}
                    >
                      완료
                    </button>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2">
                  {current && (
                    <button
                      id={leaveButtonId(task.id)}
                      type="button"
                      onClick={onLeave}
                      disabled={busy}
                      className={`${btnText} -ml-2`}
                    >
                      나중에 이어서
                    </button>
                  )}
                  {!running && (
                    <button
                      type="button"
                      onClick={orLocked(() => open('manual'))}
                      disabled={busy}
                      {...lockProps}
                      className={`${btnText} ${current ? '-mr-2' : '-ml-2'} ${lockedBy ? dim : ''}`}
                    >
                      시작을 깜빡했어요
                    </button>
                  )}
                </div>
              </>
            )
          )}
        </>
      )}
    </li>
  )
}
