import type { ReactNode } from 'react'
import { formatKoreanDate } from '../lib/date'
import type { ReadingLog } from '../types'

/** 읽은 기록 목록: 날짜, 쪽, 한 문장 */
export default function ReadingLogList({
  logs,
  action,
}: {
  logs: ReadingLog[]
  /** 줄 오른쪽에 넣을 것 (학생 화면의 '수정') */
  action?: (log: ReadingLog) => ReactNode
}) {
  return (
    <ul className="divide-y divide-line">
      {logs.map((log) => (
        <li key={log.id} className="flex items-center gap-3 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="flex items-baseline gap-2">
              <span className="text-body font-semibold tabular-nums">p.{log.page}까지</span>
              <span className="text-caption text-ink-3">{formatKoreanDate(log.log_date)}</span>
            </p>
            {log.note && <p className="mt-0.5 text-body leading-snug break-words text-ink-2">{log.note}</p>}
          </div>
          {action?.(log)}
        </li>
      ))}
    </ul>
  )
}
