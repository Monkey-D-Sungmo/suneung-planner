import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchReadingBooks } from '../lib/data'
import { currentPage, dueLabel, isBehind, reachedEnd, readingNow } from '../lib/reading'
import type { DateString, ReadingBook } from '../types'

/**
 * 오늘 화면 맨 아래 독서 한 줄 (할 일·완료율에는 안 들어감). 읽는 중인 책 중 마감이 가장 가까운 것.
 * 따로 불러와서, 독서를 못 불러와도 오늘 할 일은 그대로 보임
 */
export default function ReadingLine({ today }: { today: DateString }) {
  // today 는 오늘 화면이 불러온 날짜. 날짜가 바뀌면 오늘 화면이 다시 불러오면서 같이 바뀜
  const [book, setBook] = useState<ReadingBook | null>(null)
  useEffect(() => {
    fetchReadingBooks()
      .then((books) => setBook(readingNow(books)[0] ?? null))
      .catch((e: Error) => console.error(e.message))
  }, [])
  if (!book) return null

  const page = currentPage(book)
  const due = dueLabel(book, today)
  const behind = isBehind(book, today)
  const progress = reachedEnd(book) ? '다 읽음, 소감 쓰기' : page > 0 ? `p.${page}까지` : '아직 안 읽음'
  return (
    <Link
      to="/student/reading"
      className={`flex min-h-11 flex-col justify-center rounded-xl px-3 py-2 text-caption ${
        behind ? 'bg-warn-soft text-warn-ink' : 'text-ink-2'
      }`}
    >
      <span className="flex min-w-0">
        <span className="shrink-0">독서:&nbsp;</span>
        <span className="truncate font-medium">{book.title}</span>
        <span className="shrink-0 tabular-nums">
          &nbsp;{progress}
          {due && ` · 마감 ${due}`}
        </span>
      </span>
      {behind && <span className="font-semibold">아직 절반을 못 읽었어요. 오늘 조금 읽어 볼까요?</span>}
    </Link>
  )
}
