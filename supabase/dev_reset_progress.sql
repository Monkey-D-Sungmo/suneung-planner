-- 테스트용: 할 일과 교재 진도·'시작하기'를 처음 상태로 되돌립니다.
-- 단계·교재·샀음·모의고사는 그대로 둡니다. 실제로 쓰기 시작한 뒤에는 실행하지 마세요!
-- SQL Editor 에서 Run 하면 "destructive operation" 경고가 뜹니다 → 확인하고 실행.
-- (012 를 실행한 뒤에 쓰세요: pace_credit 컬럼이 필요)

delete from public.daily_tasks;
update public.books set completed = 0, started = false, started_on = null,
  pace_credit = 0, pace_date = null;

select count(*) as tasks_left from public.daily_tasks;
