import { currentPage, dueLabel, isBehind, readPercent } from '../lib/reading'
import type { DateString, ReadingBook } from '../types'

/** 책 이름·지은이·마감 + 진도 막대 (학생 독서 탭과 보호자 화면이 같이 씀) */
export default function ReadingProgress({ book, today }: { book: ReadingBook; today: DateString }) {
  const due = dueLabel(book, today)
  const percent = readPercent(book)
  const urgent = isBehind(book, today) || !!due?.endsWith('지남')
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-title leading-snug break-words">{book.title}</p>
          {book.author && <p className="mt-0.5 text-caption text-ink-2">{book.author}</p>}
        </div>
        {due && (
          <span
            className={`shrink-0 rounded-md px-2 py-0.5 text-caption font-semibold ${
              urgent ? 'bg-warn-soft text-warn-ink' : 'bg-main-soft text-main'
            }`}
          >
            마감 {due}
          </span>
        )}
      </div>
      <div
        role="progressbar"
        aria-label={`${book.title} 진도`}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-4 h-2 overflow-hidden rounded-full bg-fill"
      >
        <div className="h-full rounded-full bg-main-btn transition-[width] duration-500" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-1.5 flex justify-between text-caption text-ink-2 tabular-nums">
        <span>
          <b className="text-ink">{currentPage(book)}</b> / {book.total_pages ?? '?'}쪽
        </span>
        <span>{percent}%</span>
      </p>
    </div>
  )
}
