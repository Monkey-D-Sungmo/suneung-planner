-- 012: 할 일을 "몇 개"가 아니라 "어디부터 어디까지"로 + 진도표 + 고르게 나누기
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (011 을 먼저 실행해 두어야 합니다. 이 파일은 여러 번 실행해도 안전합니다)
--
-- !! 012 를 실행한 뒤에는 008 ~ 011 을 다시 실행하지 마세요 (계산이 옛 방식으로 덮임).
--    실수로 실행했다면 이 파일을 한 번 더 Run 하면 됩니다.
--
-- 하는 일
--   1) daily_tasks: units(할 일의 번호 목록, 예 {2,3}), extra(덧붙는 말, 예 'Ⅰ단원 총정리') 추가. is_ot 는 없앰
--        번호는 책의 처음부터 센 순서. OT 있는 책은 1 = 오리엔테이션, 2 = 1강, 3 = 2강 … (화면에서 바꿔 보여 줌)
--      books: plan(진도표), pace_credit·pace_date(고르게 나누기 계산용) 추가. 단위에 '단원' 추가
--   2) 바빠 중학수학: 단위 '단원' + 책에 있는 21일 진도표
--   3) 이미 있는 할 일에 번호 붙이기 (체크한 기록·진도는 그대로. 바빠의 "못 한" 할 일만 지우고 진도표로 다시 만듦)
--   4) 목표일(book_targets), 할 일 생성(generate_daily_tasks), 시작하기(set_book_started) 다시 만들기
--
-- 진도표(plan) 모양: [{"from": 1, "to": 2}, {"from": 8, "to": 8, "extra": "Ⅰ단원 총정리"}]
--   한 줄 = 하루. 번호는 책에 적힌 번호(OT 는 세지 않음). 못 한 날은 밀리고, 다음 줄은 그것을 끝낸 다음 날에 나옴

begin;

-- ─────────────────────────────────────────────
-- 1~3. 칸 추가 + 바빠 진도표 + 번호 붙이기 (처음 한 번만)
-- ─────────────────────────────────────────────
do $$
declare
  sid uuid;
  babba bigint;
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'books' and column_name = 'target_date'
  ) then
    raise exception '011_real_books.sql 을 먼저 실행해 주세요. 아무것도 바꾸지 않았습니다.';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'daily_tasks' and column_name = 'units'
  ) then
    raise notice '이미 012 를 실행했음 → 내용은 그대로, 함수만 다시 만듦';
    return;
  end if;

  select id into sid from public.users where role = 'student' order by created_at limit 1;
  select id into babba from public.books
  where student_id = sid and title = '바빠 고등수학으로 연결되는 중학수학 총정리' and total = 36;
  if babba is null then
    raise exception '교재 "바빠 고등수학으로 연결되는 중학수학 총정리" (36강)를 찾지 못했습니다. 아무것도 바꾸지 않았습니다.';
  end if;

  alter table public.books
    add column plan        jsonb check (jsonb_typeof(plan) = 'array'),
    add column pace_credit numeric not null default 0,
    add column pace_date   date;
  alter table public.daily_tasks
    add column units int[] not null default '{}',
    add column extra text;

  alter table public.books drop constraint if exists books_unit_check;
  alter table public.books add constraint books_unit_check check (unit in ('강', '쪽', 'Day', '단원'));

  update public.books set unit = '단원', plan = '[
    {"from": 1, "to": 2},
    {"from": 3, "to": 4},
    {"from": 5, "to": 6},
    {"from": 7, "to": 7},
    {"from": 8, "to": 8, "extra": "Ⅰ단원 총정리"},
    {"from": 9, "to": 10},
    {"from": 11, "to": 12},
    {"from": 13, "to": 14},
    {"from": 15, "to": 16},
    {"from": 17, "to": 18, "extra": "Ⅱ단원 총정리"},
    {"from": 19, "to": 19},
    {"from": 20, "to": 21},
    {"from": 22, "to": 23, "extra": "Ⅲ단원 총정리"},
    {"from": 24, "to": 25},
    {"from": 26, "to": 26},
    {"from": 27, "to": 28},
    {"from": 29, "to": 31},
    {"from": 32, "to": 33},
    {"from": 34, "to": 34, "extra": "Ⅳ단원 총정리"},
    {"from": 35, "to": 35},
    {"from": 36, "to": 36, "extra": "Ⅴ단원 총정리"}
  ]'::jsonb
  where id = babba;
  delete from public.daily_tasks where book_id = babba and not done;

  -- 이미 있는 할 일: 체크한 것부터 날짜 순서대로 앞 번호를 줌
  update public.daily_tasks d
  set units = array(select generate_series(x.last_unit - d.amount + 1, x.last_unit))
  from (
    select t.id,
      greatest(b.completed - coalesce(sum(t.amount) filter (where t.done) over (partition by t.book_id), 0), 0)
      + sum(t.amount) over (partition by t.book_id
                            order by t.done desc, t.task_date, t.carried_over desc, t.id) as last_unit
    from public.daily_tasks t
    join public.books b on b.id = t.book_id
  ) x
  where x.id = d.id;

  raise notice '바빠 진도표를 넣고, 할 일에 번호를 붙였습니다';
