import type { BookUnit, ExamSubject, Subject } from '../types'

/** 모의고사 점수를 입력하는 과목 (DB 체크 제약과 같은 목록) */
export const EXAM_SUBJECTS: ExamSubject[] = ['국어', '수학', '영어', '한국사', '통합사회', '통합과학']

/** 교재 과목 ('종합' = 봉투모의고사처럼 여러 과목) */
export const BOOK_SUBJECTS: Subject[] = [...EXAM_SUBJECTS, '종합']

export const BOOK_UNITS: BookUnit[] = ['강', '단원', '쪽', 'Day']

/** 분량 표시: 5강, 30쪽, 3 Day (Day 만 띄어 씀) */
export const withUnit = (amount: number | string, unit: BookUnit) => (unit === 'Day' ? `${amount} Day` : `${amount}${unit}`)

/** 모의고사 회차 고르기 버튼 (이 밖의 이름은 '직접 입력') */
export const EXAM_PRESETS = ['3월 학평', '5월 학평', '6월 모평', '7월 학평', '9월 모평', '10월 학평']
