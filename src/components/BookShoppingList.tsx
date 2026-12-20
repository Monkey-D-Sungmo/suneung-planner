import { useCallback, useEffect, useState } from 'react'
import { aladinSearchUrl, fetchBooks, fetchPhases, setBookPurchased } from '../lib/data'
import type { Book, Phase } from '../types'
import ErrorBox from './ErrorBox'

type Loaded = { phases: Phase[]; books: Book[] }

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`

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
    return error ? <ErrorBox message={error} onRetry={reload} /> : <p className="text-gray-500">불러오는 중…</p>
  }

  const { phases, books } = data
  const notBought = books.filter((b) => !b.purchased)
  const optionalCount = notBought.filter((b) => b.optional).length
  const priced = notBought.filter((b) => b.price !== null)
  const unknownPrice = notBought.length - priced.length
  const total = priced.reduce((sum, b) => sum + (b.price ?? 0), 0)

  return (
    <div className="flex flex-col gap-5">
      {/* 맨 위 요약 */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-blue-600 p-4 text-white">
          <p className="text-xs opacity-80">아직 안 산 책</p>
          <p className="mt-1 text-3xl font-bold">{notBought.length}권</p>
          {optionalCount > 0 && <p className="mt-1 text-xs opacity-80">선택 교재 {optionalCount}권 포함</p>}
        </div>
        <div className="rounded-2xl bg-gray-100 p-4">
          <p className="text-xs text-gray-500">안 산 책 정가 합계</p>
          <p className="mt-1 text-2xl font-bold">{won(total)}</p>
          {unknownPrice > 0 && <p className="mt-1 text-xs text-gray-500">가격 모르는 {unknownPrice}권 빼고</p>}
        </div>
      </div>

      {error && <ErrorBox message={error} onRetry={reload} />}

      {books.length === 0 && (
        <p className="rounded-xl bg-gray-50 p-6 text-center text-sm text-gray-500">
          아직 교재가 없어요.{readOnly ? '' : ' 설정에서 추가할 수 있어요.'}
        </p>
      )}

      {/* 단계별 묶음 */}
      {phases.map((phase) => {
        const phaseBooks = books.filter((b) => b.phase_id === phase.id)
        if (phaseBooks.length === 0) return null
        const bought = phaseBooks.filter((b) => b.purchased).length
        return (
          <section key={phase.id}>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-lg font-bold">{phase.name}</h2>
              <p className="text-xs text-gray-500">
                {phaseBooks.length}권 중 {bought}권 삼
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
    <article
      className={`rounded-2xl border-2 p-4 ${
        book.purchased ? 'border-green-200 bg-green-50' : 'border-gray-200 bg-white'
      } ${upcoming && !book.purchased ? 'opacity-55' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="rounded bg-gray-100 px-1.5 py-0.5 font-medium text-gray-700">{book.subject}</span>
        {book.optional && (
          <span className="rounded border border-gray-300 px-1.5 py-0.5 text-gray-600">선택</span>
        )}
        <span
          className={`ml-auto rounded px-1.5 py-0.5 ${
            upcoming ? 'bg-amber-100 text-amber-800' : 'bg-blue-50 text-blue-700'
          }`}
        >
          {upcoming ? book.release_note : '판매 중'}
        </span>
      </div>

      <h3 className="mt-2 leading-snug font-semibold">{book.title}</h3>
      <p className="mt-1 text-sm text-gray-600">
        {book.total}
        {book.unit} · {book.price !== null ? won(book.price) : '가격 미정'}
      </p>

      <div className="mt-3 flex gap-2">
        {readOnly ? (
          <span
            className={`flex flex-1 items-center justify-center rounded-xl py-2.5 text-sm font-medium ${
              book.purchased ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-500'
            }`}
          >
            {book.purchased ? '샀음 ✓' : '아직 안 삼'}
          </span>
        ) : (
          <button
            type="button"
            onClick={onToggle}
            aria-pressed={book.purchased}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl border-2 py-2.5 text-sm font-semibold ${
              book.purchased ? 'border-green-500 bg-green-500 text-white' : 'border-gray-300 bg-white text-gray-700'
            }`}
          >
            <span aria-hidden>{book.purchased ? '✓' : '☐'}</span>
            샀음
          </button>
        )}
        <a
          href={aladinSearchUrl(book.title)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-1 items-center justify-center rounded-xl bg-gray-900 py-2.5 text-sm font-semibold text-white"
        >
          구매 링크 ↗
        </a>
      </div>
    </article>
  )
}
