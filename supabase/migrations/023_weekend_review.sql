-- 023: 토·일 복습하기 (과목마다 숫자를 적고 체크)
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (022 까지 실행해 두어야 합니다. 이 파일은 여러 번 실행해도 안전합니다)
--
-- 하는 일: 새 표 review_checks 하나와 새 함수 save_review_check 하나만 만듦
--   한 줄 = 그 토요일(또는 일요일) 복습에서 그 과목을 했음 + 몇 개 풀어 몇 개 맞았는지 + 언제 체크했는지
--   복습할 범위와 한 줄 기록은 저장하지 않음: 앱이 그 기간에 완료한 할 일에서 계산 (src/lib/review.ts)
-- 기존 표와 함수는 고치지 않음 → 할 일·완료·공부 시간·잠금·30분·옛 일요일 복습(weekly_reviews)·돌아보기 모두 그대로
-- 되돌리기: supabase/rollback_023.sql

begin;

do $$
begin
  if to_regclass('private.backup_022') is null then
    raise exception '022 를 먼저 실행해 주세요. 아무것도 바꾸지 않았습니다.';
  end if;
end
$$;

create table if not exists public.review_checks (
  student_id   uuid not null references public.users (id),
  review_date  date not null check (extract(isodow from review_date) in (6, 7)),  -- 토요일 또는 일요일
  item         text not null check (item in ('수학', '영어 단어', '영어 독해', '영어듣기', '국어', '통합과학', '통합사회', '한국사', '종합')),
  solved       int,          -- 푼 개수
  correct      int,          -- 맞은 개수
  wrong        int,          -- 틀린 단어 개수 (영어 단어만)
  checked_on   date not null,         -- 체크한 날 (앱이 보낸 한국 날짜, 아침 6시 기준)
  checked_at   timestamptz not null,  -- 처음 체크한 시각 (DB 시계)
  primary key (student_id, review_date, item),
  check (checked_on between review_date and review_date + 1),
  -- 숫자가 비어 있으면 저장되지 않음
  check (case when item = '영어 단어'
    then wrong is not null and wrong >= 0 and solved is null and correct is null
    else wrong is null and solved is not null and correct is not null and solved >= 1 and correct between 0 and solved
  end)
);

-- 권한(RLS): 학생은 자기 것, 보호자는 연결된 학생 것 읽기만. 쓰기는 아래 함수로만
alter table public.review_checks enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'review_checks') then
    create policy "read: own or linked student" on public.review_checks
      for select to authenticated
      using (student_id = (select private.readable_student_id()));
  end if;
end
$$;
revoke all on public.review_checks from public, anon, authenticated;
grant select on public.review_checks to authenticated;

-- 체크하기 / 숫자 고치기. 복습 날과 그다음 날에만. 고쳐도 처음 체크한 시각은 그대로
create or replace function public.save_review_check(
  p_review_date date, p_item text, p_solved int, p_correct int, p_wrong int, p_date date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid := private.writable_student_id();
begin
  if sid is null then
    raise exception '학생 계정만 복습을 체크할 수 있어요';
  end if;
  if p_review_date is null or p_date is null or p_date not between p_review_date and p_review_date + 1 then
    raise exception '이 복습은 지나갔어요';
  end if;
  if p_item = '영어 단어' then
    if p_wrong is null or p_wrong < 0 then
      raise exception '틀린 단어가 몇 개인지 적어 주세요';
    end if;
  elsif p_solved is null or p_correct is null then
    raise exception '푼 개수와 맞은 개수를 적어 주세요';
  elsif p_solved < 1 then
    raise exception '푼 개수는 1개 이상이어야 해요';
  elsif p_correct < 0 or p_correct > p_solved then
    raise exception '맞은 개수는 푼 개수보다 클 수 없어요';
  end if;

  insert into public.review_checks (student_id, review_date, item, solved, correct, wrong, checked_on, checked_at)
  values (sid, p_review_date, p_item, p_solved, p_correct, p_wrong, p_date, clock_timestamp())
  on conflict (student_id, review_date, item) do update
    set solved = excluded.solved, correct = excluded.correct, wrong = excluded.wrong;
end
$$;
revoke execute on function public.save_review_check(date, text, int, int, int, date) from public, anon;
grant execute on function public.save_review_check(date, text, int, int, int, date) to authenticated;

commit;

-- 확인용: 앞의 다섯 숫자는 실행 전과 같아야 함. 새_복습_체크 는 처음 실행이면 0
select (select count(*) from public.study_sessions) as 공부_시간_기록,
       (select count(*) from public.daily_tasks where done) as 완료한_할_일,
       (select sum(completed) from public.books) as 교재_진도_합계,
       (select count(*) from public.weekly_reviews) as 옛_일요일_복습,
       (select count(*) from public.weekly_reflections) as 돌아보기,
       (select count(*) from public.review_checks) as 새_복습_체크;
