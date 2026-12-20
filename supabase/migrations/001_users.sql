-- 1단계: users 테이블
-- Supabase 대시보드 > SQL Editor 에 붙여 넣고 Run 하세요.
--
-- 로그인 계정 자체는 Supabase가 auth.users 에 따로 보관합니다.
-- 이 public.users 테이블은 그 계정에 "이름, 역할, 연결된 학생"을 덧붙입니다.

create table if not exists public.users (
  id          uuid primary key references auth.users (id) on delete cascade,
  name        text not null,
  role        text not null check (role in ('student', 'guardian')),
  student_id  uuid references public.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  -- 연결된 학생 id 는 보호자만 가질 수 있음
  constraint only_guardian_has_student check (role = 'guardian' or student_id is null)
);

-- RLS(행 수준 보안): 켜 두면 정책으로 허락한 행만 읽고 쓸 수 있습니다.
alter table public.users enable row level security;

-- 로그인한 사람은 자기 행만 읽을 수 있음.
-- 쓰기 정책은 일부러 만들지 않음 → 앱에서 역할을 바꿀 수 없음 (대시보드에서만 수정)
drop policy if exists "users: read own row" on public.users;
create policy "users: read own row"
  on public.users for select
  to authenticated
  using (id = (select auth.uid()));
