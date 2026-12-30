-- 021: 영어 교재 4권 + 모든 책의 말풍선 메모 + OT 만 있는 날은 10분
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (020 까지 실행해 두어야 합니다. 이 파일은 여러 번 실행해도 안전합니다)
--
-- 하는 일
--   1) books 에 track(듣기 구분) 추가: 영어책 이름에 '듣기'가 있으면 저절로 '듣기'
--   2) 영어책 4권 넣기, 빌드업 영어독해는 Light 영어를 끝내야 열리게,
--      모든 책에 말풍선 메모 (처음 한 번만. 그 뒤 설정 화면에서 고친 값은 덮어쓰지 않음)
--   3) 새 책을 메모 없이 추가하면 과목과 이름에 맞는 메모가 저절로 들어감
--   4) 잠금(book_status): 듣기와 독해는 서로 막지 않음
--   5) 할 일 생성(generate_daily_tasks): 영어책은 적어 둔 시작일부터, 다음 책은 앞 책을 끝낸 다음 날부터
--   6) 완료(study_done): 오리엔테이션만 있는 할 일은 30분 대신 10분
-- 할 일·완료 기록·공부 시간·한 줄 기록·성적은 건드리지 않음
-- 'delete' 라는 글자는 5)의 함수 안에 하나뿐: 원래 있던 이월(지난 날의 못 한 일을 오늘로 옮기기) 그대로
-- 되돌리기: supabase/rollback_021.sql

begin;

do $$
begin
  if to_regclass('private.backup_020') is null then
    raise exception '020 을 먼저 실행해 주세요. 아무것도 바꾸지 않았습니다.';
  end if;
end
$$;

-- ─────────────────────────────────────────────
-- 1. 듣기 구분 (이름에서 저절로 정해지는 칸. 비어 있으면 나머지 책)
-- ─────────────────────────────────────────────
alter table public.books add column if not exists track text
  generated always as (case when subject = '영어' and title like '%듣기%' then '듣기' end) stored;

-- 되돌리기용: 바꾸기 전 교재. old_row 가 비어 있으면 021 에서 새로 넣은 책. active = 021 이 켜져 있음
create table if not exists private.backup_021 (
  book_id  bigint primary key,
  old_row  jsonb,
  active   boolean not null default true
);
alter table private.backup_021 enable row level security;
revoke all on private.backup_021 from public, anon, authenticated;

