import { useCallback, useEffect, useState } from 'react'
import { aladinSearchUrl, fetchBookStatuses, fetchPhases, setBookStarted } from '../lib/data'
import { appToday } from '../lib/date'
import { withUnit } from '../lib/subjects'
import type { Book, BookStatus, Phase } from '../types'
import { btnSmall, emptyClass } from '../lib/ui'
import ErrorBox from './ErrorBox'
import { CheckIcon, ExternalIcon } from './icons'
import SubjectTag from './SubjectTag'

type Loaded = { phases: Phase[]; books: BookStatus[] }

/** 출간 예정 책 (release_note 가 있으면 아직 판매 전) */
const isUpcoming = (book: Book) => book.release_note !== null && book.release_note.trim() !== ''
/** 앞 책 때문에 아직 못 하는 책: 시작을 눌러 두었거나(대기 중), 앞 책을 꼭 끝내야 하는 책(2회독) */
const waitsForPrev = (book: BookStatus) => !book.unlocked && !isFinished(book) && (book.started || book.needs_prev)
const isFinished = (book: Book) => book.completed >= book.total

/**
 * 교재 목록 (단계별 카드).
 * 학생은 '시작하기'를 누르면 그 책의 오늘 할 일이 만들어지고, 보호자(readOnly)는 상태만 본다.
 */
