import type { ReactNode } from 'react'

/** 흰 카드: Material 3 outlined card (1px 테두리, 12px 모서리, 그림자 없음) */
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
    <section className={`rounded-xl border border-outline bg-card p-5 ${className}`}>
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
