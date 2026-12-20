/** 빨간 오류 상자. onRetry 를 주면 '다시 시도' 버튼 */
export default function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
      <p>{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-2 font-semibold underline">
          다시 시도
        </button>
      )}
    </div>
  )
}
