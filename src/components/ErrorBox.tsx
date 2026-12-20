import { errorHint } from '../lib/errors'

/** 빨간 오류 상자. onRetry 를 주면 '다시 시도' 버튼 */
export default function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const hint = errorHint(message)
  return (
    <div role="alert" className="rounded-2xl border border-err/30 bg-err-soft p-4 text-caption text-err">
      {hint && <p className="font-semibold">{hint}</p>}
      <p className={hint ? 'mt-1 opacity-80' : ''}>{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-1 -ml-1 min-h-11 px-1 font-semibold underline underline-offset-2">
          다시 시도
        </button>
      )}
    </div>
  )
}
