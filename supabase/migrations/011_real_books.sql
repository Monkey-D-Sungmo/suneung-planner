-- 011: 교재를 실제로 산 책에 맞게 + 시작일·목표 끝나는 날·OT·메모
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (001~010 을 먼저 실행해 두어야 합니다. 이 파일은 여러 번 실행해도 안전합니다)
--
-- !! 011 을 실행한 뒤에는 008, 009, 010 을 다시 실행하지 마세요 (계산이 옛 방식으로 덮임).
--    실수로 실행했다면 이 파일을 한 번 더 Run 하면 됩니다.
--
-- 하는 일
--   1) books 에 칸 추가
--        started_on(시작일), target_date(목표 끝나는 날, 직접), target_days(시작일부터 며칠 안에),
--        has_ot(첫날은 OT 1강만), memo(말풍선 메모),
--        needs_prev(앞 책을 꼭 끝내야 열림), early_start(단계 시작 전이라도 시작 가능)
--      daily_tasks 에 is_ot(OT 할 일 표시), 단위에 'Day' 추가
--   2) 교재 내용을 실제 책으로 (처음 한 번만. 그 뒤 설정 화면에서 고친 값은 덮어쓰지 않음)
--   3) 잠금(book_status), 목표일(book_targets), 할 일 생성(generate_daily_tasks), 시작하기(set_book_started)
--
-- 체크한 할 일 기록·샀음은 그대로. 분량이 바뀌는 책의 "못 한" 할 일만 지우고 다시 만들어짐.
-- 날짜는 앱이 보낸 한국 날짜(p_date)만 씀 (current_date·now() 쓰지 않음)

begin;

-- ─────────────────────────────────────────────
-- 1~2. 칸 추가 + 교재 내용 (처음 한 번만)
-- ─────────────────────────────────────────────
do $$
declare
  sid uuid;
  p_basic bigint;   -- 기초
  p_past bigint;    -- 기출
  t text;
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'books' and column_name = 'target_date'
  ) then
    raise notice '이미 011 을 실행했음 → 교재 내용은 그대로, 함수만 다시 만듦';
    return;
  end if;

  select id into sid from public.users where role = 'student' order by created_at limit 1;
  select id into p_basic from public.phases where student_id = sid and name = '기초';
  select id into p_past from public.phases where student_id = sid and name = '기출';
  if p_basic is null or p_past is null then
    raise exception '기초/기출 단계를 찾지 못했습니다. 아무것도 바꾸지 않았습니다.';
  end if;
  foreach t in array array['중학 수학 총정리', '수능 영단어장', 'EBS 수능 스타트 수학', 'EBS 수능 빌드업 독서',
                           'EBS 수능 스타트 통합과학', 'EBS 2028 수능개념(한국사)',
                           'EBS 개념의 나비효과 수능 편', 'EBS 개념의 나비효과 수능 편 워크북'] loop
    if (select count(*) from public.books where student_id = sid and title = t) <> 1 then
      raise exception '교재 "%" 를 찾지 못했습니다. 아무것도 바꾸지 않았습니다.', t;
    end if;
  end loop;

  alter table public.books
    add column started_on  date,
    add column target_date date,
    add column target_days int check (target_days > 0),
    add column has_ot      boolean not null default false,
    add column memo        text,
    add column needs_prev  boolean not null default false,
    add column early_start boolean not null default false;
  alter table public.daily_tasks add column is_ot boolean not null default false;

  alter table public.books drop constraint if exists books_unit_check;
  alter table public.books add constraint books_unit_check check (unit in ('강', '쪽', 'Day'));

  -- 이미 시작한 책의 시작일 = 그 책의 첫 할 일 날짜 (기록이 없으면 다음에 앱을 여는 날)
  update public.books b
  set started_on = (select min(d.planned_date) from public.daily_tasks d where d.book_id = b.id)
  where b.started;

  -- 분량·단계가 바뀌는 책의 못 한 할 일 정리
  delete from public.daily_tasks d
  using public.books b
  where b.id = d.book_id and not d.done and b.student_id = sid
    and b.title in ('중학 수학 총정리', '수능 영단어장', 'EBS 수능 스타트 수학', 'EBS 수능 빌드업 독서',
                    'EBS 수능 스타트 통합과학', 'EBS 2028 수능개념(한국사)');

  -- 수학: 바빠(필수) → 스타트 수학
  update public.books
  set title = '바빠 고등수학으로 연결되는 중학수학 총정리',
      completed = least(36, round(completed::numeric * 36 / total)::int),  -- 쪽 → 강 비율 환산
      total = 36, unit = '강', optional = false, target_days = 21, purchased = true
  where student_id = sid and title = '중학 수학 총정리';

  update public.books
  set total = 41, completed = least(41, completed), has_ot = true, target_date = '2027-02-28',
      purchased = true, price = 17000
  where student_id = sid and title = 'EBS 수능 스타트 수학';

  -- 영어: 워드마스터 1회독 → 2회독
  update public.books
  set title = '워드마스터 수능 2000', total = 50, completed = least(50, completed), unit = 'Day',
      target_days = 21, purchased = true, price = 18000, memo = '어제 외운 Day 먼저 복습하고 시작!'
  where student_id = sid and title = '수능 영단어장';

  insert into public.books (student_id, phase_id, subject, title, total, unit, sort_order, optional,
                            price, purchased, target_date, needs_prev, memo)
  values (sid, p_basic, '영어', '워드마스터 수능 2000 (2회독)', 50, 'Day', 65, false,
          0, true, '2027-02-28', true, '어제 외운 Day 먼저 복습하고 시작!');

  -- 국어: 빌드업 독서 → 나비효과 + 워크북 (3월 전이라도 시작 가능)
  update public.books
  set total = 33, completed = least(33, completed), has_ot = true, target_date = '2027-02-28',
      purchased = true, memo = '강의 듣기 전에 그날 강의 분량 문제 꼭 먼저 풀고 강의 들어라!!'
  where student_id = sid and title = 'EBS 수능 빌드업 독서';

  update public.books set early_start = true
  where student_id = sid and title in ('EBS 개념의 나비효과 수능 편', 'EBS 개념의 나비효과 수능 편 워크북');

  -- 통합과학: 기초 단계로
  update public.books
  set phase_id = p_basic, total = 31, completed = least(31, completed), has_ot = true,
      target_date = '2027-02-28', purchased = true
  where student_id = sid and title = 'EBS 수능 스타트 통합과학';

  -- 한국사: 기출 단계로 (9~10월에 짧게). 순서 295 = 기출 단계 목록의 맨 뒤에 보이게
  update public.books
  set phase_id = p_past, sort_order = 295, target_date = '2027-10-31'
  where student_id = sid and title = 'EBS 2028 수능개념(한국사)';

  raise notice '교재 내용을 실제 책으로 바꿨습니다';
