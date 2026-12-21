-- 013: 독서 (책 + 읽은 기록). 공부 교재(books)·오늘 할 일과는 따로
-- Supabase 대시보드 > SQL Editor > New query 에 전체를 붙여 넣고 Run 하세요.
-- (001~012 를 먼저 실행해 두어야 합니다. 이 파일은 여러 번 실행해도 안전합니다)
--
-- 하는 일
--   1) reading_books(책), reading_logs(읽은 기록) 테이블
--   2) 권한(RLS): 다른 표와 같음 — 학생은 읽기·쓰기, 보호자는 읽기만
--   3) 첫 책 '아몬드' (처음 한 번만. 나중에 고치거나 지운 뒤 다시 실행해도 되살아나지 않음)
--
-- 하루 분량은 만들지 않음. 지금 쪽 = 그 책 기록 중 가장 큰 page
-- 날짜는 앱이 한국 날짜를 넣음 (current_date·now() 로 정하지 않음)

begin;

do $$
begin
  if to_regclass('public.reading_books') is not null then
    raise notice '이미 013 을 실행했음 → 책은 그대로, 권한만 다시 설정';
    return;
  end if;

  create table public.reading_books (
    id           bigint generated always as identity primary key,
    student_id   uuid not null default auth.uid() references public.users (id) on delete cascade,
    title        text not null check (trim(title) <> ''),
    author       text not null default '',
    total_pages  int check (total_pages > 0),  -- 비어 있으면 시작할 때 입력
    started_on   date,                         -- '시작하기'를 누른 날 (비면 시작 전)
    due_date     date,                         -- 마감날
    finished_on  date,                         -- 다 읽은 날 (비면 아직 읽는 중)
    review       text                          -- 전체 소감
  );
  create index reading_books_student_id_idx on public.reading_books (student_id);

  create table public.reading_logs (
    id           bigint generated always as identity primary key,
    student_id   uuid not null default auth.uid() references public.users (id) on delete cascade,
    book_id      bigint not null references public.reading_books (id) on delete cascade,
    log_date     date not null,
    page         int not null check (page > 0),  -- 여기까지 읽음
    note         text                            -- 한 문장 소감 (안 써도 됨)
  );
  create index reading_logs_student_id_idx on public.reading_logs (student_id);
  create index reading_logs_book_id_idx on public.reading_logs (book_id);

  -- 첫 책. 쪽수는 판본마다 달라서 비워 둠 → 앱에서 '시작하기'를 누르면 물어봄
  insert into public.reading_books (student_id, title, author, due_date)
  select id, '아몬드', '손원평', '2027-01-05'
  from public.users where role = 'student';
end
$$;

do $$
declare
  t text;
begin
  foreach t in array array['reading_books', 'reading_logs'] loop
    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists "read: own or linked student" on public.%I', t);
    execute format($p$
      create policy "read: own or linked student" on public.%I
        for select to authenticated
        using (student_id = (select private.readable_student_id()))
    $p$, t);

    execute format('drop policy if exists "insert: student only" on public.%I', t);
    execute format($p$
      create policy "insert: student only" on public.%I
        for insert to authenticated
        with check (student_id = (select private.writable_student_id()))
    $p$, t);

    execute format('drop policy if exists "update: student only" on public.%I', t);
    execute format($p$
      create policy "update: student only" on public.%I
        for update to authenticated
        using (student_id = (select private.writable_student_id()))
        with check (student_id = (select private.writable_student_id()))
    $p$, t);

    execute format('drop policy if exists "delete: student only" on public.%I', t);
    execute format($p$
      create policy "delete: student only" on public.%I
        for delete to authenticated
        using (student_id = (select private.writable_student_id()))
    $p$, t);
  end loop;
end
$$;

revoke all on public.reading_books, public.reading_logs from anon;
grant select, insert, update, delete on public.reading_books, public.reading_logs to authenticated;

commit;

-- 확인용
select title as 책, author as 지은이, total_pages as 쪽수, due_date as 마감, started_on as 시작일
from public.reading_books order by id;
