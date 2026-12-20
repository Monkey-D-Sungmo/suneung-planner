import type { Session } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'
import type { Profile } from '../types'

export type AuthState = {
  /** 세션이나 users 행을 확인하는 중이면 true */
  loading: boolean
  session: Session | null
  /** public.users 의 내 행. 로그인했는데 행이 없으면 null */
  profile: Profile | null
  profileError: string | null
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth 는 AuthProvider 안에서만 쓸 수 있습니다')
  return ctx
}
