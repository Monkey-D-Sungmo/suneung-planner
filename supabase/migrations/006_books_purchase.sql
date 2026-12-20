-- 006: 교재 구매 정보 (교재 탭)
-- books 에 정가·구매 여부·출간 상태 메모를 더하고, 이미 아는 값을 넣는다.
-- 여러 번 실행해도 안전하다. 이미 '샀음'으로 체크한 책은 그대로 둔다.
-- 실행 순서: 001 → 002 → seed_users → seed_study → 003 → 004 → 005 → 006

-- ─────────────────────────────────────────────
-- 1. 컬럼 추가
--    price        정가(원). 모르면 비워 둠(null)
--    purchased    샀는지 여부. 기본 false
--    release_note 출간 상태 메모. 비어 있으면 판매 중으로 봄
-- ─────────────────────────────────────────────
alter table public.books add column if not exists price integer;
alter table public.books add column if not exists purchased boolean not null default false;
alter table public.books add column if not exists release_note text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'books_price_nonnegative') then
    alter table public.books add constraint books_price_nonnegative check (price is null or price >= 0);
  end if;
end $$;

-- ─────────────────────────────────────────────
-- 2. 뷰 book_status 다시 만들기
--    b.* 는 뷰를 만들 때의 컬럼만 담기 때문에, 새 컬럼이 보이도록 다시 만든다 (규칙은 003과 같음)
-- ─────────────────────────────────────────────
drop view if exists public.book_status;

create view public.book_status
with (security_invoker = true)
as
select
  b.*,
  not exists (
    select 1
    from public.books prev
    where prev.student_id = b.student_id
      and prev.subject = b.subject
      and prev.sort_order < b.sort_order
      and not prev.optional
      and prev.completed < prev.total
  ) as unlocked
from public.books b;

grant select on public.book_status to authenticated;
revoke all on public.book_status from public, anon;

-- ─────────────────────────────────────────────
-- 3. 이미 아는 정가와 출간 상태 (책 이름으로 찾음, 모든 학생)
--    값을 덮어쓰므로, 설정에서 고친 뒤 이 파일을 다시 실행하면 아래 값으로 돌아간다
-- ─────────────────────────────────────────────
update public.books b
set price = v.price
from (values
  ('EBS 2028 수능개념(대수)', 11000),
  ('EBS 2028 수능개념(한국사)', 11000),
  ('EBS 수능 스타트 통합과학', 14000),
  ('EBS 수능 스타트 통합사회', 14000),
  ('EBS 수능 빌드업 독서', 19000),
  ('EBS 수능 빌드업 영어독해', 19000),
  ('EBS 수능 빌드업 통합과학', 17000),
  ('EBS 개념의 나비효과 수능 편', 21000),
  ('EBS 개념의 나비효과 수능 편 워크북', 19000),
  ('EBS 수능 기출 코어 통합과학', 14000),
  ('EBS 수능 기출 코어 통합사회', 14000),
  ('EBS 개념완성 학력평가 기출문제집 통합과학', 15000)
) as v(title, price)
where b.title = v.title;

update public.books b
set release_note = v.note
from (values
  ('2028 수능특강 국어', '2027년 1월 말 출간 예정'),
  ('2028 수능특강 영어', '2027년 1월 말 출간 예정'),
  ('2028 수능특강 통합과학', '2027년 1월 말 출간 예정'),
  ('2028 수능특강 통합사회', '2027년 1월 말 출간 예정'),
  ('2028 수능완성 국어', '2027년 4월 말 출간 예정'),
  ('2028 수능완성 영어', '2027년 4월 말 출간 예정')
) as v(title, note)
where b.title = v.title;

-- ─────────────────────────────────────────────
-- 4. 확인: 단계 순서대로 교재와 정가·출간 상태
-- ─────────────────────────────────────────────
select
  p.name as 단계,
  b.subject as 과목,
  b.title as 교재,
  b.price as 정가,
  coalesce(b.release_note, '판매 중') as 출간상태,
  b.purchased as 샀음
from public.books b
join public.phases p on p.id = b.phase_id
order by p.sort_order, b.sort_order;
