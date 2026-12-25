// 자주 쓰는 모양(클래스) 모음. 누르는 곳은 모두 높이 44px 이상(min-h-11)

/** 주 버튼 (메인 남색) */
export const btnPrimary =
  'inline-flex min-h-12 items-center justify-center rounded-2xl bg-main-btn px-5 text-body font-semibold text-white transition active:scale-[0.98] disabled:opacity-40'

/** 보조 버튼 (테두리만) */
export const btnSecondary =
  'inline-flex min-h-12 items-center justify-center rounded-2xl border border-line-strong bg-card px-5 text-body font-medium text-ink transition active:bg-fill disabled:opacity-40'

/** 작은 버튼 */
export const btnSmall =
  'inline-flex min-h-11 items-center justify-center rounded-xl border border-line-strong bg-card px-4 text-caption font-medium text-ink active:bg-fill'

/** 입력칸·선택칸 */
export const inputClass =
  'w-full min-h-12 rounded-xl border border-line bg-fill px-3.5 text-body text-ink outline-none transition focus:border-main focus:bg-card'

/** 입력칸 위 이름표 */
export const labelClass = 'flex flex-col gap-1.5 text-caption font-medium text-ink-2'

/** 비었을 때 안내 */
export const emptyClass = 'rounded-xl border border-dashed border-outline p-6 text-center text-caption text-ink-2'

/** 할 일 줄과 '나중에 이어서' 버튼의 id: 잠긴 버튼을 누르면 여기로 데려감 */
export const taskElementId = (taskId: number) => `task-${taskId}`
export const leaveButtonId = (taskId: number) => `leave-${taskId}`
