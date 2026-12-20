import type { Role } from '../types'

/** 역할별 첫 화면 주소 */
export function homePath(role: Role) {
  return role === 'student' ? '/student/today' : '/guardian'
}
