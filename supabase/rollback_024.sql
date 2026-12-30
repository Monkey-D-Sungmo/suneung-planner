-- 024(독서 목록) 되돌리기. 문제가 생겼을 때만 SQL Editor 에서 Run 하세요.
-- 저절로 시작, 세 문장 규칙, 보호자의 독서책 '샀어요'를 끄기만 함
-- 넣은 책 6권, 읽은 기록, 소감은 그대로 남음 (필요 없는 책은 학생이 독서 탭에서 지우면 됨)
-- 화면도 같이 되돌려야 합니다: git revert <024 커밋 번호> → git push
-- 다시 켜려면 024_reading_list.sql 을 한 번 더 Run + 되돌린 커밋을 다시 되돌리기

begin;

do $$
begin
  if to_regprocedure('public.set_reading_purchased(bigint, boolean, date)') is null then
    raise exception '024 를 실행한 적이 없습니다. 아무것도 바꾸지 않았습니다.';
  end if;
  alter table public.reading_books disable trigger check_reading_finish;
  alter table public.reading_books disable trigger after_reading_finish;
  revoke execute on function public.start_next_reading(date) from authenticated;
  revoke execute on function public.set_reading_purchased(bigint, boolean, date) from authenticated;
end
$$;

commit;

select (select count(*) from public.reading_books) as 독서책,
       (select count(*) from public.reading_logs) as 읽은_기록,
       (select count(*) from public.reading_books where finished_on is not null) as 다_읽은_책;
