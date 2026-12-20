-- 4단계: 과목별 목표 등급
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (001~003 을 먼저 실행해 두어야 합니다. 여러 번 실행해도 괜찮습니다)

create table if not exists public.target_grades (
  id          bigint generated always as identity primary key,
  student_id  uuid not null default auth.uid() references public.users (id) on delete cascade,
  subject     text not null check (subject in ('국어', '수학', '영어', '한국사', '통합사회', '통합과학')),
  grade       smallint not null check (grade between 1 and 9),
  constraint target_grades_one_per_subject unique (student_id, subject)
);

-- RLS: 다른 학습 테이블과 같은 규칙 (학생 읽기·쓰기, 보호자 읽기만)
alter table public.target_grades enable row level security;

drop policy if exists "read: own or linked student" on public.target_grades;
create policy "read: own or linked student" on public.target_grades
  for select to authenticated
  using (student_id = (select private.readable_student_id()));

drop policy if exists "insert: student only" on public.target_grades;
create policy "insert: student only" on public.target_grades
  for insert to authenticated
  with check (student_id = (select private.writable_student_id()));

drop policy if exists "update: student only" on public.target_grades;
create policy "update: student only" on public.target_grades
  for update to authenticated
  using (student_id = (select private.writable_student_id()))
  with check (student_id = (select private.writable_student_id()));

drop policy if exists "delete: student only" on public.target_grades;
create policy "delete: student only" on public.target_grades
  for delete to authenticated
  using (student_id = (select private.writable_student_id()));

-- 기본 목표: 국어·수학·통합사회·통합과학 5등급, 영어 4등급 (한국사는 목표 없음)
insert into public.target_grades (student_id, subject, grade)
select u.id, t.subject, t.grade
from public.users u
cross join (values ('국어', 5), ('수학', 5), ('영어', 4), ('통합사회', 5), ('통합과학', 5)) as t (subject, grade)
where u.role = 'student'
on conflict (student_id, subject) do nothing;

select subject, grade from public.target_grades order by grade, subject;
