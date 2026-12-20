import { useCallback, useEffect, useState } from 'react'
import { aladinSearchUrl, fetchBooks, fetchPhases, setBookPurchased } from '../lib/data'
import type { Book, Phase } from '../types'
import { btnSmall, emptyClass } from '../lib/ui'
import ErrorBox from './ErrorBox'
import { CheckIcon, ExternalIcon } from './icons'
import SubjectTag from './SubjectTag'

type Loaded = { phases: Phase[]; books: Book[] }

/**
 * 사야 할 교재 목록 (단계별 카드).
 * 학생은 '샀음'을 체크할 수 있고, 보호자(readOnly)는 보기만 한다.
 */
export default function BookShoppingList({ readOnly = false }: { readOnly?: boolean }) {
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(() => {
    Promise.all([fetchPhases(), fetchBooks()])
      .then(([phases, books]) => {
        setData({ phases, books })
        setError(null)
      })
      .catch((e: Error) => setError(e.message))
  }, [])
  useEffect(reload, [reload])

  async function toggle(book: Book) {
    const next = !book.purchased
    // 먼저 화면부터 바꾸고, 저장이 실패하면 되돌림
    const flip = (purchased: boolean) =>
      setData((d) => d && { ...d, books: d.books.map((b) => (b.id === book.id ? { ...b, purchased } : b)) })
    flip(next)
    try {
      await setBookPurchased(book.id, next)
    } catch (e) {
      flip(!next)
      setError((e as Error).message)
    }
  }

  if (!data) {
    return error ? <ErrorBox message={error} onRetry={reload} /> : <p className="text-ink-2">불러오는 중…</p>
  }

  const { phases, books } = data
  const notBought = books.filter((b) => !b.purchased)
  const optionalCount = notBought.filter((b) => b.optional).length
  const priced = notBought.filter((b) => b.price !== null)
  const unknownPrice = notBought.length - priced.length
  const total = priced.reduce((sum, b) => sum + (b.price ?? 0), 0)

  return (
    <div className="flex flex-col gap-6">
      {/* 맨 위 요약 */}
      <div className="grid grid-cols-2 divide-x divide-line rounded-[20px] border border-line bg-card py-5">
        <div className="px-5">
          <p className="text-caption text-ink-2">아직 안 산 책</p>
          <p className="mt-1 text-num">
            {notBought.length}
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

      {error && <ErrorBox message={error} onRetry={reload} />}

      {books.length === 0 && (
        <p className={emptyClass}>아직 교재가 없어요.{readOnly ? '' : ' 설정에서 추가할 수 있어요.'}</p>
      )}

      {/* 단계별 묶음 */}
      {phases.map((phase) => {
        const phaseBooks = books.filter((b) => b.phase_id === phase.id)
        if (phaseBooks.length === 0) return null
        const bought = phaseBooks.filter((b) => b.purchased).length
        return (
          <section key={phase.id}>
            <div className="mb-3 flex items-baseline justify-between px-1">
              <h2 className="text-title">{phase.name}</h2>
              <p className="text-caption text-ink-2">
                {bought} / {phaseBooks.length}권 삼
              </p>
            </div>
            <ul className="flex flex-col gap-2.5">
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

function BookCard({ book, readOnly, onToggle }: { book: Book; readOnly: boolean; onToggle: () => void }) {
  const upcoming = book.release_note !== null && book.release_note.trim() !== ''
  return (
    <article className="flex gap-3 rounded-[18px] border border-line bg-card p-4">
      {/* 샀음 체크 */}
      {readOnly ? (
        <span
          role="img"
          aria-label={book.purchased ? '샀음' : '아직 안 삼'}
          className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border-2 ${
            book.purchased ? 'border-ok bg-ok text-white' : 'border-line-strong'
          }`}
        >
          {book.purchased && <CheckIcon className="size-4" />}
        </span>
      ) : (
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={book.purchased}
          aria-label={`${book.title} 샀음`}
          className="-m-2 flex size-11 shrink-0 items-start justify-center p-2"
        >
          <span
            className={`flex size-7 items-center justify-center rounded-lg border-2 transition-colors duration-200 ${
              book.purchased ? 'border-ok bg-ok text-white' : 'border-line-strong bg-card'
            }`}
          >
            {book.purchased && <CheckIcon className="animate-check-pop size-4" />}
          </span>
        </button>
      )}

      <div className={`min-w-0 flex-1 ${upcoming && !book.purchased ? 'opacity-50' : ''}`}>
        <div className="flex flex-wrap items-center gap-1.5">
          <SubjectTag subject={book.subject} />
          {book.optional && (
            <span className="rounded-full border border-line-strong px-2 py-0.5 text-caption text-ink-2">선택</span>
          )}
          {book.purchased && <span className="text-caption font-semibold text-ok">샀음</span>}
        </div>
        <h3 className={`mt-2 text-body leading-snug font-semibold ${book.purchased ? 'text-ink-2' : ''}`}>
          {book.title}
        </h3>
        <p className="mt-1 text-caption text-ink-2">
          {book.total}
          {book.unit} · {book.price !== null ? `${book.price.toLocaleString('ko-KR')}원` : '가격 미정'} ·{' '}
          <span className={upcoming ? 'font-semibold text-warn-ink' : ''}>{upcoming ? book.release_note : '판매 중'}</span>
        </p>
      </div>

      <a
        href={aladinSearchUrl(book.title)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${book.title} 알라딘에서 찾기`}
        className={`${btnSmall} shrink-0 gap-1 self-center px-3`}
      >
        구매
        <ExternalIcon />
      </a>
    </article>
  )
}
