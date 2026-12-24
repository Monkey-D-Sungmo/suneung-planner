-- 018: 일요일 '이번 주 복습' 카드의 '돌아보기' 저장
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (017 까지 실행해 두어야 합니다. 이 파일은 여러 번 실행해도 안전합니다)
--
-- 하는 일: 새 표 weekly_reflections 하나만 만듦. 한 줄 = 그 주(월요일 날짜)의 돌아보기
--   복습 체크(weekly_reviews)와 따로 둠: 체크를 풀면 그쪽 줄은 지워지지만 고른 답은 남아야 하므로
--   모든 칸은 비워 둘 수 있음. 고른 답은 짧은 영어 코드로 저장하고, 글자는 앱(src/lib/reflection.ts)에 있음
-- 기존 표와 함수는 고치지 않음 (새 표가 users 를 가리키는 연결(외래 키)만 생김)
-- 되돌리기: supabase/rollback_018.sql

begin;

create table if not exists public.weekly_reflections (
  student_id     uuid not null default auth.uid() references public.users (id) on delete cascade,
  week_start     date not null check (extract(isodow from week_start) = 1),  -- 그 주 월요일
  subjects       jsonb not null default '{}' check (jsonb_typeof(subjects) = 'object'),
                 -- 과목별 답: {"국어": {"mood": "hard", "reasons": ["read"]}}
  lecture_first  text,                         -- 국어 인강, 문제 먼저 풀고 들었는지
  focus          text[] not null default '{}', -- 집중 (여러 개)
  amount         text,                         -- 이번 주 양
  pledge         text,                         -- 다음 주 다짐 하나
  pledge_kept    text,                         -- '지난주' 다짐을 지켰는지
  note           text check (char_length(note) <= 200),
  primary key (student_id, week_start)
);

-- 권한(RLS): 다른 표와 같음. 학생은 읽기·쓰기, 보호자는 읽기만
alter table public.weekly_reflections enable row level security;

drop policy if exists "read: own or linked student" on public.weekly_reflections;
create policy "read: own or linked student" on public.weekly_reflections
  for select to authenticated
  using (student_id = (select private.readable_student_id()));

drop policy if exists "insert: student only" on public.weekly_reflections;
create policy "insert: student only" on public.weekly_reflections
  for insert to authenticated
  with check (student_id = (select private.writable_student_id()));

drop policy if exists "update: student only" on public.weekly_reflections;
create policy "update: student only" on public.weekly_reflections
  for update to authenticated
  using (student_id = (select private.writable_student_id()))
  with check (student_id = (select private.writable_student_id()));

revoke all on public.weekly_reflections from anon, authenticated;
grant select, insert, update on public.weekly_reflections to authenticated;

commit;

-- 확인용: 처음 실행하면 돌아보기_기록 0. 나머지는 실행 전과 같아야 함
select (select count(*) from public.weekly_reflections) as 돌아보기_기록,
       (select count(*) from public.weekly_reviews) as 복습_체크,
       (select count(*) from public.daily_tasks where done) as 완료한_할_일,
       (select sum(completed) from public.books) as 교재_진도_합계;
