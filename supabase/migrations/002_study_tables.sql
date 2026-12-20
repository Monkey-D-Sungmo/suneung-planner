-- 2단계: 학습 데이터 테이블 + RLS
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (001_users.sql 을 먼저 실행해 두어야 합니다)
--
-- 모든 테이블에 student_id(어느 학생의 데이터인지)를 둡니다.
-- RLS가 이 칸 하나만 보고 "내 데이터인지"를 빠르게 판단할 수 있게 하려는 것입니다.
-- 앱에서 학생이 행을 추가할 때는 student_id 를 비워 두면 자동으로 자기 id 가 들어갑니다.

-- ─────────────────────────────────────────────
-- 0. RLS 판단용 함수
--    private 스키마는 앱(API)에 노출되지 않아 외부에서 직접 호출할 수 없습니다.
--    security definer: users 테이블의 RLS를 거치지 않고 내 역할을 조회 (정책 무한반복 방지)
-- ─────────────────────────────────────────────
create schema if not exists private;
grant usage on schema private to authenticated;

-- 내가 "볼 수 있는" 학생 id: 학생이면 나 자신, 보호자면 연결된 학생
create or replace function private.readable_student_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case when u.role = 'student' then u.id else u.student_id end
  from public.users u
  where u.id = auth.uid()
$$;

-- 내가 "고칠 수 있는" 학생 id: 학생 본인일 때만 내 id, 보호자는 null(쓰기 불가)
create or replace function private.writable_student_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id
  from public.users u
  where u.id = auth.uid() and u.role = 'student'
$$;

grant execute on function private.readable_student_id() to authenticated;
grant execute on function private.writable_student_id() to authenticated;

-- 보호자가 연결된 학생의 users 행(이름 등)을 읽을 수 있게
drop policy if exists "users: guardian reads linked student" on public.users;
create policy "users: guardian reads linked student"
  on public.users for select
  to authenticated
  using (id = (select private.readable_student_id()));

-- ─────────────────────────────────────────────
-- 1. phases: 학습 단계 (기초/개념/기출/실전)
--    4단계의 end_date 가 수능일입니다. 설정 화면에서 바꿀 수 있습니다.
-- ─────────────────────────────────────────────
create table if not exists public.phases (
  id          bigint generated always as identity primary key,
  student_id  uuid not null default auth.uid() references public.users (id) on delete cascade,
  name        text not null,
  start_date  date not null,
  end_date    date not null,
  goal        text not null default '',
  sort_order  int  not null default 0,
  constraint phases_dates check (start_date <= end_date)
);

-- ─────────────────────────────────────────────
-- 2. books: 교재
--    같은 과목 안에서는 sort_order 가 작은 책을 끝내야 다음 책이 열립니다 (3단계에서 구현)
-- ─────────────────────────────────────────────
create table if not exists public.books (
  id          bigint generated always as identity primary key,
  student_id  uuid not null default auth.uid() references public.users (id) on delete cascade,
  phase_id    bigint not null references public.phases (id) on delete cascade,
  subject     text not null check (subject in ('국어', '수학', '영어', '한국사', '통합사회', '통합과학', '종합')),
  title       text not null,
  total       int  not null check (total > 0),
  unit        text not null check (unit in ('강', '쪽')),
  completed   int  not null default 0 check (completed >= 0),
  sort_order  int  not null default 0,
  optional    boolean not null default false,
  constraint books_completed_le_total check (completed <= total)
);
create index if not exists books_phase_id_idx on public.books (phase_id);
create index if not exists books_student_id_idx on public.books (student_id);

-- ─────────────────────────────────────────────
-- 3. daily_tasks: 하루 할 일 (교재별 그날 분량)
-- ─────────────────────────────────────────────
create table if not exists public.daily_tasks (
  id            bigint generated always as identity primary key,
  student_id    uuid not null default auth.uid() references public.users (id) on delete cascade,
  task_date     date not null,
  book_id       bigint not null references public.books (id) on delete cascade,
  amount        int  not null check (amount > 0),
  done          boolean not null default false,
  carried_over  boolean not null default false,  -- 전날 못 해서 넘어온 일이면 true
  created_at    timestamptz not null default now()
);
create index if not exists daily_tasks_student_date_idx on public.daily_tasks (student_id, task_date);
create index if not exists daily_tasks_book_id_idx on public.daily_tasks (book_id);

-- ─────────────────────────────────────────────
-- 4. mock_exams: 모의고사 회차
-- ─────────────────────────────────────────────
create table if not exists public.mock_exams (
  id          bigint generated always as identity primary key,
  student_id  uuid not null default auth.uid() references public.users (id) on delete cascade,
  name        text not null,          -- 회차 (예: 2027년 6월 모평)
  exam_date   date not null
);
create index if not exists mock_exams_student_id_idx on public.mock_exams (student_id);

-- ─────────────────────────────────────────────
-- 5. exam_scores: 모의고사 과목별 점수
-- ─────────────────────────────────────────────
create table if not exists public.exam_scores (
  id            bigint generated always as identity primary key,
  student_id    uuid not null default auth.uid() references public.users (id) on delete cascade,
  mock_exam_id  bigint not null references public.mock_exams (id) on delete cascade,
  subject       text not null check (subject in ('국어', '수학', '영어', '한국사', '통합사회', '통합과학')),
  raw_score     smallint check (raw_score between 0 and 100),
  grade         smallint check (grade between 1 and 9),
  percentile    smallint check (percentile between 0 and 100),
  constraint exam_scores_one_per_subject unique (mock_exam_id, subject)
);
create index if not exists exam_scores_student_id_idx on public.exam_scores (student_id);

-- ─────────────────────────────────────────────
-- 6. RLS: 학생은 자기 데이터 읽기·쓰기, 보호자는 연결된 학생 데이터 읽기만
-- ─────────────────────────────────────────────
do $$
declare
  t text;
begin
  foreach t in array array['phases', 'books', 'daily_tasks', 'mock_exams', 'exam_scores'] loop
    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists "read: own or linked student" on public.%I', t);
    execute format($p$
      create policy "read: own or linked student" on public.%I
        for select to authenticated
        using (student_id = (select private.readable_student_id()))
    $p$, t);

    execute format('drop policy if exists "insert: student only" on public.%I', t);
    execute format($p$
      create policy "insert: student only" on public.%I
        for insert to authenticated
        with check (student_id = (select private.writable_student_id()))
    $p$, t);

    execute format('drop policy if exists "update: student only" on public.%I', t);
    execute format($p$
      create policy "update: student only" on public.%I
        for update to authenticated
        using (student_id = (select private.writable_student_id()))
        with check (student_id = (select private.writable_student_id()))
    $p$, t);

    execute format('drop policy if exists "delete: student only" on public.%I', t);
    execute format($p$
      create policy "delete: student only" on public.%I
        for delete to authenticated
        using (student_id = (select private.writable_student_id()))
    $p$, t);
  end loop;
end
$$;
