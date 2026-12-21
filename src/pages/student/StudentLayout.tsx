import { NavLink, Outlet } from 'react-router-dom'
import MadeBy from '../../components/MadeBy'
import { BookIcon, ChartIcon, ReadingIcon, RoadmapIcon, SettingsIcon, TodayIcon } from '../../components/icons'

const tabs = [
  { to: '/student/today', label: '오늘', Icon: TodayIcon },
  { to: '/student/reading', label: '독서', Icon: ReadingIcon },
  { to: '/student/roadmap', label: '로드맵', Icon: RoadmapIcon },
  { to: '/student/books', label: '교재', Icon: BookIcon },
  { to: '/student/exams', label: '모의고사', Icon: ChartIcon },
  { to: '/student/settings', label: '설정', Icon: SettingsIcon },
]

/** 학생 화면 틀: 휴대폰 세로 기준, 하단 탭 6개 (좁은 휴대폰에서도 한 줄에 들어가게 글자 12px) */
export default function StudentLayout() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <main className="flex flex-1 flex-col px-5 pt-[max(env(safe-area-inset-top),24px)] pb-24">
        <Outlet />
        {/* 모든 탭 맨 아래 (하단 탭 바로 위) */}
        <MadeBy className="mt-auto pt-10" />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-md border-t border-line bg-card/90 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <ul className="grid grid-cols-6">
          {tabs.map(({ to, label, Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                className={({ isActive }) =>
                  `flex min-h-14 flex-col items-center justify-center gap-0.5 pt-1.5 pb-1 text-[12px] leading-4 tracking-tight whitespace-nowrap transition-colors ${
                    isActive ? 'font-semibold text-main' : 'text-ink-3'
                  }`
                }
              >
                <Icon />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
