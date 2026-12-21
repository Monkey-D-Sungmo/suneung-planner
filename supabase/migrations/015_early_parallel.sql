-- 015: 일찍 시작 가능 + 같은 과목 다른 책을 막지 않음
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (012~014 를 먼저 실행해 두어야 합니다. 이 파일은 여러 번 실행해도 안전합니다)
--
-- !! 015 를 실행한 뒤에는 008 ~ 012 를 다시 실행하지 마세요 (계산이 옛 방식으로 덮임).
--    실수로 실행했다면 012 → 014 → 015 순서로 한 번씩 더 Run 하면 됩니다.
--
-- 하는 일
--   1) 모든 교재를 '일찍 시작 가능'(early_start)으로. 새로 추가하는 책도 기본으로 켜짐
--   2) books 에 no_block(같은 과목 다른 책을 막지 않음) 추가. 워드마스터 1회독·2회독은 켬
--      2회독(needs_prev)은 그대로 1회독을 끝내야 열림
--   3) 빌드업 영어독해: OT 있음, 목표 끝나는 날 2027-02-28 (강 수는 설정에서 고치기)
--   4) 잠금(book_status), 목표일(book_targets) 다시 만들기
-- 진도·체크한 기록·할 일은 건드리지 않음

begin;

-- ─────────────────────────────────────────────
-- 1~3. 칸 추가 + 교재 설정 (처음 한 번만. 그 뒤 설정 화면에서 고친 값은 덮어쓰지 않음)
-- ─────────────────────────────────────────────
do $$
declare
  sid uuid;
  t text;
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'books' and column_name = 'plan'
  ) then
    raise exception '012_task_ranges.sql 을 먼저 실행해 주세요. 아무것도 바꾸지 않았습니다.';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'books' and column_name = 'no_block'
  ) then
    raise notice '이미 015 를 실행했음 → 교재 설정은 그대로, 함수만 다시 만듦';
    return;
  end if;

  select id into sid from public.users where role = 'student' order by created_at limit 1;
  foreach t in array array['워드마스터 수능 2000', '워드마스터 수능 2000 (2회독)', 'EBS 수능 빌드업 영어독해'] loop
    if (select count(*) from public.books where student_id = sid and title = t) <> 1 then
      raise exception '교재 "%" 를 찾지 못했습니다. 아무것도 바꾸지 않았습니다.', t;
    end if;
  end loop;

  alter table public.books add column no_block boolean not null default false;
  alter table public.books alter column early_start set default true;
  update public.books set early_start = true;

  update public.books set no_block = true
  where student_id = sid and title in ('워드마스터 수능 2000', '워드마스터 수능 2000 (2회독)');

  update public.books set has_ot = true, target_date = '2027-02-28'
  where student_id = sid and title = 'EBS 수능 빌드업 영어독해';
end
$$;

-- ─────────────────────────────────────────────
-- 4-1. book_status: no_block 책은 뒤 책을 막지 않음.
--      단, needs_prev 책(2회독)은 앞 필수 책을 모두 끝내야 열림 (앞 책이 no_block 이어도)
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
      and ((prev.started and not prev.no_block) or b.needs_prev)
      and prev.completed < prev.total
  ) as unlocked
from public.books b;

grant select on public.book_status to authenticated;
revoke all on public.book_status from public, anon;

-- ─────────────────────────────────────────────
-- 4-2. book_targets: 012 + no_block 책은 나란히 하는 책으로 계산
-- ─────────────────────────────────────────────
create or replace function public.book_targets(p_date date)
returns table (book_id bigint, target_end date)
language plpgsql
stable
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  sid uuid := private.readable_student_id();
  cur public.phases;
