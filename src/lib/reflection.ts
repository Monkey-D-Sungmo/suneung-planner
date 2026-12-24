// 일요일 '돌아보기' 질문과 보기. DB(weekly_reflections)에는 value 만 저장하므로 글자(label)는 여기서 바꿔도 됨.
// value 는 이미 저장된 답과 이어지므로 바꾸지 않음
import type { Subject, WeeklyReflection } from '../types'

export type Choice = { value: string; label: string; emoji?: string }

export const HARD = 'hard'

export const MOODS: Choice[] = [
  { value: 'good', label: '잘 됐다', emoji: '😀' },
  { value: 'soso', label: '그냥 그랬다', emoji: '😐' },
  { value: HARD, label: '어려웠다', emoji: '😵' },
]

const MEMORY_REASONS: Choice[] = [
  { value: 'terms', label: '용어가 어렵다' },
  { value: 'fast', label: '강의가 빠르다' },
  { value: 'memorize', label: '외울 게 많다' },
]

/** 😵 를 눌렀을 때 고르는 이유. 종합(봉투모의고사)은 이유 없이 기분만 */
export const REASONS: Record<Subject, Choice[]> = {
  국어: [
    { value: 'read', label: '지문이 안 읽힌다' },
    { value: 'slow', label: '시간이 오래 걸린다' },
    { value: 'confused', label: '문제에서 헷갈린다' },
  ],
  수학: [
    { value: 'concept', label: '개념이 이해 안 된다' },
    { value: 'apply', label: '개념은 아는데 문제가 안 풀린다' },
    { value: 'calc', label: '계산 실수가 많다' },
  ],
  영어: [
    { value: 'forget', label: '외워도 금방 까먹는다' },
    { value: 'much', label: '하루 양이 많다' },
    { value: 'similar', label: '비슷한 단어가 헷갈린다' },
  ],
  통합과학: MEMORY_REASONS,
  통합사회: MEMORY_REASONS,
  한국사: MEMORY_REASONS,
  종합: [],
}

export const LECTURE_FIRST: Choice[] = [
  { value: 'always', label: '매번 그랬다' },
  { value: 'sometimes', label: '가끔 그랬다' },
  { value: 'rarely', label: '거의 안 그랬다' },
]

export const FOCUS: Choice[] = [
  { value: 'good', label: '잘 됐다' },
  { value: 'phone', label: '폰 때문에 끊겼다' },
  { value: 'delay', label: '자꾸 미뤘다' },
  { value: 'tired', label: '피곤했다' },
]

export const AMOUNT: Choice[] = [
  { value: 'less', label: '적다' },
  { value: 'right', label: '딱 좋다' },
  { value: 'more', label: '많다' },
]

export const PLEDGES: Choice[] = [
  { value: 'phone_away', label: '폰 다른 방에 두기' },
  { value: 'on_time', label: '정한 시간에 시작하기' },
  { value: 'retry_wrong', label: '틀린 문제 다시 보기' },
  { value: 'sleep_early', label: '일찍 자기' },
]

export const PLEDGE_KEPT: Choice[] = [
  { value: 'kept', label: '지켰다' },
  { value: 'half', label: '반쯤' },
  { value: 'missed', label: '못 지켰다' },
]

export const NOTE_MAX = 200

export const EMPTY_REFLECTION: WeeklyReflection = {
  subjects: {},
  lecture_first: null,
  focus: [],
  amount: null,
  pledge: null,
  pledge_kept: null,
  note: null,
}

export const labelOf = (choices: Choice[], value: string | null) => choices.find((c) => c.value === value)?.label ?? null

/** 여러 개 고른 답의 글자 (보기 순서대로) */
export const labelsOf = (choices: Choice[], values: string[]) =>
  choices.filter((c) => values.includes(c.value)).map((c) => c.label)

export const isEmptyReflection = (r: WeeklyReflection) =>
  Object.keys(r.subjects).length === 0 &&
  r.focus.length === 0 &&
  !r.lecture_first &&
  !r.amount &&
  !r.pledge &&
  !r.pledge_kept &&
  !r.note
