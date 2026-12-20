import type { ReactNode } from 'react'

export default function Card({
  title,
  aside,
  children,
}: {
  title: string
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="font-bold">{title}</h2>
        {aside && <div className="text-xs text-gray-500">{aside}</div>}
      </div>
      {children}
    </section>
  )
}
