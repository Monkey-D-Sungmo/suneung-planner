import type { ReactNode } from 'react'
import {
  AMOUNT,
  FOCUS,
  HARD,
  labelOf,
  LECTURE_FIRST,
  MOODS,
  NOTE_MAX,
  PLEDGE_KEPT,
  PLEDGES,
  REASONS,
  type Choice,
} from '../lib/reflection'
import { inputClass } from '../lib/ui'
import type { Subject, WeeklyReflection } from '../types'
import SubjectTag from './SubjectTag'

/** 일요일 '돌아보기': 누르기만 하면 됨. 모두 안 골라도 되고, 고른 걸 다시 누르면 풀림 */
export default function ReflectionForm({
  value,
  onChange,
  subjects,
  askLecture,
}: {
  value: WeeklyReflection
  onChange: (next: WeeklyReflection) => void
  /** 이번 주에 공부한 과목 */
  subjects: Subject[]
  /** 국어 강의를 들은 주인지 */
  askLecture: boolean
}) {
  const set = (patch: Partial<WeeklyReflection>) => onChange({ ...value, ...patch })

  function pickMood(subject: Subject, mood: string | null) {
    const next = { ...value.subjects }
    if (mood === null) delete next[subject]
    else next[subject] = { mood, reasons: [] } // 😵 이유는 새로 고름
    set({ subjects: next })
  }

  return (
    <div className="flex flex-col gap-5">
      {subjects.map((subject) => {
        const answer = value.subjects[subject]
        return (
          <div key={subject} className="flex flex-col gap-2">
            <div role="group" aria-label={`${subject} 어땠어?`} className="flex items-center gap-2">
              <span className="w-[68px] shrink-0">
                <SubjectTag subject={subject} plain />
              </span>
              <span className="grid flex-1 grid-cols-3 gap-1.5">
                {MOODS.map((m) => (
                  <ChoiceButton
                    key={m.value}
                    on={answer?.mood === m.value}
                    onClick={() => pickMood(subject, answer?.mood === m.value ? null : m.value)}
                    className="flex-col px-1 py-1.5"
                  >
                    <span aria-hidden className="text-title leading-none">
                      {m.emoji}
                    </span>
                    {m.label}
                  </ChoiceButton>
                ))}
              </span>
            </div>
            {answer?.mood === HARD && REASONS[subject].length > 0 && (
              <Question label="뭐가 어려웠어?" note="여러 개 가능">
                <Multi
                  choices={REASONS[subject]}
                  values={answer.reasons}
                  onPick={(reasons) => set({ subjects: { ...value.subjects, [subject]: { ...answer, reasons } } })}
                />
              </Question>
            )}
            {subject === '국어' && askLecture && (
              <Question label="국어 인강, 문제 먼저 풀고 들었어?">
                <Single choices={LECTURE_FIRST} value={value.lecture_first} onPick={(v) => set({ lecture_first: v })} />
              </Question>
            )}
          </div>
        )
      })}

      <Question label="집중은 잘 됐어?" note="여러 개 가능">
        <Multi choices={FOCUS} values={value.focus} onPick={(focus) => set({ focus })} />
      </Question>
      <Question label="이번 주 양은?">
        <Single choices={AMOUNT} value={value.amount} onPick={(v) => set({ amount: v })} />
      </Question>
      <Question label="다음 주엔 이거 하나만!">
        <Single choices={PLEDGES} value={value.pledge} onPick={(v) => set({ pledge: v })} />
      </Question>

      <input
        type="text"
        aria-label="하고 싶은 말 한 줄"
        placeholder="하고 싶은 말 (안 써도 돼요)"
        maxLength={NOTE_MAX}
        value={value.note ?? ''}
        onChange={(e) => set({ note: e.target.value })}
        className={inputClass}
      />
    </div>
  )
}

/** 카드 맨 위: 지난주에 고른 다짐을 지켰는지. 고른 다짐이 없으면 묻지 않음 */
export function LastPledgeQuestion({
  pledge,
  value,
  onPick,
}: {
  pledge: string | null
  value: string | null
  onPick: (v: string | null) => void
}) {
  const label = labelOf(PLEDGES, pledge)
  if (!label) return null
  return (
    <div className="mb-4 border-b border-outline pb-4">
      <Question label={`지난주 다짐: ${label}, 지켰어?`}>
        <Single choices={PLEDGE_KEPT} value={value} onPick={onPick} />
      </Question>
    </div>
  )
}

function Question({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label}>
      <p className="text-caption font-semibold text-ink">
        {label}
        {note && <span className="ml-1.5 font-normal text-ink-2">{note}</span>}
      </p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">{children}</div>
    </div>
  )
}

/** 하나만 고르기. 고른 걸 다시 누르면 풀림 */
function Single({ choices, value, onPick }: { choices: Choice[]; value: string | null; onPick: (v: string | null) => void }) {
  return choices.map((c) => (
    <ChoiceButton key={c.value} on={value === c.value} onClick={() => onPick(value === c.value ? null : c.value)}>
      {c.label}
    </ChoiceButton>
  ))
}

function Multi({ choices, values, onPick }: { choices: Choice[]; values: string[]; onPick: (v: string[]) => void }) {
  return choices.map((c) => {
    const on = values.includes(c.value)
    return (
      <ChoiceButton key={c.value} on={on} onClick={() => onPick(on ? values.filter((v) => v !== c.value) : [...values, c.value])}>
        {c.label}
      </ChoiceButton>
    )
  })
}

function ChoiceButton({
  on,
  onClick,
  className = 'px-3.5',
  children,
}: {
  on: boolean
  onClick: () => void
  className?: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border text-caption font-medium transition active:scale-[0.98] ${className} ${
        on ? 'border-main-btn bg-main-btn text-white' : 'border-line-strong bg-card text-ink'
      }`}
    >
      {children}
    </button>
  )
}
