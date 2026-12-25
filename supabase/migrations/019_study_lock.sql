-- 019: 한 번에 한 과목(잠금) + 30분이 되어야 완료 + 한 줄 기록 + 시작을 깜빡했을 때 직접 입력(하루 한 번)
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (018 까지 실행해 두어야 합니다. 이 파일은 여러 번 실행해도 안전합니다)
--
-- !! 실행하면 옛 화면에서는 '완료'가 되지 않습니다. 바로 이어서 git push 하고, 열려 있던 앱은 한 번 닫았다 여세요.
--
-- 새로 만드는 것
--   표: study_state(지금 잠긴 할 일, 직접 입력을 쓴 날), study_notes(완료할 때 적은 한 줄)
--   칸: study_sessions.manual(직접 입력), study_sessions.unconfirmed(2시간 넘게 켜 둔 채 확인 못 함)
--   함수: study_min_minutes, study_complete, study_leave, study_manual + 안에서만 쓰는 함수
--   검사 장치(트리거): 앱이 새 함수를 거치지 않고 할 일을 바로 체크하는 것을 막음
-- 바꾸는 기존 함수: study_start(자동으로 넘어가지 않고 잠금), study_finish(옛 화면용 → 거절). 나머지는 그대로
-- 이미 쌓인 체크·진도·이월·공부 시간은 바꾸지 않음
-- 되돌리기: supabase/rollback_019.sql

begin;

do $$
begin
  if to_regclass('public.study_sessions') is null or to_regclass('public.weekly_reflections') is null then
    raise exception '017, 018 을 먼저 실행해 주세요. 아무것도 바꾸지 않았습니다.';
  end if;
end
$$;

-- ─────────────────────────────────────────────
-- 0. 완료할 수 있는 최소 공부 시간(분). 바꿀 때는 여기 숫자만 고쳐서 이 함수만 다시 Run (화면도 이 값을 읽음)
-- ─────────────────────────────────────────────
create or replace function public.study_min_minutes()
returns int
language sql
stable
security invoker
set search_path = ''
as $$ select 30 $$;

-- ─────────────────────────────────────────────
-- 1. 표와 칸
-- ─────────────────────────────────────────────
alter table public.study_sessions add column if not exists manual boolean not null default false;
alter table public.study_sessions add column if not exists unconfirmed boolean not null default false;

-- 학생마다 한 줄
create table if not exists public.study_state (
  student_id  uuid primary key references public.users (id) on delete cascade,
  -- 지금 하는 할 일(멈춤 포함). 아침 6시가 지나 이월되면 할 일 줄이 새로 생겨서 저절로 비고 잠금이 풀림
  task_id     bigint references public.daily_tasks (id) on delete set null,
  -- '시작을 깜빡했어요'를 마지막으로 쓴 날. 완료를 취소해도 그대로
  manual_on   date
);
create index if not exists study_state_task_id_idx on public.study_state (task_id);

-- 할 일마다 완료할 때 적은 한 줄
create table if not exists public.study_notes (
  task_id     bigint primary key references public.daily_tasks (id) on delete cascade,
  student_id  uuid not null references public.users (id) on delete cascade,
  note        text not null check (char_length(note) between 5 and 200),
  updated_at  timestamptz not null default now()
);
create index if not exists study_notes_student_id_idx on public.study_notes (student_id);

-- 권한(RLS): 학생은 자기 것, 보호자는 연결된 학생 것 읽기만. 쓰기는 아래 함수로만
do $$
declare
  t text;
