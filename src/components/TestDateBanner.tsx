import { formatKoreanDate, getTestDate } from '../lib/date'

/** 테스트 날짜를 쓰는 중이면 화면 위에 표시 (npm run dev 에서만) */
export default function TestDateBanner() {
  const testDate = getTestDate()
  if (!testDate) return null
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl bg-main-soft px-3 py-2 text-caption text-main">
      <span>
        테스트 날짜 <b>{formatKoreanDate(testDate)}</b>
      </span>
      <a href="?date=today" className="font-semibold underline underline-offset-2">
        오늘로
      </a>
    </div>
  )
}
