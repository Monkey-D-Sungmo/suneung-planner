/** 영어 오류 메시지를 보고, 사용자가 할 수 있는 일을 한국어로 알려 줌 */
export function errorHint(message: string): string | null {
  const m = message.toLowerCase()
  if (m.includes('failed to fetch') || m.includes('networkerror') || m.includes('load failed'))
    return '인터넷 연결을 확인한 뒤 다시 시도해 주세요.'
  if (m.includes('jwt') || m.includes('refresh token'))
    return '로그인이 만료됐어요. 로그아웃 후 다시 로그인해 주세요.'
  if (m.includes('row-level security') || m.includes('permission denied'))
    return '이 계정으로는 바꿀 수 없는 내용이에요.'
  return null
}
