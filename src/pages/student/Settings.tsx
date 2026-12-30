import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../auth/context'
import Card from '../../components/Card'
import ErrorBox from '../../components/ErrorBox'
import SubjectTag from '../../components/SubjectTag'
import { formatShortDate } from '../../lib/date'
import {
  addBook,
  deleteBook,
  fetchBooks,
  fetchPhases,
  fetchTargetGrades,
  saveTargetGrade,
  updateBook,
  updatePhaseDates,
} from '../../lib/data'
import { parsePlan, planToText } from '../../lib/plan'
import { BOOK_SUBJECTS, BOOK_UNITS, EXAM_SUBJECTS, withUnit } from '../../lib/subjects'
import { subjectVar } from '../../lib/theme'
import { btnPrimary, btnSecondary, inputClass, labelClass } from '../../lib/ui'
import type { Book, BookInput, ExamSubject, Phase } from '../../types'

type Loaded = {
  phases: Phase[]
  books: Book[]
  targets: Partial<Record<ExamSubject, number>>
}

const input = inputClass

export default function Settings() {
  const { profile, session, signOut } = useAuth()
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(() => {
    Promise.all([fetchPhases(), fetchBooks(), fetchTargetGrades()])
      .then(([phases, books, targets]) => {
        setData({ phases, books, targets })
        setError(null)
      })
      .catch((e: Error) => setError(e.message))
  }, [])
  useEffect(reload, [reload])

  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-title">설정</h1>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {!data ? (
        !error && <p className="text-ink-2">불러오는 중…</p>
      ) : (
        <>
          <PhaseSettings key={phasesKey(data.phases)} phases={data.phases} onSaved={reload} />
          <TargetSettings targets={data.targets} onSaved={reload} />
          <BookSettings phases={data.phases} books={data.books} onChanged={reload} />
        </>
      )}

      <Card title="계정">
        <p className="text-body font-semibold">{profile?.name}</p>
        <p className="text-caption text-ink-2">{session?.user.email}</p>
        <button onClick={signOut} className={`${btnSecondary} mt-4 w-full`}>
          로그아웃
        </button>
      </Card>

    </section>
  )
}

function phasesKey(phases: Phase[]) {
  return phases.map((p) => `${p.id}:${p.start_date}:${p.end_date}`).join('|')
}

/** 단계 기간 + 수능일 (마지막 단계 종료일) */
function PhaseSettings({ phases, onSaved }: { phases: Phase[]; onSaved: () => void }) {
  const [dates, setDates] = useState(() => phases.map((p) => ({ start: p.start_date, end: p.end_date })))
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const changed = phases.some((p, i) => p.start_date !== dates[i].start || p.end_date !== dates[i].end)

  function setDate(i: number, field: 'start' | 'end', value: string) {
    setDates((d) => d.map((x, j) => (j === i ? { ...x, [field]: value } : x)))
    setMessage(null)
  }

  async function handleSave() {
    for (let i = 0; i < phases.length; i++) {
      const { start, end } = dates[i]
      if (!start || !end) return setMessage({ ok: false, text: `${phases[i].name}: 날짜를 모두 입력해 주세요.` })
      if (start > end)
        return setMessage({ ok: false, text: `${phases[i].name}: 시작일이 종료일보다 늦어요.` })
      if (i > 0 && start <= dates[i - 1].end)
        return setMessage({
          ok: false,
          text: `${phases[i].name}: 앞 단계(${phases[i - 1].name}) 종료일 다음 날부터 시작해야 해요.`,
        })
    }
    setSaving(true)
    try {
      for (let i = 0; i < phases.length; i++) {
        if (phases[i].start_date !== dates[i].start || phases[i].end_date !== dates[i].end)
          await updatePhaseDates(phases[i].id, dates[i].start, dates[i].end)
      }
      onSaved()
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message })
      setSaving(false)
    }
  }

  return (
    <Card title="학습 단계와 수능일">
      <ol className="flex flex-col gap-4">
        {phases.map((p, i) => {
          const isLast = i === phases.length - 1
          return (
            <li key={p.id}>
              <p className="text-body font-semibold">
                {i + 1}. {p.name}
              </p>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <label className={labelClass}>
                  시작일
                  <input
                    type="date"
                    value={dates[i].start}
                    onChange={(e) => setDate(i, 'start', e.target.value)}
                    className={input}
                  />
                </label>
                <label className={`${labelClass} ${isLast ? 'font-semibold text-main' : ''}`}>
                  {isLast ? '종료일 = 수능일' : '종료일'}
                  <input
                    type="date"
                    value={dates[i].end}
                    onChange={(e) => setDate(i, 'end', e.target.value)}
                    className={`${input} ${isLast ? 'border-main' : ''}`}
                  />
                </label>
              </div>
            </li>
          )
        })}
      </ol>
      <p className="mt-4 text-caption text-ink-3">
        기간을 바꾸면 다음에 새로 만들어지는 할 일부터 하루 분량이 다시 계산돼요.
      </p>
      {message && <p className={`mt-2 text-caption ${message.ok ? 'text-ink-2' : 'text-err'}`}>{message.text}</p>}
      <button
        onClick={handleSave}
        disabled={!changed || saving}
        className={`${btnPrimary} mt-4 w-full`}
      >
        {saving ? '저장 중…' : changed ? '기간 저장' : '바뀐 내용 없음'}
      </button>
    </Card>
  )
}

