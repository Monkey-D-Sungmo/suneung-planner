-- 007: 교재 목록 수정 (국어 기출 보강, 수학 선택 교재)
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (001~006 을 먼저 실행해 두어야 합니다)
--
-- 하는 일
--   1) '중학 수학 총정리' → 선택 교재 (스타트 수학을 막지 않음)
--   2) 3단계(기출)에 'EBS 윤혜정의 기출의 나비효과' 추가 (국어, 필수, 30강 임시값, 순서 235)
--        국어: 빌드업 독서(50) → 나비효과(130) → 워크북(140) → 기출의 나비효과(235) → 수능특강 국어(240) → 수능완성 국어(310)
--   3) 3단계(기출)에 'EBS 수능 기출 코어 확률과 통계' 추가 (수학, 선택, 35강, 14,000원, 순서 290)
--        수학: (중학 수학 총정리, 선택)(10) → 스타트 수학(20) → 수능개념(대수)(160) → 기출 코어 대수(280) → (기출 코어 확률과 통계, 선택)(290)
--
-- 안전하게
--   · 교재를 지우거나 다시 만들지 않습니다 → 진도(completed), '샀음', 체크한 할 일 기록은 그대로.
--   · 추가하는 책은 같은 이름이 이미 있으면 건너뜁니다 → 여러 번 실행해도 중복되지 않음.
--   · 새 순서 때문에 잠긴 교재의 "못 한" 할 일만 지웁니다 (계속 이월로 따라다니지 않게).
--     앞 책을 끝내면 남은 분량으로 다시 만들어지므로 잃는 것은 없습니다.
--   · 단계는 이름이 아니라 순서(1~4)로 찾습니다.
--   · 중간에 문제가 생기면 전체가 취소됩니다 (하나의 블록으로 실행).

do $$
declare
  sid uuid;
  p3 bigint;
  n int;
begin
  for sid in select id from public.users where role = 'student' loop
    select id into p3 from public.phases where student_id = sid and sort_order = 3;
    if p3 is null then
      raise exception '3단계를 찾을 수 없습니다 (학생 %). seed_study.sql 을 먼저 실행하세요.', sid;
    end if;

    -- 1) 중학 수학 총정리 → 선택 교재
    update public.books
    set optional = true
    where student_id = sid and title = '중학 수학 총정리';
    get diagnostics n = row_count;
    if n = 0 then
      raise notice '''중학 수학 총정리'' 를 찾지 못했습니다. 이름을 바꿨다면 설정 화면에서 직접 선택 교재로 바꿔 주세요.';
    end if;

    -- 2) 기출의 나비효과 (국어, 필수, 3단계, 순서 235)
    insert into public.books (student_id, phase_id, subject, title, total, unit, sort_order, optional)
    select sid, p3, '국어', 'EBS 윤혜정의 기출의 나비효과', 30, '강', 235, false
    where not exists (
      select 1 from public.books where student_id = sid and title = 'EBS 윤혜정의 기출의 나비효과'
    );

    -- 3) 기출 코어 확률과 통계 (수학, 선택, 3단계, 순서 290)
    insert into public.books (student_id, phase_id, subject, title, total, unit, sort_order, optional)
    select sid, p3, '수학', 'EBS 수능 기출 코어 확률과 통계', 35, '강', 290, true
    where not exists (
      select 1 from public.books where student_id = sid and title = 'EBS 수능 기출 코어 확률과 통계'
    );

    -- 정가 (seed 로 넣은 경우에도 채워지도록 따로, 비어 있을 때만)
    update public.books
    set price = 14000
    where student_id = sid and title = 'EBS 수능 기출 코어 확률과 통계' and price is null;

    -- 4) 새 순서 때문에 잠긴 교재(예: 수능특강 국어)의 "못 한" 할 일만 정리
    delete from public.daily_tasks t
    using public.book_status s
    where t.book_id = s.id
      and t.student_id = sid
      and not t.done
      and not s.unlocked;
    get diagnostics n = row_count;
    if n > 0 then
      raise notice '잠긴 교재의 못 한 할 일 %개를 정리했습니다.', n;
    end if;
  end loop;
end
$$;

-- 확인용: 국어·수학 교재가 단계 순서대로 이어지는지 (열림 = 지금 열려 있는지)
select p.sort_order as 단계, p.name as 단계이름, b.subject as 과목, b.title as 교재,
       b.total || b.unit as 분량, b.completed as 완료, b.sort_order as 순서,
       b.optional as 선택, b.price as 정가, b.purchased as 샀음, b.unlocked as 열림
from public.book_status b
join public.phases p on p.id = b.phase_id
where b.subject in ('국어', '수학')
order by b.subject, b.sort_order;
