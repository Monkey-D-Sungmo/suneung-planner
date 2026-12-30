import Card from '../../components/Card'
import SubjectTag from '../../components/SubjectTag'
import { formatKoreanDate } from '../../lib/date'
import { taskRange } from '../../lib/plan'
import { notePrompt } from '../../lib/study'
import type { DailyTaskWithBook } from '../../types'

/** 보호자용 (읽기 전용): 그 주에 완료하면서 적은 한 줄을 과목별로 모아 보기 */
export default function StudyNotesCard({
  tasks,
  notes,
}: {
  tasks: DailyTaskWithBook[]
  /** null = 못 불러옴 */
  notes: Map<number, string> | null
}) {
  // 영어듣기는 질문이 달라서 영어와 따로 묶음
  const groups = new Map<string, DailyTaskWithBook[]>()
  const written = tasks.filter((t) => t.done && notes?.has(t.id)).sort((a, b) => b.task_date.localeCompare(a.task_date))
  for (const t of written) {
    const key = `${t.book.subject} ${t.book.track ?? ''}`
    groups.set(key, [...(groups.get(key) ?? []), t])
  }

  return (
    <Card title="과목별 한 줄 기록" aside={written.length > 0 ? `${written.length}개` : undefined}>
      {written.length === 0 ? (
        <p className="text-caption text-ink-2">
          {notes ? '이 주에 적은 한 줄이 없어요.' : '한 줄 기록을 불러오지 못했어요.'}
        </p>
      ) : (
        <div className="flex flex-col">
          {[...groups].map(([key, list]) => (
            <details key={key} open className="border-b border-line last:border-b-0">
              <summary className="min-h-11 cursor-pointer py-2.5">
                <span className="inline-flex items-center gap-2 align-middle">
                  <SubjectTag subject={list[0].book.subject} plain />
                  {list[0].book.track && <span className="text-caption text-ink">{list[0].book.track}</span>}
                  <span className="text-caption text-ink-2">{list.length}개</span>
                </span>
              </summary>
              <p className="text-caption text-ink-2">{notePrompt(list[0].book).ask}</p>
              <ul className="mt-2 flex flex-col gap-2.5 pb-4">
                {list.map((t) => (
                  <li key={t.id}>
                    <p className="text-body leading-snug break-words text-ink">{notes?.get(t.id)}</p>
                    <p className="text-caption text-ink-2 tabular-nums">
                      {formatKoreanDate(t.task_date)} · {taskRange(t)}
                    </p>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      )}
    </Card>
  )
}
