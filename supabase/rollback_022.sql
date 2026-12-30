-- 022(대수 첫날·국어·사회 일정, 저절로 시작) 되돌리기. 문제가 생겼을 때만 SQL Editor 에서 Run 하세요.
-- 지우는 데이터 없음: 할 일·체크·진도·공부 시간·한 줄 기록은 모두 그대로
--   · 이미 저절로 시작된 책은 시작한 채로, 보호자가 '샀어요'를 누른 책은 샀음으로 남음
--   · 이미 공부한 책의 이름·분량은 그대로 둠
--   · 보호자의 '샀어요' 화면은 계속 쓸 수 있음 (저절로 시작하지는 않음)
-- 'delete' 라는 글자는 함수 안의 원래 있던 이월 하나뿐
-- 다시 켜려면 022 를 한 번 더 Run (나비효과·통합사회를 시작하기 전에만)

begin;

do $$
begin
  if to_regclass('private.backup_022') is null then
    raise exception '022 를 실행한 적이 없습니다. 아무것도 바꾸지 않았습니다.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(u.id::text, 0)) from public.users u where u.role = 'student';

  -- 기간·순서
  update public.books b
  set phase_id = o.phase_id, needs_prev = o.needs_prev, early_start = o.early_start, start_date = o.start_date,
      target_date = o.target_date, target_days = o.target_days, ot_with = 0,
      started_on = case when b.started and o.started then o.started_on else b.started_on end
  from private.backup_022 k
  cross join lateral jsonb_populate_record(null::public.books, k.old_row) o
  where k.active and k.book_id = b.id
    and o.title in ('EBS 수능 빌드업 대수', 'EBS 수능 빌드업 미적분Ⅰ', 'EBS 수능 스타트 수학', 'EBS 수능 빌드업 독서',
                    'EBS 개념의 나비효과 수능 편', 'EBS 개념의 나비효과 수능 편 워크북', 'EBS 수능 스타트 통합사회');
  update public.books set next_target = null, next_target_from = null where next_target_from is not null;

  -- 빌드업 통합사회 → 스타트 통합사회 (아직 공부한 기록이 없을 때만)
  update public.books b
  set title = o.title, total = o.total, unit = o.unit, has_ot = o.has_ot, optional = o.optional, plan = o.plan, price = o.price,
      release_note = o.release_note, purchased = o.purchased, purchased_on = null, started = o.started, started_on = o.started_on
  from private.backup_022 k
  cross join lateral jsonb_populate_record(null::public.books, k.old_row) o
  where k.active and k.book_id = b.id and o.title = 'EBS 수능 스타트 통합사회'
    and not exists (select 1 from public.daily_tasks d where d.book_id = b.id);

  update private.backup_022 set active = false;
end
$$;

-- 할 일 생성: 021 과 같음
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
      -- [021] 영어만: 시작일을 앞날로 적어 둔 책은 그날부터 (앞 책을 기다리는 책은 앞 책이 끝나면)
      and not (s.subject = '영어' and not s.needs_prev and s.started_on > p_date)
      -- [020] 수학, [021] 앞 책을 기다리는 영어책: 앞 책을 끝낸 날에는 다음 책이 나오지 않고, 다음 날(아침 6시 기준)부터 나옴
      and not ((s.subject = '수학' or (s.subject = '영어' and s.needs_prev)) and exists (
        select 1 from public.books prev
        join public.daily_tasks d on d.book_id = prev.id and d.done and d.task_date = p_date
        where prev.student_id = sid and prev.subject = s.subject and prev.sort_order < s.sort_order
          and prev.track is not distinct from s.track
          and not prev.optional and not prev.no_block and prev.completed >= prev.total
      ))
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

select b.subject as 과목, b.title as 교재, b.total || b.unit as 분량, b.start_date as 시작_예정, b.target_date as 목표,
       x.next_target as 새_목표_예약, b.price as 값,
       case when b.purchased then '샀음' when b.optional then '안 삼 (선택)' else '안 삼' end as 구매,
       case when b.completed >= b.total then '완료' when b.started and b.unlocked then '진행 중'
            when b.started then '대기 중' when b.unlocked then '시작 전' else '시작 전 (잠김)' end as 상태,
       (select count(*) from public.study_sessions) as 공부_시간_기록,
       (select count(*) from public.daily_tasks where done) as 완료한_할_일,
       (select sum(completed) from public.books) as 교재_진도_합계
from public.book_status b
join public.books x on x.id = b.id
order by b.start_date nulls last, b.sort_order, b.id;
