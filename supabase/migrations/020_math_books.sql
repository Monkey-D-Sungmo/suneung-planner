-- 020: 수학 교재와 수학 일정 바꾸기
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (019 까지 실행해 두어야 합니다. 이 파일은 여러 번 실행해도 안전합니다)
--
-- 하는 일 (수학만. 다른 과목의 책·할 일·잠금은 그대로)
--   1) books 에 start_date(시작 예정일) 추가. 로드맵에 보여 주기만 하고 할 일 계산에는 쓰지 않음
--   2) 바빠: 17단원부터 새 진도표 / 수능개념(대수) → 빌드업 대수 / 스타트 수학은 빌드업 대수 뒤로
--      / 나머지 수학책 7권의 순서·기간 (처음 한 번만. 그 뒤 설정 화면에서 고친 값은 덮어쓰지 않음)
--   3) 잠금(book_status): 앞 책을 꼭 끝내야 하는 책(needs_prev)도 '막지 않는 책'(no_block)은 기다리지 않음
--      단, 그 책도 no_block 이면(워드마스터 2회독, 스타트 수학) 예전처럼 앞 책을 모두 기다림
--   4) 할 일 생성(generate_daily_tasks): 수학은 앞 책을 끝낸 날이 아니라 다음 날부터 다음 책이 나옴
-- 할 일·완료 기록·공부 시간·한 줄 기록·성적은 건드리지 않음 (daily_tasks 를 바꾸는 줄 없음)
-- 'delete' 라는 글자는 4)의 함수 안에 하나뿐: 원래 있던 이월(지난 날의 못 한 일을 오늘로 옮기기) 그대로
-- 되돌리기: supabase/rollback_020.sql

begin;

do $$
begin
  if to_regclass('public.study_state') is null then
    raise exception '019 를 먼저 실행해 주세요. 아무것도 바꾸지 않았습니다.';
  end if;
end
$$;

alter table public.books add column if not exists start_date date;

-- 되돌리기용: 바꾸기 전 수학 교재. old_row 가 비어 있으면 020 에서 새로 넣은 책
create table if not exists private.backup_020 (
  book_id  bigint primary key,
  old_row  jsonb
);
alter table private.backup_020 enable row level security;
revoke all on private.backup_020 from public, anon, authenticated;

-- ─────────────────────────────────────────────
-- 1~2. 교재 내용 (처음 한 번만)
-- ─────────────────────────────────────────────
do $$
declare
  sid uuid;
  babba public.books;
  algebra public.books;
  review public.books;
  p_basic bigint;
  p_concept bigint;
  p_past bigint;
  p_final bigint;
  kept jsonb;
  r record;
  v_id bigint;
