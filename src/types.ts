export type Role = 'student' | 'guardian'

/** public.users 테이블 한 행 */
export type Profile = {
  id: string
  name: string
  role: Role
  student_id: string | null
}
