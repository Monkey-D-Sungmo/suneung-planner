import { useAuth } from '../../auth/context'

/** 보호자 화면: 읽기 전용 주간 요약 (PC·휴대폰 모두) */
export default function WeeklySummary() {
  const { profile, signOut } = useAuth()
  return (
    <div className="mx-auto min-h-dvh max-w-3xl px-5 py-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-bold">주간 요약</h1>
        <button onClick={signOut} className="text-sm text-gray-500 underline">
          로그아웃
        </button>
      </header>
      <p className="mt-1 text-sm text-gray-500">{profile?.name}님, 안녕하세요.</p>
      <p className="mt-6 text-sm text-gray-500">
        4단계에서 완료율, 공부한 날 수, 이번 주 잘한 점, 최근 모의고사가 들어갑니다.
      </p>
    </div>
  )
}
