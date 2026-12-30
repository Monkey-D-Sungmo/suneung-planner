-- 024: 독서 목록 (다음 책 순서, 저절로 시작, 보호자 '샀어요', 세 문장 소감)
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (023 까지 실행해 두어야 합니다. 이 파일은 여러 번 실행해도 안전합니다)
--
-- 하는 일
--   1) reading_books 에 칸 4개 추가: 순서, 시작 예정일, 샀음, 산 날
--   2) 앞으로 읽을 책 6권 넣기 (처음 한 번만). 같은 제목이 이미 있으면 넣지 않고 결과 표에 '이미 있음'
--   3) '다 읽었어요'는 세 문장(문장마다 10글자 이상)을 써야 저장됨. 이미 끝낸 책의 기록은 그대로
--   4) 읽는 책이 없으면 다음 책이 저절로 시작 (샀을 때만). 보호자는 함수로 '샀음'만 바꿈
-- 지금 있는 책(아몬드 등)과 읽은 기록, 할 일·복습·공부 시간은 고치지 않음
-- 되돌리기: supabase/rollback_024.sql

begin;

do $$
begin
  if to_regclass('public.review_checks') is null then
    raise exception '023 을 먼저 실행해 주세요. 아무것도 바꾸지 않았습니다.';
  end if;
end
$$;

-- ─────────────────────────────────────────────
-- 1. 칸 추가. 지금 있는 책과 학생이 넣는 책은 '이미 가진 책'(purchased = true), 순서는 비워 둠(맨 아래)
-- ─────────────────────────────────────────────
alter table public.reading_books
  add column if not exists sort_order   int,
  add column if not exists start_date   date,
  add column if not exists purchased    boolean not null default true,
  add column if not exists purchased_on date;

-- ─────────────────────────────────────────────
-- 2. 앞으로 읽을 책 (처음 한 번만. 나중에 고치거나 지운 뒤 다시 실행해도 되살아나지 않음)
-- ─────────────────────────────────────────────
create table if not exists private.reading_list_024 (
  sort_order int primary key,
  title      text not null,
  result     text not null
);
alter table private.reading_list_024 enable row level security;
revoke all on private.reading_list_024 from public, anon, authenticated;

do $$
declare
  sid uuid;
  b record;
  found_title text;
begin
  if exists (select 1 from private.reading_list_024) then
    raise notice '이미 024 를 실행했음 → 책은 그대로, 함수만 다시 설정';
    return;
  end if;
  select id into sid from public.users where role = 'student' order by created_at limit 1;
  if sid is null then
    raise exception '학생 계정을 찾지 못했습니다. 아무것도 바꾸지 않았습니다.';
  end if;

  for b in
    select * from (values
      (1, '휴가 갈 땐, 주기율표', '곽재식', 408, date '2026-12-31', date '2027-01-09', true),
      (2, '지적 대화를 위한 넓고 얕은 지식 1', '채사장', null, '2027-01-10', '2027-01-19', false),
      (3, '미술관에 간 화학자', '전창림', null, '2027-01-20', '2027-01-29', false),
      (4, '지적 대화를 위한 넓고 얕은 지식 2', '채사장', null, '2027-01-30', '2027-02-08', false),
      (5, '떨림과 울림', '김상욱', null, '2027-02-09', '2027-02-18', false),
      (6, '사라진 스푼', '샘 킨', null, '2027-02-19', '2027-02-28', false)
    ) v(n, title, author, pages, start_date, due_date, purchased)
    order by n
  loop
    -- 띄어쓰기와 쉼표만 다른 것도 같은 제목으로 봄
    select r.title into found_title
    from public.reading_books r
    where r.student_id = sid
      and regexp_replace(r.title, '[[:space:][:punct:]]', '', 'g') = regexp_replace(b.title, '[[:space:][:punct:]]', '', 'g')
    limit 1;
    if found_title is null then
      insert into public.reading_books (student_id, title, author, total_pages, due_date, sort_order, start_date, purchased)
      values (sid, b.title, b.author, b.pages, b.due_date, b.n, b.start_date, b.purchased);
    end if;
    insert into private.reading_list_024 values
      (b.n, b.title, case when found_title is null then '새로 넣음' else '이미 있음 (그대로 둠): ' || found_title end);
  end loop;
end
$$;

