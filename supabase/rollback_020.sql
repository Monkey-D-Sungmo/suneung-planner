-- 020(수학 교재와 수학 일정) 되돌리기. 문제가 생겼을 때만 SQL Editor 에서 Run 하세요.
-- 수학 교재의 이름·분량·순서·기간·진도표와 잠금·할 일 만들기 규칙이 020 전으로 돌아갑니다.
-- 지우는 데이터 없음: 할 일·체크·진도·공부 시간·한 줄 기록은 모두 그대로
--   · 020 에서 새로 넣은 5권은 남고, 선택 교재로 바뀌어 다른 책을 막지 않음 (필요 없으면 설정에서 삭제)
--   · 빌드업 대수로 공부한 기록이 이미 있으면 그 책은 이름·분량·기간을 그대로 두고 순서와 잠금만 되돌림
--   · books.start_date 칸은 남음 (새 화면도 옛 화면도 문제없음)
-- 'delete' 라는 글자는 함수 안의 원래 있던 이월 하나뿐
-- 다시 켜려면 020 을 한 번 더 Run (빌드업 대수로 공부한 기록이 없을 때)

begin;

do $$
declare
  n int;
begin
  if to_regclass('private.backup_020') is null then
    raise exception '020 을 실행한 적이 없습니다. 아무것도 바꾸지 않았습니다.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(u.id::text, 0)) from public.users u where u.role = 'student';

  -- 순서·잠금·진도표: 모든 수학 교재
  update public.books b
  set phase_id = o.phase_id, sort_order = o.sort_order, optional = o.optional, needs_prev = o.needs_prev,
      no_block = o.no_block, early_start = o.early_start, plan = o.plan, start_date = o.start_date
  from private.backup_020 k
  cross join lateral jsonb_populate_record(null::public.books, k.old_row) o
  where k.book_id = b.id and k.old_row is not null;

  -- 이름·분량·기간·샀음·시작: 공부한 기록이 없는 책과 이름이 그대로인 책
  update public.books b
  set title = o.title, total = greatest(o.total, b.completed), unit = o.unit, has_ot = o.has_ot, price = o.price,
      release_note = o.release_note, target_date = o.target_date, target_days = o.target_days,
      purchased = case when b.title = o.title then b.purchased else o.purchased end,
      started = case when b.title = o.title then b.started else o.started end,
      started_on = case when b.title = o.title then coalesce(o.started_on, b.started_on) else o.started_on end
  from private.backup_020 k
  cross join lateral jsonb_populate_record(null::public.books, k.old_row) o
  where k.book_id = b.id and k.old_row is not null
    and (b.title = o.title
      or not exists (select 1 from public.daily_tasks d where d.book_id = b.id));

  -- 020 에서 새로 넣은 책: 남겨 두되 아무것도 막지 않게
  update public.books b
  set optional = true, needs_prev = false, start_date = null
  from private.backup_020 k
  where k.book_id = b.id and k.old_row is null;
  get diagnostics n = row_count;
  raise notice '되돌렸습니다. 남겨 둔 새 책 %권', n;
end
$$;

-- 잠금 규칙: 015 와 같음 (맨 뒤 start_date 칸만 남음)
create or replace view public.book_status
with (security_invoker = true)
as
select
  b.id, b.student_id, b.phase_id, b.subject, b.title, b.total, b.unit, b.completed, b.sort_order, b.optional,
  b.price, b.purchased, b.release_note, b.started, b.started_on, b.target_date, b.target_days, b.has_ot, b.memo,
  b.needs_prev, b.early_start, b.plan, b.pace_credit, b.pace_date, b.no_block,
  not exists (
    select 1
    from public.books prev
    where prev.student_id = b.student_id
      and prev.subject = b.subject
      and prev.sort_order < b.sort_order
      and not prev.optional
      and ((prev.started and not prev.no_block) or b.needs_prev)
      and prev.completed < prev.total
  ) as unlocked,
  b.start_date
from public.books b;

-- 할 일 생성: 014 와 같음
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

    if pick is null and bk.has_ot then
      -- 강의 교재(OT 있는 책): 하루 최소 1강, 쉬는 날 없음. 남은 강 ÷ 남은 날을 올림
      --   날이 넉넉하면 매일 1강씩 해서 목표일보다 일찍 끝나고, 빠듯하면 2강 이상
      cnt := ceil(cardinality(free)::numeric / bk.days_left)::int;
      credit := 0;
      pick := free[1:cnt];
    elsif pick is null then
      -- 강의 없는 교재는 고르게 나누기: 하루 몫(소수)을 쌓아 가며, 쌓인 만큼 채워지게 정수로 줌.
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

commit;

select b.sort_order as 순서, b.title as 교재, b.total || b.unit as 분량, b.completed as 완료,
       b.start_date as 시작_예정, b.target_date as 목표, b.optional as 선택,
       case when b.completed >= b.total then '완료' when b.started and b.unlocked then '진행 중'
            when b.started then '대기 중' when b.unlocked then '시작 전' else '시작 전 (잠김)' end as 상태,
       (select count(*) from public.study_sessions) as 공부_시간_기록,
       (select count(*) from public.daily_tasks where done) as 완료한_할_일,
       (select sum(completed) from public.books) as 교재_진도_합계
from public.book_status b
where b.subject = '수학'
order by b.sort_order, b.id;
