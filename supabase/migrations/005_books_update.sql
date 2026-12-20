-- 교재 목록 수정: 수학 재배치 + 영어 보강
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (001~004 를 먼저 실행해 두어야 합니다)
--
-- 하는 일
--   1) 'EBS 2028 수능개념(대수)' 를 1단계(기초) → 2단계(개념)로 옮김
--   2) 2단계에 'EBS 수능 빌드업 영어독해' 추가 (영어, 필수, 322쪽)
--   3) 3단계에 'EBS 수능 기출 코어 대수' 추가 (수학, 필수, 35강)
--   4) 잠금 순서(sort_order)가 과목별로 단계 순서대로 이어지게 맞춤
--        수학: 중학 수학 총정리(10) → 수능 스타트 수학(20) → 수능개념(대수)(160) → 기출 코어 대수(280)
--        영어: 수능 영단어장(60) → 빌드업 영어독해(170) → 수능특강 영어(250) → 수능완성 영어(320)
--
-- 안전하게
--   · 교재를 지우거나 다시 만들지 않습니다. 옮기는 책은 id 가 그대로라서
--     진도(completed)와 체크한 할 일 기록이 그대로 남습니다.
--   · 다만 옮긴 교재·새 순서로 잠긴 교재의 "못 한" 할 일은 지웁니다 (계속 이월로 따라다니지 않게).
--     하루 분량은 남은 분량으로 다시 계산되므로 잃는 것은 없습니다.
--   · 추가하는 책은 같은 이름이 이미 있으면 건너뜁니다 → 여러 번 실행해도 중복되지 않음.
--   · 전체 분량(total)·단위는 건드리지 않습니다 (직접 고친 값 유지).
--   · 단계는 이름이 아니라 순서(1~4)로 찾습니다 → 단계 이름을 바꿨어도 동작.
--   · 중간에 문제가 생기면 전체가 취소됩니다 (하나의 블록으로 실행).

do $$
declare
  sid uuid;
  p2 bigint;
  p3 bigint;
  n int;
begin
  for sid in select id from public.users where role = 'student' loop
    select id into p2 from public.phases where student_id = sid and sort_order = 2;
    select id into p3 from public.phases where student_id = sid and sort_order = 3;
    if p2 is null or p3 is null then
      raise exception '2단계 또는 3단계를 찾을 수 없습니다 (학생 %). seed_study.sql 을 먼저 실행하세요.', sid;
    end if;

    -- 1) 수능개념(대수) → 2단계, 순서 160
    update public.books
    set phase_id = p2, sort_order = 160
    where student_id = sid and title = 'EBS 2028 수능개념(대수)';
    get diagnostics n = row_count;
    if n = 0 then
      raise notice '''EBS 2028 수능개념(대수)'' 를 찾지 못했습니다. 이름을 바꿨다면 설정 화면에서 직접 2단계로 옮겨 주세요.';
    end if;

    -- 2) 빌드업 영어독해 (2단계, 순서 170)
    insert into public.books (student_id, phase_id, subject, title, total, unit, sort_order, optional)
    select sid, p2, '영어', 'EBS 수능 빌드업 영어독해', 322, '쪽', 170, false
    where not exists (
      select 1 from public.books where student_id = sid and title = 'EBS 수능 빌드업 영어독해'
    );

    -- 3) 기출 코어 대수 (3단계, 순서 280)
    insert into public.books (student_id, phase_id, subject, title, total, unit, sort_order, optional)
    select sid, p3, '수학', 'EBS 수능 기출 코어 대수', 35, '강', 280, false
    where not exists (
      select 1 from public.books where student_id = sid and title = 'EBS 수능 기출 코어 대수'
    );

    -- 4) 잠금 순서 맞추기 (시작 교재들, 이미 같은 값이면 그대로)
    update public.books b
    set sort_order = v.sort_order
    from (values
      ('중학 수학 총정리', 10),
      ('EBS 수능 스타트 수학', 20),
      ('EBS 2028 수능개념(대수)', 160),
      ('EBS 수능 기출 코어 대수', 280),
      ('수능 영단어장', 60),
      ('EBS 수능 빌드업 영어독해', 170),
      ('2028 수능특강 영어', 250),
      ('2028 수능완성 영어', 320)
    ) as v (title, sort_order)
    where b.student_id = sid and b.title = v.title and b.sort_order <> v.sort_order;

    -- 5) 남아 있으면 계속 '이월'로 따라다닐 "못 한" 할 일만 정리
    --    · 2단계로 옮긴 수능개념(대수): 2단계가 되면 남은 분량으로 다시 만들어짐
    --    · 새 순서 때문에 잠긴 교재: 앞 책을 끝내면 다시 만들어짐
    --    체크한(완료) 할 일과 진도(completed)는 그대로 둡니다.
    delete from public.daily_tasks t
    using public.book_status s
    where t.book_id = s.id
      and t.student_id = sid
      and not t.done
      and (s.title = 'EBS 2028 수능개념(대수)' or not s.unlocked);
    get diagnostics n = row_count;
    if n > 0 then
      raise notice '못 한 할 일 %개를 정리했습니다 (옮긴 교재·잠긴 교재).', n;
    end if;
  end loop;
end
$$;

-- 확인용: 수학·영어 교재가 단계 순서대로 이어지는지 (unlocked = 지금 열려 있는지)
select p.sort_order as 단계, p.name as 단계이름, b.subject as 과목, b.title as 교재,
       b.total || b.unit as 분량, b.completed as 완료, b.sort_order as 순서, b.unlocked as 열림
from public.book_status b
join public.phases p on p.id = b.phase_id
where b.subject in ('수학', '영어')
order by b.subject, b.sort_order;
