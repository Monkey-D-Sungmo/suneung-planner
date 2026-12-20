import { NavLink, Outlet } from 'react-router-dom'

const tabs = [
  { to: '/student/today', label: '오늘', icon: '✓' },
  { to: '/student/roadmap', label: '로드맵', icon: '🗺' },
  { to: '/student/books', label: '교재', icon: '📚' },
  { to: '/student/exams', label: '모의고사', icon: '📈' },
  { to: '/student/settings', label: '설정', icon: '⚙' },
]

/** 학생 화면 틀: 휴대폰 세로 기준, 하단 탭 5개 */
export default function StudentLayout() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-white">
      <main className="flex-1 px-5 pt-6 pb-24">
        <Outlet />
      </main>

      <nav className="fixed inset-x-0 bottom-0 mx-auto max-w-md border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <ul className="grid grid-cols-5">
          {tabs.map((tab) => (
            <li key={tab.to}>
              <NavLink
                to={tab.to}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 py-2.5 text-xs ${
                    isActive ? 'font-semibold text-blue-600' : 'text-gray-500'
                  }`
                }
              >
                <span className="text-lg leading-none" aria-hidden>
                  {tab.icon}
                </span>
                {tab.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
