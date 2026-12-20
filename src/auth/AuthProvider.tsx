import type { Session } from '@supabase/supabase-js'
import { useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import type { Profile } from '../types'
import { AuthContext } from './context'

type ProfileResult = { userId: string; profile: Profile | null; error: string | null }

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessionLoaded, setSessionLoaded] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [result, setResult] = useState<ProfileResult | null>(null)

  // 로그인 상태 변화를 구독
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setSessionLoaded(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  // 로그인된 사용자의 users 행(이름·역할)을 불러옴
  const userId = session?.user.id
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    supabase
      .from('users')
      .select('id, name, role, student_id')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        setResult({
          userId,
          profile: (data as Profile | null) ?? null,
          error: error ? error.message : null,
        })
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  // 지금 로그인한 사람의 결과만 사용 (로그아웃·계정 전환 시 이전 결과는 무시)
  const current = userId && result?.userId === userId ? result : null
  const loading = !sessionLoaded || (Boolean(userId) && !current)

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return error ? error.message : null
  }

  async function signOut() {
    await supabase.auth.signOut()
  }

  return (
    <AuthContext.Provider
      value={{
        loading,
        session,
        profile: current?.profile ?? null,
        profileError: current?.error ?? null,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