/** 과목별 목표 등급: 고르는 즉시 저장 */
function TargetSettings({
  targets,
  onSaved,
}: {
  targets: Partial<Record<ExamSubject, number>>
  onSaved: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [savedSubject, setSavedSubject] = useState<ExamSubject | null>(null)

  async function handleChange(subject: ExamSubject, value: string) {
    setError(null)
    try {
      await saveTargetGrade(subject, value === '' ? null : Number(value))
      setSavedSubject(subject)
      onSaved()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <Card title="목표 등급" aside="고르면 바로 저장돼요">
      <ul className="grid grid-cols-2 gap-x-3 gap-y-4">
        {EXAM_SUBJECTS.map((subject) => (
          <li key={subject}>
            <label className={labelClass}>
              <span className="flex items-center gap-1.5">
                <SubjectTag subject={subject} plain />
                {savedSubject === subject && <span className="text-ok">저장됨</span>}
              </span>
              <select
                value={targets[subject]?.toString() ?? ''}
                onChange={(e) => handleChange(subject, e.target.value)}
                className={input}
              >
                <option value="">목표 없음</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => (
                  <option key={g} value={g}>
                    {g}등급
                  </option>
                ))}
              </select>
            </label>
          </li>
        ))}
      </ul>
      {error && <p className="mt-2 text-caption text-err">{error}</p>}
    </Card>
  )
}

