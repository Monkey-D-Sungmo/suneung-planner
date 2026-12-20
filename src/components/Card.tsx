import type { ReactNode } from 'react'

/** 흰 카드: 그림자 없이 얇은 테두리 + 둥근 모서리 */
export default function Card({
  title,
  aside,
  children,
  className = '',
}: {
  title?: ReactNode
  aside?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`rounded-[20px] border border-line bg-card p-5 ${className}`}>
      {(title || aside) && (
        <div className="mb-4 flex items-baseline justify-between gap-3">
          {title && <h2 className="text-body font-semibold">{title}</h2>}
          {aside && <div className="text-caption text-ink-2">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  )
}
