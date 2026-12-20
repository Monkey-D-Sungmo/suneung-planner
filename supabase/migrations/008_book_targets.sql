-- 008: 하루 분량 계산 고치기 (책마다 목표 종료일)
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (001~007 을 먼저 실행해 두어야 합니다. 여러 번 실행해도 안전합니다)
--
-- 문제: 같은 과목·같은 단계에 필수 책이 2권 이상이면, 앞 책이 단계 마지막 날까지 분량을
--       나눠 가져서 뒤 책은 할 시간이 0일이 됨
--
-- 고친 방법
--   1) 같은 과목·같은 단계의 필수 책들을 한 줄(체인)로 보고, 남은 기간을 남은 분량 비율로 나눠
--      책마다 목표 종료일을 정함. 하루 분량 = 그 책의 남은 분량 ÷ 목표 종료일까지 남은 날
--        목표 종료일 = 기준일 − 1 + 올림(남은 날 수 × (이 책까지 누적 남은 분량) ÷ (체인 전체 남은 분량))
--        기준일 = 오늘 (아직 시작 안 한 단계는 그 단계 시작일)
--      → 단계 첫날에는 "책 분량 비율"로 나눈 것과 같음
--      → 앞 책이 늦어지면(남은 분량이 많으면) 앞 책 목표일이 뒤로 밀리고 뒤 책 기간이 줄어듦
--      → 앞 책을 빨리 끝내면 뒤 책이 일찍 열리고, 그만큼 뒤 책 기간이 길어짐
--   2) 같은 순서(sort_order)의 책은 서로 막지 않고 같이 열림 (잠금 규칙은 원래 '순서가 더 작은 책'만 봄)
--      → 같이 보는 책은 같은 순서로 두면 됨. 같은 순서 책끼리는 목표 종료일도 같음
--      'EBS 개념의 나비효과 수능 편 워크북' 의 순서를 140 → 130 (본책과 같게)
--   3) 선택 교재는 체인에 넣지 않음 → 지금처럼 단계 종료일까지
--      지난 단계에서 못 끝낸 책도 지금처럼 현재 단계 종료일까지
--
-- 안전하게
--   · 진도(completed), 샀음, 할 일 기록은 건드리지 않음. 이미 만들어진 오늘 할 일의 분량도 그대로
--     (새 계산은 다음에 할 일이 만들어질 때부터)

-- ─────────────────────────────────────────────
-- 1. 같이 보는 책: 워크북을 본책과 같은 순서로
-- ─────────────────────────────────────────────
update public.books w
set sort_order = m.sort_order
from public.books m
where w.student_id = m.student_id
  and w.title = 'EBS 개념의 나비효과 수능 편 워크북'
  and m.title = 'EBS 개념의 나비효과 수능 편'
  and w.sort_order <> m.sort_order;

-- ─────────────────────────────────────────────
-- 2. book_targets(날짜): 끝나지 않은 책마다 목표 종료일
--    학생·보호자 모두 읽을 수 있음 (로드맵에 표시)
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
    select s.id, s.phase_id, s.subject, s.sort_order, s.optional,
           s.total - s.completed as rest,
           p.sort_order as phase_order, p.start_date, p.end_date
    from public.book_status s
    join public.phases p on p.id = s.phase_id
    where s.student_id = sid and s.completed < s.total
  ),
  chained as (
    select o.*,
      case when o.phase_order <= cur.sort_order then p_date else o.start_date end as base,
      -- 같은 순서(같이 보는 책)까지 포함한 누적 남은 분량
      sum(o.rest) over (partition by o.phase_id, o.subject order by o.sort_order
                        range between unbounded preceding and current row) as cum,
      sum(o.rest) over (partition by o.phase_id, o.subject) as chain_rest
    from open_books o
    where not o.optional
  )
  select c.id,
    case
      when c.phase_order < cur.sort_order then cur.end_date  -- 지난 단계 책: 현재 단계 종료일까지
      else (c.base - 1 + ceil((c.end_date - c.base + 1)::numeric * c.cum / c.chain_rest)::int)
    end
  from chained c
  union all
  select o.id,
    case when o.phase_order < cur.sort_order then cur.end_date else o.end_date end
  from open_books o
  where o.optional;
end
$$;

-- ─────────────────────────────────────────────
-- 3. generate_daily_tasks: 하루 분량을 책의 목표 종료일 기준으로
--    (이월 부분은 003과 같음)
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

  -- ① 이월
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
      and b.unlocked
      and b.completed < b.total
      and p.sort_order <= cur.sort_order
  ) s
  where s.rest > 0
  on conflict (student_id, task_date, book_id, carried_over) do nothing;
end
$$;

revoke execute on function public.book_targets(date) from public, anon;
grant execute on function public.book_targets(date) to authenticated;
revoke execute on function public.generate_daily_tasks(date) from public, anon;
grant execute on function public.generate_daily_tasks(date) to authenticated;

-- ─────────────────────────────────────────────
-- 확인용: 오늘 기준 책마다 목표 종료일 (끝난 책은 빠짐)
--   SQL Editor 는 로그인한 학생이 아니라서, 학생으로 로그인한 것처럼 잠깐 바꿔서 계산
-- ─────────────────────────────────────────────
create temp table if not exists book_targets_check (book_id bigint, target_end date);
truncate book_targets_check;

do $$
declare
  stu uuid := (select id from public.users where role = 'student' limit 1);
begin
  perform set_config('request.jwt.claim.sub', stu::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', stu, 'role', 'authenticated')::text, true);
  insert into book_targets_check
  select * from public.book_targets((now() at time zone 'Asia/Seoul')::date);
end
$$;

select p.name as 단계, b.subject as 과목, b.title as 교재, b.optional as 선택, b.sort_order as 순서,
       (b.total - b.completed) || b.unit as 남은분량, t.target_end as 목표종료일, b.unlocked as 열림
from book_targets_check t
join public.book_status b on b.id = t.book_id
join public.phases p on p.id = b.phase_id
order by p.sort_order, b.subject, b.sort_order;
