import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../../auth/context'
import MadeBy from '../../components/MadeBy'
import TestDateBanner from '../../components/TestDateBanner'
import { fetchStudentName } from '../../lib/data'

const tabs = [
  { to: '/guardian', label: '주간 요약', end: true },
  { to: '/guardian/books', label: '교재', end: false },
]

/** 보호자 화면 틀: 제목·로그아웃 + 메뉴(주간 요약 / 교재). '샀어요' 말고는 읽기 전용 */
export default function GuardianLayout() {
  const { signOut } = useAuth()
  const [studentName, setStudentName] = useState<string | null>(null)

  useEffect(() => {
    fetchStudentName()
      .then(setStudentName)
      .catch(() => setStudentName(null)) // 이름은 없어도 화면은 보여 줌
  }, [])

  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col px-5 pt-[max(env(safe-area-inset-top),24px)] pb-[max(env(safe-area-inset-bottom),24px)] md:px-10 md:pt-10">
      <TestDateBanner />
      <header className="mt-2 flex items-start justify-between gap-4">
        <div>
          <p className="text-caption text-ink-2">보호자 · 읽기 전용</p>
          <h1 className="mt-0.5 text-title md:text-[24px]">{studentName ? `${studentName}의 공부` : '공부 현황'}</h1>
        </div>
        <button onClick={signOut} className="min-h-11 shrink-0 px-1 text-caption text-ink-2 underline underline-offset-2">
          로그아웃
        </button>
      </header>

      <nav className="mt-5 flex gap-1 border-b border-line">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `-mb-px flex min-h-11 items-center border-b-2 px-4 text-body transition-colors ${
                isActive ? 'border-main font-semibold text-main' : 'border-transparent text-ink-2'
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>

      <main className="flex-1">
        <Outlet />
      </main>

      <MadeBy className="mt-12" />
    </div>
  )
}
