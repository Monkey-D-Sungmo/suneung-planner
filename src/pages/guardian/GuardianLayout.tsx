import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../../auth/context'
import TestDateBanner from '../../components/TestDateBanner'
import { fetchStudentName } from '../../lib/data'

const tabs = [
  { to: '/guardian', label: '주간 요약', end: true },
  { to: '/guardian/books', label: '교재', end: false },
]

/** 보호자 화면 틀: 제목·로그아웃 + 메뉴(주간 요약 / 교재). 모두 읽기 전용 */
export default function GuardianLayout() {
  const { signOut } = useAuth()
  const [studentName, setStudentName] = useState<string | null>(null)

  useEffect(() => {
    fetchStudentName()
      .then(setStudentName)
      .catch(() => setStudentName(null)) // 이름은 없어도 화면은 보여 줌
  }, [])

  return (
    <div className="mx-auto min-h-dvh max-w-4xl px-4 py-6 md:px-8">
      <TestDateBanner />
      <header className="mt-2 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold md:text-2xl">{studentName ? `${studentName}의 공부` : '공부 현황'}</h1>
          <p className="mt-0.5 text-xs text-gray-500">읽기 전용 화면이에요</p>
        </div>
        <button onClick={signOut} className="shrink-0 text-sm text-gray-500 underline">
          로그아웃
        </button>
      </header>

      <nav className="mt-4 flex gap-1 border-b border-gray-200">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `-mb-px border-b-2 px-4 py-2.5 text-sm ${
                isActive ? 'border-blue-600 font-semibold text-blue-600' : 'border-transparent text-gray-500'
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>

      <Outlet />
    </div>
  )
}
