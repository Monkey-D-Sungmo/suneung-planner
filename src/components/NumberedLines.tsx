/** 줄바꿈마다 한 줄. '1. …' 처럼 번호가 있으면 넘친 글이 번호 아래로 들어가지 않게 */
export default function NumberedLines({ text }: { text: string }) {
  return (
    <ul className="relative flex flex-col gap-1">
      {text
        .split('\n')
        .filter((line) => line.trim())
        .map((line, i) => {
          const [, number, rest] = line.trim().match(/^(\d+\.)\s*(.+)$/) ?? [null, null, line.trim()]
          return (
            <li key={i} className="flex gap-1.5 leading-snug">
              {number && <span className="shrink-0 tabular-nums">{number}</span>}
              <span className="min-w-0 break-keep wrap-anywhere">{rest}</span>
            </li>
          )
        })}
    </ul>
  )
}
