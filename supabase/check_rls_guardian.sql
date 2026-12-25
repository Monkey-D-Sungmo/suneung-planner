-- 배포 전 점검: 보호자 계정이 학생 데이터를 고칠 수 없는지(RLS) 확인
-- Supabase SQL Editor에 붙여 넣고 Run. 몇 번 실행해도 데이터는 바뀌지 않는다.
--
-- 하는 일: 보호자로 로그인한 척(role = authenticated, sub = 보호자 id)하고
--          모든 표를 고치거나 지워 본 뒤, 무조건 되돌린다(rollback).
-- 기대 결과: '바뀐 행' 칸은 모두 0, '읽은 행'은 0보다 큼(보호자는 읽기만 가능)

create temp table if not exists rls_result (시도 text, 바뀐_행 int, 읽은_행 int);
truncate rls_result;

do $$
declare
  guardian uuid := (select id from public.users where role = 'guardian' limit 1);
  n_books int; n_tasks int; n_phases int; n_exams int; n_scores int; n_targets int; n_users int; n_rbooks int; n_rlogs int; n_reviews int; n_study int := 0; n_refl int; n_notes int := 0; n_state int := 0;
  r_books int; r_tasks int; r_phases int; r_exams int; r_scores int; r_targets int; r_users int; r_rbooks int; r_rlogs int; r_reviews int; r_study int; r_refl int; r_notes int; r_state int;
begin
  if guardian is null then
    raise exception 'users 테이블에 보호자(guardian)가 없습니다. seed_users.sql을 먼저 실행하세요.';
  end if;

  begin
    perform set_config('request.jwt.claim.sub', guardian::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', guardian, 'role', 'authenticated')::text, true);
    set local role authenticated;

    select count(*) into r_books from public.books;
    select count(*) into r_tasks from public.daily_tasks;
    select count(*) into r_phases from public.phases;
    select count(*) into r_exams from public.mock_exams;
    select count(*) into r_scores from public.exam_scores;
    select count(*) into r_targets from public.target_grades;
    select count(*) into r_users from public.users;
    select count(*) into r_rbooks from public.reading_books;
    select count(*) into r_rlogs from public.reading_logs;
    select count(*) into r_reviews from public.weekly_reviews;
    select count(*) into r_study from public.study_sessions;
    select count(*) into r_refl from public.weekly_reflections;
    select count(*) into r_notes from public.study_notes;
    select count(*) into r_state from public.study_state;

    update public.books set total = total + 1;              get diagnostics n_books = row_count;
    update public.daily_tasks set done = not done;          get diagnostics n_tasks = row_count;
    update public.phases set end_date = end_date + 1;       get diagnostics n_phases = row_count;
    delete from public.mock_exams;                          get diagnostics n_exams = row_count;
    update public.exam_scores set grade = 1;                get diagnostics n_scores = row_count;
    update public.target_grades set grade = 1;              get diagnostics n_targets = row_count;
    update public.users set name = name || '!';             get diagnostics n_users = row_count;
    update public.reading_books set title = title || '!';   get diagnostics n_rbooks = row_count;
    delete from public.reading_logs;                        get diagnostics n_rlogs = row_count;
    delete from public.weekly_reviews;                      get diagnostics n_reviews = row_count;
    update public.weekly_reflections set note = '!';        get diagnostics n_refl = row_count;

    -- 공부 시간은 표에 쓰는 권한 자체가 없음 → '권한 없음' 오류가 나면 0
    begin
      delete from public.study_sessions;                    get diagnostics n_study = row_count;
    exception when insufficient_privilege then
      n_study := 0;
    end;
    begin
      update public.study_notes set note = note || '!';    get diagnostics n_notes = row_count;
    exception when insufficient_privilege then
      n_notes := 0;
    end;
    begin
      delete from public.study_state;                       get diagnostics n_state = row_count;
    exception when insufficient_privilege then
      n_state := 0;
    end;

    -- 혹시 바뀐 게 있어도 전부 되돌리기
    raise exception using errcode = 'P0001', message = 'rollback';
  exception when sqlstate 'P0001' then
    null;
  end;

  insert into rls_result values
    ('교재(books) 수정', n_books, r_books),
    ('할 일(daily_tasks) 체크', n_tasks, r_tasks),
    ('단계(phases) 기간 수정', n_phases, r_phases),
    ('모의고사(mock_exams) 삭제', n_exams, r_exams),
    ('점수(exam_scores) 수정', n_scores, r_scores),
    ('목표 등급(target_grades) 수정', n_targets, r_targets),
    ('계정(users) 이름 수정', n_users, r_users),
    ('독서 책(reading_books) 수정', n_rbooks, r_rbooks),
    ('독서 기록(reading_logs) 삭제', n_rlogs, r_rlogs),
    ('주간 복습(weekly_reviews) 삭제', n_reviews, r_reviews),
    ('공부 시간(study_sessions) 삭제', n_study, r_study),
    ('돌아보기(weekly_reflections) 수정', n_refl, r_refl),
    ('한 줄 기록(study_notes) 수정', n_notes, r_notes),
    ('잠금 상태(study_state) 삭제', n_state, r_state);
end $$;

select * from rls_result;
