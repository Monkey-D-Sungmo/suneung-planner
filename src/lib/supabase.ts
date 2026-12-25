import { createClient } from '@supabase/supabase-js'
import { holdReload } from './version'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** .env 가 비어 있으면 화면에 안내를 띄우기 위해 사용 */
export const isSupabaseConfigured = Boolean(url && anonKey)

/** 저장하는 중(읽기가 아닌 요청)에는 새 버전이 나와도 새로고침하지 않음 */
const fetchHoldingReload: typeof fetch = async (input, init) => {
  const release = (init?.method ?? 'GET') === 'GET' ? null : holdReload()
  try {
    return await fetch(input, init)
  } finally {
    release?.()
  }
}

export const supabase = createClient(
  url ?? 'http://localhost',
  anonKey ?? 'missing-key',
  { global: { fetch: fetchHoldingReload } },
)
