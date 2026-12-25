-- 017(공부 시간 기록) 되돌리기. 문제가 생겼을 때만 SQL Editor 에서 Run 하세요.
-- !! 지금까지 쌓인 공부 시간 기록이 모두 지워집니다. 체크·진도·이월·독서·모의고사는 그대로입니다.
-- 이걸 실행해도 앱은 '시간 없이 완료'로 계속 체크할 수 있습니다.

begin;
-- 019 를 실행한 뒤라면 rollback_019.sql 을 먼저 실행해야 함 (안 그러면 체크가 막힌 채로 남음)
do $$
begin
  if to_regprocedure('public.study_complete(bigint, text)') is not null then
    raise exception 'rollback_019.sql 을 먼저 실행해 주세요. 아무것도 바꾸지 않았습니다.';
  end if;
end
$$;
drop function if exists public.study_fix_end(bigint, timestamptz);
drop function if exists public.study_still(bigint);
drop function if exists public.study_finish(bigint);
drop function if exists public.study_pause(bigint);
drop function if exists public.study_start(bigint);
drop function if exists public.study_clock();
drop function if exists private.study_stop(bigint);
drop function if exists private.study_begin();
drop table if exists public.study_sessions;
commit;