end
$$;

-- books 에 칸이 늘었으므로 뷰를 다시 만듦 (잠금 규칙은 011 과 같음)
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
      and (prev.started or b.needs_prev)
      and prev.completed < prev.total
  ) as unlocked
from public.books b;

grant select on public.book_status to authenticated;
revoke all on public.book_status from public, anon;

alter table public.daily_tasks drop column if exists is_ot;  -- OT 는 이제 번호로 앎

-- ─────────────────────────────────────────────
-- 4-1. 아직 어느 날 할 일에도 안 나온 번호 (체크했거나 밀려 있는 번호는 뺌)
--      기록 없이 끝낸 양(completed 가 체크 기록보다 많을 때)은 앞 번호를 끝낸 것으로 봄
-- ─────────────────────────────────────────────
create or replace function private.unassigned_units(p_book_id bigint)
returns int[]
language sql
stable
security invoker
set search_path = ''
as $$
  select array(
    select u
    from public.books b
    cross join lateral generate_series(
      greatest(b.completed - coalesce((
        select sum(d.amount) from public.daily_tasks d where d.book_id = b.id and d.done
      ), 0)::int, 0) + 1,
      b.total
    ) u
    where b.id = p_book_id
      and not exists (select 1 from public.daily_tasks d where d.book_id = b.id and u = any(d.units))
    order by u
  );
$$;

revoke execute on function private.unassigned_units(bigint) from public, anon;
grant execute on function private.unassigned_units(bigint) to authenticated;

-- ─────────────────────────────────────────────
-- 4-2. book_targets: 진도표가 있으면 남은 진도표 날 수로, 없으면 011 과 같음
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
    select s.id, s.phase_id, s.subject, s.sort_order, s.optional, s.unit,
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

