-- 022: 빌드업 대수 첫날, 국어·사회 일정, 산 책은 저절로 시작, 보호자의 '샀어요'
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (021 까지 실행해 두어야 합니다. 이 파일은 여러 번 실행해도 안전합니다)
--
-- 하는 일
--   1) books 에 칸 추가: ot_with(OT 날 같이 할 강의 수), purchased_on(보호자가 '샀어요'를 누른 날),
--        auto_started(한 번 시작한 책), next_target·next_target_from(목표일 예약)
--   2) 교재 내용 (처음 한 번만. 그 뒤 설정 화면에서 고친 값은 덮어쓰지 않음)
--        빌드업 대수 OT + 2강, 빌드업 독서 목표일 예약(1/1 부터), 나비효과 2권 기간, 스타트 통합사회 → 빌드업 통합사회
--   3) set_book_purchased: 보호자가 '샀음'만 바꾸는 함수. 표를 직접 고치는 권한은 주지 않음
--   4) 할 일 생성(generate_daily_tasks): 시작 예정일이 있는 필수 책은 샀으면 저절로 시작
-- 할 일·완료 기록·공부 시간·한 줄 기록·성적은 건드리지 않음. 12/30·12/31 할 일도 그대로
-- 'delete' 라는 글자는 4)의 함수 안에 하나뿐: 원래 있던 이월(지난 날의 못 한 일을 오늘로 옮기기) 그대로
-- 되돌리기: supabase/rollback_022.sql

begin;

do $$
begin
  if to_regclass('private.backup_021') is null then
    raise exception '021 을 먼저 실행해 주세요. 아무것도 바꾸지 않았습니다.';
  end if;
end
$$;

-- ─────────────────────────────────────────────
-- 1. 칸 추가
-- ─────────────────────────────────────────────
alter table public.books
  add column if not exists ot_with          int not null default 0,
  add column if not exists purchased_on     date,
  add column if not exists auto_started     boolean not null default false,
  add column if not exists next_target      date,
  add column if not exists next_target_from date;

-- 되돌리기용: 바꾸기 전 교재
create table if not exists private.backup_022 (
  book_id  bigint primary key,
  old_row  jsonb not null,
  active   boolean not null default true
);
alter table private.backup_022 enable row level security;
revoke all on private.backup_022 from public, anon, authenticated;

-- ─────────────────────────────────────────────
-- 2. 교재 내용 (처음 한 번만)
-- ─────────────────────────────────────────────
do $$
declare
  sid uuid;
  p_basic bigint;
  t text;
begin
  select id into sid from public.users where role = 'student' order by created_at limit 1;
  -- 앱이 할 일을 만드는 중이면 끝난 뒤에 (할 일 만들기·공부 시간과 같은 잠금)
  perform pg_advisory_xact_lock(hashtextextended(sid::text, 0));

  if exists (select 1 from private.backup_022 where active) then
    raise notice '이미 022 를 실행했음 → 교재 내용은 그대로, 함수만 다시 만듦';
    return;
  end if;

  foreach t in array array['EBS 수능 빌드업 대수', 'EBS 수능 빌드업 미적분Ⅰ', 'EBS 수능 스타트 수학', 'EBS 수능 빌드업 독서',
                           'EBS 개념의 나비효과 수능 편', 'EBS 개념의 나비효과 수능 편 워크북', 'EBS 수능 스타트 통합사회'] loop
    if (select count(*) from public.books where student_id = sid and title = t) <> 1 then
      raise exception '교재 "%" 를 찾지 못했습니다. 아무것도 바꾸지 않았습니다.', t;
    end if;
  end loop;
  if exists (
    select 1 from public.books b
    where b.student_id = sid
      and b.title in ('EBS 개념의 나비효과 수능 편', 'EBS 개념의 나비효과 수능 편 워크북', 'EBS 수능 스타트 통합사회')
      and (b.completed > 0 or exists (select 1 from public.daily_tasks d where d.book_id = b.id)
           or exists (select 1 from public.study_sessions s where s.book_id = b.id))
  ) then
    raise exception '나비효과나 스타트 통합사회를 이미 시작한 기록이 있습니다. 아무것도 바꾸지 않았습니다.';
  end if;
  select id into p_basic from public.phases where student_id = sid and name = '기초';
  if p_basic is null then
    raise exception '기초 단계를 찾지 못했습니다. 아무것도 바꾸지 않았습니다.';
  end if;

  insert into private.backup_022 (book_id, old_row)
  select b.id, to_jsonb(b) from public.books b where b.student_id = sid
  on conflict (book_id) do update set old_row = excluded.old_row, active = true;

  -- 수학: 대수는 첫날 OT + 1~2강, 뒤의 두 책은 하루 당김
  update public.books set ot_with = 2, target_date = '2027-01-23'
  where student_id = sid and title = 'EBS 수능 빌드업 대수';
  update public.books
  set start_date = '2027-01-24',
      started_on = case when started and completed = 0 then '2027-01-24'::date else started_on end
  where student_id = sid and title in ('EBS 수능 빌드업 미적분Ⅰ', 'EBS 수능 스타트 수학');

  -- 국어: 독서는 1/1 부터 새 목표일(그 전에 바꾸면 12/31 분량이 달라짐). 나비효과는 독서를 끝낸 다음 날부터 35일
  update public.books set next_target = '2027-01-12', next_target_from = '2027-01-01'
  where student_id = sid and title = 'EBS 수능 빌드업 독서';
  update public.books
  set phase_id = p_basic, needs_prev = true, early_start = true,
      start_date = '2027-01-13', target_date = '2027-02-16', target_days = 35
  where student_id = sid and title in ('EBS 개념의 나비효과 수능 편', 'EBS 개념의 나비효과 수능 편 워크북');

  -- 사회: 스타트 → 빌드업 (메모는 과목 메모라 그대로)
  update public.books
  set title = 'EBS 수능 빌드업 통합사회', phase_id = p_basic, total = 30, unit = '강', has_ot = true, early_start = true,
      optional = false, plan = null, price = null, release_note = null, purchased = false, started = false, started_on = null,
      start_date = '2027-01-21', target_date = '2027-02-28', target_days = null
  where student_id = sid and title = 'EBS 수능 스타트 통합사회';
