import { useCallback, useEffect, useState } from 'react'
import ErrorBox from '../../components/ErrorBox'
import { CheckIcon, ExternalIcon } from '../../components/icons'
import SubjectTag from '../../components/SubjectTag'
import {
  aladinSearchUrl,
  fetchBookStatuses,
  fetchReadingBooks,
  setBookPurchased,
  setReadingPurchased,
} from '../../lib/data'
import { addDays, appToday, diffDays } from '../../lib/date'
import { btnSmall, emptyClass } from '../../lib/ui'
import type { BookStatus, DateString, ReadingBook, Subject } from '../../types'

/** 사야 하는 날이 이만큼 안으로 남으면 '빨리 사야 할 책' */
const SOON_DAYS = 14

/** 교재와 독서책을 같은 모양으로 */
type Item = {
  key: string
  id: number
  kind: 'study' | 'reading'
  subject: Subject | '독서'
  title: string
  price: number | null
  optional: boolean
  /** 출간 전이면 그 메모 ('1월 말 출간 예정') */
  releaseNote: string | null
  /** 사야 하는 날 = 시작 예정일 하루 전. 시작 예정일이 없으면 null (날짜 미정) */
  buyBy: DateString | null
  purchased: boolean
  finished: boolean
  status: string
  /** 산 책을 되돌릴 수 있는지 (DB 함수도 같은 규칙으로 막음) */
  canUndo: boolean
}

const dayBefore = (date: DateString | null) => (date ? addDays(date, -1) : null)

function studyItem(b: BookStatus): Item {
  const finished = b.completed >= b.total
  return {
    key: `study-${b.id}`,
    id: b.id,
    kind: 'study',
    subject: b.subject,
    title: b.title,
    price: b.price,
    optional: b.optional,
    releaseNote: b.release_note?.trim() || null,
    buyBy: dayBefore(b.start_date),
    purchased: b.purchased,
    finished,
    status: finished ? '다 끝냄' : !b.started ? '아직 시작 전' : b.unlocked ? '공부 중' : '앞 책을 끝내면 시작',
    canUndo: !b.started && b.completed === 0,
  }
}

function readingItem(b: ReadingBook): Item {
  return {
    key: `reading-${b.id}`,
    id: b.id,
    kind: 'reading',
    subject: '독서',
    title: b.title,
    price: null,
    optional: false,
    releaseNote: null,
    buyBy: dayBefore(b.start_date),
    purchased: b.purchased,
    finished: !!b.finished_on,
    status: b.finished_on ? '다 읽음' : b.started_on ? '읽는 중' : '아직 시작 전',
    // 저절로 시작됐어도 쪽수나 기록을 적기 전이면 되돌릴 수 있음
    canUndo: !b.finished_on && b.logs.length === 0 && !(b.started_on && b.total_pages),
  }
}

/** 안 산 책을 급한 것과 나중 것으로. 선택 교재와 출간 전인 책은 급한 쪽에 넣지 않음 */
function groupBooks(items: Item[], today: DateString) {
  // 사야 하는 날이 빠른 순서, 날짜 미정은 맨 아래 (같으면 교재 순서 그대로)
  const toBuy = items
    .filter((b) => !b.purchased && !b.finished)
    .sort((a, b) => (a.buyBy ?? '9999').localeCompare(b.buyBy ?? '9999'))
  const isSoon = (b: Item) =>
    !b.optional && !b.releaseNote && b.buyBy !== null && diffDays(today, b.buyBy) <= SOON_DAYS
  return {
    soon: toBuy.filter(isSoon),
    later: toBuy.filter((b) => !isSoon(b)),
    bought: items.filter((b) => b.purchased || b.finished),
  }
}

