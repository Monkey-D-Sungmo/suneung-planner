import { useAuth } from '../../auth/context'

export default function Settings() {
  const { profile, session, signOut } = useAuth()
  return (
    <section>
      <h1 className="text-xl font-bold">설정</h1>
      <p className="mt-2 text-sm text-gray-500">4단계에서 교재·단계 수정 기능이 들어갑니다.</p>

      <div className="mt-6 rounded-lg border border-gray-200 p-4 text-sm">
        <p>{profile?.name}</p>
        <p className="text-gray-500">{session?.user.email}</p>
      </div>

      <button
        onClick={signOut}
        className="mt-4 w-full rounded-lg border border-gray-300 py-3 text-sm"
      >
        로그아웃
      </button>
    </section>
  )
}
