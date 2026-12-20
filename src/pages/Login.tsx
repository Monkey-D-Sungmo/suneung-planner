import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/context'
import MadeBy from '../components/MadeBy'
import { errorHint } from '../lib/errors'
import { btnPrimary, inputClass } from '../lib/ui'

export default function Login() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    const message = await signIn(email, password)
    if (message) setError(errorHint(message) ?? '이메일 또는 비밀번호를 확인해 주세요.')
    setSubmitting(false)
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col px-6 pt-[env(safe-area-inset-top)] pb-[max(env(safe-area-inset-bottom),20px)]">
      <div className="flex flex-1 flex-col justify-center">
        <div className="mb-10 text-center">
          <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-2xl bg-main-btn text-title text-white">
            수
          </div>
          <h1 className="text-num">수능 준비</h1>
          <p className="mt-2 text-body text-ink-2">2028 수능까지, 오늘 할 일부터</p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="이메일"
            aria-label="이메일"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
          <input
            type="password"
            autoComplete="current-password"
            placeholder="비밀번호"
            aria-label="비밀번호"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
          {error && (
            <p role="alert" className="text-caption text-err">
              {error}
            </p>
          )}
          <button type="submit" disabled={submitting} className={`${btnPrimary} mt-2 w-full`}>
            {submitting ? '로그인 중…' : '로그인'}
          </button>
        </form>
      </div>
      <MadeBy />
    </div>
  )
}
