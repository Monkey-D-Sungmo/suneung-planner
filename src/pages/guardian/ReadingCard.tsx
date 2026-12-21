import { useCallback, useEffect, useState } from 'react'
import Card from '../../components/Card'
import ErrorBox from '../../components/ErrorBox'
import ReadingLogList from '../../components/ReadingLogList'
import ReadingProgress from '../../components/ReadingProgress'
import { fetchReadingBooks } from '../../lib/data'
import { appToday } from '../../lib/date'
import { finishedBooks, readingNow } from '../../lib/reading'
import type { ReadingBook } from '../../types'

const RECENT_LOGS = 3

/** 보호자용 독서 (읽기 전용): 지금 읽는 책 진도, 최근 기록, 다 읽은 책 수 */
export default function ReadingCard() {
  const [books, setBooks] = useState<ReadingBook[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => {
    fetchReadingBooks()
      .then((b) => {
        setBooks(b)
        setError(null)
      })
      .catch((e: Error) => setError(e.message))
  }, [])
  useEffect(load, [load])

  if (error) return <ErrorBox message={error} onRetry={load} />
  if (!books) return null
  const now = readingNow(books)
  return (
    <Card title="독서" aside={`다 읽은 책 ${finishedBooks(books).length}권`}>
      {now.length === 0 ? (
        <p className="text-body text-ink-2">지금 읽는 책이 없어요.</p>
      ) : (
        <div className="flex flex-col gap-6">
          {now.map((book) => (
            <div key={book.id}>
              <ReadingProgress book={book} today={appToday()} />
              {book.logs.length > 0 && (
                <div className="mt-3">
                  <p className="text-caption font-semibold text-ink-2">최근 읽은 기록</p>
                  <ReadingLogList logs={book.logs.slice(0, RECENT_LOGS)} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}
