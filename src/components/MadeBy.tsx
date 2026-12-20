/** 만든이 표시 (로그인·설정·보호자 화면 맨 아래) */
export default function MadeBy({ className = '' }: { className?: string }) {
  return <p className={`text-center text-caption text-ink-3 ${className}`}>만든이: 몽키D성모</p>
}
