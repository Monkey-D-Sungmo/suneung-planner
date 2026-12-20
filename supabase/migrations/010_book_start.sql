-- 010: 교재 '시작하기' — 교재 탭에서 시작한 책만 오늘 할 일에 나옴
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (001~009 를 먼저 실행해 두어야 합니다. 여러 번 실행해도 안전합니다)
--
-- 하는 일
--   1) books.started (시작함, 기본 false) 추가
--        처음 실행할 때 한 번만: 이미 공부한 기록(진도가 있거나 체크한 할 일이 있는 책)은 '시작함'
--        그 밖의 책에 남아 있던 "못 한" 할 일은 정리 (시작하기를 누르면 다시 만들어짐)
--   2) 교재 잠금(book_status.unlocked): 같은 과목에서 "시작했고 아직 못 끝낸" 앞 필수 책만 뒤 책을 막음
--        → 앞 책을 시작하지 않았으면 뒤 책은 시작하자마자 열림
--   3) generate_daily_tasks: 시작한 책만 새 할 일·이월. 하루 분량 계산(book_targets)은 그대로
--   4) set_book_started(교재 id, 시작 여부): 학생만
--        시작 = 샀음 + 시작, 취소 = 시작만 끔(샀음은 그대로) + 그 책의 "못 한" 할 일 정리
--        출간 예정 책(release_note 가 있음)은 시작할 수 없음
--
-- 안전하게
--   · 진도(completed), 샀음, 정가, 체크한(완료한) 할 일 기록은 그대로
--   · 날짜: DB 함수는 날짜를 직접 정하지 않고 앱이 보낸 한국 날짜(p_date)만 씀
--          (current_date·now() 를 쓰지 않음 → 서버 시간대가 UTC 여도 상관없음)

-- ─────────────────────────────────────────────
-- 1. started 컬럼 (처음 한 번만 기존 기록으로 채움)
-- ─────────────────────────────────────────────
do $$
declare
  n_started int;
  n_cleaned int;
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'books' and column_name = 'started'
  ) then
    raise notice 'started 컬럼이 이미 있음 → 기존 값 그대로';
    return;
  end if;

  alter table public.books add column started boolean not null default false;

  update public.books b
  set started = true
  where b.completed > 0
     or exists (select 1 from public.daily_tasks t where t.book_id = b.id and t.done);
  get diagnostics n_started = row_count;

  delete from public.daily_tasks t
  using public.books b
  where b.id = t.book_id and not b.started and not t.done;
  get diagnostics n_cleaned = row_count;

  raise notice '이미 공부한 책 %권을 시작함으로, 시작 안 한 책의 못 한 할 일 %개 정리', n_started, n_cleaned;
end
$$;

-- ─────────────────────────────────────────────
-- 2. book_status 다시 만들기 (b.* 에 started 가 들어가도록 + 잠금 규칙)
-- ─────────────────────────────────────────────
drop view if exists public.book_status;

create view public.book_status
with (security_invoker = true)
as
select
  b.*,
  not exists (
    select 1
    from public.books prev
    where prev.student_id = b.student_id
      and prev.subject = b.subject
      and prev.sort_order < b.sort_order
      and not prev.optional
      and prev.started                 -- 시작 안 한 앞 책은 막지 않음
      and prev.completed < prev.total
  ) as unlocked
from public.books b;

grant select on public.book_status to authenticated;
revoke all on public.book_status from public, anon;

-- ─────────────────────────────────────────────
-- 3. generate_daily_tasks: 시작한 책만 (나머지는 008과 같음)
-- ─────────────────────────────────────────────
create or replace function public.generate_daily_tasks(p_date date)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  sid uuid := private.writable_student_id();
  cur public.phases;
