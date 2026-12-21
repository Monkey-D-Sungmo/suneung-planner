-- 016: 일요일 '이번 주 복습' 체크 저장
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (015 까지 실행해 두어야 합니다. 이 파일은 여러 번 실행해도 안전합니다)
--
-- 하는 일: 새 표 weekly_reviews 하나만 만듦.
--   한 줄 = 그 주(월요일 날짜) 복습을 했음. 체크를 풀면 그 줄이 지워짐
--   복습할 범위는 저장하지 않음: 앱이 월~토에 체크한 할 일에서 계산
-- 기존 표(교재·할 일·독서·모의고사 등)와 함수는 읽지도 고치지도 않음
--   → 진도·이월·주간 완료율 계산에 영향 없음

begin;

create table if not exists public.weekly_reviews (
  student_id  uuid not null default auth.uid() references public.users (id) on delete cascade,
  week_start  date not null check (extract(isodow from week_start) = 1),  -- 그 주 월요일
  done_on     date not null,                                              -- 체크한 날 (앱이 보낸 한국 날짜)
  primary key (student_id, week_start)
);

-- 권한(RLS): 다른 표와 같음. 학생은 읽기·쓰기, 보호자는 읽기만
alter table public.weekly_reviews enable row level security;

drop policy if exists "read: own or linked student" on public.weekly_reviews;
create policy "read: own or linked student" on public.weekly_reviews
  for select to authenticated
  using (student_id = (select private.readable_student_id()));

drop policy if exists "insert: student only" on public.weekly_reviews;
create policy "insert: student only" on public.weekly_reviews
  for insert to authenticated
  with check (student_id = (select private.writable_student_id()));

drop policy if exists "delete: student only" on public.weekly_reviews;
create policy "delete: student only" on public.weekly_reviews
  for delete to authenticated
  using (student_id = (select private.writable_student_id()));

revoke all on public.weekly_reviews from anon, authenticated;
grant select, insert, delete on public.weekly_reviews to authenticated;

commit;

-- 확인용: 0 이 나오면 성공 (아직 복습 기록이 없음)
select count(*) as 복습_기록 from public.weekly_reviews;
