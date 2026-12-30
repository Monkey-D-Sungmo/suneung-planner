import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/context'
import Centered from './components/Centered'
import RequireRole from './components/RequireRole'
import { homePath } from './lib/routes'
import { isSupabaseConfigured } from './lib/supabase'
import GuardianBooks from './pages/guardian/GuardianBooks'
import GuardianLayout from './pages/guardian/GuardianLayout'
import WeeklySummary from './pages/guardian/WeeklySummary'
import Login from './pages/Login'
import Books from './pages/student/Books'
import Reading from './pages/student/Reading'
import Roadmap from './pages/student/Roadmap'
import Settings from './pages/student/Settings'
import StudentLayout from './pages/student/StudentLayout'
import Today from './pages/student/Today'
import WeekendReview from './pages/student/WeekendReview'

// 모의고사 화면은 그래프 라이브러리(Recharts)가 커서, 탭을 열 때 따로 불러옴
// 새 버전을 배포하면 예전 파일이 사라져서 불러오기가 실패할 수 있음 → 새로고침 안내
const Exams = lazy(() =>
  import('./pages/student/Exams').catch(() => ({
    default: () => (
      <div className="rounded-2xl border border-err/30 bg-err-soft p-4 text-caption text-err">
        <p>화면을 불러오지 못했어요. 앱이 새 버전으로 바뀌었거나 인터넷이 끊겼을 수 있어요.</p>
        <button onClick={() => location.reload()} className="mt-2 min-h-11 font-semibold underline">
          새로고침
        </button>
      </div>
    ),
  })),
)

/** 첫 화면: 로그인 여부와 역할에 따라 알맞은 곳으로 보냄 */
function Home() {
  const { loading, session, profile } = useAuth()
  if (loading) return <Centered>불러오는 중…</Centered>
  if (!session) return <Navigate to="/login" replace />
  if (!profile) return <Navigate to="/student/today" replace /> // RequireRole 이 안내 화면을 보여 줌
  return <Navigate to={homePath(profile.role)} replace />
}

function LoginRoute() {
  const { session } = useAuth()
  return session ? <Navigate to="/" replace /> : <Login />
}

export default function App() {
  if (!isSupabaseConfigured) {
    return (
      <Centered>
        <p className="text-body font-semibold text-ink">Supabase 연결 정보가 없습니다.</p>
        <p className="text-caption text-ink-2">
          내 컴퓨터: .env.example 을 복사해 .env 를 만들고 키를 넣은 뒤, npm run dev 를 다시 실행하세요.
        </p>
        <p className="text-caption text-ink-2">
          Vercel: 프로젝트 Settings → Environment Variables 에 두 키를 넣고 다시 배포(Redeploy)하세요.
        </p>
      </Centered>
    )
  }

  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<LoginRoute />} />
          <Route
            path="/student"
            element={
              <RequireRole role="student">
                <StudentLayout />
              </RequireRole>
            }
          >
            <Route index element={<Navigate to="today" replace />} />
            <Route path="today" element={<Today />} />
            <Route path="review" element={<WeekendReview />} />
            <Route path="reading" element={<Reading />} />
            <Route path="roadmap" element={<Roadmap />} />
            <Route path="books" element={<Books />} />
            <Route
              path="exams"
              element={
                <Suspense fallback={<p className="text-ink-2">불러오는 중…</p>}>
                  <Exams />
                </Suspense>
              }
            />
            <Route path="settings" element={<Settings />} />
          </Route>
          <Route
            path="/guardian"
            element={
              <RequireRole role="guardian">
                <GuardianLayout />
              </RequireRole>
            }
          >
            <Route index element={<WeeklySummary />} />
            <Route path="books" element={<GuardianBooks />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
