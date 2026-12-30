-- 023(토·일 복습하기) 되돌리기. 문제가 생겼을 때만 SQL Editor 에서 Run 하세요.
-- 복습 체크 저장을 막기만 함. 지우는 데이터 없음 (표 review_checks 와 적은 숫자는 그대로 남음)
-- 화면도 같이 되돌려야 합니다: git revert <023 커밋 번호> → git push (예전 일요일 '복습 했어요' 카드로 돌아감)
-- 다시 켜려면 023_weekend_review.sql 을 한 번 더 Run + 되돌린 커밋을 다시 되돌리기

begin;

do $$
begin
  if to_regprocedure('public.save_review_check(date, text, int, int, int, date)') is null then
    raise exception '023 을 실행한 적이 없습니다. 아무것도 바꾸지 않았습니다.';
  end if;
  revoke execute on function public.save_review_check(date, text, int, int, int, date) from authenticated;
end
$$;

commit;

select (select count(*) from public.review_checks) as 남아_있는_복습_체크,
       (select count(*) from public.weekly_reviews) as 옛_일요일_복습,
       (select count(*) from public.weekly_reflections) as 돌아보기;
