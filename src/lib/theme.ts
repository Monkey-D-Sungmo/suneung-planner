import { useSyncExternalStore } from 'react'
import type { Subject } from '../types'

/**
 * 과목 색. 화면(태그·막대)은 CSS 변수 --subj-* 를 쓰고 (src/index.css),
 * 그래프(Recharts)는 SVG 속성에 실제 색이 필요해서 여기 값을 쓴다. 두 곳의 값은 같게 유지.
 */
const SUBJECT_KEY: Record<Subject, string> = {
  국어: 'kor',
  수학: 'math',
  영어: 'eng',
  한국사: 'hist',
  통합사회: 'soc',
  통합과학: 'sci',
  종합: 'all',
}

/** CSS 에서 쓰는 과목 색: var(--subj-…) */
export function subjectVar(subject: Subject): string {
  return `var(--subj-${SUBJECT_KEY[subject]})`
}

const SUBJECT_HEX: Record<'light' | 'dark', Record<Subject, string>> = {
  light: {
    국어: '#d94c80',
    수학: '#2563eb',
    영어: '#a24fe8',
    한국사: '#9a5530',
    통합사회: '#b88a0c',
    통합과학: '#0d9488',
    종합: '#6b7684',
  },
  dark: {
    국어: '#e0598c',
    수학: '#3f87f0',
    영어: '#b05fe0',
    한국사: '#a85a30',
    통합사회: '#bb9518',
    통합과학: '#1fa595',
    종합: '#8b95a1',
  },
}

/** 그래프용 색 (밝은 화면 / 다크 모드) */
export const CHART_COLORS = {
  light: { card: '#ffffff', grid: '#eef0f3', axis: '#9aa3ae', target: '#b0b8c1', ink: '#191f28' },
  dark: { card: '#1a1e24', grid: '#2b3038', axis: '#6f7884', target: '#5c6570', ink: '#eceef1' },
}

export function subjectHex(subject: Subject, mode: 'light' | 'dark'): string {
  return SUBJECT_HEX[mode][subject]
}

const query = '(prefers-color-scheme: dark)'
function subscribe(callback: () => void) {
  const mq = window.matchMedia(query)
  mq.addEventListener('change', callback)
  return () => mq.removeEventListener('change', callback)
}

/** 휴대폰(브라우저) 설정이 다크 모드인지. 설정을 바꾸면 바로 다시 그림 */
export function useColorMode(): 'light' | 'dark' {
  return useSyncExternalStore(
    subscribe,
    () => (window.matchMedia(query).matches ? 'dark' : 'light'),
    () => 'light',
  )
}