begin
  select id into sid from public.users where role = 'student' order by created_at limit 1;
  -- 앱이 할 일을 만드는 중이면 끝난 뒤에 (할 일 만들기·공부 시간과 같은 잠금)
  perform pg_advisory_xact_lock(hashtextextended(sid::text, 0));

  select * into algebra from public.books where student_id = sid and title = 'EBS 2028 수능개념(대수)';
  if algebra.id is null then
    if exists (select 1 from private.backup_020) then
      raise notice '이미 020 을 실행했음 → 교재 내용은 그대로, 뷰와 함수만 다시 만듦';
      return;
    end if;
    raise exception '교재 "EBS 2028 수능개념(대수)" 를 찾지 못했습니다. 아무것도 바꾸지 않았습니다.';
  end if;
  select * into babba from public.books
  where student_id = sid and title = '바빠 고등수학으로 연결되는 중학수학 총정리' and total = 36 and not has_ot;
  select * into review from public.books where student_id = sid and title = 'EBS 수능 스타트 수학';
  if babba.id is null or review.id is null then
    raise exception '바빠(36단원) 또는 스타트 수학을 찾지 못했습니다. 아무것도 바꾸지 않았습니다.';
  end if;
  if exists (select 1 from public.books where student_id = sid and title = 'EBS 수능 빌드업 대수') then
    raise exception '"EBS 수능 빌드업 대수" 가 이미 따로 있습니다. 아무것도 바꾸지 않았습니다.';
  end if;
  if algebra.completed > 0
     or exists (select 1 from public.daily_tasks where book_id = algebra.id)
     or exists (select 1 from public.study_sessions where book_id = algebra.id) then
    raise exception '수능개념(대수)에 공부한 기록이 있어 이름을 바꿀 수 없습니다. 아무것도 바꾸지 않았습니다.';
  end if;
  if exists (select 1 from public.daily_tasks where book_id = review.id and not done) then
    raise exception '스타트 수학의 못 한 할 일이 남아 있습니다. 아무것도 바꾸지 않았습니다.';
  end if;

  select id into p_basic from public.phases where student_id = sid and name = '기초';
  select id into p_concept from public.phases where student_id = sid and name = '개념';
  select id into p_past from public.phases where student_id = sid and name = '기출';
  select id into p_final from public.phases where student_id = sid and name = '실전';
  if p_basic is null or p_concept is null or p_past is null or p_final is null then
    raise exception '기초/개념/기출/실전 단계를 찾지 못했습니다. 아무것도 바꾸지 않았습니다.';
  end if;

  -- 바빠 진도표: 1~16단원 줄은 그대로, 17단원부터 새로
  select jsonb_agg(e.v order by e.n) into kept
  from jsonb_array_elements(babba.plan) with ordinality e(v, n)
  where (e.v->>'to')::int <= 16;
  if (select sum((v->>'to')::int - (v->>'from')::int + 1) from jsonb_array_elements(kept) v) is distinct from 16 then
    raise exception '바빠 진도표의 1~16단원이 예상과 다릅니다. 아무것도 바꾸지 않았습니다.';
  end if;

  insert into private.backup_020 (book_id, old_row)
  select b.id, to_jsonb(b) from public.books b where b.student_id = sid and b.subject = '수학'
  on conflict (book_id) do update set old_row = excluded.old_row;

  update public.books set plan = kept || '[
    {"from": 17, "to": 18, "extra": "Ⅱ단원 총정리"},
    {"from": 19, "to": 21},
    {"from": 22, "to": 24, "extra": "Ⅲ단원 총정리"},
    {"from": 25, "to": 28},
    {"from": 29, "to": 32},
    {"from": 33, "to": 36, "extra": "Ⅳ·Ⅴ단원 총정리"}
  ]'::jsonb
  where id = babba.id;

  -- 수능개념(대수) → 빌드업 대수: 샀음 + 시작 눌러 둠(= 대기 중). 36강 = OT + 35강
  update public.books
  set title = 'EBS 수능 빌드업 대수', phase_id = p_basic, sort_order = 20, total = 36, unit = '강', has_ot = true,
      optional = false, needs_prev = true, no_block = false, early_start = true, plan = null, target_days = null,
      price = null, release_note = null, purchased = true, started = true, started_on = '2027-01-06',
      start_date = '2027-01-06', target_date = '2027-01-24'
  where id = algebra.id;

  -- 스타트 수학: 빌드업 대수를 끝내야 열리는 복습 책. 미적분Ⅰ과 같은 순서 + 다른 책을 막지 않음
  update public.books
  set sort_order = 30, needs_prev = true, no_block = true, early_start = true,
      start_date = '2027-01-25', target_date = '2027-04-30',
      started_on = case when started and completed = 0 then '2027-01-25'::date else started_on end
  where id = review.id;

  -- 나머지: 있으면 고치고 없으면 넣음. 모두 필수, 앞 책을 끝내야 시작할 수 있음
  for r in
    select * from (values
      (p_basic,   30,  'EBS 수능 빌드업 미적분Ⅰ',          40, date '2027-01-25', date '2027-03-14', null),
      (p_concept, 160, 'EBS 수능 빌드업 확률과 통계',      40, date '2027-03-15', date '2027-04-30', null),
      (p_concept, 175, '2028 수능특강 수학',               40, date '2027-05-01', date '2027-06-30', '2027년 1월 말 출간 예정'),
      (p_past,    280, 'EBS 수능 기출 코어 대수',          35, date '2027-07-01', date '2027-07-20', null),
      (p_past,    285, 'EBS 수능 기출 코어 미적분Ⅰ',       38, date '2027-07-21', date '2027-08-10', null),
      (p_past,    290, 'EBS 수능 기출 코어 확률과 통계',   35, date '2027-08-11', date '2027-08-31', null),
      (p_final,   325, '2028 수능완성 수학',               40, date '2027-09-01', date '2027-10-31', '2027년 4월 말 출간 예정')
    ) as t(phase_id, sort_order, title, total, start_date, target_date, release_note)
  loop
    update public.books
    set phase_id = r.phase_id, sort_order = r.sort_order, total = greatest(r.total, completed), unit = '강',
        optional = false, needs_prev = true, no_block = false, early_start = true,
        start_date = r.start_date, target_date = r.target_date, release_note = r.release_note
    where student_id = sid and subject = '수학' and title = r.title;
    if not found then
      insert into public.books (student_id, phase_id, subject, title, total, unit, sort_order, optional,
                                needs_prev, start_date, target_date, release_note)
      values (sid, r.phase_id, '수학', r.title, r.total, '강', r.sort_order, false,
              true, r.start_date, r.target_date, r.release_note)
      returning id into v_id;
      insert into private.backup_020 (book_id, old_row) values (v_id, null);
    end if;
  end loop;
end
$$;

-- ─────────────────────────────────────────────
-- 3. book_status: 잠금 규칙 한 군데 + 맨 뒤에 start_date
--    (칸 이름을 하나씩 적어야 뷰를 없애지 않고 그 자리에서 바꿀 수 있음)
-- ─────────────────────────────────────────────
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
  b.start_date
from public.books b;

-- 다른 과목의 잠금이 하나라도 달라지면 전부 취소
do $$
begin
  if exists (
    select 1 from public.book_status b
    where b.subject <> '수학' and b.unlocked is distinct from not exists (
      select 1 from public.books prev
      where prev.student_id = b.student_id and prev.subject = b.subject and prev.sort_order < b.sort_order
        and not prev.optional and ((prev.started and not prev.no_block) or b.needs_prev)
        and prev.completed < prev.total
    )
  ) then
    raise exception '다른 과목의 잠금이 달라져서 취소했습니다. 아무것도 바꾸지 않았습니다.';
  end if;
end
$$;

-- ─────────────────────────────────────────────
-- 4. 할 일 생성: 014 와 같고 [020] 조건만 추가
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

commit;

-- 확인용: 수학 교재 순서. 오른쪽 세 숫자는 실행 전과 같아야 함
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
