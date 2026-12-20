import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { homePath } from '../lib/routes'
import type { Role } from '../types'
import Centered from './Centered'

/** 로그인 + 역할이 맞을 때만 children 을 보여 주고, 아니면 알맞은 곳으로 보냄 */
export default function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { loading, session, profile, profileError, signOut } = useAuth()

  if (loading) return <Centered>불러오는 중…</Centered>
  if (!session) return <Navigate to="/login" replace />

  if (!profile) {
    return (
      <Centered>
        <p>계정 정보(users 테이블)를 찾을 수 없습니다.</p>
        {profileError && <p className="text-caption text-err">{profileError}</p>}
        <button onClick={signOut} className="min-h-11 rounded-xl border border-line-strong bg-card px-4 text-body text-ink">
          로그아웃
        </button>
      </Centered>
    )
  }

  if (profile.role !== role) return <Navigate to={homePath(profile.role)} replace />
  return <>{children}</>
}

