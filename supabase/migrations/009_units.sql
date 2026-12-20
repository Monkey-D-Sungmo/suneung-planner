-- 009: 교재 단위 정리 + 단위가 섞인 경우 기간 똑같이 나누기
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (001~008 을 먼저 실행해 두어야 합니다. 여러 번 실행해도 안전합니다)
--
-- 하는 일
--   1) EBS 책은 전부 '강' 단위로 통일. 아직 '쪽' 인 EBS 책은 임시로 30강
--        EBS 책 = 이름이 'EBS ' 로 시작하거나 '2028 수능특강', '2028 수능완성' 으로 시작
--        바뀌는 책: 빌드업 영어독해, 개념완성 학력평가 기출문제집 통합과학,
--                   수능특강 국어·통합과학·통합사회, 수능완성 국어
--        EBS 가 아닌 책(중학 수학 총정리, 수능 영단어장)은 그대로
--   2) book_targets: 같은 과목·같은 단계 필수 책(체인)에 단위가 섞여 있으면
--      분량 비율 대신 "책마다 똑같은 기간" 으로 나눔
--        각 책의 무게 = 남은 비율(남은 분량 ÷ 전체 분량). 손대지 않은 책은 1
--        → 단계 첫날에는 기간을 정확히 똑같이 나눔
--        → 계획대로 하면 목표일 그대로, 늦으면 뒤 책 기간이 줄고, 빨리 끝내면 뒤 책이 일찍 열림 (008과 같은 성질)
--        같이 보는 책(같은 순서)은 둘이 합쳐 한 몫
--      단위가 같으면 008과 똑같이 분량 비율
--
-- 안전하게
--   · 샀음, 정가, 체크한 할 일 기록은 그대로
--   · 진도: 단위를 바꾸는 책에 진도가 있으면 같은 비율로 바꿈 (예: 150쪽 중 30쪽 = 20% → 30강 중 6강)
--   · 단위를 바꾸는 책의 "못 한" 할 일만 지움 (쪽 분량이라서). 다음에 강 분량으로 다시 만들어짐
--   · 이미 '강' 인 책은 건드리지 않으므로 다시 실행해도 바뀌는 것 없음

-- ─────────────────────────────────────────────
-- 1. EBS 책 '쪽' → '강' (임시 30강)
-- ─────────────────────────────────────────────
do $$
declare
  r record;
  n int;
begin
  for r in
    select id, title, total, completed
    from public.books
    where unit = '쪽'
      and (title like 'EBS %' or title like '2028 수능특강%' or title like '2028 수능완성%')
  loop
    delete from public.daily_tasks where book_id = r.id and not done;
    get diagnostics n = row_count;

    update public.books
    set unit = '강',
        total = 30,
        completed = least(30, round(r.completed::numeric * 30 / r.total)::int)
    where id = r.id;

    raise notice '% : %쪽 → 30강 (진도 %쪽 → %강, 못 한 할 일 %개 정리)',
      r.title, r.total, r.completed, least(30, round(r.completed::numeric * 30 / r.total)::int), n;
  end loop;
end
$$;

-- ─────────────────────────────────────────────
-- 2. book_targets: 단위가 섞인 체인은 기간을 똑같이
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
  )
  select c.id,
    case
      when c.phase_order < cur.sort_order then cur.end_date  -- 지난 단계 책: 현재 단계 종료일까지
      else (c.base - 1 + ceil((c.end_date - c.base + 1)::numeric * c.cum / c.chain_total)::int)
    end
  from cumulated c
  union all
  select o.id,
    case when o.phase_order < cur.sort_order then cur.end_date else o.end_date end
  from open_books o
  where o.optional;
end
$$;

revoke execute on function public.book_targets(date) from public, anon;
grant execute on function public.book_targets(date) to authenticated;

-- ─────────────────────────────────────────────
-- 확인용: 교재 단위 (단계 순서대로)
-- ─────────────────────────────────────────────
select p.name as 단계, b.subject as 과목, b.title as 교재,
       b.total || b.unit as 분량, b.completed as 완료, b.purchased as 샀음
from public.books b
join public.phases p on p.id = b.phase_id
order by p.sort_order, b.sort_order;
