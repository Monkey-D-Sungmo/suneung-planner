# 수능 준비 관리 웹앱

이 문서가 프로젝트의 기준이다. 모든 단계는 여기 적힌 내용을 따른다.

## 제품

- 모의고사 8등급에서 시작하는 예비 고3이 2028학년도 수능까지 1년 동안 **무엇을, 언제, 얼마나** 공부할지 관리하는 웹앱
- 목표: 수능 국어·수학·탐구 평균 5등급, 영어 4등급 → 정시로 부산 4년제 합격
- 포트폴리오 프로젝트: 기획 → 설계 → 구현 → 배포까지 혼자 끝낸다

## 사용자

| 사용자 | 기기 | 하는 일 |
|---|---|---|
| 학생 | 휴대폰 | 매일 오늘 할 일 확인·체크, 모의고사 점수 입력 |
| 보호자 | PC, 휴대폰 | 주 1회 완료율·점수 추이 확인 (**읽기 전용**) |

## 성공 지표

- 주간 계획 완료율 70% 이상, 앱 체크 주 5일 이상
- 영어 6월 5등급 → 9월 4등급, 탐구 평균 9월 5등급 이내

## 학습 단계

1. **기초**: 겨울방학~2월 (약점 진단, 중학 수학 구멍 메우기, 영단어 습관)
2. **개념**: 3월~6월 (통합과학·통합사회 개념 한 바퀴, 6월 모평 점검)
3. **기출**: 7월~9월 (기출 반복, 연계교재, 9월 모평 뒤 원서 윤곽)
4. **실전**: 10월~수능 (시간 맞춰 모의고사, 오답 복습)

## MVP 기능

1. **로그인**: 학생·보호자 계정, 역할별로 다른 화면
2. **오늘 할 일**: 교재별 그날 분량 자동 생성, 체크, 못 한 일은 다음 날로 이월
3. **단계별 로드맵**: 현재 단계와 목표
4. **교재 진도**: 교재별 진도 막대, 같은 과목은 앞 책을 끝내야 다음 책이 열림
5. **모의고사 기록**: 회차별 과목 원점수·등급·백분위 입력, 목표선과 함께 추이 그래프
6. **주간 요약(보호자)**: 완료율, 공부한 날 수, 이번 주 잘한 점, 최근 모의고사

## 만들지 않는 것

- 이후 버전: 응원 메모, 원서 전략, 학원·인강 일정, 알림
- 범위 밖: 합격 가능성 예측, 인강 재생, 여러 학생 지원

## 화면

- 학생(하단 탭): 오늘 / 로드맵 / 모의고사 / 설정
- 보호자: 주간 요약

## 기술 스택

React + Vite + TypeScript, Tailwind CSS, Supabase(로그인·Postgres·RLS), Recharts, Vercel 배포

## 데이터 모델

- `users`(id, 이름, 역할 student/guardian, 연결된 학생 id)
- `phases`(id, 이름, 시작일, 종료일, 목표)
- `books`(id, phase_id, 과목, 책 이름, 전체 분량, 단위 강/쪽, 완료량, 순서, optional)
- `daily_tasks`(id, 날짜, book_id, 분량, 완료 여부, 이월 여부)
- `mock_exams`(id, 회차, 날짜)
- `exam_scores`(id, mock_exam_id, 과목, 원점수, 등급, 백분위)

실제 컬럼 이름과 구현 결정 (`supabase/migrations/002_study_tables.sql`, 타입은 `src/types.ts`):

- 컬럼: phases(`name, start_date, end_date, goal, sort_order`), books(`phase_id, subject, title, total, unit, completed, sort_order, optional`), daily_tasks(`task_date, book_id, amount, done, carried_over`), mock_exams(`name, exam_date`), exam_scores(`mock_exam_id, subject, raw_score, grade, percentile`)
- users 를 뺀 모든 테이블에 `student_id`(기본값 = 로그인한 사람 id)가 있음. RLS 판단용
- RLS: 학생은 자기 데이터 읽기·쓰기, 보호자는 연결된 학생 데이터 읽기만. 판단 함수는 `private.readable_student_id()`, `private.writable_student_id()`
- 수능일 = 마지막 단계(실전)의 `end_date`. 따로 설정 테이블을 두지 않음
- 과목: 국어, 수학, 영어, 한국사, 통합사회, 통합과학, 종합(봉투모의고사 등)
- 교재 잠금: 같은 과목 안에서 `sort_order` 순서대로 열림
- 데이터 불러오기 함수는 `src/lib/data.ts` 에 모음, 날짜 계산은 `src/lib/date.ts`

