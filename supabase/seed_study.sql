-- 2단계: 시작 데이터 (학습 단계 4개 + 교재 25권)
-- 002_study_tables.sql 과 seed_users.sql 을 먼저 실행한 뒤,
-- SQL Editor > New query 에 붙여 넣고 Run 하세요.
--
-- · 학생 계정(users.role = 'student')의 데이터로 들어갑니다.
-- · 이미 단계가 들어가 있으면 아무것도 하지 않습니다 (두 번 실행해도 중복되지 않음).
-- · 강 수를 확인한 교재 외의 전체 분량(total)은 임시값입니다. 설정 화면에서 실제 값으로 고치세요.
-- · 수능일(4단계 종료일)도 임시값 2027-11-18 입니다. 설정 화면에서 고칠 수 있습니다.
-- · 기초 단계 책 등은 011_real_books.sql 이 실제로 산 책(이름·분량·단계)으로 바꿉니다. 이름을 찾아서 바꾸므로 여기 이름은 그대로 두세요.
-- · sort_order: 같은 과목 안에서 이 순서대로 책이 열립니다.

do $$
declare
  sid uuid;
  p1 bigint;
  p2 bigint;
  p3 bigint;
  p4 bigint;
begin
  select id into sid from public.users where role = 'student' order by created_at limit 1;
  if sid is null then
    raise exception '학생 계정이 없습니다. seed_users.sql 을 먼저 실행하세요.';
  end if;

  if exists (select 1 from public.phases where student_id = sid) then
    raise notice '이미 시작 데이터가 있어서 건너뜁니다.';
    return;
  end if;

  -- 학습 단계
  insert into public.phases (student_id, name, start_date, end_date, goal, sort_order)
  values (sid, '기초', '2027-01-01', '2027-02-28', '약점 진단, 중학 수학 구멍 메우기, 영단어 습관', 1)
  returning id into p1;

  insert into public.phases (student_id, name, start_date, end_date, goal, sort_order)
  values (sid, '개념', '2027-03-01', '2027-06-30', '통합과학·통합사회 개념 한 바퀴, 6월 모평 점검', 2)
  returning id into p2;

  insert into public.phases (student_id, name, start_date, end_date, goal, sort_order)
  values (sid, '기출', '2027-07-01', '2027-09-30', '기출 반복, 연계교재, 9월 모평 뒤 원서 윤곽', 3)
  returning id into p3;

  insert into public.phases (student_id, name, start_date, end_date, goal, sort_order)
  values (sid, '실전', '2027-10-01', '2027-11-18', '시간 맞춰 모의고사, 오답 복습', 4)
  returning id into p4;

  -- 교재 (subject, title, total, unit, sort_order, optional)
  -- sort_order 는 과목별로 단계 순서대로 이어짐
  --   수학: 중학 수학 총정리(10) → 수능 스타트 수학(20) → 수능개념(대수)(160) → 기출 코어 대수(280)
  --   영어: 수능 영단어장(60) → 빌드업 영어독해(170) → 수능특강 영어(250) → 수능완성 영어(320)
  insert into public.books (student_id, phase_id, subject, title, total, unit, sort_order, optional)
  values
    -- 1단계 기초
    (sid, p1, '수학',     '중학 수학 총정리',                           200, '쪽',  10, true),   -- 선택: 스타트 수학을 막지 않음
    (sid, p1, '수학',     'EBS 수능 스타트 수학',                        20, '강',  20, false),
    (sid, p1, '한국사',   'EBS 2028 수능개념(한국사)',                   15, '강',  40, false),  -- 이충모의 한국사
    (sid, p1, '국어',     'EBS 수능 빌드업 독서',                        20, '강',  50, false),
    (sid, p1, '영어',     '수능 영단어장',                               40, '강',  60, false),  -- 1강 = 1일차(Day)
    -- 2단계 개념
    (sid, p2, '통합과학', 'EBS 수능 스타트 통합과학',                    30, '강', 110, false),
    (sid, p2, '통합사회', 'EBS 수능 스타트 통합사회',                    28, '강', 120, false),
    (sid, p2, '국어',     'EBS 개념의 나비효과 수능 편',                 35, '강', 130, false),
    (sid, p2, '국어',     'EBS 개념의 나비효과 수능 편 워크북',          35, '강', 130, false),  -- 본책과 같은 순서 = 같이 진행
    (sid, p2, '통합과학', 'EBS 수능 빌드업 통합과학',                    20, '강', 150, true),
    (sid, p2, '수학',     'EBS 2028 수능개념(대수)',                     30, '강', 160, false),
    (sid, p2, '영어',     'EBS 수능 빌드업 영어독해',                    30, '강', 170, false),
    -- 3단계 기출
    (sid, p3, '통합과학', 'EBS 수능 기출 코어 통합과학',                 40, '강', 210, false),
    (sid, p3, '통합사회', 'EBS 수능 기출 코어 통합사회',                 43, '강', 220, false),
    (sid, p3, '통합과학', 'EBS 개념완성 학력평가 기출문제집 통합과학',   30, '강', 230, false),
    (sid, p3, '국어',     'EBS 윤혜정의 기출의 나비효과',                30, '강', 235, false),  -- 분량 임시값
    (sid, p3, '국어',     '2028 수능특강 국어',                          30, '강', 240, false),
    (sid, p3, '영어',     '2028 수능특강 영어',                          30, '강', 250, false),
    (sid, p3, '통합과학', '2028 수능특강 통합과학',                      30, '강', 260, true),
    (sid, p3, '통합사회', '2028 수능특강 통합사회',                      30, '강', 270, true),
    (sid, p3, '수학',     'EBS 수능 기출 코어 대수',                     35, '강', 280, false),
    (sid, p3, '수학',     'EBS 수능 기출 코어 확률과 통계',              35, '강', 290, true),
    -- 4단계 실전
    (sid, p4, '국어',     '2028 수능완성 국어',                          30, '강', 310, false),
    (sid, p4, '영어',     '2028 수능완성 영어',                          30, '강', 320, false),
    (sid, p4, '종합',     'EBS 봉투모의고사',                             5, '강', 330, false);  -- 1강 = 1회분

  raise notice '시작 데이터를 넣었습니다: 단계 4개, 교재 25권';
end
$$;

-- 확인용: 단계별 교재 수
select p.sort_order, p.name, p.start_date, p.end_date, count(b.id) as books
from public.phases p
left join public.books b on b.phase_id = p.id
group by p.id
order by p.sort_order;
