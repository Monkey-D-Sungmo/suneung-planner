-- 3단계: 오늘 할 일 자동 생성, 이월, 체크, 교재 잠금
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (001, 002 를 먼저 실행해 두어야 합니다. 여러 번 실행해도 괜찮습니다)

-- ─────────────────────────────────────────────
-- 1. daily_tasks.planned_date: 이 일이 "처음" 계획된 날짜
--    이월되면 task_date 는 오늘로 바뀌지만 planned_date 는 그대로 → 며칠째 이월인지 계산
-- ─────────────────────────────────────────────
alter table public.daily_tasks add column if not exists planned_date date;
update public.daily_tasks set planned_date = task_date where planned_date is null;
alter table public.daily_tasks alter column planned_date set not null;

-- 같은 날, 같은 교재에는 "새 할 일" 1개, "이월된 일" 1개까지만 (중복 생성 방지)
create unique index if not exists daily_tasks_one_per_book_day
  on public.daily_tasks (student_id, task_date, book_id, carried_over);

-- ─────────────────────────────────────────────
-- 2. book_status: 교재 + 잠금 여부
--    같은 과목에서 순서(sort_order)가 앞선 "필수" 교재를 다 끝내야 열림.
--    선택(optional) 교재는 뒤 교재를 막지 않음.
--    security_invoker: 부르는 사람의 RLS 그대로 적용 (보호자는 연결된 학생 것만)
-- ─────────────────────────────────────────────
create or replace view public.book_status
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
      and prev.completed < prev.total
  ) as unlocked
from public.books b;

grant select on public.book_status to authenticated;

-- ─────────────────────────────────────────────
-- 3. generate_daily_tasks(날짜): 그날 할 일 만들기 (학생만, 여러 번 불러도 안전)
--    ① 그 날짜 이전에 못 한 일 → 그날로 옮기고 '이월' 표시 (교재별로 합침)
--    ② 열려 있는 교재마다 새 할 일 1개
--       하루 분량 = (남은 분량 − 이월된 분량) ÷ 단계 종료일까지 남은 날(오늘 포함), 올림
--    "열려 있는 교재" = 잠금 해제 + 미완료 + 그 교재의 단계가 현재 단계이거나 그 이전
--    현재 단계: 날짜가 속한 단계 / 첫 단계 시작 전이면 첫 단계 / 수능 뒤면 마지막 단계
--    지난 단계의 남은 교재는 현재 단계 종료일까지로 나눔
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

  -- ② 새 할 일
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
      greatest(
        case
          when p.end_date >= p_date then p.end_date
          when cur.end_date >= p_date then cur.end_date
          else p_date
        end - p_date + 1,
        1
      ) as days_left
    from public.book_status b
    join public.phases p on p.id = b.phase_id
    where b.student_id = sid
      and b.unlocked
      and b.completed < b.total
      and p.sort_order <= cur.sort_order
  ) s
  where s.rest > 0
  on conflict (student_id, task_date, book_id, carried_over) do nothing;
end
$$;

-- ─────────────────────────────────────────────
-- 4. set_task_done(할 일 id, 완료 여부): 체크/체크 해제 + 교재 완료량 반영을 한 번에
-- ─────────────────────────────────────────────
create or replace function public.set_task_done(p_task_id bigint, p_done boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_book bigint;
  v_amount int;
begin
  update public.daily_tasks
  set done = p_done
  where id = p_task_id and done is distinct from p_done
  returning book_id, amount into v_book, v_amount;

  if v_book is null then
    return;  -- 이미 같은 상태이거나 권한 없음
  end if;

  update public.books
  set completed = case
    when p_done then least(total, completed + v_amount)
    else greatest(0, completed - v_amount)
  end
  where id = v_book;
end
$$;

revoke execute on function public.generate_daily_tasks(date) from public, anon;
revoke execute on function public.set_task_done(bigint, boolean) from public, anon;
grant execute on function public.generate_daily_tasks(date) to authenticated;
grant execute on function public.set_task_done(bigint, boolean) to authenticated;