begin
  if sid is null then
    return;
  end if;

  -- 현재 단계 (generate_daily_tasks 와 같은 규칙)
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
    return;
  end if;

  return query
  with open_books as (
    select s.id, s.phase_id, s.subject, s.sort_order, s.unit,
           -- 다른 책을 막지 않는 책(no_block)은 나란히 하므로 선택 교재처럼 혼자 계산: 다른 책의 기간을 나눠 갖지 않음
           s.optional or s.no_block as optional,
           s.total, s.total - s.completed as rest, s.plan, s.has_ot::int as ot,
           -- 정해 둔 끝나는 날: 직접 넣은 날짜 → 없으면 시작일 + 목표 기간 − 1 (시작 전이면 오늘 시작한다고 보고 계산)
           coalesce(s.target_date, coalesce(s.started_on, p_date) + s.target_days - 1) as fixed_end,
           p.sort_order as phase_order, p.start_date, p.end_date
    from public.book_status s
    join public.phases p on p.id = s.phase_id
    where s.student_id = sid and s.completed < s.total
  ),
  chain as (
    select o.*,
      -- 체인 안에 단위가 섞였는지
      min(o.unit) over w_chain <> max(o.unit) over w_chain as mixed,
      -- 같은 순서(같이 보는 책) 권수
      count(*) over (partition by o.phase_id, o.subject, o.sort_order) as peers
    from open_books o
    where not o.optional
    window w_chain as (partition by o.phase_id, o.subject)
  ),
  weighted as (
    select c.*,
      case
        when c.mixed then (c.rest::numeric / c.total) / c.peers  -- 단위가 섞임: 책마다 같은 몫
        else c.rest::numeric                                      -- 단위가 같음: 분량 비율
      end as weight,
      case when c.phase_order <= cur.sort_order then p_date else c.start_date end as base
    from chain c
  ),
  cumulated as (
    select w.*,
      sum(w.weight) over (partition by w.phase_id, w.subject order by w.sort_order
                          range between unbounded preceding and current row) as cum,
      sum(w.weight) over (partition by w.phase_id, w.subject) as chain_total
    from weighted w
  ),
  -- 진도표가 있는 책: 남은 진도표 줄 수 = 남은 날 수 (한 줄 = 실제로 공부한 하루)
  plan_rows as (
    select o.id,
      case when o.phase_order > cur.sort_order then o.start_date else p_date end as base,
      (select count(*) from jsonb_array_elements(o.plan) e
       where exists (select 1 from unnest(l.units) u
                     where u between (e->>'from')::int + o.ot and (e->>'to')::int + o.ot))
      + (case when o.ot = 1 and 1 = any(l.units) then 1 else 0 end) as days_left,
      exists (select 1 from public.daily_tasks d where d.book_id = o.id and not d.done) as has_undone,
      exists (select 1 from public.daily_tasks d where d.book_id = o.id and d.task_date = p_date) as has_today
    from open_books o
    cross join lateral (select private.unassigned_units(o.id) as units) l
    where o.plan is not null
  ),
  plan_target as (
    select r.id,
      r.base - 1 + r.days_left::int + (case when r.has_undone or r.has_today then 1 else 0 end) as plan_end
    from plan_rows r
    where r.days_left > 0 or r.has_undone
  ),
  auto_target as (
    select c.id,
      case
        when c.phase_order < cur.sort_order then cur.end_date  -- 지난 단계 책: 현재 단계 종료일까지
        else (c.base - 1 + ceil((c.end_date - c.base + 1)::numeric * c.cum / c.chain_total)::int)
      end as auto_end
    from cumulated c
    union all
    select o.id,
      case when o.phase_order < cur.sort_order then cur.end_date else o.end_date end
    from open_books o
    where o.optional
  )
  select o.id,
    case
      when pt.plan_end is not null then pt.plan_end
      when o.fixed_end is null then a.auto_end
      when o.fixed_end >= p_date then o.fixed_end
      -- 정해 둔 날이 지났는데 못 끝냄: 하루에 몰리지 않게 단계 끝까지 다시 나눔
      when o.phase_order > cur.sort_order then o.end_date
      else cur.end_date
    end
  from open_books o
  join auto_target a on a.id = o.id
  left join plan_target pt on pt.id = o.id;
end
$$;

revoke execute on function public.book_targets(date) from public, anon;
grant execute on function public.book_targets(date) to authenticated;

-- 뷰를 다시 만들었으므로 뷰 모양을 쓰는 함수도 다시 만듦 (내용은 012 와 같음)
create or replace function public.set_book_started(p_book_id bigint, p_started boolean, p_date date default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  sid uuid := private.writable_student_id();
  b public.book_status;
begin
  if sid is null then
    raise exception '학생 계정만 시작할 수 있어요';
  end if;

  select * into b from public.book_status where id = p_book_id and student_id = sid;
  if not found then
    raise exception '교재를 찾을 수 없어요';
  end if;
  if p_started and coalesce(trim(b.release_note), '') <> '' then
    raise exception '아직 출간 전인 책이라 시작할 수 없어요';
  end if;
  if p_started and b.needs_prev and not b.unlocked then
    raise exception '앞 책을 끝내야 시작할 수 있어요';
  end if;

  update public.books
  set started_on = case
        when not p_started then null
        when started then coalesce(started_on, p_date)  -- 이미 시작한 책은 시작일 그대로
        else p_date
      end,
      pace_credit = case when p_started and started then pace_credit else 0 end,
      pace_date = case when p_started and started then pace_date end,
      started = p_started,
      purchased = purchased or p_started   -- 시작하면 샀음도 같이
  where id = p_book_id and student_id = sid;

  if not p_started then
    -- 시작 취소: 그 책의 못 한 할 일만 지움 (체크한 기록·진도는 그대로)
    delete from public.daily_tasks
    where book_id = p_book_id and student_id = sid and not done;
  end if;
end
$$;

revoke execute on function public.set_book_started(bigint, boolean, date) from public, anon;
grant execute on function public.set_book_started(bigint, boolean, date) to authenticated;

commit;

-- 확인용: 영어 교재
select title as 교재, early_start as 일찍_시작, no_block as 막지_않음, needs_prev as 앞책_끝내야,
       has_ot as ot, target_date as 목표, unlocked as 열림
from public.book_status
where subject = '영어'
order by sort_order;