end
$$;

-- ─────────────────────────────────────────────
-- 3-1. book_status: needs_prev 책은 앞 필수 책을 시작 안 했어도 막힘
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
      and (prev.started or b.needs_prev)
      and prev.completed < prev.total
  ) as unlocked
from public.books b;

grant select on public.book_status to authenticated;
revoke all on public.book_status from public, anon;

-- ─────────────────────────────────────────────
-- 3-2. book_targets: 정해 둔 끝나는 날이 있으면 그 날짜, 없으면 009 와 같은 자동 계산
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
           s.total, s.total - s.completed as rest,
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
      when o.fixed_end is null then a.auto_end
      when o.fixed_end >= p_date then o.fixed_end
      -- 정해 둔 날이 지났는데 못 끝냄: 하루에 몰리지 않게 단계 끝까지 다시 나눔
      when o.phase_order > cur.sort_order then o.end_date
      else cur.end_date
    end
  from open_books o
  join auto_target a on a.id = o.id;
end
$$;

revoke execute on function public.book_targets(date) from public, anon;
grant execute on function public.book_targets(date) to authenticated;

-- ─────────────────────────────────────────────
-- 3-3. generate_daily_tasks: 010 + OT 첫날 + 단계 시작 전 시작(early_start)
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

  -- 시작했는데 시작일이 비어 있으면 오늘로 채움
  update public.books set started_on = p_date
  where student_id = sid and started and started_on is null;

  -- ① 이월 (시작한 책만. 시작을 취소한 책의 못 한 일은 옮기지 않음)
  with moved as (
    delete from public.daily_tasks t
    where t.student_id = sid and t.task_date < p_date and not t.done
    returning t.book_id, t.amount, t.planned_date, t.is_ot
  ),
  agg as (
    select book_id, sum(amount)::int as amount, min(planned_date) as planned_date, bool_and(is_ot) as is_ot
    from moved
    group by book_id
  )
  insert into public.daily_tasks (student_id, task_date, book_id, amount, carried_over, planned_date, is_ot)
  select sid, p_date, a.book_id, least(a.amount, b.total - b.completed), true, a.planned_date, a.is_ot
  from agg a
  join public.books b on b.id = a.book_id
  where b.completed < b.total
    and b.started
  on conflict (student_id, task_date, book_id, carried_over) do update
    set amount = public.daily_tasks.amount + excluded.amount,
        planned_date = least(public.daily_tasks.planned_date, excluded.planned_date),
        is_ot = false;

  -- ② 새 할 일: (남은 분량 − 이월분) ÷ 목표 종료일까지 남은 날(오늘 포함), 올림
  --    OT 있는 책의 첫날(아직 할 일이 나온 적 없고 진도 0)은 OT 1강만
  insert into public.daily_tasks (student_id, task_date, book_id, amount, carried_over, planned_date, is_ot)
  select sid, p_date, s.id,
    case when s.first_ot then 1 else ceil(s.rest::numeric / s.days_left)::int end,
    false, p_date, s.first_ot
  from (
    select
      b.id,
      b.has_ot and b.completed = 0 and not exists (
        select 1 from public.daily_tasks c
        where c.student_id = sid and c.book_id = b.id and c.planned_date < p_date
      ) as first_ot,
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
      and b.started
      and b.unlocked
      and b.completed < b.total
      and (p.sort_order <= cur.sort_order or b.early_start)  -- early_start: 단계 시작 전이라도
  ) s
  where s.rest > 0
  on conflict (student_id, task_date, book_id, carried_over) do nothing;
end
$$;

revoke execute on function public.generate_daily_tasks(date) from public, anon;
grant execute on function public.generate_daily_tasks(date) to authenticated;

-- ─────────────────────────────────────────────
-- 3-4. set_book_started(교재 id, 시작 여부, 오늘): 시작일 저장
--      p_date 를 안 보내는 예전 앱에서도 동작 (시작일은 할 일을 만들 때 채워짐)
-- ─────────────────────────────────────────────
drop function if exists public.set_book_started(bigint, boolean);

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
-- 확인용: 교재 전체 (기초 단계 6권이 맨 위)
-- ─────────────────────────────────────────────
select p.name as 단계, b.subject as 과목, b.title as 교재,
       b.completed || '/' || b.total || ' ' || b.unit as 진도,
       b.purchased as 샀음, b.price as 정가, b.started as 시작,
       coalesce(b.target_date::text, '시작일부터 ' || b.target_days || '일', '자동') as 목표,
       b.has_ot as ot, b.memo as 메모
from public.book_status b
join public.phases p on p.id = b.phase_id
order by p.sort_order, b.sort_order;
