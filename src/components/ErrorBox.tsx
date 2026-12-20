import { errorHint } from '../lib/errors'

/** 빨간 오류 상자. onRetry 를 주면 '다시 시도' 버튼 */
export default function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const hint = errorHint(message)
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
      {hint && <p className="font-semibold">{hint}</p>}
      <p className={hint ? 'mt-1 text-xs text-red-600/80' : ''}>{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-2 font-semibold underline">
          다시 시도
        </button>
      )}
    </div>
  )
}