오늘 할 일 규칙 (`supabase/migrations/003_daily_tasks_logic.sql`):

- 생성·이월·체크는 DB 함수 `generate_daily_tasks(날짜)`, `set_task_done(id, 완료)` 가 한 번에 처리 (여러 번 불러도 중복 없음)
- 교재 잠금은 뷰 `book_status.unlocked` 한 곳에서 계산 (로드맵과 할 일 생성이 같은 규칙 사용). 선택 교재는 뒤 교재를 막지 않음
- 열린 교재 = 잠금 해제 + 미완료 + 그 교재의 단계가 현재 단계이거나 그 이전. 첫 단계 시작 전이면 첫 단계를 현재 단계로 봄
- 하루 분량 = (남은 분량 − 이월분) ÷ 단계 종료일까지 남은 날(오늘 포함), 올림. 지난 단계 교재는 현재 단계 종료일 기준
- 이월: 지난 날짜의 못 한 일을 오늘로 옮기고 `carried_over = true`. 같은 교재 이월분은 합침. `planned_date`(처음 계획일)로 며칠째인지 계산, 3일 이상이면 안내
- 이번 주 완료율 = 이번 주(월~일) 할 일 중 완료한 개수 비율

모의고사·주간 요약·설정 (`supabase/migrations/004_target_grades.sql`):

- 목표 등급은 `target_grades`(subject, grade) 테이블. 행이 없으면 목표 없음. 기본값: 국어·수학·통합사회·통합과학 5, 영어 4
- 등급 추이는 과목별 작은 차트 6개 (`src/components/GradeTrendCharts.tsx`), y축 뒤집음(1등급 위), 목표는 회색 점선
- 모의고사 화면은 Recharts가 커서 따로 불러옴 (`lazy`)
- 주간 요약 계산은 `src/lib/summary.ts`: 완료율(목표 70%), 공부한 날 = 할 일을 하나라도 끝낸 날(목표 5일), 잘한 점 = 끝낸 할 일이 가장 많은 과목 + 그 주 안의 최장 연속 공부일
- 설정: 단계 기간(마지막 단계 종료일 = 수능일), 목표 등급(고르면 바로 저장), 교재 추가·수정·삭제. 전체 분량은 끝낸 양보다 작게 못 함
- SQL 실행 순서: 001 → 002 → seed_users → seed_study → 003 → 004

## 규칙

- 학생 화면은 **휴대폰 세로 기준**, 하루 체크는 **10초 안에** 끝나야 함
- 교재·단계는 코드에 박지 말고 **DB 데이터로 관리**, 설정 화면에서 고칠 수 있게
- 이월이 3일 이상 쌓이면 하루 분량을 줄이자고 제안
- **MVP 기능만 만든다** ('만들지 않는 것'은 만들지 않는다)
- 사용자는 웹 개발·리눅스 초보: **명령어마다 뜻을 설명**하고, **단계가 끝날 때마다 확인 방법을 알려 주고 멈춘다**

## 작업 순서

1. 프로젝트·로그인
2. 테이블·시작 데이터
3. 오늘 할 일·로드맵
4. 모의고사·주간 요약·설정
5. 점검·배포·README

## 개발 메모

- Node는 nvm으로 설치됨 (Node 22). 새 터미널에서 `node -v`가 안 되면 터미널을 다시 열 것
- 실행: `npm run dev` / 빌드 확인: `npm run build`
- Supabase 키는 `.env`에만 둔다 (`.env.example` 참고). `.env`는 git에 올리지 않는다
- DB 변경은 `supabase/migrations/`에 SQL 파일로 남기고 Supabase SQL Editor에서 실행한다
- 테스트 날짜: dev 서버에서 주소 뒤에 `?date=2027-01-05` → 그 날짜를 오늘로 사용, `?date=today` 로 해제. 진도 초기화는 `supabase/dev_reset_progress.sql`
- 폴더: `src/lib`(Supabase 클라이언트), `src/auth`(로그인 상태), `src/pages/student`, `src/pages/guardian`
