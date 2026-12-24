-- 017: 할 일마다 공부 시간 기록
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (016 까지 실행해 두어야 합니다. 이 파일은 여러 번 실행해도 안전합니다)
--
-- 하는 일: 새 표 study_sessions 하나와 새 함수만 만듦.
--   한 줄 = '시작 ~ 멈춤(또는 완료)' 한 구간. 멈춘 시간은 줄이 없으므로 저절로 빠짐
--   시각은 모두 DB 서버 시계(clock_timestamp)로 적음 → 앱을 꺼도 이어지고 휴대폰 시계와 상관없음
--   앱은 이 표를 직접 고칠 수 없고(읽기만), 아래 함수로만 기록함
-- 기존 표의 데이터·컬럼과 기존 함수는 고치지 않음. 체크와 진도는 지금 있는 set_task_done 을 그대로 부름
--   (새 표가 users·books·daily_tasks 를 가리키는 연결(외래 키)만 생김)
-- 되돌리기: supabase/rollback_017.sql

begin;

create table if not exists public.study_sessions (
  id            bigint generated always as identity primary key,
  student_id    uuid not null references public.users (id) on delete cascade,
  -- 이월되면 할 일 줄이 지워지고 새로 생김 → 그때 여기만 비고, 시간 기록은 공부한 날에 그대로 남음
  task_id       bigint references public.daily_tasks (id) on delete set null,
  book_id       bigint not null references public.books (id) on delete cascade,
  study_date    date not null,           -- 공부한 날 = 시작할 때 그 할 일의 날짜 (하루는 아침 6시에 바뀜)
  units         int[] not null default '{}',  -- 시작할 때의 범위 (할 일 줄이 없어져도 무엇을 했는지 보이게)
  extra         text,
  started_at    timestamptz not null,
  ended_at      timestamptz,             -- 비어 있으면 지금 진행 중
  confirmed_at  timestamptz,             -- '응, 공부 중'을 마지막으로 누른 시각
  edited        boolean not null default false,  -- 끝난 시간을 고쳤으면 true
  check (ended_at >= started_at)
);

-- 한 번에 하나만 진행
create unique index if not exists study_sessions_one_running
  on public.study_sessions (student_id) where ended_at is null;
create index if not exists study_sessions_student_date_idx on public.study_sessions (student_id, study_date);
create index if not exists study_sessions_task_id_idx on public.study_sessions (task_id);
create index if not exists study_sessions_book_id_idx on public.study_sessions (book_id);

-- 권한(RLS): 학생은 자기 것, 보호자는 연결된 학생 것 읽기만. 쓰기는 아래 함수로만
alter table public.study_sessions enable row level security;
drop policy if exists "read: own or linked student" on public.study_sessions;
create policy "read: own or linked student" on public.study_sessions
  for select to authenticated
  using (student_id = (select private.readable_student_id()));
revoke all on public.study_sessions from anon, authenticated;
grant select on public.study_sessions to authenticated;

-- ─────────────────────────────────────────────
-- 안에서만 쓰는 함수
-- ─────────────────────────────────────────────

-- 학생인지 확인하고, 같은 학생의 요청을 차례로 처리 (할 일 만들기와 같은 잠금)
create or replace function private.study_begin()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid := private.writable_student_id();
begin
  if sid is null then
    raise exception '학생 계정만 공부 시간을 기록할 수 있어요';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(sid::text, 0));
  return sid;
end
$$;

-- 진행 중인 구간 끝내기. 2시간 넘게 켜져 있었으면 먼저 답해야 함 (켜 둔 채 잔 시간이 기록되지 않게)
create or replace function private.study_stop(p_session_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ses public.study_sessions;
  t timestamptz := clock_timestamp();
begin
  select * into ses from public.study_sessions where id = p_session_id and ended_at is null;
  if not found then
    return;
  end if;
  if t - coalesce(ses.confirmed_at, ses.started_at) >= interval '2 hours' then
    raise exception '2시간 넘게 켜져 있어요. 아직 공부 중인지 먼저 답해 주세요';
  end if;
  update public.study_sessions set ended_at = greatest(t, started_at) where id = ses.id;
end
$$;

revoke execute on function private.study_begin() from public, anon, authenticated;
revoke execute on function private.study_stop(bigint) from public, anon, authenticated;

-- ─────────────────────────────────────────────
-- 앱이 부르는 함수
--   security definer 라서 RLS 를 거치지 않음 → 모든 함수가 student_id 를 직접 확인함
-- ─────────────────────────────────────────────

-- 서버의 지금 시각 (지난 시간 표시용)
create or replace function public.study_clock()
returns timestamptz
language sql
volatile
security invoker
set search_path = ''
as $$ select clock_timestamp() $$;

-- 시작·계속. 하던 다른 할 일은 자동으로 멈춤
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

-- 잠깐 멈춤
create or replace function public.study_pause(p_session_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid := private.study_begin();
begin
  perform private.study_stop(s.id) from public.study_sessions s
  where s.id = p_session_id and s.student_id = sid;
end
$$;

-- 완료: 진행 중이면 끝내고 체크 + 진도 반영. 시작한 적이 없으면 '시간 없이 완료'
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

-- '응, 공부 중': 지금부터 다시 2시간
create or replace function public.study_still(p_session_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid := private.study_begin();
begin
  update public.study_sessions set confirmed_at = clock_timestamp()
  where id = p_session_id and student_id = sid and ended_at is null;
end
$$;

-- 끝난 시간 고치기: 진행 중인 구간을 그 시각에 끝낸 것으로 (시작 ~ 지금 사이만). '수정함' 표시
create or replace function public.study_fix_end(p_session_id bigint, p_ended_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid := private.study_begin();
  ses public.study_sessions;
begin
  select * into ses from public.study_sessions
  where id = p_session_id and student_id = sid and ended_at is null;
  if not found then
    raise exception '이미 끝난 기록이에요. 화면을 새로고침해 주세요';
  end if;
  if p_ended_at is null or p_ended_at < ses.started_at or p_ended_at > clock_timestamp() then
    raise exception '끝난 시간은 시작한 뒤부터 지금까지만 넣을 수 있어요';
  end if;
  update public.study_sessions set ended_at = p_ended_at, edited = true where id = ses.id;
end
$$;

revoke execute on function public.study_clock() from public, anon;
revoke execute on function public.study_start(bigint) from public, anon;
revoke execute on function public.study_pause(bigint) from public, anon;
revoke execute on function public.study_finish(bigint) from public, anon;
revoke execute on function public.study_still(bigint) from public, anon;
revoke execute on function public.study_fix_end(bigint, timestamptz) from public, anon;
grant execute on function public.study_clock() to authenticated;
grant execute on function public.study_start(bigint) to authenticated;
grant execute on function public.study_pause(bigint) to authenticated;
grant execute on function public.study_finish(bigint) to authenticated;
grant execute on function public.study_still(bigint) to authenticated;
grant execute on function public.study_fix_end(bigint, timestamptz) to authenticated;

commit;

-- 확인용: 처음 실행하면 공부_시간_기록 0. 나머지 두 칸은 실행 전과 같아야 함
select (select count(*) from public.study_sessions) as 공부_시간_기록,
       (select count(*) from public.daily_tasks where done) as 완료한_할_일,
       (select sum(completed) from public.books) as 교재_진도_합계;
