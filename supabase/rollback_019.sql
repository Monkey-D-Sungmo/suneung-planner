-- 019(한 번에 한 과목·30분·한 줄 기록·직접 입력) 되돌리기. 문제가 생겼을 때만 SQL Editor 에서 Run 하세요.
-- 017 방식(다른 과목을 시작하면 자동으로 멈춤, 시간 없이 완료 가능)으로 돌아갑니다.
-- 지우는 데이터 없음: 체크·진도·이월·공부 시간·한 줄 기록·직접 입력 표시가 모두 남습니다.
--   (표 study_state, study_notes 와 칸 manual, unconfirmed 는 남겨 둠. 예전 화면은 쓰지 않아서 문제없음)
-- 화면도 같이 되돌려야 합니다: git revert <019 커밋 번호> → git push
-- 다시 켜려면 019_study_lock.sql 을 한 번 더 Run

begin;

-- 검사 장치 없애기 → 예전 화면에서 체크할 수 있게
drop trigger if exists check_task_done on public.daily_tasks;
drop function if exists private.check_task_done();

-- 017 의 함수로 되돌리기
create or replace function public.study_start(p_task_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid := private.study_begin();
  task public.daily_tasks;
  running public.study_sessions;
begin
  select * into task from public.daily_tasks where id = p_task_id and student_id = sid;
  if not found then
    raise exception '할 일이 바뀌었어요. 화면을 새로고침해 주세요';
  end if;
  if task.done then
    raise exception '이미 완료한 할 일이에요';
  end if;

  select * into running from public.study_sessions where student_id = sid and ended_at is null;
  if running.task_id = p_task_id then
    return;  -- 이미 진행 중 (두 번 눌러도 안전)
  end if;
  perform private.study_stop(running.id);

  insert into public.study_sessions (student_id, task_id, book_id, study_date, units, extra, started_at)
  values (sid, task.id, task.book_id, task.task_date, coalesce(task.units, '{}'), task.extra, clock_timestamp());
end
$$;

create or replace function public.study_finish(p_task_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid := private.study_begin();
begin
  perform 1 from public.daily_tasks where id = p_task_id and student_id = sid;
  if not found then
    raise exception '할 일이 바뀌었어요. 화면을 새로고침해 주세요';
  end if;
  perform private.study_stop(s.id) from public.study_sessions s
  where s.task_id = p_task_id and s.student_id = sid and s.ended_at is null;
  perform public.set_task_done(p_task_id, true);
end
$$;

-- 019 에서 만든 함수 없애기
drop function if exists public.study_manual(bigint, timestamptz, timestamptz, text);
drop function if exists public.study_leave(bigint);
drop function if exists public.study_complete(bigint, text);
drop function if exists private.study_done(uuid, bigint, text);
drop function if exists private.study_clean_note(text);
drop function if exists private.study_counted_minutes(bigint);
drop function if exists private.study_close_orphan(uuid, bigint);
drop function if exists private.study_set_lock(uuid, bigint);
drop function if exists private.study_check_lock(uuid, bigint);
drop function if exists private.study_minute(timestamptz);
drop function if exists public.study_min_minutes();

-- 잠금만 비움
update public.study_state set task_id = null;

commit;

select (select count(*) from public.study_sessions) as 공부_시간_기록,
       (select count(*) from public.study_notes) as 한_줄_기록,
       (select count(*) from public.daily_tasks where done) as 완료한_할_일,
       (select sum(completed) from public.books) as 교재_진도_합계;