-- ─────────────────────────────────────────────
-- 2. 과목과 종류에 맞는 메모 (글을 바꾸고 싶으면 여기만)
-- ─────────────────────────────────────────────
create or replace function private.default_memo(p_subject text, p_title text, p_unit text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    -- 기출 책과 모의고사 (모든 과목)
    when p_subject = '종합' or p_title ~ '기출|모의고사' then
'1. 시간 재고 문제 풀기
2. 채점하고 틀린 문제에 별표
3. 별표 문제 해설 보기
4. 별표만 답 안 보고 다시 풀기'
    when p_subject = '수학' and (p_title like '바빠%' or p_unit = '단원') then
'1. 오늘 단원 설명 읽기
2. 문제 전부 풀기
3. 채점하고 틀린 문제에 별표
4. 저녁에 별표만 답 안 보고 다시 풀기'
    when p_subject = '수학' then
'1. 오늘 강의 보기
2. 강의에서 푼 문제, 답 가리고 혼자 다시 풀기
3. 책에서 그 강 문제 끝까지 풀고 채점하기
4. 틀린 문제에 별표, 저녁에 별표만 다시 풀기'
    when p_subject = '영어' and p_title like '%듣기%' then
'1. 음원 틀고 문제 풀기 (답은 책 말고 공책에)
2. 채점하기
3. 틀린 문제는 대본 보면서 2번 듣기
4. 대본 덮고 1번 더 듣기'
    when p_subject = '영어' and (p_unit = 'Day' or p_title ~* '단어|어휘|워드|보카|voca') then
'1. 어제 외운 Day 먼저 확인하기
2. 오늘 단어 소리 내서 2번 읽기
3. 뜻 가리고 말해 보기
4. 틀린 단어만 공책에 3번씩 쓰기'
    when p_subject in ('국어', '영어') then
'1. 오늘 강 문제 먼저 다 풀기
2. 채점하기
3. 강의 보기
4. 틀린 문제는 답의 근거가 되는 문장에 밑줄 긋기' || case when p_subject = '영어' then '
5. 모르는 단어 5개 공책에 쓰기' else '' end
    else
'1. 강의 보기
2. 오늘 강 문제 다 풀고 채점하기
3. 틀린 문제에 별표, 해설 읽기
4. 별표만 답 안 보고 다시 풀기'
  end
$$;
revoke execute on function private.default_memo(text, text, text) from public, anon;
grant execute on function private.default_memo(text, text, text) to authenticated;

-- 새 책을 메모 없이 추가하면 채움 (이미 있는 책을 고칠 때는 상관없음 → 설정에서 비우면 빈 채로 남음)
create or replace function private.fill_book_memo()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if coalesce(trim(new.memo), '') = '' then
    new.memo := private.default_memo(new.subject, new.title, new.unit);
  end if;
  return new;
end
$$;
revoke execute on function private.fill_book_memo() from public, anon, authenticated;

create or replace trigger fill_book_memo
  before insert on public.books
  for each row execute function private.fill_book_memo();
alter table public.books enable trigger fill_book_memo;

-- ─────────────────────────────────────────────
-- 3. 교재 내용 (처음 한 번만)
-- ─────────────────────────────────────────────
do $$
declare
  sid uuid;
  reading public.books;
  p_basic bigint;
  p_concept bigint;
  r record;
  v_id bigint;
begin
  select id into sid from public.users where role = 'student' order by created_at limit 1;
  -- 앱이 할 일을 만드는 중이면 끝난 뒤에 (할 일 만들기·공부 시간과 같은 잠금)
  perform pg_advisory_xact_lock(hashtextextended(sid::text, 0));

  if exists (select 1 from private.backup_021 where active) then
    raise notice '이미 021 을 실행했음 → 교재 내용은 그대로, 뷰와 함수만 다시 만듦';
    return;
  end if;

  select * into reading from public.books where student_id = sid and title = 'EBS 수능 빌드업 영어독해';
  if reading.id is null then
    raise exception '교재 "EBS 수능 빌드업 영어독해" 를 찾지 못했습니다. 아무것도 바꾸지 않았습니다.';
  end if;
  if exists (select 1 from public.daily_tasks where book_id = reading.id) then
    raise exception '빌드업 영어독해를 이미 시작해서 할 일이 있습니다. 아무것도 바꾸지 않았습니다.';
  end if;
  select id into p_basic from public.phases where student_id = sid and name = '기초';
  select id into p_concept from public.phases where student_id = sid and name = '개념';
  if p_basic is null or p_concept is null then
    raise exception '기초/개념 단계를 찾지 못했습니다. 아무것도 바꾸지 않았습니다.';
  end if;

  insert into private.backup_021 (book_id, old_row)
  select b.id, to_jsonb(b) from public.books b where b.student_id = sid
  on conflict (book_id) do update set old_row = excluded.old_row, active = true;

  -- 메모: 비어 있거나 예전 SQL(011)로 넣은 것만. 직접 쓴 메모는 그대로
  update public.books b
  set memo = private.default_memo(b.subject, b.title, b.unit)
  where b.student_id = sid
    and (coalesce(trim(b.memo), '') = ''
      or b.memo in ('강의 듣기 전에 그날 강의 분량 문제 꼭 먼저 풀고 강의 들어라!!', '어제 외운 Day 먼저 복습하고 시작!'));

  -- 빌드업 영어독해: Light 영어를 끝내야 열림 (단어장은 no_block 이라 기다리지 않음)
  update public.books set needs_prev = true, start_date = '2027-02-01' where id = reading.id;

  -- 새 책. started 인 책은 '시작하기'를 누르지 않아도 나옴
  for r in
    select * from (values
      (p_basic,    70, 'EBS 수능특강 Light 영어',              36, true,  false, true,  date '2026-12-31', date '2027-01-31', null),
      (p_basic,    80, 'EBS 수능특강 Light 영어듣기',          21, false, false, true,  date '2026-12-31', date '2027-01-20', null),
      (p_basic,    81, 'EBS 수능특강 Light 영어듣기 (2회독)',  21, false, true,  true,  date '2027-01-21', date '2027-01-31', null),
      (p_concept, 180, '2028 수능특강 영어듣기',               41, false, true,  false, date '2027-02-01', date '2027-03-31', '2027년 1월 말 출간 예정')
    ) as t(phase_id, sort_order, title, total, has_ot, needs_prev, owned, start_date, target_date, release_note)
  loop
    update public.books b
    set phase_id = r.phase_id, sort_order = r.sort_order, total = greatest(r.total, b.completed), unit = '강', has_ot = r.has_ot,
        optional = false, needs_prev = r.needs_prev, no_block = false, early_start = true,
        purchased = b.purchased or r.owned, started = b.started or r.owned,
        started_on = case when b.completed > 0 then b.started_on when r.owned then r.start_date else b.started_on end,
        start_date = r.start_date, target_date = r.target_date, release_note = r.release_note
    where b.student_id = sid and b.subject = '영어' and b.title = r.title;
    if not found then
      insert into public.books (student_id, phase_id, subject, title, total, unit, sort_order, optional, has_ot, needs_prev,
                                purchased, started, started_on, start_date, target_date, release_note)
      values (sid, r.phase_id, '영어', r.title, r.total, '강', r.sort_order, false, r.has_ot, r.needs_prev,
              r.owned, r.owned, case when r.owned then r.start_date end, r.start_date, r.target_date, r.release_note)
      returning id into v_id;
      insert into private.backup_021 (book_id, old_row) values (v_id, null);
    end if;
  end loop;
end
$$;

-- ─────────────────────────────────────────────
-- 4. book_status: 020 과 같고, 같은 track 끼리만 막음 + 맨 뒤에 track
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
      and prev.track is not distinct from b.track
      and prev.sort_order < b.sort_order
      and not prev.optional
      and ((prev.started and not prev.no_block) or (b.needs_prev and (not prev.no_block or b.no_block)))
      and prev.completed < prev.total
  ) as unlocked,
  b.start_date,
  b.track
