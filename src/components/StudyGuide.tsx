import type { Subject } from '../types'

export type StudyMode = 'idle' | 'running' | 'paused' | 'done'

/** 할 일 목록 바로 위 안내 문구. 지금 상황에 따라 바뀜 */
export default function StudyGuide({ mode, subject }: { mode: StudyMode; subject?: Subject }) {
  const text = {
    idle: "📌 먼저 할 과목을 정하고 → '시작' 누르고 → 책 펴기!",
    running: `✏️ ${subject} 공부 중! 다 하면 '완료' 누르기`,
    paused: "⏸ 쉬는 중. 다시 할 때 '이어서' 누르기",
    done: '🎉 오늘 할 일 끝! 고생했어',
  }[mode]
  return (
    <p
      role="status"
      className={`rounded-xl border-2 px-4 py-3.5 text-body leading-snug font-bold text-ink ${
        mode === 'done' ? 'border-ok bg-ok-soft' : 'border-main bg-main-soft'
      }`}
    >
      {text}
    </p>
  )
}
