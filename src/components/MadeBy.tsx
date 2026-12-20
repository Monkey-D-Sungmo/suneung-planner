/** 만든이 표시 (로그인·학생 모든 탭·보호자 화면 맨 아래) */
export default function MadeBy({ className = '' }: { className?: string }) {
  return <p className={`text-center text-[14px] leading-5 font-medium text-ink-2 ${className}`}>만든이: 몽키D성모</p>
}