-- ─────────────────────────────────────────────
-- 3. 세 문장 소감 (화면의 src/lib/reading.ts isReviewOk 와 같은 규칙: 세 줄, 줄마다 앞뒤 빈칸 빼고 10글자 이상)
-- ─────────────────────────────────────────────
create or replace function private.reading_review_ok(p_review text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select count(*) = 3 and bool_and(char_length(regexp_replace(line, '^\s+|\s+$', '', 'g')) >= 10)
  from regexp_split_to_table(coalesce(p_review, ''), '\n') line
$$;

create or replace function private.check_reading_finish()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.finished_on is null or private.reading_review_ok(new.review) then
    return new;
  end if;
  -- 이미 끝낸 책은 그대로. 단, 세 문장을 다 쓴 소감을 나중에 줄일 수는 없음
  if tg_op = 'UPDATE' and old.finished_on is not null
     and (new.review is not distinct from old.review or not private.reading_review_ok(old.review)) then
    return new;
  end if;
  raise exception '세 문장은 꼭 써야 다음 책으로 넘어가!';
end
$$;

create or replace trigger check_reading_finish
  before insert or update on public.reading_books
  for each row execute function private.check_reading_finish();
alter table public.reading_books enable trigger check_reading_finish;

-- ─────────────────────────────────────────────
-- 4. 다음 책 시작
-- ─────────────────────────────────────────────
-- 읽는 책이 없으면 맨 앞의 다음 책을 시작. 그 책을 아직 안 샀으면 시작하지 않음 (뒤의 책으로 건너뛰지도 않음)
create or replace function private.reading_start_next(p_student uuid, p_date date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.reading_books;
begin
  if p_date is null then
    raise exception '날짜가 비어 있어요';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_student::text, 0));
  if exists (select 1 from public.reading_books
             where student_id = p_student and started_on is not null and finished_on is null) then
    return;
  end if;
  select * into b from public.reading_books
  where student_id = p_student and started_on is null and finished_on is null
  order by sort_order nulls last, id
  limit 1;
  if b.id is not null and b.purchased then
    update public.reading_books set started_on = p_date where id = b.id;
  end if;
end
$$;
revoke execute on function private.reading_start_next(uuid, date) from public, anon, authenticated;

-- '다 읽었어요'가 저장되면 바로 다음 책으로
create or replace function private.after_reading_finish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.reading_start_next(new.student_id, new.finished_on);
  return null;
end
$$;
revoke execute on function private.after_reading_finish() from public, anon, authenticated;

create or replace trigger after_reading_finish
  after update on public.reading_books
  for each row when (old.finished_on is null and new.finished_on is not null)
  execute function private.after_reading_finish();
alter table public.reading_books enable trigger after_reading_finish;

-- 독서 탭을 열 때 (읽는 책이 없는데 다음 책을 이미 가진 경우)
create or replace function public.start_next_reading(p_date date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid := private.writable_student_id();
begin
  if sid is null then
    raise exception '학생 계정만 책을 시작할 수 있어요';
  end if;
  perform private.reading_start_next(sid, p_date);
end
$$;
revoke execute on function public.start_next_reading(date) from public, anon;
grant execute on function public.start_next_reading(date) to authenticated;

-- 보호자의 '샀어요' / 되돌리기. 바뀌는 칸은 샀음·산 날, 그리고 시작한 날뿐
create or replace function public.set_reading_purchased(p_book_id bigint, p_purchased boolean, p_date date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid := private.readable_student_id();
  b public.reading_books;
begin
  if sid is null then
    raise exception '로그인한 뒤에 다시 눌러 주세요';
  end if;
  if p_purchased is null or p_date is null then
    raise exception '저장할 내용이 비어 있어요';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(sid::text, 0));

  select * into b from public.reading_books where id = p_book_id and student_id = sid;
  if not found then
    raise exception '책을 찾을 수 없어요';
  end if;
  if b.purchased = p_purchased then
    return;  -- 두 번 눌러도 안전
  end if;
  if p_purchased then
    update public.reading_books set purchased = true, purchased_on = p_date where id = b.id;
    perform private.reading_start_next(sid, p_date);
    return;
  end if;
  -- 저절로 시작됐어도 쪽수나 읽은 기록을 적기 전이면 되돌릴 수 있음
  if b.finished_on is not null
     or (b.started_on is not null and b.total_pages is not null)
     or exists (select 1 from public.reading_logs where book_id = b.id) then
    raise exception '이미 읽기 시작한 책이라 되돌릴 수 없어요';
  end if;
  update public.reading_books set purchased = false, purchased_on = null, started_on = null where id = b.id;
end
$$;
revoke execute on function public.set_reading_purchased(bigint, boolean, date) from public, anon;
grant execute on function public.set_reading_purchased(bigint, boolean, date) to authenticated;

commit;

-- 확인용: 책 6권이 '새로 넣음'인지. 오른쪽 숫자들은 실행 전과 같아야 함
select l.sort_order as 순서, l.title as 책, l.result as 결과,
       (select count(*) from public.reading_logs) as 읽은_기록,
       (select count(*) from public.reading_books where finished_on is not null) as 다_읽은_책,
       (select count(*) from public.daily_tasks where done) as 완료한_할_일,
       (select count(*) from public.study_sessions) as 공부_시간_기록,
       (select count(*) from public.review_checks) as 복습_체크
from private.reading_list_024 l
order by l.sort_order;
