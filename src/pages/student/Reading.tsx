import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import Card from '../../components/Card'
import ErrorBox from '../../components/ErrorBox'
import ReadingLogList from '../../components/ReadingLogList'
import ReadingProgress from '../../components/ReadingProgress'
import TestDateBanner from '../../components/TestDateBanner'
import {
  addReadingBook,
  addReadingLog,
  deleteReadingBook,
  deleteReadingLog,
  fetchReadingBooks,
  updateReadingBook,
  updateReadingLog,
} from '../../lib/data'
import { appToday, formatShortDate } from '../../lib/date'
import { useAppToday } from '../../lib/useAppToday'
import { currentPage, finishedBooks, reachedEnd, readingNow } from '../../lib/reading'
import { btnPrimary, btnSecondary, btnSmall, emptyClass, inputClass, labelClass } from '../../lib/ui'
import type { ReadingBook, ReadingLog } from '../../types'

const onlyDigits = (s: string) => s.replace(/[^0-9]/g, '')
const textareaClass = `${inputClass} resize-none py-2.5`

/** 독서 탭: 하루 분량 없이 마감날만. 책 추가·수정·기록 모두 학생이 여기서 */
export default function Reading() {
  const [books, setBooks] = useState<ReadingBook[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  const reload = useCallback(
    () =>
      fetchReadingBooks()
        .then((b) => {
          setBooks(b)
          setError(null)
        })
        .catch((e: Error) => setError(e.message)),
    [],
  )
  useEffect(() => {
    void reload()
  }, [reload])

  const now = readingNow(books ?? [])
  const waiting = (books ?? []).filter((b) => !b.started_on && !b.finished_on)
  const finished = finishedBooks(books ?? [])

  return (
    <section className="flex flex-col gap-5">
      <TestDateBanner />
      <div className="flex items-center justify-between">
        <h1 className="text-title">독서</h1>
        {books && !adding && (
          <button onClick={() => setAdding(true)} className={btnSmall}>
            + 새 책
          </button>
        )}
      </div>

      {error && <ErrorBox message={error} onRetry={reload} />}
      {!books && !error && <p className="text-ink-2">불러오는 중…</p>}

      {adding && (
        <Card title="새 책 추가">
          <BookForm
            onSaved={async () => {
              await reload()
              setAdding(false)
            }}
            onCancel={() => setAdding(false)}
          />
        </Card>
      )}

      {books && (
        <>
          {now.length === 0 && waiting.length === 0 && !adding && (
            <p className={emptyClass}>지금 읽는 책이 없어요. '+ 새 책'으로 추가해 보세요.</p>
          )}
          {now.map((book) => (
            <ReadingNowCard key={book.id} book={book} reload={reload} />
          ))}
          {waiting.map((book) => (
            <WaitingCard key={book.id} book={book} reload={reload} />
          ))}

          <div>
            <h2 className="mb-2.5 flex items-baseline justify-between px-1">
              <span className="text-body font-semibold">다 읽은 책</span>
              <span className="text-caption text-ink-2">{finished.length}권</span>
            </h2>
            {finished.length === 0 ? (
              <p className={emptyClass}>다 읽은 책이 여기에 쌓여요.</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {finished.map((book) => (
                  <FinishedCard key={book.id} book={book} reload={reload} />
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}

type Reload = () => Promise<void>

/** 지금 읽는 책: 진도, '읽었어요' / '다 읽었어요', 읽은 기록 */
function ReadingNowCard({ book, reload }: { book: ReadingBook; reload: Reload }) {
  const { today } = useAppToday() // 날짜가 바뀌면 마감 D-day 도 바뀜 (입력 중인 내용은 그대로)
  // 열려 있는 입력칸 하나 (숫자 = 고치는 기록의 id)
  const [open, setOpen] = useState<'log' | 'finish' | 'edit' | number | null>(null)
  const close = () => setOpen(null)
  const saved = async () => {
    await reload()
    close()
  }

  if (open === 'edit')
    return (
      <Card title="책 수정">
        <BookForm book={book} onSaved={saved} onCancel={close} />
      </Card>
    )

  const end = reachedEnd(book)
  return (
    <Card>
      <ReadingProgress book={book} today={today} />

      <div className="mt-4">
        {open === 'log' && !end ? (
          <LogForm book={book} onSaved={saved} onCancel={close} />
        ) : open === 'finish' && end ? (
          <FinishForm book={book} onSaved={saved} onCancel={close} />
        ) : (
          <button onClick={() => setOpen(end ? 'finish' : 'log')} className={`${btnPrimary} w-full`}>
            {end ? '다 읽었어요' : '읽었어요'}
          </button>
        )}
      </div>

      <div className="mt-5 flex items-center justify-between">
        <h2 className="text-caption font-semibold text-ink-2">읽은 기록</h2>
        <TextButton onClick={() => setOpen('edit')}>책 수정</TextButton>
      </div>
      {book.logs.length === 0 ? (
        <p className="text-caption text-ink-3">아직 기록이 없어요.</p>
      ) : typeof open === 'number' && book.logs.some((l) => l.id === open) ? (
        <LogForm key={open} book={book} log={book.logs.find((l) => l.id === open)} onSaved={saved} onCancel={close} />
      ) : (
        <ReadingLogList
          logs={book.logs}
          action={(log) => <TextButton onClick={() => setOpen(log.id)}>수정</TextButton>}
        />
      )}
    </Card>
  )
}

/** 아직 시작 전인 책. 쪽수를 모르면 시작할 때 먼저 물어봄 */
function WaitingCard({ book, reload }: { book: ReadingBook; reload: Reload }) {
  const [form, setForm] = useState<'edit' | 'start' | null>(null)
  const { busy, error, run } = useSave()

  if (form)
    return (
      <Card title={form === 'start' ? '전체 쪽수를 적고 시작해요' : '책 수정'}>
        <BookForm
          book={book}
          startNow={form === 'start'}
          onSaved={async () => {
            await reload()
            setForm(null)
          }}
          onCancel={() => setForm(null)}
        />
      </Card>
    )

  const start = () => {
    if (!book.total_pages) return setForm('start')
    void run(async () => {
      await updateReadingBook(book.id, { started_on: appToday() })
      await reload()
    })
  }
  return (
    <Card>
      <p className="text-title leading-snug break-words">{book.title}</p>
      <p className="mt-0.5 text-caption text-ink-2">
        {[book.author, book.total_pages && `${book.total_pages}쪽`, book.due_date && `마감 ${formatShortDate(book.due_date)}`]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {error && <p className="mt-2 text-caption text-err">{error}</p>}
      <div className="mt-4 flex gap-2">
        <button onClick={() => setForm('edit')} disabled={busy} className={btnSecondary}>
          수정
        </button>
        <button onClick={start} disabled={busy} className={`${btnPrimary} flex-1`}>
          시작하기
        </button>
      </div>
    </Card>
  )
}

/** 다 읽은 책: 다 읽은 날, 전체 소감, 읽은 기록(접어 둠) */
function FinishedCard({ book, reload }: { book: ReadingBook; reload: Reload }) {
  const [editing, setEditing] = useState(false)
  if (editing)
    return (
      <Card title="책 수정">
        <BookForm
          book={book}
          onSaved={async () => {
            await reload()
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      </Card>
    )
  return (
    <div className="rounded-xl border border-outline bg-card px-4 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 pt-1">
          <p className="text-body font-semibold break-words">{book.title}</p>
          <p className="mt-0.5 text-caption text-ink-2">
            {book.author && `${book.author} · `}
            {formatShortDate(book.finished_on!)} 다 읽음
          </p>
        </div>
        <TextButton onClick={() => setEditing(true)}>수정</TextButton>
      </div>
      {book.review && <p className="mt-2 text-body leading-relaxed break-words whitespace-pre-line">{book.review}</p>}
      {book.logs.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-caption font-medium text-ink-2">
            읽은 기록 {book.logs.length}개 보기
          </summary>
          <ReadingLogList logs={book.logs} />
        </details>
      )}
    </div>
  )
}

/** 읽은 기록 입력 (log 가 있으면 고치기) */
function LogForm({
  book,
  log,
  onSaved,
  onCancel,
}: {
  book: ReadingBook
  log?: ReadingLog
  onSaved: () => Promise<void>
  onCancel: () => void
}) {
  const [page, setPage] = useState(log?.page.toString() ?? '')
  const [note, setNote] = useState(log?.note ?? '')
  const { busy, error, run } = useSave()
  const total = book.total_pages ?? Infinity
  const now = currentPage(book)

  const save = () =>
    run(async () => {
      const n = Number(page)
      if (!n) throw new Error('어디까지 읽었는지 쪽수를 적어 주세요.')
      if (n > total) throw new Error(`이 책은 ${total}쪽까지예요.`)
      if (!log && n <= now) throw new Error(`지금 ${now}쪽까지 읽었어요. 그보다 뒤쪽을 적어 주세요.`)
      const values = { page: n, note: note.trim() || null }
      if (log) await updateReadingLog(log.id, values)
      else await addReadingLog({ book_id: book.id, log_date: appToday(), ...values })
      await onSaved()
    })

  return (
    <FormBox
      onSubmit={save}
      error={error}
      busy={busy}
      onCancel={onCancel}
      onDelete={
        log &&
        (() => {
          if (window.confirm(`p.${log.page}까지 읽은 기록을 지울까요?`))
            void run(async () => {
              await deleteReadingLog(log.id)
              await onSaved()
            })
        })
      }
    >
      <label className={labelClass}>
        어디까지 읽었나요? (쪽)
        <input
          inputMode="numeric"
          autoFocus
          placeholder={`지금 ${now}쪽 / 마지막 ${book.total_pages}쪽`}
          value={page}
          onChange={(e) => setPage(onlyDigits(e.target.value))}
          className={inputClass}
        />
      </label>
      <label className={labelClass}>
        한 문장 소감 (안 써도 돼요)
        <input
          maxLength={200}
          placeholder="예: 할멈이 나오는 장면이 좋았다"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={inputClass}
        />
      </label>
    </FormBox>
  )
}

/** 다 읽었어요: 전체 소감 */
function FinishForm({
  book,
  onSaved,
  onCancel,
}: {
  book: ReadingBook
  onSaved: () => Promise<void>
  onCancel: () => void
}) {
  const [review, setReview] = useState('')
  const { busy, error, run } = useSave()
  const save = () =>
    run(async () => {
      await updateReadingBook(book.id, { finished_on: appToday(), review: review.trim() || null })
      await onSaved()
    })
  return (
    <FormBox onSubmit={save} error={error} busy={busy} onCancel={onCancel}>
      <ReviewField value={review} onChange={setReview} autoFocus />
    </FormBox>
  )
}

function ReviewField({
  value,
  onChange,
  autoFocus,
}: {
  value: string
  onChange: (v: string) => void
  autoFocus?: boolean
}) {
  return (
    <label className={labelClass}>
      전체 느낌 (세 문장 정도, 짧아도 돼요)
      <textarea
        rows={4}
        maxLength={1000}
        autoFocus={autoFocus}
        placeholder="어떤 이야기였는지, 기억에 남는 장면, 읽고 든 생각"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={textareaClass}
      />
    </label>
  )
}

/** 책 추가·수정. startNow 면 저장하면서 바로 시작 */
function BookForm({
  book,
  startNow = false,
  onSaved,
  onCancel,
}: {
  book?: ReadingBook
  startNow?: boolean
  onSaved: () => Promise<void>
  onCancel: () => void
}) {
  const [form, setForm] = useState({
    title: book?.title ?? '',
    author: book?.author ?? '',
    pages: book?.total_pages?.toString() ?? '',
    due: book?.due_date ?? '',
    review: book?.review ?? '',
  })
  const { busy, error, run } = useSave()

  const save = () =>
    run(async () => {
      const pages = Number(form.pages)
      if (!form.title.trim()) throw new Error('책 이름을 적어 주세요.')
      if (!pages) throw new Error('전체 쪽수를 적어 주세요. 책 마지막 쪽 번호예요.')
      if (book && pages < currentPage(book))
        throw new Error(`이미 ${currentPage(book)}쪽까지 읽었어요. 그보다 작게 할 수 없어요.`)
      if (!form.due) throw new Error('마감날을 골라 주세요.')
      const values = {
        title: form.title.trim(),
        author: form.author.trim(),
        total_pages: pages,
        due_date: form.due,
        ...(book?.finished_on && { review: form.review.trim() || null }),
        ...(startNow && { started_on: appToday() }),
      }
      if (book) await updateReadingBook(book.id, values)
      else await addReadingBook(values)
      await onSaved()
    })

  return (
    <FormBox
      onSubmit={save}
      error={error}
      busy={busy}
      saveLabel={startNow ? '저장하고 시작' : '저장'}
      onCancel={onCancel}
      onDelete={
        book && !startNow
          ? () => {
              if (window.confirm(`'${book.title}'을(를) 지울까요?\n읽은 기록과 소감도 함께 지워져요.`))
                void run(async () => {
                  await deleteReadingBook(book.id)
                  await onSaved()
                })
            }
          : undefined
      }
    >
      <label className={labelClass}>
        책 이름
        <input
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          className={inputClass}
          autoFocus={!startNow}
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className={labelClass}>
          지은이
          <input
            value={form.author}
            onChange={(e) => setForm({ ...form, author: e.target.value })}
            className={inputClass}
          />
        </label>
        <label className={labelClass}>
          전체 쪽수
          <input
            inputMode="numeric"
            placeholder="마지막 쪽 번호"
            value={form.pages}
            onChange={(e) => setForm({ ...form, pages: onlyDigits(e.target.value) })}
            className={inputClass}
            autoFocus={startNow}
          />
        </label>
      </div>
      <label className={labelClass}>
        마감날
        <input
          type="date"
          value={form.due}
          onChange={(e) => setForm({ ...form, due: e.target.value })}
          className={inputClass}
        />
      </label>
      {book?.finished_on && <ReviewField value={form.review} onChange={(review) => setForm({ ...form, review })} />}
    </FormBox>
  )
}

/** 입력칸 틀: 오류 문구 + (삭제) 취소 저장 버튼 */
function FormBox({
  children,
  error,
  busy,
  saveLabel = '저장',
  onSubmit,
  onCancel,
  onDelete,
}: {
  children: ReactNode
  error: string | null
  busy: boolean
  saveLabel?: string
  onSubmit: () => void
  onCancel: () => void
  onDelete?: () => void
}) {
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        if (!busy) onSubmit()
      }}
    >
      {children}
      {error && (
        <p role="alert" className="text-caption text-err">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        {onDelete && (
          <button type="button" onClick={onDelete} disabled={busy} className={`${btnSecondary} px-4 text-err`}>
            삭제
          </button>
        )}
        <button type="button" onClick={onCancel} disabled={busy} className={`${btnSecondary} flex-1 px-2`}>
          취소
        </button>
        <button type="submit" disabled={busy} className={`${btnPrimary} flex-[1.6] px-2`}>
          {saveLabel}
        </button>
      </div>
    </form>
  )
}

function TextButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className="-mr-2 min-h-11 shrink-0 px-2 text-caption font-medium text-main">
      {children}
    </button>
  )
}

/** 저장 중 표시와 오류 문구 */
function useSave() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function run(save: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await save()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}