/** 보호자 교재 화면: 살 책(교재 + 독서책)을 급한 순서로. 바꿀 수 있는 것은 '샀음' 하나 */
export default function GuardianBooks() {
  const [books, setBooks] = useState<Item[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  /** 방금 '샀어요'를 누른 책 (바로 되돌릴 수 있게) */
  const [justBought, setJustBought] = useState<Item | null>(null)

  const reload = useCallback(
    () =>
      Promise.all([fetchBookStatuses(), fetchReadingBooks()])
        .then(([study, reading]) => {
          setBooks([...study.map(studyItem), ...reading.map(readingItem)])
          setError(null)
        })
        .catch((e: Error) => setError(e.message)),
    [],
  )
  useEffect(() => {
    reload()
  }, [reload])

  async function setPurchased(book: Item, purchased: boolean) {
    const ask = purchased ? `'${book.title}'을(를) 샀나요?` : `'${book.title}'을(를) 다시 '안 산 책'으로 옮길까요?`
    if (!window.confirm(ask)) return
    setBusy(true)
    try {
      await (book.kind === 'study' ? setBookPurchased : setReadingPurchased)(book.id, purchased, appToday())
      setJustBought(purchased ? book : null)
      await reload()
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  if (!books) {
    return (
      <div className="mx-auto mt-6 max-w-xl">
        {error ? <ErrorBox message={error} onRetry={reload} /> : <p className="text-ink-2">불러오는 중…</p>}
      </div>
    )
  }

  const today = appToday()
  const { soon, later, bought } = groupBooks(books, today)
  const total = soon.reduce((sum, b) => sum + (b.price ?? 0), 0)
  const unknown = soon.filter((b) => b.price === null).length

  return (
    <div className="mx-auto mt-6 flex max-w-xl flex-col gap-8">
      {error && <ErrorBox message={error} onRetry={reload} />}

      {justBought && (
        <div role="status" className="flex items-center gap-3 rounded-xl border border-ok bg-ok-soft py-2 pr-2 pl-4">
          <p className="min-w-0 flex-1 text-caption text-ink">
            <b className="font-semibold">{justBought.title}</b> → 산 책으로 옮겼어요
          </p>
          <button type="button" disabled={busy} onClick={() => setPurchased(justBought, false)} className={`${btnSmall} shrink-0`}>
            되돌리기
          </button>
        </div>
      )}

      <section>
        <h2 className={`px-1 text-title ${soon.length > 0 ? 'text-err' : ''}`}>빨리 사야 할 책</h2>
        {soon.length === 0 ? (
          <p className={`${emptyClass} mt-3`}>지금 급하게 살 책은 없어요.</p>
        ) : (
          <>
            <p className="mt-1 px-1 text-body font-semibold">
              이번에 살 책 {soon.length}권, 모두 {total.toLocaleString('ko-KR')}원
              {unknown > 0 && <span className="font-medium text-ink-2"> · 값 모름 {unknown}권</span>}
            </p>
            <ul className="mt-3 flex flex-col gap-3">
              {soon.map((book) => (
                <ToBuyCard key={book.key} book={book} today={today} urgent busy={busy} onBuy={() => setPurchased(book, true)} />
              ))}
            </ul>
          </>
        )}
      </section>

      <section>
        <h2 className="px-1 text-title">나중에 살 책</h2>
        {later.length === 0 ? (
          <p className={`${emptyClass} mt-3`}>나중에 살 책이 없어요.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {later.map((book) => (
              <ToBuyCard key={book.key} book={book} today={today} busy={busy} onBuy={() => setPurchased(book, true)} />
            ))}
          </ul>
        )}
      </section>

      <details className="rounded-xl border border-outline bg-card px-4">
        <summary className="min-h-11 cursor-pointer py-3 text-body font-semibold">산 책 {bought.length}권</summary>
        <ul className="divide-y divide-line border-t border-line">
          {bought.map((book) => (
            <li key={book.key} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <KindTag item={book} />
                <p className="mt-0.5 text-body leading-snug">{book.title}</p>
                <p className="mt-0.5 text-caption text-ink-2">
                  {priceText(book)} · {book.status}
                </p>
              </div>
              {book.canUndo && (
                <button type="button" disabled={busy} onClick={() => setPurchased(book, false)} className={`${btnSmall} shrink-0 px-3`}>
                  되돌리기
                </button>
              )}
            </li>
          ))}
        </ul>
      </details>

      <p className="px-1 text-caption text-ink-2">
        사야 하는 날은 시작 예정일 하루 전이에요. 샀어요를 누르면 시작할 때 할 일이 저절로 나오고, 늦게 사면 누른 다음 날부터
        나와요. 선택 교재와 날짜 미정인 책은 학생이 '시작하기'를 눌러야 해요. 독서책은 앞 책을 다 읽으면
        저절로 시작돼요.
      </p>
    </div>
  )
}

const priceText = (book: Item) => (book.price === null ? '값 모름' : `${book.price.toLocaleString('ko-KR')}원`)

/** 과목 표시. 독서책은 과목 색 대신 회색 점 */
function KindTag({ item }: { item: Item }) {
  if (item.subject !== '독서') return <SubjectTag subject={item.subject} plain />
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-caption font-medium text-ink-2">
      <span aria-hidden className="size-2 rounded-full bg-ink-3" />
      독서
    </span>
  )
}

function ToBuyCard({
  book,
  today,
  urgent = false,
  busy,
  onBuy,
}: {
  book: Item
  today: DateString
  urgent?: boolean
  busy: boolean
  onBuy: () => void
}) {
  return (
    <li className={`flex gap-3 rounded-xl border p-4 ${urgent ? 'border-err bg-err-soft' : 'border-outline bg-card'}`}>
      <div className="min-w-0 flex-1">
        <p className={`text-body font-bold tabular-nums ${urgent ? 'text-err' : 'text-ink'}`}>{whenText(book, today)}</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <KindTag item={book} />
          {book.optional && (
            <span className="rounded-full border border-line-strong px-2 text-caption text-ink-2">선택</span>
          )}
        </p>
        <h3 className="mt-0.5 text-body leading-snug font-semibold break-keep">{book.title}</h3>
        <p className="mt-1 text-caption text-ink-2">{priceText(book)}</p>
      </div>
      <div className="flex w-[92px] shrink-0 flex-col justify-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={onBuy}
          aria-label={`${book.title} 샀어요`}
          className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-caption font-semibold transition active:scale-[0.97] disabled:opacity-40 ${
            urgent ? 'bg-main-btn text-white' : 'border border-line-strong bg-card text-ink'
          }`}
        >
          <CheckIcon className="size-4" />
          샀어요
        </button>
        <a
          href={aladinSearchUrl(book.title)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${book.title} 알라딘에서 찾기`}
          className={`${btnSmall} gap-1 px-2`}
        >
          알라딘
          <ExternalIcon />
        </a>
      </div>
    </li>
  )
}

/** '1/12까지 · D-13', '1/12까지 · 늦었어요', '1월 말 출간 예정', '날짜 미정' */
function whenText(book: Item, today: DateString) {
  if (book.releaseNote) return book.releaseNote.replace(/^\d{4}년 /, '')
  const day = book.buyBy
  if (!day) return '날짜 미정'
  const left = diffDays(today, day)
  const [, m, d] = day.split('-').map(Number)
  return `${m}/${d}까지 · ${left < 0 ? '늦었어요' : left === 0 ? '오늘까지' : `D-${left}`}`
}