begin
  if sid is null then
    return;  -- 학생이 아니면 아무것도 하지 않음 (보호자는 읽기 전용)
  end if;

  -- 같은 학생이 동시에 두 번 부르면 차례로 실행 (중복 방지)
  perform pg_advisory_xact_lock(hashtextextended(sid::text, 0));

  -- 현재 단계
  select * into cur from public.phases
  where student_id = sid and start_date <= p_date and p_date <= end_date
  order by sort_order limit 1;
  if cur.id is null then
    select * into cur from public.phases
    where student_id = sid
    order by case when p_date < start_date then 0 else 1 end,
             case when p_date < start_date then sort_order else -sort_order end
    limit 1;
  end if;
  if cur.id is null then
    return;  -- 단계가 하나도 없음
  end if;

  -- ① 이월 (시작한 책만. 시작을 취소한 책의 못 한 일은 옮기지 않음)
  with moved as (
    delete from public.daily_tasks t
    where t.student_id = sid and t.task_date < p_date and not t.done
    returning t.book_id, t.amount, t.planned_date
  ),
  agg as (
    select book_id, sum(amount)::int as amount, min(planned_date) as planned_date
    from moved
    group by book_id
  )
  insert into public.daily_tasks (student_id, task_date, book_id, amount, carried_over, planned_date)
  select sid, p_date, a.book_id, least(a.amount, b.total - b.completed), true, a.planned_date
  from agg a
  join public.books b on b.id = a.book_id
  where b.completed < b.total
    and b.started
  on conflict (student_id, task_date, book_id, carried_over) do update
    set amount = public.daily_tasks.amount + excluded.amount,
        planned_date = least(public.daily_tasks.planned_date, excluded.planned_date);

  -- ② 새 할 일: (남은 분량 − 이월분) ÷ 목표 종료일까지 남은 날(오늘 포함), 올림
  insert into public.daily_tasks (student_id, task_date, book_id, amount, carried_over, planned_date)
  select sid, p_date, s.id, ceil(s.rest::numeric / s.days_left)::int, false, p_date
  from (
    select
      b.id,
      b.total - b.completed - coalesce((
        select sum(c.amount) from public.daily_tasks c
        where c.student_id = sid and c.task_date = p_date and c.book_id = b.id
          and c.carried_over and not c.done
      ), 0) as rest,
      greatest(t.target_end - p_date + 1, 1) as days_left
    from public.book_status b
    join public.phases p on p.id = b.phase_id
    join public.book_targets(p_date) t on t.book_id = b.id
    where b.student_id = sid
      and b.started
      and b.unlocked
      and b.completed < b.total
      and p.sort_order <= cur.sort_order
  ) s
  where s.rest > 0
  on conflict (student_id, task_date, book_id, carried_over) do nothing;
end
$$;

revoke execute on function public.generate_daily_tasks(date) from public, anon;
grant execute on function public.generate_daily_tasks(date) to authenticated;

-- ─────────────────────────────────────────────
-- 4. set_book_started(교재 id, 시작 여부)
-- ─────────────────────────────────────────────
create or replace function public.set_book_started(p_book_id bigint, p_started boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  sid uuid := private.writable_student_id();
  v_note text;
begin
  if sid is null then
    raise exception '학생 계정만 시작할 수 있어요';
  end if;

  select release_note into v_note from public.books where id = p_book_id and student_id = sid;
  if not found then
    raise exception '교재를 찾을 수 없어요';
  end if;
  if p_started and coalesce(trim(v_note), '') <> '' then
    raise exception '아직 출간 전인 책이라 시작할 수 없어요';
  end if;

  update public.books
  set started = p_started,
      purchased = purchased or p_started   -- 시작하면 샀음도 같이
  where id = p_book_id and student_id = sid;

  if not p_started then
    -- 시작 취소: 그 책의 못 한 할 일만 지움 (체크한 기록·진도는 그대로)
    delete from public.daily_tasks
    where book_id = p_book_id and student_id = sid and not done;
  end if;
end
$$;

revoke execute on function public.set_book_started(bigint, boolean) from public, anon;
grant execute on function public.set_book_started(bigint, boolean) to authenticated;

-- ─────────────────────────────────────────────
-- 확인용: 교재별 시작 여부
-- ─────────────────────────────────────────────
select p.name as 단계, b.subject as 과목, b.title as 교재,
       b.started as 시작, b.purchased as 샀음, b.completed || '/' || b.total || b.unit as 진도,
       b.unlocked as 열림
from public.book_status b
join public.phases p on p.id = b.phase_id
order by p.sort_order, b.sort_order;
