-- 테스트용: 할 일과 교재 진도·'시작하기', 독서 기록·소감, 주간 복습 체크·돌아보기, 공부 시간·한 줄 기록을 처음 상태로 되돌립니다.
-- 단계·교재·샀음·모의고사·독서 책(이름·쪽수·마감)은 그대로 둡니다. 실제로 쓰기 시작한 뒤에는 실행하지 마세요!
-- SQL Editor 에서 Run 하면 "destructive operation" 경고가 뜹니다 → 확인하고 실행.
-- (019 를 실행한 뒤에 쓰세요: 독서·복습·돌아보기·공부 시간·한 줄 기록 표가 필요)

delete from public.study_notes;
delete from public.study_state;
delete from public.study_sessions;
delete from public.daily_tasks;
update public.books set completed = 0, started = false, started_on = null,
  pace_credit = 0, pace_date = null;

delete from public.reading_logs;
update public.reading_books set started_on = null, finished_on = null, review = null;

delete from public.weekly_reviews;
delete from public.weekly_reflections;

select (select count(*) from public.daily_tasks) as tasks_left,
       (select count(*) from public.reading_logs) as reading_logs_left;