export default function BookShoppingList({ readOnly = false }: { readOnly?: boolean }) {
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(() => {
    Promise.all([fetchPhases(), fetchBookStatuses()])
      .then(([phases, books]) => {
        setData({ phases, books })
        setError(null)
      })
      .catch((e: Error) => setError(e.message))
  }, [])
  useEffect(reload, [reload])

  async function toggle(book: BookStatus) {
    const next = !book.started
    // 실수 방지: 취소할 때만 한 번 더 묻기
    if (!next && !window.confirm(`시작을 취소할까요?\n'${book.title}'의 못 한 할 일은 지워지고, 지금까지 진도는 그대로 남아요.`)) return
    // 먼저 화면부터 바꾸고, 저장이 실패하면 되돌림
    const set = (started: boolean, purchased: boolean) =>
      setData((d) => d && { ...d, books: d.books.map((b) => (b.id === book.id ? { ...b, started, purchased } : b)) })
    set(next, book.purchased || next)
    try {
      await setBookStarted(book.id, next, appToday())
      setError(null)
      reload() // 같은 과목 다른 책의 잠금도 바뀔 수 있음
    } catch (e) {
      set(book.started, book.purchased)
      setError((e as Error).message)
    }
  }

  if (!data) {
    return error ? <ErrorBox message={error} onRetry={reload} /> : <p className="text-ink-2">불러오는 중…</p>
  }

  const { phases, books } = data
  const notStarted = books.filter((b) => !b.started && !isFinished(b))
  const optionalCount = notStarted.filter((b) => b.optional).length
  const priced = notStarted.filter((b) => b.price !== null)
  const unknownPrice = notStarted.length - priced.length
  const total = priced.reduce((sum, b) => sum + (b.price ?? 0), 0)

  return (
    <div className="flex flex-col gap-6">
      {/* 맨 위 요약 */}
      <div className="grid grid-cols-2 divide-x divide-line rounded-xl border border-outline bg-card py-5">
        <div className="px-5">
          <p className="text-caption text-ink-2">시작 전</p>
          <p className="mt-1 text-num">
            {notStarted.length}
            <span className="ml-0.5 text-body font-semibold">권</span>
          </p>
          {optionalCount > 0 && <p className="mt-1 text-caption text-ink-3">선택 교재 {optionalCount}권 포함</p>}
        </div>
        <div className="px-5">
          <p className="text-caption text-ink-2">정가 합계</p>
          <p className="mt-1 text-num">
            {total.toLocaleString('ko-KR')}
            <span className="ml-0.5 text-body font-semibold">원</span>
          </p>
          {unknownPrice > 0 && <p className="mt-1 text-caption text-ink-3">가격 모르는 {unknownPrice}권 빼고</p>}
        </div>
      </div>

      {!readOnly && (
        <p className="-mt-3 px-1 text-caption text-ink-2">
          책을 받으면 <b className="text-ink">시작하기</b>를 눌러요. 시작한 책만 오늘 할 일에 나와요.
        </p>
      )}

      {error && <ErrorBox message={error} onRetry={reload} />}

      {books.length === 0 && (
        <p className={emptyClass}>아직 교재가 없어요.{readOnly ? '' : ' 설정에서 추가할 수 있어요.'}</p>
      )}

      {/* 단계별 묶음 */}
      {phases.map((phase) => {
        const phaseBooks = books.filter((b) => b.phase_id === phase.id)
        if (phaseBooks.length === 0) return null
        const started = phaseBooks.filter((b) => b.started).length
        return (
          <section key={phase.id}>
            <div className="mb-3 flex items-baseline justify-between px-1">
              <h2 className="text-title">{phase.name}</h2>
              <p className="text-caption text-ink-2">
                {started} / {phaseBooks.length}권 시작
              </p>
            </div>
            <ul className="flex flex-col gap-3">
              {phaseBooks.map((book) => (
                <li key={book.id}>
                  <BookCard book={book} readOnly={readOnly} onToggle={() => toggle(book)} />
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function BookCard({ book, readOnly, onToggle }: { book: BookStatus; readOnly: boolean; onToggle: () => void }) {
  const upcoming = isUpcoming(book)
  return (
    <article className="flex gap-3 rounded-xl border border-outline bg-card p-4">
      <div className={`min-w-0 flex-1 ${upcoming && !book.started ? 'opacity-50' : ''}`}>
        <div className="flex flex-wrap items-center gap-1.5">
          <SubjectTag subject={book.subject} />
          {book.optional && (
            <span className="rounded-full border border-line-strong px-2 py-0.5 text-caption text-ink-2">선택</span>
          )}
          {book.purchased && !book.started && <span className="text-caption text-ink-3">샀음</span>}
        </div>
        <h3 className="mt-2 text-body leading-snug font-semibold">{book.title}</h3>
        <p className="mt-1 text-caption text-ink-2">
          {withUnit(book.total, book.unit)} · {book.price !== null ? `${book.price.toLocaleString('ko-KR')}원` : '가격 미정'} ·{' '}
          <span className={upcoming ? 'font-semibold text-warn-ink' : ''}>{upcoming ? book.release_note : '판매 중'}</span>
        </p>
        {waitsForPrev(book) && <p className="mt-1 text-caption text-ink-3">앞 책을 끝내면 열려요</p>}
      </div>

      <div className="flex w-[92px] shrink-0 flex-col justify-center gap-2">
        <StartButton book={book} upcoming={upcoming} readOnly={readOnly} onToggle={onToggle} />
        <a
          href={aladinSearchUrl(book.title)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${book.title} 알라딘에서 찾기`}
          className={`${btnSmall} gap-1 px-2`}
        >
          구매
          <ExternalIcon />
        </a>
      </div>
    </article>
  )
}

const stateBox = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-caption font-semibold'

/** 시작하기 / 진행 중(앞 책 때문에 잠겼으면 대기 중) / 완료 (보호자는 보기만) */
function StartButton({
  book,
  upcoming,
  readOnly,
  onToggle,
}: {
  book: BookStatus
  upcoming: boolean
  readOnly: boolean
  onToggle: () => void
}) {
  const waiting = waitsForPrev(book)
  const activeClass = waiting ? 'border border-outline bg-fill text-ink-2' : 'border border-ok bg-ok-soft text-ok'
  const activeLabel = waiting ? '대기 중' : '진행 중'
  if (isFinished(book)) {
    return (
      <span className={`${stateBox} bg-ok-soft text-ok`}>
        <CheckIcon className="size-4" />
        완료
      </span>
    )
  }
  if (readOnly) {
    return book.started ? (
      <span className={`${stateBox} ${activeClass}`}>
        <span aria-hidden className="size-1.5 rounded-full bg-current" />
        {activeLabel}
      </span>
    ) : (
      <span className={`${stateBox} border border-outline text-ink-3`}>시작 전</span>
    )
  }
  if (book.started) {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-pressed
        aria-label={`${book.title} ${activeLabel} (누르면 시작 취소)`}
        className={`${stateBox} ${activeClass} active:opacity-70`}
      >
        <span aria-hidden className="size-1.5 rounded-full bg-current" />
        {activeLabel}
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={upcoming || waiting}
      aria-pressed={false}
      aria-label={
        upcoming
          ? `${book.title}: 출간 전이라 아직 시작할 수 없어요`
          : waiting
            ? `${book.title}: 앞 책을 끝내야 시작할 수 있어요`
            : `${book.title} 시작하기`
      }
      className={`${stateBox} bg-main-btn text-white transition active:scale-[0.97] disabled:bg-fill disabled:text-ink-3`}
    >
      시작하기
    </button>
  )
}