begin
  foreach t in array array['study_state', 'study_notes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "read: own or linked student" on public.%I', t);
    execute format($p$
      create policy "read: own or linked student" on public.%I
        for select to authenticated
        using (student_id = (select private.readable_student_id()))
    $p$, t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end
$$;

-- 실행하는 순간 공부 중인 할 일이 있으면 그 할 일이 잠긴 것으로
insert into public.study_state (student_id, task_id)
select s.student_id, s.task_id
from public.study_sessions s
join public.daily_tasks t on t.id = s.task_id and not t.done
where s.ended_at is null
on conflict (student_id) do nothing;

-- ─────────────────────────────────────────────
-- 2. 검사 장치: 앱(authenticated)이 할 일을 바로 '완료'로 바꾸는 것만 막음
--    study_complete·study_manual 은 security definer 라서 current_user 가 주인(postgres) → 통과
--    할 일 만들기·이월·완료 취소·교재 고치기는 done 을 true 로 바꾸지 않으므로 상관없음
-- ─────────────────────────────────────────────
create or replace function private.check_task_done()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and (tg_op = 'INSERT' or not old.done) then
    raise exception '앱이 새 버전으로 바뀌었어요. 앱을 닫았다가 다시 열어 주세요';
  end if;
  return new;
end
$$;

drop trigger if exists check_task_done on public.daily_tasks;
create trigger check_task_done
  before insert or update on public.daily_tasks
  for each row when (new.done)
  execute function private.check_task_done();

-- ─────────────────────────────────────────────
-- 3. 안에서만 쓰는 함수
-- ─────────────────────────────────────────────

-- 화면에 보이는 '시:분' 단위로 바꾼 분 (src/lib/study.ts 의 toMinute 와 같은 계산)
create or replace function private.study_minute(t timestamptz)
returns bigint
language sql
immutable
set search_path = ''
as $$ select floor(extract(epoch from t) / 60)::bigint $$;

-- 다른 할 일을 하는 중이면(멈춤 포함) 거절
create or replace function private.study_check_lock(p_sid uuid, p_task_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subject text;
begin
  select b.subject into v_subject
  from public.daily_tasks t
  join public.books b on b.id = t.book_id
  where t.student_id = p_sid and not t.done and t.id <> p_task_id
    and (t.id in (select st.task_id from public.study_state st where st.student_id = p_sid)
      or t.id in (select s.task_id from public.study_sessions s where s.student_id = p_sid and s.ended_at is null))
  limit 1;
  if found then
    raise exception '% 공부 중이에요. 먼저 완료하거나 ''나중에 이어서''를 눌러 주세요', v_subject;
  end if;
end
$$;

-- 잠금 걸기(할 일 id) / 풀기(null)
create or replace function private.study_set_lock(p_sid uuid, p_task_id bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.study_state (student_id, task_id) values (p_sid, p_task_id)
  on conflict (student_id) do update set task_id = excluded.task_id
$$;

-- 켜 둔 채 아침 6시가 지났거나 책 시작을 취소해서 할 일 줄이 없어진 구간 끝내기 (시작한 날의 공부로 남음)
--   2시간 안: 지금까지로 끝냄 / 2시간 넘음: 2시간까지만 남기고 '확인 안 됨' 표시 → 30분 계산에 안 들어감
--   (2시간은 private.study_stop, src/lib/study.ts 와 같은 값)
create or replace function private.study_close_orphan(p_sid uuid, p_task_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t timestamptz := clock_timestamp();
begin
  update public.study_sessions
  set ended_at = greatest(started_at, least(t, coalesce(confirmed_at, started_at) + interval '2 hours')),
      unconfirmed = t - coalesce(confirmed_at, started_at) >= interval '2 hours'
  where student_id = p_sid and ended_at is null and task_id is distinct from p_task_id;
end
$$;

-- 그 할 일을 공부한 분 (끝난 구간의 합). 이월된 할 일은 전날들에 같은 범위를 공부한 시간도 더함
--   확인 안 된 구간은 '응, 공부 중'을 누른 때까지만 셈 (src/lib/study.ts 의 countedMinutes 와 같은 계산)
create or replace function private.study_counted_minutes(p_task_id bigint)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(
    private.study_minute(case when s.unconfirmed then coalesce(s.confirmed_at, s.started_at) else s.ended_at end)
    - private.study_minute(s.started_at)), 0)::bigint
  from public.daily_tasks t
  join public.study_sessions s on s.student_id = t.student_id and s.ended_at is not null
    and (s.task_id = t.id
      or (s.task_id is null and s.book_id = t.book_id and s.study_date >= t.planned_date and s.units && t.units))
  where t.id = p_task_id
$$;

-- 앞뒤 빈칸을 뺀 한 줄. 5글자가 안 되면 거절
create or replace function private.study_clean_note(p_note text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := regexp_replace(coalesce(p_note, ''), '^\s+|\s+$', '', 'g');
begin
  if char_length(v) < 5 then
    raise exception '한 줄을 5글자 이상 적어 주세요';
  end if;
  if char_length(v) > 200 then
    raise exception '한 줄은 200글자까지만 적을 수 있어요';
  end if;
  return v;
end
$$;

-- 30분 확인 → 한 줄 저장 → 체크 + 진도 반영 → 잠금 풀기
create or replace function private.study_done(p_sid uuid, p_task_id bigint, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.study_counted_minutes(p_task_id) < public.study_min_minutes() then
    raise exception '%분도 안 걸린다는 게 말이냐!!', public.study_min_minutes();
  end if;
  insert into public.study_notes (task_id, student_id, note) values (p_task_id, p_sid, p_note)
  on conflict (task_id) do update set note = excluded.note, updated_at = now();
  perform public.set_task_done(p_task_id, true);
  update public.study_state set task_id = null where student_id = p_sid and task_id = p_task_id;
end
$$;

revoke execute on function private.check_task_done() from public, anon, authenticated;
revoke execute on function private.study_minute(timestamptz) from public, anon, authenticated;
revoke execute on function private.study_check_lock(uuid, bigint) from public, anon, authenticated;
revoke execute on function private.study_set_lock(uuid, bigint) from public, anon, authenticated;
revoke execute on function private.study_close_orphan(uuid, bigint) from public, anon, authenticated;
revoke execute on function private.study_counted_minutes(bigint) from public, anon, authenticated;
revoke execute on function private.study_clean_note(text) from public, anon, authenticated;
revoke execute on function private.study_done(uuid, bigint, text) from public, anon, authenticated;

-- ─────────────────────────────────────────────
-- 4. 앱이 부르는 함수
-- ─────────────────────────────────────────────

-- [바꿈] 시작·이어서. 다른 할 일을 하는 중이면(멈춤 포함) 거절
create or replace function public.study_start(p_task_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid := private.study_begin();
  task public.daily_tasks;
begin
  select * into task from public.daily_tasks where id = p_task_id and student_id = sid;
  if not found then
    raise exception '할 일이 바뀌었어요. 화면을 새로고침해 주세요';
  end if;
  if task.done then
    raise exception '이미 완료한 할 일이에요';
  end if;
  perform private.study_check_lock(sid, p_task_id);
  perform private.study_close_orphan(sid, p_task_id);
  perform private.study_set_lock(sid, p_task_id);

  if exists (select 1 from public.study_sessions
             where student_id = sid and task_id = p_task_id and ended_at is null) then
    return;  -- 이미 진행 중 (두 번 눌러도 안전)
  end if;
  insert into public.study_sessions (student_id, task_id, book_id, study_date, units, extra, started_at)
  values (sid, task.id, task.book_id, task.task_date, coalesce(task.units, '{}'), task.extra, clock_timestamp());
end
$$;

-- 완료: 진행 중이면 끝내고, 30분이 됐으면 한 줄과 함께 체크
create or replace function public.study_complete(p_task_id bigint, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid := private.study_begin();
  task public.daily_tasks;
begin
  select * into task from public.daily_tasks where id = p_task_id and student_id = sid;
  if not found then
    raise exception '할 일이 바뀌었어요. 화면을 새로고침해 주세요';
  end if;
  if task.done then
    return;  -- 두 번 눌러도 안전
  end if;
  perform private.study_check_lock(sid, p_task_id);
  perform private.study_stop(s.id) from public.study_sessions s
  where s.task_id = p_task_id and s.student_id = sid and s.ended_at is null;
  perform private.study_done(sid, p_task_id, private.study_clean_note(p_note));
end
$$;

-- 나중에 이어서: 체크하지 않고 시간은 남긴 채 잠금만 풂
create or replace function public.study_leave(p_task_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid := private.study_begin();
begin
  perform private.study_stop(s.id) from public.study_sessions s
  where s.task_id = p_task_id and s.student_id = sid and s.ended_at is null;
  update public.study_state set task_id = null where student_id = sid and task_id = p_task_id;
end
$$;

-- 시작을 깜빡했어요: 실제 시작·끝 시각을 적고 바로 완료. 모든 과목을 통틀어 하루(아침 6시 기준) 한 번
--   '그날' = 그 할 일의 날짜(task_date) → 날짜를 시계로 정하지 않음
create or replace function public.study_manual(
  p_task_id bigint, p_started_at timestamptz, p_ended_at timestamptz, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid := private.study_begin();
  task public.daily_tasks;
  v_note text;
  v_now timestamptz := clock_timestamp();
  v_start timestamptz := date_trunc('minute', p_started_at);
  v_end timestamptz := date_trunc('minute', p_ended_at);
  day_start timestamptz;
begin
  select * into task from public.daily_tasks where id = p_task_id and student_id = sid;
  if not found then
    raise exception '할 일이 바뀌었어요. 화면을 새로고침해 주세요';
  end if;
  if task.done then
    raise exception '이미 완료한 할 일이에요';
  end if;
  if exists (select 1 from public.study_state where student_id = sid and manual_on >= task.task_date) then
    raise exception '오늘은 이미 썼어요. 시작부터 눌러 주세요';
  end if;
  perform private.study_check_lock(sid, p_task_id);
  if exists (select 1 from public.study_sessions
             where student_id = sid and task_id = p_task_id and ended_at is null) then
    raise exception '지금 공부 중이에요. 먼저 잠깐 멈춤을 눌러 주세요';
  end if;
  v_note := private.study_clean_note(p_note);

  if v_start is null or v_end is null or v_end <= v_start then
    raise exception '끝난 시각은 시작한 시각보다 뒤여야 해요';
  end if;
  if v_end > v_now then
    raise exception '아직 오지 않은 시각은 적을 수 없어요';
  end if;
  day_start := (task.task_date + time '06:00') at time zone 'Asia/Seoul';
  if v_start < day_start or v_end > day_start + interval '1 day' then
    raise exception '오늘 아침 6시부터 한 공부만 적을 수 있어요';
  end if;

  perform private.study_close_orphan(sid, p_task_id);
  -- 0분짜리 기록(눌렀다가 바로 멈춘 것)은 겹쳐도 괜찮음
  if exists (
    select 1 from public.study_sessions s
    where s.student_id = sid and s.ended_at is not null
      and private.study_minute(s.ended_at) > private.study_minute(s.started_at)
      and private.study_minute(s.started_at) < private.study_minute(v_end)
      and private.study_minute(s.ended_at) > private.study_minute(v_start)
  ) then
    raise exception '이미 기록된 공부 시간과 겹쳐요';
  end if;

  insert into public.study_sessions
    (student_id, task_id, book_id, study_date, units, extra, started_at, ended_at, manual)
  values (sid, task.id, task.book_id, task.task_date, coalesce(task.units, '{}'), task.extra, v_start, v_end, true);

  insert into public.study_state (student_id, manual_on) values (sid, task.task_date)
  on conflict (student_id) do update set manual_on = excluded.manual_on;

  -- 30분이 안 되면 여기서 오류 → 적은 시간도, 쓴 횟수도 저장되지 않음
  perform private.study_done(sid, p_task_id, v_note);
end
$$;

-- [바꿈] 옛 화면이 부르던 완료. 새 화면은 study_complete 를 씀
create or replace function public.study_finish(p_task_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception '앱이 새 버전으로 바뀌었어요. 앱을 닫았다가 다시 열어 주세요';
end
$$;

revoke execute on function public.study_min_minutes() from public, anon;
revoke execute on function public.study_start(bigint) from public, anon;
revoke execute on function public.study_complete(bigint, text) from public, anon;
revoke execute on function public.study_leave(bigint) from public, anon;
revoke execute on function public.study_manual(bigint, timestamptz, timestamptz, text) from public, anon;
revoke execute on function public.study_finish(bigint) from public, anon;
grant execute on function public.study_min_minutes() to authenticated;
grant execute on function public.study_start(bigint) to authenticated;
grant execute on function public.study_complete(bigint, text) to authenticated;
grant execute on function public.study_leave(bigint) to authenticated;
grant execute on function public.study_manual(bigint, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.study_finish(bigint) to authenticated;

commit;

-- 확인용: 네 숫자가 실행 전과 같아야 함
select (select count(*) from public.study_sessions) as 공부_시간_기록,
       (select count(*) from public.daily_tasks where done) as 완료한_할_일,
       (select count(*) from public.daily_tasks where carried_over) as 이월된_할_일,
       (select sum(completed) from public.books) as 교재_진도_합계;