from public.books b;

-- ─────────────────────────────────────────────
-- 5. 할 일 생성: 020 과 같고 [021] 조건만 추가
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

-- ─────────────────────────────────────────────
-- 6. 오리엔테이션만 있는 할 일의 최소 공부 시간(분). 화면도 이 값을 읽음
-- ─────────────────────────────────────────────
create or replace function public.study_min_minutes_ot()
returns int
language sql
stable
security invoker
set search_path = ''
as $$ select 10 $$;
revoke execute on function public.study_min_minutes_ot() from public, anon;
grant execute on function public.study_min_minutes_ot() to authenticated;

-- 완료: 019 와 같고 최소 시간만 다르게
create or replace function private.study_done(p_sid uuid, p_task_id bigint, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- [021] 오리엔테이션만 있는 할 일은 더 짧게
  v_min int := case when exists (
      select 1 from public.daily_tasks t join public.books b on b.id = t.book_id
      where t.id = p_task_id and b.has_ot and t.units = '{1}'
    ) then public.study_min_minutes_ot() else public.study_min_minutes() end;
begin
  if private.study_counted_minutes(p_task_id) < v_min then
    raise exception '%분도 안 걸린다는 게 말이냐!!', v_min;
  end if;
  insert into public.study_notes (task_id, student_id, note) values (p_task_id, p_sid, p_note)
  on conflict (task_id) do update set note = excluded.note, updated_at = now();
  perform public.set_task_done(p_task_id, true);
  update public.study_state set task_id = null where student_id = p_sid and task_id = p_task_id;
end
$$;

commit;

-- 확인용: 영어책이 맨 위. 오른쪽 세 숫자는 실행 전과 같아야 함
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
