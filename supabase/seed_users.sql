-- 계정 2개를 Authentication > Users 에서 만든 뒤 실행하세요.
-- 아래 이메일 두 곳을 실제로 만든 계정 이메일로 바꾸세요.

-- 1) 학생
insert into public.users (id, name, role)
select id, '학생', 'student'
from auth.users
where email = 'student@example.com'
on conflict (id) do nothing;

-- 2) 보호자 (학생과 연결)
insert into public.users (id, name, role, student_id)
select g.id, '보호자', 'guardian', s.id
from auth.users g, auth.users s
where g.email = 'guardian@example.com'
  and s.email = 'student@example.com'
on conflict (id) do nothing;

-- 확인
select * from public.users;