end
$$;

-- ─────────────────────────────────────────────
-- 3. 샀어요 / 되돌리기: '샀음'과 누른 날만 바꿈. 내가 볼 수 있는 학생의 책만
-- ─────────────────────────────────────────────
create or replace function public.set_book_purchased(p_book_id bigint, p_purchased boolean, p_date date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid := private.readable_student_id();
  b public.books;
begin
  if sid is null then
    raise exception '로그인한 뒤에 다시 눌러 주세요';
  end if;
  if p_purchased is null or p_date is null then
    raise exception '저장할 내용이 비어 있어요';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(sid::text, 0));

  select * into b from public.books where id = p_book_id and student_id = sid;
  if not found then
    raise exception '교재를 찾을 수 없어요';
  end if;
  if b.purchased = p_purchased then
    return;  -- 두 번 눌러도 안전
  end if;
  if not p_purchased and (b.started or b.completed > 0) then
    raise exception '이미 시작한 책이라 되돌릴 수 없어요';
  end if;
  update public.books
  set purchased = p_purchased, purchased_on = case when p_purchased then p_date end
  where id = p_book_id;
end
$$;
revoke execute on function public.set_book_purchased(bigint, boolean, date) from public, anon;
grant execute on function public.set_book_purchased(bigint, boolean, date) to authenticated;

-- ─────────────────────────────────────────────
-- 4. 할 일 생성: 021 과 같고 [022] 조건만 추가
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

  -- [022] 한 번 시작한 책은 표시해 둠 → 학생이 시작을 취소하면 저절로 다시 시작하지 않음
  update public.books set auto_started = true
  where student_id = sid and started and not auto_started;

  -- [022] 예약해 둔 목표 끝나는 날: 그날이 되면 바꿈
  update public.books set target_date = next_target, next_target = null, next_target_from = null
  where student_id = sid and next_target_from <= p_date;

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
    select s.id, s.has_ot, s.plan, s.pace_credit, s.pace_date, s.started, s.start_date, s.target_date, s.target_days, x.ot_with,
           greatest(t.target_end - p_date + 1, 1) as days_left
    from public.book_status s
    join public.books x on x.id = s.id
    join public.phases p on p.id = s.phase_id
    join public.book_targets(p_date) t on t.book_id = s.id
    where s.student_id = sid
      -- [022] 시작한 책 + 저절로 시작할 책: 필수, 샀음(산 날의 다음 날부터), 시작 예정일 있음, 출간됨
      and (s.started or (
        not s.optional and s.purchased and s.start_date is not null and not x.auto_started
        and coalesce(trim(s.release_note), '') = '' and (x.purchased_on is null or x.purchased_on < p_date)
      ))
      and s.unlocked and s.completed < s.total
      and (p.sort_order <= cur.sort_order or s.early_start)  -- early_start: 단계 시작 전이라도
      -- [021·022] 앞 책을 기다리지 않는 책: 시작 예정일이 앞날이면 일찍 눌러도 그날부터
      and not (not s.needs_prev and coalesce(s.start_date > p_date, false))
      -- [020~022] 수학, 앞 책을 기다리는 책, 저절로 시작할 책: 앞 책을 끝낸 날에는 나오지 않고, 다음 날(아침 6시 기준)부터 나옴
      and not ((s.subject = '수학' or s.needs_prev or not s.started) and exists (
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

    -- [022] 저절로 시작
    if not bk.started then
      update public.books
      set started = true, auto_started = true, started_on = p_date, pace_credit = 0, pace_date = null
      where id = bk.id;
    end if;
    -- [022] 기간(target_days)과 시작 예정일로 목표일을 정한 책: 첫날에 실제 시작한 날 기준으로 옮김
    --       (설정에서 목표일을 따로 고쳤으면 그대로)
    if bk.target_date = bk.start_date + bk.target_days - 1
       and not exists (select 1 from public.daily_tasks d where d.book_id = bk.id) then
      update public.books set target_date = p_date + bk.target_days - 1 where id = bk.id;
      bk.days_left := bk.target_days;
    end if;

    pick := null;
    v_extra := null;
    credit := bk.pace_credit;

    if bk.has_ot and free[1] = 1 then
      pick := free[1:1 + bk.ot_with];  -- 첫날: 오리엔테이션만 (번호 1 = OT, 2 = 1강, 3 = 2강 …). [022] ot_with 만큼 강의도 같이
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

-- 확인용: 시작 예정일 순서. 오른쪽 세 숫자는 실행 전과 같아야 함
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
