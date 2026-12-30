-- 021(영어 교재·말풍선 메모·OT 10분) 되돌리기. 문제가 생겼을 때만 SQL Editor 에서 Run 하세요.
-- 지우는 데이터 없음: 할 일·체크·진도·공부 시간·한 줄 기록은 모두 그대로
--   · 021 에서 새로 넣은 영어책 4권은 남고, '시작 안 한 선택 교재'가 됨 (필요 없으면 설정에서 삭제)
--     오늘 이미 나온 할 일은 오늘까지만 보이고 이월되지 않음
--   · 메모는 021 이 넣은 그대로인 것만 예전 것으로. 그 뒤 직접 고친 메모는 그대로
--   · 새 화면을 그대로 써도 문제없음 (칸 track 과 함수 study_min_minutes_ot 는 남음)
-- 'delete' 라는 글자는 함수 안의 원래 있던 이월 하나뿐
-- 다시 켜려면 021 을 한 번 더 Run

begin;

do $$
begin
  if to_regclass('private.backup_021') is null then
    raise exception '021 을 실행한 적이 없습니다. 아무것도 바꾸지 않았습니다.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(u.id::text, 0)) from public.users u where u.role = 'student';

  update public.books b
  set memo = k.old_row->>'memo'
  from private.backup_021 k
  where k.active and k.book_id = b.id and k.old_row is not null
    and b.memo = private.default_memo(b.subject, b.title, b.unit);

  update public.books b
  set needs_prev = (k.old_row->>'needs_prev')::boolean, start_date = (k.old_row->>'start_date')::date
  from private.backup_021 k
  where k.active and k.book_id = b.id and k.old_row is not null and b.title = 'EBS 수능 빌드업 영어독해';

  update public.books b
  set optional = true, needs_prev = false, started = false, started_on = null, start_date = null
  from private.backup_021 k
  where k.active and k.book_id = b.id
    and (k.old_row is null or b.title in ('EBS 수능특강 Light 영어', 'EBS 수능특강 Light 영어듣기',
                                          'EBS 수능특강 Light 영어듣기 (2회독)', '2028 수능특강 영어듣기'));

  update private.backup_021 set active = false;
end
$$;

-- 새 책에 메모를 저절로 넣지 않음
alter table public.books disable trigger fill_book_memo;

-- 잠금 규칙: 020 과 같음 (맨 뒤 track 칸만 남음)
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
      and ((prev.started and not prev.no_block) or (b.needs_prev and (not prev.no_block or b.no_block)))
      and prev.completed < prev.total
  ) as unlocked,
  b.start_date,
  b.track
from public.books b;

-- 할 일 생성: 020 과 같음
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
      -- [020] 수학만: 앞 책을 끝낸 날에는 다음 책이 나오지 않고, 다음 날(아침 6시 기준)부터 나옴
      and not (s.subject = '수학' and exists (
        select 1 from public.books prev
        join public.daily_tasks d on d.book_id = prev.id and d.done and d.task_date = p_date
        where prev.student_id = sid and prev.subject = s.subject and prev.sort_order < s.sort_order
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

-- 오리엔테이션도 다른 할 일과 같은 시간으로
create or replace function public.study_min_minutes_ot()
returns int
language sql
stable
security invoker
set search_path = ''
as $$ select public.study_min_minutes() $$;

-- 완료: 019 와 같음
create or replace function private.study_done(p_sid uuid, p_task_id bigint, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.study_counted_minutes(p_task_id) < public.study_min_minutes() then
    raise exception '%분도 안 걸린다는 게 말이냐!!', public.study_min_minutes();
  end if;
  insert into public.study_notes (task_id, student_id, note) values (p_task_id, p_sid, p_note)
  on conflict (task_id) do update set note = excluded.note, updated_at = now();
  perform public.set_task_done(p_task_id, true);
  update public.study_state set task_id = null where student_id = p_sid and task_id = p_task_id;
end
$$;

commit;

select b.subject as 과목, b.title as 교재, b.total || b.unit as 분량, b.start_date as 시작_예정, b.target_date as 목표,
       case when b.completed >= b.total then '완료' when b.started and b.unlocked then '진행 중'
            when b.started then '대기 중' when b.unlocked then '시작 전' else '시작 전 (잠김)' end as 상태,
       case when b.memo is null then '없음' when b.memo = private.default_memo(b.subject, b.title, b.unit) then '새 메모'
            else '직접 쓴 메모 → 안 바꿈: ' || b.memo end as 메모,
       (select count(*) from public.study_sessions) as 공부_시간_기록,
       (select count(*) from public.daily_tasks where done) as 완료한_할_일,
       (select sum(completed) from public.books) as 교재_진도_합계
from public.book_status b
order by case b.subject when '영어' then 0 else 1 end, b.subject, b.sort_order, b.id;