/** 교재 추가·수정·삭제 (단계별) */
function BookSettings({
  phases,
  books,
  onChanged,
}: {
  phases: Phase[]
  books: Book[]
  onChanged: () => void
}) {
  /** 지금 열려 있는 편집기: 교재 id, 또는 'new-단계id' */
  const [open, setOpen] = useState<string | null>(null)

  return (
    <Card title="교재">
      <p className="mb-5 rounded-xl bg-warn-soft p-3.5 text-caption text-ink">
        전체 분량은 임시값이에요. 책을 받으면 목차를 보고 실제 강 수·쪽수로 바꿔 주세요. 수능특강·수능완성은
        책이 나오면 실제 책 이름으로 바꿔 주세요.
      </p>
      <div className="flex flex-col gap-6">
        {phases.map((phase) => {
          const phaseBooks = books.filter((b) => b.phase_id === phase.id)
          return (
            <div key={phase.id}>
              <h3 className="px-1 text-body font-semibold">
                {phase.name}{' '}
                <span className="text-caption font-normal text-ink-2">
                  {formatShortDate(phase.start_date)} ~ {formatShortDate(phase.end_date)}
                </span>
              </h3>
              <ul className="mt-2 flex flex-col divide-y divide-line rounded-xl border border-outline">
                {phaseBooks.map((book) =>
                  open === String(book.id) ? (
                    <li key={book.id} className="p-4">
                      <BookEditor
                        book={book}
                        phase={phase}
                        onDone={() => {
                          setOpen(null)
                          onChanged()
                        }}
                        onCancel={() => setOpen(null)}
                      />
                    </li>
                  ) : (
                    <li key={book.id}>
                      <button
                        onClick={() => setOpen(String(book.id))}
                        className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left active:bg-fill"
                      >
                        <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: subjectVar(book.subject) }} />
                        <span className="min-w-0 flex-1 text-body leading-snug">
                          {book.title}
                          {book.optional && (
                            <span className="ml-1.5 rounded-md border border-line-strong px-1.5 text-caption text-ink-2">
                              선택
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 text-caption text-ink-2 tabular-nums">
                          {withUnit(book.total, book.unit)}
                        </span>
                        <span className="shrink-0 text-caption font-medium text-main">수정</span>
                      </button>
                    </li>
                  ),
                )}
                <li className="p-2">
                  {open === `new-${phase.id}` ? (
                    <BookEditor
                      phase={phase}
                      onDone={() => {
                        setOpen(null)
                        onChanged()
                      }}
                      onCancel={() => setOpen(null)}
                    />
                  ) : (
                    <button
                      onClick={() => setOpen(`new-${phase.id}`)}
                      className="min-h-11 w-full rounded-xl text-caption font-semibold text-main active:bg-main-soft"
                    >
                      + 교재 추가
                    </button>
                  )}
                </li>
              </ul>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

function BookEditor({
  book,
  phase,
  onDone,
  onCancel,
}: {
  book?: Book
  phase: Phase
  onDone: () => void
  onCancel: () => void
}) {
  const [form, setForm] = useState({
    subject: book?.subject ?? BOOK_SUBJECTS[0],
    title: book?.title ?? '',
    total: book?.total.toString() ?? '',
    unit: book?.unit ?? BOOK_UNITS[0],
    optional: book?.optional ?? false,
    early_start: book?.early_start ?? true,
    no_block: book?.no_block ?? false,
    price: book?.price?.toString() ?? '',
    release_note: book?.release_note ?? '',
    start_date: book?.start_date ?? '',
    target_date: book?.target_date ?? '',
    has_ot: book?.has_ot ?? false,
    memo: book?.memo ?? '',
    plan: planToText(book?.plan ?? null),
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSave() {
    const total = Number(form.total)
    if (!form.title.trim()) return setError('책 이름을 입력해 주세요.')
    if (!Number.isInteger(total) || total <= 0) return setError('전체 분량은 1 이상의 숫자로 입력해 주세요.')
    if (book && total < book.completed)
      return setError(`이미 ${withUnit(book.completed, book.unit)}를 끝냈어요. 그보다 작게 할 수 없어요.`)

    let plan: BookInput['plan']
    try {
      plan = parsePlan(form.plan, form.has_ot ? total - 1 : total)
    } catch (e) {
      return setError((e as Error).message)
    }

    const values: BookInput = {
      phase_id: phase.id,
      subject: form.subject,
      title: form.title.trim(),
      total,
      unit: form.unit,
      optional: form.optional,
      early_start: form.early_start,
      no_block: form.no_block,
      price: form.price === '' ? null : Number(form.price),
      release_note: form.release_note.trim() || null,
      start_date: form.start_date || null,
      target_date: form.target_date || null,
      has_ot: form.has_ot,
      memo: form.memo.trim() || null,
      plan,
    }
    setBusy(true)
    setError(null)
    try {
      if (book) await updateBook(book.id, values)
      else await addBook(values, phase.sort_order)
      onDone()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (!book) return
    if (!window.confirm(`'${book.title}'을(를) 삭제할까요?\n이 교재의 진도와 할 일 기록도 함께 지워져요.`)) return
    setBusy(true)
    try {
      await deleteBook(book.id)
      onDone()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <label className={labelClass}>
        책 이름
        <input
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          className={input}
          autoFocus
        />
      </label>
      <div className="grid grid-cols-3 gap-2">
        <label className={labelClass}>
          과목
          <select
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value as Book['subject'] })}
            className={`${input} px-2`}
          >
            {BOOK_SUBJECTS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          전체 분량
          <input
            inputMode="numeric"
            value={form.total}
            onChange={(e) => setForm({ ...form, total: e.target.value.replace(/[^0-9]/g, '') })}
            className={input}
          />
        </label>
        <label className={labelClass}>
          단위
          <select
            value={form.unit}
            onChange={(e) => setForm({ ...form, unit: e.target.value as Book['unit'] })}
            className={`${input} px-2`}
          >
            {BOOK_UNITS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <label className={labelClass}>
          정가(원)
          <input
            inputMode="numeric"
            placeholder="모름"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value.replace(/[^0-9]/g, '') })}
            className={input}
          />
        </label>
        <label className={`${labelClass} col-span-2`}>
          출간 상태 (비우면 판매 중)
          <input
            placeholder="예: 2027년 1월 말 출간 예정"
            value={form.release_note}
            onChange={(e) => setForm({ ...form, release_note: e.target.value })}
            className={input}
          />
        </label>
      </div>
      <label className={labelClass}>
        시작 예정일 (산 책은 때가 되면 저절로 시작돼요)
        <input
          type="date"
          value={form.start_date}
          onChange={(e) => setForm({ ...form, start_date: e.target.value })}
          className={input}
        />
      </label>
      <div>
        <label className={labelClass}>
          목표 끝나는 날
          <input
            type="date"
            value={form.target_date}
            onChange={(e) => setForm({ ...form, target_date: e.target.value })}
            className={input}
          />
        </label>
        <p className="mt-1 flex min-h-6 items-center justify-between gap-2 text-caption text-ink-3">
          {form.plan.trim()
            ? '진도표가 있어서 이 날짜 대신 진도표대로 나와요'
            : form.target_date
              ? '이 날까지 끝나게 하루 분량을 나눠요 (다음 날 할 일부터)'
              : book?.target_days
                ? `비어 있으면 시작한 날부터 ${book.target_days}일 안에 끝나게 나눠요`
                : '비어 있으면 단계 기간에 맞춰 자동으로 정해요'}
          {form.target_date && (
            <button
              type="button"
              onClick={() => setForm({ ...form, target_date: '' })}
              className="-my-2 min-h-11 shrink-0 px-2 font-semibold text-main"
            >
              지우기
            </button>
          )}
        </p>
      </div>
      <label className={labelClass}>
        메모 (오늘 화면에 말풍선으로 보여요)
        <textarea
          rows={5}
          maxLength={300}
          placeholder={book ? '한 줄에 하나씩 적어요' : '비워 두면 과목에 맞는 메모가 저절로 들어가요'}
          value={form.memo}
          onChange={(e) => setForm({ ...form, memo: e.target.value })}
          className={`${input} py-2.5`}
        />
      </label>
      <label className="flex min-h-11 items-center gap-2.5 text-body">
        <input
          type="checkbox"
          checked={form.has_ot}
          onChange={(e) => setForm({ ...form, has_ot: e.target.checked })}
          className="size-5 accent-[var(--main-btn)]"
        />
        OT 있음 (첫날은 오리엔테이션만, 전체 분량에 포함)
      </label>
      <div>
        <label className={labelClass}>
          진도표 (한 줄 = 하루, 없으면 비워 두기)
          <textarea
            rows={form.plan ? 6 : 2}
            placeholder={'01~02\n03 + 1단원 총정리'}
            value={form.plan}
            onChange={(e) => setForm({ ...form, plan: e.target.value })}
            className={`${input} py-2.5`}
          />
        </label>
        <p className="mt-1 text-caption text-ink-3">
          적어 두면 자동으로 나누지 않고 하루에 한 줄씩 나와요. 못 한 날은 다음 날로 밀려요.
        </p>
      </div>
      <label className="flex min-h-11 items-center gap-2.5 text-body">
        <input
          type="checkbox"
          checked={form.early_start}
          onChange={(e) => setForm({ ...form, early_start: e.target.checked })}
          className="size-5 shrink-0 accent-[var(--main-btn)]"
        />
        일찍 시작 가능 (단계가 되기 전이라도)
      </label>
      <label className="flex min-h-11 items-center gap-2.5 text-body">
        <input
          type="checkbox"
          checked={form.no_block}
          onChange={(e) => setForm({ ...form, no_block: e.target.checked })}
          className="size-5 shrink-0 accent-[var(--main-btn)]"
        />
        같은 과목 다른 책을 막지 않음
      </label>
      <label className="flex min-h-11 items-center gap-2.5 text-body">
        <input
          type="checkbox"
          checked={form.optional}
          onChange={(e) => setForm({ ...form, optional: e.target.checked })}
          className="size-5 accent-[var(--main-btn)]"
        />
        선택 교재 (안 해도 되는 책)
      </label>
      {book && (
        <p className="text-caption text-ink-3">
          지금까지 {withUnit(book.completed, book.unit)} 끝냄
          {book.started_on && ` · ${formatShortDate(book.started_on)} 시작`}
        </p>
      )}
      {error && <p className="text-caption text-err">{error}</p>}
      <div className="flex gap-2">
        {book && (
          <button
            onClick={handleDelete}
            disabled={busy}
            className={`${btnSecondary} px-4 text-err`}
          >
            삭제
          </button>
        )}
        <button onClick={onCancel} disabled={busy} className={`${btnSecondary} flex-1 px-2`}>
          취소
        </button>
        <button
          onClick={handleSave}
          disabled={busy}
          className={`${btnPrimary} flex-[2]`}
        >
          {book ? '저장' : '추가'}
        </button>
      </div>
    </div>
  )
}
