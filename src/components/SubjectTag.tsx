import { subjectVar } from '../lib/theme'
import type { Subject } from '../types'

/**
 * 과목 표시: 과목 색 점 + 과목 이름. 모든 화면에서 같은 색.
 * 글자는 과목 색이 아니라 기본 글자색 (색만으로 구분하지 않게 이름을 항상 함께 씀)
 */
export default function SubjectTag({ subject, plain = false }: { subject: Subject; plain?: boolean }) {
  const color = subjectVar(subject)
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 text-caption font-medium text-ink-2 ${
        plain ? '' : 'rounded-full px-2 py-0.5'
      }`}
      style={plain ? undefined : { background: `color-mix(in srgb, ${color} 13%, transparent)` }}
    >
      <span aria-hidden className="size-2 rounded-full" style={{ background: color }} />
      {subject}
    </span>
  )
}
