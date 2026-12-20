import { formatKoreanDate, getTestDate } from '../lib/date'

/** 테스트 날짜를 쓰는 중이면 화면 위에 표시 (npm run dev 에서만) */
export default function TestDateBanner() {
  const testDate = getTestDate()
  if (!testDate) return null
  return (
    <div className="rounded-lg bg-purple-100 px-3 py-2 text-xs text-purple-800">
      🧪 테스트 날짜: <b>{formatKoreanDate(testDate)}</b>
      {' · '}
      <a href="?date=today" className="underline">
        오늘로 돌아가기
      </a>
    </div>
  )
}