-- ─────────────────────────────────────────────
-- 4-3. generate_daily_tasks: 번호로 할 일 만들기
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
  bk record;       -- 지금 보는 책
  free int[];      -- 아직 아무 날에도 안 나온 번호
  pick int[];      -- 오늘 줄 번호
  v_extra text;
  credit numeric;
  cnt int;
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

  -- 시작했는데 시작일이 비어 있으면 오늘로 채움
  update public.books set started_on = p_date
  where student_id = sid and started and started_on is null;

  -- ① 이월 (시작한 책만). 같은 책의 못 한 일은 번호를 합쳐 한 줄로
  with moved as (
    delete from public.daily_tasks t
    where t.student_id = sid and t.task_date < p_date and not t.done
    returning t.book_id, t.units, t.extra, t.planned_date
  ),
  agg as (
    select m.book_id, array_agg(distinct u order by u) as units, min(m.planned_date) as planned_date,
      (select string_agg(distinct x.extra, ' + ') from moved x where x.book_id = m.book_id) as extra
    from moved m
    join public.books b on b.id = m.book_id
    cross join lateral unnest(m.units) u
    where b.started and b.completed < b.total and u <= b.total
    group by m.book_id
  )
  insert into public.daily_tasks (student_id, task_date, book_id, amount, units, extra, carried_over, planned_date)
  select sid, p_date, a.book_id, cardinality(a.units), a.units, a.extra, true, a.planned_date
  from agg a
  on conflict (student_id, task_date, book_id, carried_over) do update
    set amount = public.daily_tasks.amount + excluded.amount,
        units = array(select v from unnest(public.daily_tasks.units || excluded.units) v order by v),
        extra = nullif(concat_ws(' + ', public.daily_tasks.extra, excluded.extra), ''),
        planned_date = least(public.daily_tasks.planned_date, excluded.planned_date);

  -- ② 새 할 일: 열린 책마다 아직 아무 날에도 안 나온 번호를 앞에서부터
  for bk in
    select s.id, s.has_ot, s.plan, s.pace_credit, s.pace_date,
           greatest(t.target_end - p_date + 1, 1) as days_left
    from public.book_status s
    join public.phases p on p.id = s.phase_id
    join public.book_targets(p_date) t on t.book_id = s.id
    where s.student_id = sid and s.started and s.unlocked and s.completed < s.total
      and (p.sort_order <= cur.sort_order or s.early_start)  -- early_start: 단계 시작 전이라도
    order by s.sort_order
  loop
    free := private.unassigned_units(bk.id);
    if cardinality(free) = 0 or exists (
      select 1 from public.daily_tasks d
      where d.book_id = bk.id and d.task_date = p_date
        and (not d.carried_over or bk.plan is not null)  -- 진도표 책: 밀린 날이 있으면 그것이 오늘 몫
    ) then
      continue;
    end if;

    pick := null;
    v_extra := null;
    credit := bk.pace_credit;

    if bk.has_ot and free[1] = 1 then
      pick := array[1];  -- 첫날: 오리엔테이션만 (번호 1 = OT, 2 = 1강, 3 = 2강 …)
    elsif bk.plan is not null then
      -- 진도표에서 아직 안 한 첫 줄
      select array(select u from unnest(free) u where u between r.a and r.z order by u), r.extra
      into pick, v_extra
      from (
        select (e.v->>'from')::int + bk.has_ot::int as a, (e.v->>'to')::int + bk.has_ot::int as z,
               nullif(trim(e.v->>'extra'), '') as extra, e.n
        from jsonb_array_elements(bk.plan) with ordinality e(v, n)
      ) r
      where exists (select 1 from unnest(free) u where u between r.a and r.z)
      order by r.n
      limit 1;
    end if;

    if pick is null then
      -- 고르게 나누기: 하루 몫(소수)을 쌓아 가며, 쌓인 만큼 채워지게 정수로 줌.
      --   50 Day ÷ 21일 = 2.38 → 3,2,3,2,2,3 … 정확히 21일째에 끝남. 하루 몫이 1보다 작으면 쉬는 날이 생김
      --   credit = 쌓인 몫 − 이미 준 양 (0 이하). 목표일이 바뀌어도 남은 날에 맞춰 이어짐
      if bk.pace_date is not distinct from p_date then
        continue;  -- 오늘은 이미 계산함 (쉬는 날)
      end if;
      credit := credit + (cardinality(free) - credit) / bk.days_left;
      cnt := least(greatest(ceil(credit - 0.000001)::int, 0), cardinality(free));
      credit := credit - cnt;
      pick := free[1:cnt];
    end if;

    update public.books set pace_credit = credit, pace_date = p_date where id = bk.id;

    if cardinality(pick) > 0 then
      insert into public.daily_tasks (student_id, task_date, book_id, amount, units, extra, carried_over, planned_date)
      values (sid, p_date, bk.id, cardinality(pick), pick, v_extra, false, p_date)
      on conflict (student_id, task_date, book_id, carried_over) do nothing;
    end if;
  end loop;
end
$$;

revoke execute on function public.generate_daily_tasks(date) from public, anon;
grant execute on function public.generate_daily_tasks(date) to authenticated;

-- ─────────────────────────────────────────────
-- 4-4. set_book_started: 011 + 새로 시작하거나 취소하면 나누기 계산도 처음부터
-- ─────────────────────────────────────────────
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

-- ─────────────────────────────────────────────
-- 확인용: 바빠 진도표 21줄
-- ─────────────────────────────────────────────
select e.n as 일차, e.v->>'from' as 부터, e.v->>'to' as 까지, e.v->>'extra' as 총정리, b.unit as 단위
from public.books b
cross join lateral jsonb_array_elements(b.plan) with ordinality e(v, n)
where b.title = '바빠 고등수학으로 연결되는 중학수학 총정리'
order by e.n;
